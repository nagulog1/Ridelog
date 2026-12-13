#include "gps.h"
#include <TinyGPSPlus.h>
#include "config.h"
#include "recorder.h"
#include "ride.h"

namespace gps {
static HardwareSerial port(1);
static TinyGPSPlus parser;
static volatile int64_t clockEpoch = 0;   // epoch ms at clockMillis
static volatile uint32_t clockMillis = 0;
static volatile uint32_t lastFixMillis = 0;
static volatile int nSats = 0;
static volatile float lastHdop = 99;

// UBX message: B5 62, class, id, little-endian length, payload, 8-bit Fletcher checksum over class..payload.
static void ubx(uint8_t cls, uint8_t id, const uint8_t* payload, uint16_t len) {
  uint8_t head[6] = {0xB5, 0x62, cls, id, (uint8_t)(len & 0xFF), (uint8_t)(len >> 8)};
  uint8_t a = 0, b = 0;
  for (int i = 2; i < 6; i++) { a += head[i]; b += a; }
  for (uint16_t i = 0; i < len; i++) { a += payload[i]; b += a; }
  port.write(head, 6); port.write(payload, len); port.write(a); port.write(b);
  port.flush();
}
static void le32(uint8_t* p, uint32_t v) { p[0] = v; p[1] = v >> 8; p[2] = v >> 16; p[3] = v >> 24; }

// True if NMEA text arrives at the current baud rate within `ms`.
static bool hearsNmea(uint32_t ms) {
  uint32_t t = millis(); int dollars = 0;
  while (millis() - t < ms) {
    while (port.available()) if (port.read() == '$' && ++dollars >= 2) return true;
    delay(5);
  }
  return false;
}

void begin() {
  port.setRxBufferSize(4096);
  // A warm restart (backup cell kept the GPS powered) may already be at 115200.
  port.begin(tune::GPS_BAUD, SERIAL_8N1, pins::GPS_RX, pins::GPS_TX);
  if (!hearsNmea(1500)) {
    port.updateBaudRate(tune::GPS_BAUD_BOOT);
    uint8_t prt[20] = {0};
    prt[0] = 1;                                // UART1
    le32(prt + 4, 0x000008D0);                 // 8N1
    le32(prt + 8, tune::GPS_BAUD);
    prt[12] = 0x07; prt[14] = 0x02;            // in: UBX+NMEA+RTCM, out: NMEA
    ubx(0x06, 0x00, prt, sizeof prt);          // CFG-PRT
    delay(150);
    port.updateBaudRate(tune::GPS_BAUD);
    delay(150);
  }
  uint16_t ms = 1000 / tune::GPS_HZ;
  uint8_t rate[6] = {(uint8_t)(ms & 0xFF), (uint8_t)(ms >> 8), 1, 0, 1, 0};
  ubx(0x06, 0x08, rate, sizeof rate);          // CFG-RATE: 5 Hz, GPS time
  uint8_t nav5[36] = {0};
  nav5[0] = 0x01; nav5[2] = 4;                 // mask: dynamic model only; 4 = automotive
  ubx(0x06, 0x24, nav5, sizeof nav5);          // CFG-NAV5
  // Only RMC and GGA are needed: switch off GSV, GSA, GLL and VTG to keep the UART quiet.
  for (uint8_t id : {0x03, 0x02, 0x01, 0x05}) { uint8_t msg[3] = {0xF0, id, 0}; ubx(0x06, 0x01, msg, sizeof msg); }
}

void task(void*) {
  int64_t lastT = 0;
  for (;;) {
    while (port.available()) {
      parser.encode(port.read());
      if (!parser.location.isUpdated() || !parser.time.isUpdated()) continue;
      if (!parser.location.isValid() || !parser.date.isValid() || !parser.time.isValid() || parser.date.year() < 2024) continue;
      int64_t t = ridecore::epochMs(parser.date.year(), parser.date.month(), parser.date.day(), parser.time.hour(),
                                    parser.time.minute(), parser.time.second(), parser.time.centisecond() * 10);
      parser.location.lat();  // clears isUpdated
      parser.time.value();
      if (t == lastT) continue;  // RMC and GGA both carry each fix: take it once
      lastT = t;
      clockEpoch = t; clockMillis = millis(); lastFixMillis = clockMillis;
      nSats = parser.satellites.isValid() ? parser.satellites.value() : 0;
      lastHdop = parser.hdop.isValid() ? parser.hdop.hdop() : 99;
      GpsFix f{parser.location.lat(), parser.location.lng(), t,
               parser.speed.isValid() ? (float)parser.speed.mps() : -1.0f,
               lastHdop * 5.0f,  // HDOP x ~5 m (UERE) is a fair stand-in for the phone's accuracy figure
               parser.altitude.isValid() ? (float)parser.altitude.meters() : NAN, nSats};
      ride::onFix(f);
    }
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

bool hasFix() { return lastFixMillis && millis() - lastFixMillis < 3000; }
int sats() { return hasFix() ? nSats : 0; }
float hdop() { return lastHdop; }
int64_t nowMs() { return clockEpoch ? clockEpoch + (int64_t)(millis() - clockMillis) : 0; }

void sleep() {
  uint8_t pm[8] = {0, 0, 0, 0, 2, 0, 0, 0};  // RXM-PMREQ: backup mode, no time limit; UART activity wakes it
  ubx(0x02, 0x41, pm, sizeof pm);
}
}  // namespace gps
