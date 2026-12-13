// MPU6050 (jolts, crashes) and BMP280 (smooth altitude) on one I²C bus, read by one task so they never collide.
#pragma once
#include <Arduino.h>

namespace sensors {
bool begin();          // false if a sensor is missing (the ride still records from GPS alone)
void task(void*);      // 100 Hz accelerometer, 1 Hz pressure
bool imuOk();
bool baroOk();
float lastG();         // latest total acceleration in g (for the About screen)
void sleep();
}  // namespace sensors
