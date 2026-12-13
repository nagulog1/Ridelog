// NEO-M8N on UART1: set to 115200 baud, 5 fixes a second and the automotive model, parsed with TinyGPSPlus.
// Also the device's clock: GPS time is the only time source (there is no RTC battery).
#pragma once
#include <Arduino.h>

struct GpsFix {
  double lat, lng;
  int64_t t;       // epoch ms (UTC)
  float speed;     // m/s
  float acc;       // rough horizontal accuracy in m, from HDOP
  float altM;      // GPS altitude
  int sats;
};

namespace gps {
void begin();
// Runs forever in its own task: reads the UART and calls ride::onFix() for each new fix.
void task(void*);
bool hasFix();               // a fix in the last 3 s
int sats();
float hdop();
int64_t nowMs();             // epoch ms from GPS time, or 0 before the first fix with a date
void sleep();                // backup mode until the UART wakes it (deep sleep)
}  // namespace gps
