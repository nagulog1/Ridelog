// RideLog Device firmware: records rides on the handlebar with no phone, keeps them on the microSD card and uploads
// them to the rider's RideLog account over home Wi-Fi.
//
// Tasks: gps (core 0) and sensors (core 0) feed the ride; the logger task (core 0) writes the card; this loop
// (core 1) reads the buttons and draws the screen; Wi-Fi jobs get their own task, and never run during a ride.
#include <Arduino.h>
#include "config.h"
#include "display.h"
#include "gps.h"
#include "io.h"
#include "net.h"
#include "ride.h"
#include "sensors.h"
#include "settings.h"
#include "storage.h"
#include "ui.h"

enum class Mode { Home, Riding, Summary, Menu, Adjust, Pair, Net, Crash, About, Notice };
enum class Adj { SpeedAlert, TimeZone };

static Mode mode = Mode::Home;
static Adj adj = Adj::SpeedAlert;
static int page = 0, menuSel = 0, adjValue = 0;
static RideView saved;                         // the ride just finished, for the summary screen
static uint32_t lastBrakeSeq = 0, brakeUntil = 0;
static uint32_t lastInput = 0, crashAt = 0, overSince = 0, lastSpeedBeep = 0, lowSince = 0, lastLowWarn = 0;
static bool alarmOn = false, wasOver = false;
static char digits[7] = "000000";
static int pairPos = 0;
static int pending = 0;
static uint32_t pendingAt = 0, nextAutoSync = 60000;
static bool netShown = false;                  // a Wi-Fi job started from the menu: show its result
static char homeNote[96] = "";
static char noticeTitle[32] = "", noticeBody[128] = "";

static bool miles() { return settings::s.miles; }

static void refreshPending() { pending = storage::pending().size(); pendingAt = millis(); }

static StatusBar bar() {
  StatusBar b;
  b.rec = ride::active();
  b.gpsFix = gps::hasFix(); b.sats = gps::sats();
  b.battPct = io::batteryPct(); b.charging = io::charging(); b.battLow = io::batteryV() < tune::BATT_WARN_V && !b.charging;
  int64_t now = gps::nowMs();
  if (now) {
    int64_t local = now / 1000 + settings::s.tzMin * 60;
    int m = (int)((local / 60) % 1440 + 1440) % 1440;
    snprintf(b.clock, sizeof b.clock, "%02d:%02d", m / 60, m % 60);
  }
  return b;
}

static void notice(const char* title, const char* body) {
  strlcpy(noticeTitle, title, sizeof noticeTitle); strlcpy(noticeBody, body, sizeof noticeBody);
  mode = Mode::Notice;
}

static void goToSleep() {
  display::sleep(); sensors::sleep(); gps::sleep();
  io::deepSleep();
}

/* ---------- starting and stopping a ride ---------- */

static void startRide() {
  if (net::status().busy) net::cancel();  // Wi-Fi off: the ride comes first
  if (!ride::start()) { io::alert(Alert::Error); notice("No microSD card", "Put a FAT32 card in the side slot\nto record rides."); return; }
  io::alert(Alert::Start);
  lastBrakeSeq = 0; brakeUntil = 0; page = 0; wasOver = false;
  mode = Mode::Riding;
}

static void stopRide() {
  saved = ride::stop();
  io::alert(Alert::Stop);
  brakeUntil = 0;
  refreshPending();
  nextAutoSync = millis() + 20000;  // home already? try a sync shortly
  mode = Mode::Summary;
}

/* ---------- menu ---------- */

enum Item { SYNC, PAIR, WIFI, UNITS, ALERT, TZ, ABOUT, UNPAIR, BACK };
static int menuItems(Item* out) {
  int n = 0;
  for (Item i : {SYNC, PAIR, WIFI, UNITS, ALERT, TZ, ABOUT}) out[n++] = i;
  if (!settings::s.token.isEmpty()) out[n++] = UNPAIR;
  out[n++] = BACK;
  return n;
}

static void fmtTz(char* out, size_t n, int tz) {
  snprintf(out, n, "%c%d:%02d", tz < 0 ? '-' : '+', abs(tz) / 60, abs(tz) % 60);
}

static void selectMenu(Item it) {
  switch (it) {
    case SYNC: netShown = true; net::runSync(false); mode = Mode::Net; break;
    case PAIR: strcpy(digits, "000000"); pairPos = 0; mode = Mode::Pair; break;
    case WIFI: netShown = true; net::runPortal(); mode = Mode::Net; break;
    case UNITS: settings::s.miles = !settings::s.miles; settings::save(); break;
    case ALERT: adj = Adj::SpeedAlert; adjValue = settings::s.speedAlert; mode = Mode::Adjust; break;
    case TZ: adj = Adj::TimeZone; adjValue = settings::s.tzMin; mode = Mode::Adjust; break;
    case ABOUT: mode = Mode::About; break;
    case UNPAIR: settings::clearPairing(); notice("Unpaired", "Rides stay on the card.\nRemove the device in Profile too."); break;
    case BACK: mode = Mode::Home; break;
  }
}

/* ---------- buttons ---------- */

static void onButton(ButtonEvent e) {
  bool shortPress = e.press == Press::Short, longPress = e.press == Press::Long;
  Btn b = e.btn;
  switch (mode) {
    case Mode::Home:
      if (shortPress && b == Btn::Mid) startRide();
      else if (shortPress && b == Btn::Left) { menuSel = 0; mode = Mode::Menu; homeNote[0] = 0; }
      else if (shortPress && b == Btn::Right) { settings::s.brightness = (settings::s.brightness + 1) % 3; display::brightness(settings::s.brightness); settings::save(); }
      break;
    case Mode::Riding:
      if (brakeUntil && shortPress) { brakeUntil = 0; break; }  // any press clears the brake card
      if (longPress && b == Btn::Mid) stopRide();
      else if (shortPress && b == Btn::Left) page = 1 - page;
      else if (shortPress && b == Btn::Right) { settings::s.brightness = (settings::s.brightness + 1) % 3; display::brightness(settings::s.brightness); }
      else if (shortPress && b == Btn::Mid) io::alert(Alert::Click);  // a tap does nothing: stopping needs a hold
      break;
    case Mode::Summary:
      if (shortPress) mode = Mode::Home;
      break;
    case Mode::Menu: {
      Item items[10]; int n = menuItems(items);
      if (shortPress && b == Btn::Left) menuSel = (menuSel + n - 1) % n;
      else if (shortPress && b == Btn::Right) menuSel = (menuSel + 1) % n;
      else if (shortPress && b == Btn::Mid) selectMenu(items[menuSel]);
      else if (longPress && b == Btn::Mid) mode = Mode::Home;
      break;
    }
    case Mode::Adjust: {
      int step = adj == Adj::SpeedAlert ? 5 : 30;
      int lo = adj == Adj::SpeedAlert ? 0 : -12 * 60, hi = adj == Adj::SpeedAlert ? 150 : 14 * 60;
      if (shortPress && b == Btn::Left) adjValue = max(lo, adjValue - step);
      else if (shortPress && b == Btn::Right) adjValue = min(hi, adjValue + step);
      else if (b == Btn::Mid) {
        if (adj == Adj::SpeedAlert) settings::s.speedAlert = adjValue; else settings::s.tzMin = adjValue;
        settings::save(); mode = Mode::Menu;
      }
      break;
    }
    case Mode::Pair:
      if (shortPress && b == Btn::Left) digits[pairPos] = digits[pairPos] == '0' ? '9' : digits[pairPos] - 1;
      else if (shortPress && b == Btn::Right) digits[pairPos] = digits[pairPos] == '9' ? '0' : digits[pairPos] + 1;
      else if (shortPress && b == Btn::Mid) {
        if (pairPos < 5) pairPos++;
        else { netShown = true; net::runPair(digits); mode = Mode::Net; }
      } else if (longPress && b == Btn::Mid) { if (pairPos > 0) pairPos--; else mode = Mode::Menu; }
      break;
    case Mode::Net:
      if (!net::status().busy && shortPress) { netShown = false; refreshPending(); mode = Mode::Home; }
      break;
    case Mode::Crash:
      io::silence(); ride::clearCrash(); alarmOn = false; mode = Mode::Riding;
      break;
    case Mode::About:
    case Mode::Notice:
      if (shortPress) mode = ride::active() ? Mode::Riding : Mode::Home;
      break;
  }
}

/* ---------- while riding: brakes, speed alert, crash ---------- */

static void watchRide(const RideView& v) {
  if (v.brakeSeq != lastBrakeSeq) {
    lastBrakeSeq = v.brakeSeq;
    brakeUntil = millis() + 2500;
    io::alert(Alert::Brake);
  }
  if (brakeUntil && millis() > brakeUntil) brakeUntil = 0;

  int limit = settings::s.speedAlert, now = ui::speedNum(v.kmh, miles());
  if (limit > 0 && now > limit) {
    if (!wasOver || millis() - lastSpeedBeep > 15000) { io::alert(Alert::Speed); lastSpeedBeep = millis(); }
    wasOver = true;
  } else if (now < limit - 3) wasOver = false;

  if (v.crashSuspect && mode != Mode::Crash) { mode = Mode::Crash; crashAt = millis(); alarmOn = false; io::alert(Alert::Crash); }
  if (mode == Mode::Crash && !alarmOn && millis() - crashAt > tune::CRASH_ALARM_MS) { alarmOn = true; io::alert(Alert::CrashAlarm); }
}

/* ---------- battery and sleep ---------- */

static void watchPower() {
  float v = io::batteryV();
  bool real = v > 2.5f && !io::charging();  // no reading on USB power without cells
  if (real && v < tune::BATT_OFF_V) {
    if (!lowSince) lowSince = millis();
    if (millis() - lowSince > 10000) {  // 10 s below 3.3 V, so a pothole sag doesn't count
      if (ride::active()) stopRide();
      notice("Battery empty", "Your ride is saved.\nCharge with USB-C.");
      ui::message(display::canvas(), noticeTitle, noticeBody, {nullptr, nullptr, nullptr});
      display::push();
      delay(4000);
      goToSleep();
    }
  } else lowSince = 0;
  if (real && v < tune::BATT_WARN_V && ride::active() && millis() - lastLowWarn > 5 * 60000) {
    lastLowWarn = millis(); io::alert(Alert::BatteryLow);
  }
  bool idle = mode == Mode::Home && !net::status().busy && !io::charging();
  if (idle && millis() - lastInput > tune::IDLE_SLEEP_MS) goToSleep();
}

static void autoSync() {
  if (mode != Mode::Home || ride::active() || net::status().busy || millis() < nextAutoSync) return;
  nextAutoSync = millis() + 10 * 60000;
  if (pending && !settings::s.token.isEmpty() && net::hasWifi()) { netShown = false; net::runSync(true); }
}

/* ---------- drawing ---------- */

static void draw() {
  ui::Gfx& g = display::canvas();
  bool flash = (millis() / 500) % 2;
  switch (mode) {
    case Mode::Home: {
      HomeView h;
      h.bar = bar(); h.paired = !settings::s.token.isEmpty(); h.sdOk = storage::ready(); h.pending = pending;
      strlcpy(h.rider, settings::s.riderName.c_str(), sizeof h.rider);
      NetStatus n = net::status();
      if (n.busy && n.job == NetJob::Sync) strlcpy(h.note, n.msg, sizeof h.note);
      else strlcpy(h.note, homeNote, sizeof h.note);
      ui::home(g, h, flash);
      break;
    }
    case Mode::Riding: {
      RideView v = ride::view();
      if (brakeUntil) ui::brake(g, v, miles()); else ui::riding(g, bar(), v, page, miles());
      break;
    }
    case Mode::Summary: ui::summary(g, saved, miles()); break;
    case Mode::Menu: {
      Item items[10]; int n = menuItems(items);
      static char syncV[16], tzV[12], alertV[12];
      snprintf(syncV, sizeof syncV, pending == 1 ? "1 ride" : "%d rides", pending);
      fmtTz(tzV, sizeof tzV, settings::s.tzMin);
      if (settings::s.speedAlert) snprintf(alertV, sizeof alertV, "%d %s", settings::s.speedAlert, miles() ? "mph" : "km/h");
      else strcpy(alertV, "Off");
      MenuItem m[10];
      for (int i = 0; i < n; i++) {
        switch (items[i]) {
          case SYNC: m[i] = {"Sync now", syncV}; break;
          case PAIR: m[i] = {"Pair with RideLog", settings::s.token.isEmpty() ? "Not paired" : "Paired"}; break;
          case WIFI: m[i] = {"Wi-Fi setup", net::hasWifi() ? "Saved" : "Not set"}; break;
          case UNITS: m[i] = {"Units", miles() ? "mi, mph" : "km, km/h"}; break;
          case ALERT: m[i] = {"Speed alert", alertV}; break;
          case TZ: m[i] = {"Time zone", tzV}; break;
          case ABOUT: m[i] = {"About", nullptr}; break;
          case UNPAIR: m[i] = {"Unpair", nullptr}; break;
          case BACK: m[i] = {"Back", nullptr}; break;
        }
      }
      ui::menu(g, "Menu", m, n, menuSel);
      break;
    }
    case Mode::Adjust: {
      char v[24];
      if (adj == Adj::TimeZone) fmtTz(v, sizeof v, adjValue);
      else if (adjValue) snprintf(v, sizeof v, "%d %s", adjValue, miles() ? "mph" : "km/h");
      else strcpy(v, "Off");
      ui::adjust(g, adj == Adj::TimeZone ? "Time zone (UTC offset)" : "Speed alert",
                 v, adj == Adj::TimeZone ? "For the clock and ride names" : "Beeps when you go faster");
      break;
    }
    case Mode::Pair: ui::pair(g, digits, pairPos); break;
    case Mode::Net: {
      NetStatus n = net::status();
      const char* title = n.job == NetJob::Portal ? "Wi-Fi setup" : n.job == NetJob::Pair ? "Pairing" : "Sync";
      char foot[48] = "";
      if (n.job == NetJob::Portal && n.busy) {
        int left = (int)((int32_t)(n.portalEndsAt - millis()) / 1000); if (left < 0) left = 0;
        snprintf(foot, sizeof foot, "Then pick your home Wi-Fi. %d:%02d left", left / 60, left % 60);
      }
      ui::progress(g, title, n.msg[0] ? n.msg : "Starting...", n.done, n.job == NetJob::Sync ? n.total : 0,
                   foot[0] ? foot : nullptr, n.busy, n.busy ? ui::Hints{nullptr, nullptr, nullptr} : ui::Hints{nullptr, "OK", nullptr});
      break;
    }
    case Mode::Crash: {
      int left = (int)(tune::CRASH_ALARM_MS - (millis() - crashAt)) / 1000;
      ui::crash(g, left < 0 ? 0 : left);
      break;
    }
    case Mode::About: {
      char body[128];
      snprintf(body, sizeof body, "Firmware %s\nSD %s, %llu MB free\nMotion %s, altitude %s",
               RIDELOG_FW_VERSION, storage::ready() ? "ok" : "missing", (unsigned long long)storage::freeMB(),
               sensors::imuOk() ? "ok" : "missing", sensors::baroOk() ? "ok" : "missing");
      ui::message(g, "RideLog Device", body, {nullptr, "OK", nullptr});
      break;
    }
    case Mode::Notice: ui::message(g, noticeTitle, noticeBody, {nullptr, "OK", nullptr}); break;
  }
  display::push();
}

/* ---------- setup and loop ---------- */

void setup() {
  Serial.begin(115200);
  settings::load();
  io::begin();
  display::begin();
  display::brightness(settings::s.brightness);
  ui::message(display::canvas(), "RideLog", "Starting...", {nullptr, nullptr, nullptr});
  display::push();

  storage::begin();
  storage::recover();  // closes a ride cut off by a power loss
  refreshPending();
  sensors::begin();
  ride::begin();
  gps::begin();
  xTaskCreatePinnedToCore(gps::task, "gps", 6144, nullptr, 3, nullptr, 0);
  xTaskCreatePinnedToCore(sensors::task, "sensors", 4096, nullptr, 3, nullptr, 0);
  lastInput = millis();
}

void loop() {
  static uint32_t lastDraw = 0;
  static bool wasBusy = false;
  ButtonEvent e = io::poll();
  io::tick();
  if (e.btn != Btn::None) { lastInput = millis(); onButton(e); }

  if (ride::active()) watchRide(ride::view());
  watchPower();
  autoSync();

  NetStatus n = net::status();
  if (wasBusy && !n.busy) {  // a Wi-Fi job just finished
    refreshPending();
    if (!netShown) strlcpy(homeNote, n.msg, sizeof homeNote);  // an automatic sync: a line on the home screen
    if (n.ok) io::alert(Alert::Done); else if (n.msg[0]) io::alert(Alert::Error);
  }
  wasBusy = n.busy;
  if (mode == Mode::Home && millis() - pendingAt > 5000 && !n.busy) refreshPending();

  if (millis() - lastDraw >= 100) { lastDraw = millis(); draw(); }
  delay(10);
}
