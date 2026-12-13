#include "sensors.h"
#include <Wire.h>
#include "config.h"
#include "gps.h"
#include "ride.h"

namespace sensors {
static constexpr uint8_t MPU = 0x68, BMP = 0x76;
static bool imu = false, baro = false;
static volatile float gNow = 1;

static bool write8(uint8_t dev, uint8_t reg, uint8_t val) {
  Wire.beginTransmission(dev); Wire.write(reg); Wire.write(val);
  return Wire.endTransmission() == 0;
}
static bool read(uint8_t dev, uint8_t reg, uint8_t* buf, size_t n) {
  Wire.beginTransmission(dev); Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)dev, (int)n) != (int)n) return false;
  for (size_t i = 0; i < n; i++) buf[i] = Wire.read();
  return true;
}

/* ---------- BMP280: Bosch's integer compensation from the data sheet (section 8.2) ---------- */
static uint16_t T1, P1; static int16_t T2, T3, P2, P3, P4, P5, P6, P7, P8, P9;
static bool baroBegin() {
  uint8_t id;
  if (!read(BMP, 0xD0, &id, 1) || (id != 0x58 && id != 0x60)) return false;  // 0x60 = BME280, also fine
  uint8_t c[24];
  if (!read(BMP, 0x88, c, 24)) return false;
  auto u = [&](int i) { return (uint16_t)(c[i] | c[i + 1] << 8); };
  auto s = [&](int i) { return (int16_t)u(i); };
  T1 = u(0); T2 = s(2); T3 = s(4); P1 = u(6); P2 = s(8); P3 = s(10); P4 = s(12); P5 = s(14);
  P6 = s(16); P7 = s(18); P8 = s(20); P9 = s(22);
  write8(BMP, 0xF5, 0x30);  // standby 62.5 ms, IIR filter x16
  write8(BMP, 0xF4, 0x57);  // temperature x2, pressure x16, normal mode
  return true;
}
static bool baroRead(float& pa) {
  uint8_t d[6];
  if (!read(BMP, 0xF7, d, 6)) return false;
  int32_t adcP = (int32_t)d[0] << 12 | d[1] << 4 | d[2] >> 4, adcT = (int32_t)d[3] << 12 | d[4] << 4 | d[5] >> 4;
  int32_t v1 = ((((adcT >> 3) - ((int32_t)T1 << 1))) * T2) >> 11;
  int32_t v2 = (((((adcT >> 4) - (int32_t)T1) * ((adcT >> 4) - (int32_t)T1)) >> 12) * T3) >> 14;
  int32_t tFine = v1 + v2;
  int64_t a = (int64_t)tFine - 128000, b = a * a * P6;
  b += (a * P5) << 17; b += (int64_t)P4 << 35;
  a = ((a * a * P3) >> 8) + ((a * P2) << 12);
  a = (((int64_t)1 << 47) + a) * P1 >> 33;
  if (a == 0) return false;
  int64_t p = 1048576 - adcP;
  p = (((p << 31) - b) * 3125) / a;
  a = ((int64_t)P9 * (p >> 13) * (p >> 13)) >> 25;
  b = ((int64_t)P8 * p) >> 19;
  p = ((p + a + b) >> 8) + ((int64_t)P7 << 4);
  pa = p / 256.0f;
  return pa > 30000 && pa < 110000;
}

/* ---------- MPU6050 ---------- */
static bool imuBegin() {
  uint8_t who;
  if (!read(MPU, 0x75, &who, 1) || (who != 0x68 && who != 0x70 && who != 0x72)) return false;  // clones answer 0x70/0x72
  write8(MPU, 0x6B, 0x01);  // wake, clock from the X gyro
  write8(MPU, 0x1A, 0x03);  // low-pass at 44 Hz: takes the buzz of the engine out
  write8(MPU, 0x19, 9);     // 1 kHz / (1 + 9) = 100 samples a second
  write8(MPU, 0x1C, 0x10);  // ±8 g, so a crash doesn't clip
  return true;
}

bool begin() {
  Wire.begin(pins::I2C_SDA, pins::I2C_SCL, 400000);
  imu = imuBegin();
  baro = baroBegin();
  return imu && baro;
}

void task(void*) {
  TickType_t wake = xTaskGetTickCount();
  uint32_t n = 0;
  for (;;) {
    vTaskDelayUntil(&wake, pdMS_TO_TICKS(10));
    if (imu) {
      uint8_t d[6];
      if (read(MPU, 0x3B, d, 6)) {
        float ax = (int16_t)(d[0] << 8 | d[1]) / 4096.0f, ay = (int16_t)(d[2] << 8 | d[3]) / 4096.0f,
              az = (int16_t)(d[4] << 8 | d[5]) / 4096.0f;
        float g = sqrtf(ax * ax + ay * ay + az * az);
        gNow = g;
        // As the app does without a gravity-free sensor: how far the total is from 1 g, in m/s².
        ride::onMotion(gps::nowMs(), fabsf(g - 1.0f) * 9.81f, g);
      }
    }
    if (baro && ++n % 100 == 0) {
      float pa;
      if (baroRead(pa)) ride::onAltitude(44330.0f * (1.0f - powf(pa / 101325.0f, 0.1903f)));
    }
  }
}

bool imuOk() { return imu; }
bool baroOk() { return baro; }
float lastG() { return gNow; }

void sleep() {
  if (imu) write8(MPU, 0x6B, 0x40);
  if (baro) write8(BMP, 0xF4, 0x00);
}
}  // namespace sensors
