// Pins and tuning for the RideLog Device. Pin map: "Pin map and wiring" in the hardware documentation.
// Avoids GPIO 35-37 (octal PSRAM), strapping pins 0/3/45/46, USB 19/20 and the RGB LED on 38/48.
#pragma once
#include <cstdint>

#define RIDELOG_FW_VERSION "0.2.0"

namespace pins {
constexpr int GPS_RX = 18, GPS_TX = 17, GPS_PPS = 16;            // ESP32 RX <- GPS TX, ESP32 TX -> GPS RX
constexpr int I2C_SDA = 8, I2C_SCL = 9, IMU_INT = 7;             // MPU6050 0x68 + BMP280 0x76
constexpr int TFT_SCLK = 12, TFT_MOSI = 11, TFT_CS = 10, TFT_DC = 14, TFT_RST = 21, TFT_BL = 47;  // ST7789 on SPI2
constexpr int SD_SCK = 39, SD_MOSI = 40, SD_MISO = 41, SD_CS = 42;  // microSD on its own SPI3 bus
constexpr int BTN_LEFT = 4, BTN_MID = 5, BTN_RIGHT = 6;           // to GND, internal pull-ups, RTC capable
constexpr int BUZZER = 2, MOTOR = 15;                             // buzzer via 2N2222, motor via AO3400
constexpr int BATT_ADC = 1, CHRG = 13;                            // 100k/100k divider; TP4056 CHRG (low = charging)
}  // namespace pins

namespace tune {
constexpr uint32_t GPS_BAUD_BOOT = 9600, GPS_BAUD = 115200;
constexpr int GPS_HZ = 5;
constexpr uint32_t FLUSH_MS = 10000;          // ride file flushed to the card every 10 s
constexpr float PAUSE_KMH = 3.0f;             // auto-pause below 3 km/h ...
constexpr uint32_t PAUSE_MS = 5000;           // ... for 5 s
constexpr float CRASH_G = 4.0f;               // jolt over 4 g ...
constexpr uint32_t CRASH_STILL_MS = 30000;    // ... then no movement for 30 s
constexpr uint32_t CRASH_ALARM_MS = 20000;    // the rider has 20 s to cancel before the full alarm
constexpr float BATT_WARN_V = 3.5f, BATT_OFF_V = 3.3f;
constexpr uint32_t LONG_PRESS_MS = 1200;      // hold Start/Stop this long to end a ride
constexpr uint32_t IDLE_SLEEP_MS = 10 * 60 * 1000;  // asleep after 10 min idle with no GPS movement
}  // namespace tune

namespace colors {  // RideLog's three colours, as RGB888 (LovyanGFX converts)
constexpr uint32_t INK = 0x0B0B0A, LIGHT = 0xF3F0E8, LIME = 0xD4FF3A;
constexpr uint32_t DIM = 0x8F8C86;   // LIGHT at ~58 % on INK (the app's muted text)
constexpr uint32_t LINE = 0x2A2A27;  // LIGHT at ~11 % (borders)
}  // namespace colors
