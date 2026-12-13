// Buttons, buzzer, vibration motor and battery.
#pragma once
#include <Arduino.h>

enum class Btn : uint8_t { None, Left, Mid, Right };
enum class Press : uint8_t { None, Short, Long };
struct ButtonEvent { Btn btn = Btn::None; Press press = Press::None; };

enum class Alert : uint8_t { Click, Start, Stop, Brake, Speed, BatteryLow, Done, Error, Crash, CrashAlarm };

namespace io {
void begin();
ButtonEvent poll();          // call every ~10 ms; one event at a time
bool anyHeld();
void alert(Alert a);         // non-blocking: plays out in tick()
void silence();
void tick();
float batteryV();            // smoothed cell voltage
int batteryPct();
bool charging();
void deepSleep();            // wakes on the middle button
}  // namespace io
