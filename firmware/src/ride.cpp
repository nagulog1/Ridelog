#include "ride.h"
#include <esp_random.h>
#include "config.h"
#include "recorder.h"
#include "rlg.h"
#include "storage.h"

namespace ride {
static SemaphoreHandle_t lock;
static ridecore::Recorder* rec = nullptr;
static RideView v;
static uint32_t pressMillis = 0;       // Start pressed before the first GPS time: t0 is worked out later
static int64_t lastRecT = 0;           // the Recorder gets 1 fix a second, like the phone app
static uint32_t slowSince = 0;
static float altOffset = NAN;          // GPS altitude minus barometric altitude
static float baroAlt = NAN, lastClimbAlt = NAN;
static float lastGpsAlt = NAN;
static uint32_t crashJoltMillis = 0;
static size_t seenBrakes = 0;
static double seenBrakeG = 0;

struct Lock { Lock() { xSemaphoreTake(lock, portMAX_DELAY); } ~Lock() { xSemaphoreGive(lock); } };

void begin() { lock = xSemaphoreCreateMutex(); }

bool start() {
  if (!storage::ready()) return false;
  Lock l;
  delete rec; rec = nullptr;
  v = RideView();
  uint8_t rnd[9]; esp_fill_random(rnd, sizeof rnd);
  strlcpy(v.id, ridecore::newRideId(rnd).c_str(), sizeof v.id);
  v.active = true;
  pressMillis = millis(); lastRecT = 0; slowSince = 0; crashJoltMillis = 0; seenBrakes = 0; seenBrakeG = 0;
  lastClimbAlt = NAN;
  int64_t now = gps::nowMs();
  if (now) {
    rec = new ridecore::Recorder(now);
    storage::openRide(v.id, ridecore::headerLine(v.id, now, RIDELOG_FW_VERSION).c_str());
  } else v.waitingGps = true;  // the file is opened at the first fix, back-dated to the button press
  return true;
}

RideView stop() {
  Lock l;
  RideView out = v;
  if (rec) {
    int64_t end = gps::nowMs();
    if (!end) end = rec->t0 + (int64_t)(millis() - pressMillis);
    for (auto& b : rec->brakes) storage::append(ridecore::brakeLine(b, rec->t0).c_str());
    storage::append(ridecore::endLine(*rec, end).c_str());
    storage::closeRide(rec->count >= 2);  // a ride with no movement isn't kept
    out.elapsed = (end - rec->t0) / 1000.0;
    delete rec; rec = nullptr;
  }
  v.active = false;
  return out;
}

bool active() { return v.active; }

void onFix(const GpsFix& f) {
  Lock l;
  if (!isnan(f.altM)) {
    lastGpsAlt = f.altM;
    // Pin the smooth barometric altitude to GPS altitude while the GPS is good, slowly so noise doesn't show.
    if (!isnan(baroAlt) && f.acc < 10 && f.sats >= 6) {
      float off = f.altM - baroAlt;
      altOffset = isnan(altOffset) ? off : altOffset + (off - altOffset) * 0.02f;
    }
  }
  if (!v.active) return;
  v.kmh = f.speed >= 0 ? f.speed * 3.6f : v.kmh;
  if (!rec) {  // Start was pressed before the GPS knew the time
    int64_t t0 = f.t - (int64_t)(millis() - pressMillis);
    rec = new ridecore::Recorder(t0);
    storage::openRide(v.id, ridecore::headerLine(v.id, t0, RIDELOG_FW_VERSION).c_str());
    v.waitingGps = false;
  }
  // Auto-pause: below 3 km/h for 5 s. The app's moving time already leaves out time under 1 m/s.
  if (v.kmh < tune::PAUSE_KMH) { if (!slowSince) slowSince = millis(); } else slowSince = 0;
  v.paused = slowSince && millis() - slowSince > tune::PAUSE_MS;
  v.elapsed = (f.t - rec->t0) / 1000.0;
  if (crashJoltMillis && v.kmh > 5) crashJoltMillis = 0;  // riding on after a jolt: not a crash
  if (lastRecT && f.t - lastRecT < 950) return;
  lastRecT = f.t;
  ridecore::LivePt p;
  ridecore::Fix fx{f.lat, f.lng, f.t, f.speed, f.speed >= 0, f.acc, true};
  if (!rec->fix(fx, &p)) return;
  float alt = !isnan(baroAlt) && !isnan(altOffset) ? baroAlt + altOffset : lastGpsAlt;
  v.altM = alt;
  if (!isnan(alt)) {  // climb with 2 m of hysteresis so sensor noise doesn't add up
    if (isnan(lastClimbAlt)) lastClimbAlt = alt;
    else if (alt > lastClimbAlt + 2) { v.climbM += alt - lastClimbAlt; lastClimbAlt = alt; }
    else if (alt < lastClimbAlt - 2) lastClimbAlt = alt;
  }
  storage::append(ridecore::pointLine(p, rec->t0, isnan(alt) ? 0 : alt).c_str());
  v.dist = rec->dist; v.moving = rec->moving; v.max = rec->max * 3.6; v.avg = rec->avg();
  v.brakes = rec->brakes.size();
  if (!rec->brakes.empty()) {
    const auto& b = rec->brakes.back();
    if (rec->brakes.size() != seenBrakes || b.g > seenBrakeG + 0.005) {
      seenBrakes = rec->brakes.size(); seenBrakeG = b.g;
      v.brakeSeq++; v.lastFrom = b.from; v.lastTo = b.to; v.lastG = b.g;
    }
  }
}

void onMotion(int64_t t, float lin, float g) {
  if (lin < ridecore::JOLT_MS2 && g < tune::CRASH_G) return;  // the Recorder ignores anything smaller anyway
  Lock l;
  if (!v.active) return;
  if (rec) rec->motion(t, lin);
  if (g >= tune::CRASH_G) crashJoltMillis = millis();
}

void onAltitude(float a) { Lock l; baroAlt = a; }

void clearCrash() { Lock l; v.crashSuspect = false; crashJoltMillis = 0; }

RideView view() {
  Lock l;
  // Crash: a jolt over 4 g, then no riding on for 30 s (checked here too, as the GPS may be lost in a fall).
  if (crashJoltMillis && millis() - crashJoltMillis > tune::CRASH_STILL_MS) { v.crashSuspect = true; crashJoltMillis = 0; }
  return v;
}
}  // namespace ride
