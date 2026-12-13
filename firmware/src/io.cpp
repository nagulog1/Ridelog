#include "io.h"
#include <esp_sleep.h>
#include "config.h"

namespace io {
static const int BTN[3] = {pins::BTN_LEFT, pins::BTN_MID, pins::BTN_RIGHT};
static bool down[3] = {false, false, false}, longSent[3] = {false, false, false};
static uint32_t changedAt[3] = {0, 0, 0}, downAt[3] = {0, 0, 0};
static constexpr int BUZZ_CH = 4;
static float vBatt = 0;

// A pattern is a list of steps: buzz (Hz, 0 = quiet), motor on/off, for ms.
struct Step { uint16_t hz; bool motor; uint16_t ms; };
static const Step* pat = nullptr; static int patLen = 0, patI = 0, patRepeat = 0; static uint32_t stepAt = 0;
#define P(name, ...) static const Step name[] = {__VA_ARGS__};
P(CLICK, {2700, false, 25})
P(START, {2000, true, 120}, {0, false, 80}, {2700, true, 180})
P(STOP, {2700, true, 120}, {0, false, 80}, {2000, true, 250})
P(BRAKE, {0, true, 300})
P(SPEED, {3200, false, 90}, {0, false, 70}, {3200, false, 90})
P(LOW_BATT, {1500, true, 400}, {0, false, 200}, {1500, true, 400})
P(DONE, {2400, false, 80}, {3200, false, 120})
P(ERR, {900, true, 350})
P(CRASH, {3000, true, 250}, {0, false, 750})
P(ALARM, {3500, true, 400}, {2200, true, 400})

static void out(const Step& s) {
  ledcWriteTone(BUZZ_CH, s.hz);
  if (!s.hz) ledcWrite(BUZZ_CH, 0);
  digitalWrite(pins::MOTOR, s.motor);
}

void begin() {
  for (int p : BTN) pinMode(p, INPUT_PULLUP);
  pinMode(pins::MOTOR, OUTPUT); digitalWrite(pins::MOTOR, LOW);
  pinMode(pins::CHRG, INPUT_PULLUP);
  ledcSetup(BUZZ_CH, 2700, 8);
  ledcAttachPin(pins::BUZZER, BUZZ_CH);
  ledcWrite(BUZZ_CH, 0);
  analogReadResolution(12);
  analogSetPinAttenuation(pins::BATT_ADC, ADC_11db);
  vBatt = analogReadMilliVolts(pins::BATT_ADC) * 2 / 1000.0f;
}

ButtonEvent poll() {
  ButtonEvent e;
  uint32_t now = millis();
  for (int i = 0; i < 3; i++) {
    bool d = digitalRead(BTN[i]) == LOW;
    if (d != down[i] && now - changedAt[i] > 30) {  // 30 ms debounce
      down[i] = d; changedAt[i] = now;
      if (d) { downAt[i] = now; longSent[i] = false; }
      else if (!longSent[i] && e.btn == Btn::None) { e.btn = (Btn)(i + 1); e.press = Press::Short; }
    }
    if (down[i] && !longSent[i] && now - downAt[i] >= tune::LONG_PRESS_MS && e.btn == Btn::None) {
      longSent[i] = true; e.btn = (Btn)(i + 1); e.press = Press::Long;
    }
  }
  return e;
}
bool anyHeld() { return down[0] || down[1] || down[2]; }

void alert(Alert a) {
  switch (a) {
#define CASE(A, N, R) case Alert::A: pat = N; patLen = sizeof N / sizeof N[0]; patRepeat = R; break;
    CASE(Click, CLICK, 0) CASE(Start, START, 0) CASE(Stop, STOP, 0) CASE(Brake, BRAKE, 0) CASE(Speed, SPEED, 0)
    CASE(BatteryLow, LOW_BATT, 0) CASE(Done, DONE, 0) CASE(Error, ERR, 0) CASE(Crash, CRASH, 1000) CASE(CrashAlarm, ALARM, 100000)
  }
  patI = 0; stepAt = millis(); out(pat[0]);
}
void silence() { pat = nullptr; out({0, false, 0}); }

void tick() {
  if (pat && millis() - stepAt >= pat[patI].ms) {
    stepAt = millis();
    if (++patI >= patLen) {
      if (patRepeat-- > 0) patI = 0;
      else { silence(); return; }
    }
    out(pat[patI]);
  }
  // Battery: 100k/100k divider, so the pin sees half the cell voltage. Smoothed, as the boost converter is noisy.
  static uint32_t lastAdc = 0;
  if (millis() - lastAdc > 200) {
    lastAdc = millis();
    float v = analogReadMilliVolts(pins::BATT_ADC) * 2 / 1000.0f;
    vBatt = vBatt < 1 ? v : vBatt + (v - vBatt) * 0.05f;
  }
}

float batteryV() { return vBatt; }
int batteryPct() {
  // Li-ion resting curve, roughly: 4.2 V full, 3.3 V empty (the firmware shuts down there).
  static const float V[] = {3.30, 3.50, 3.60, 3.68, 3.74, 3.80, 3.87, 3.95, 4.03, 4.11, 4.20};
  if (vBatt <= V[0]) return 0;
  for (int i = 1; i < 11; i++) if (vBatt < V[i]) return (i - 1) * 10 + (int)(10 * (vBatt - V[i - 1]) / (V[i] - V[i - 1]));
  return 100;
}
bool charging() { return digitalRead(pins::CHRG) == LOW; }

void deepSleep() {
  silence();
  esp_sleep_enable_ext0_wakeup((gpio_num_t)pins::BTN_MID, 0);
  esp_deep_sleep_start();
}
}  // namespace io
