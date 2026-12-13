// Ride maths for the RideLog Device: a line-for-line port of the Recorder in frontend/src/lib/ride.ts, so a hard
// brake means exactly the same thing on the device and in the app. No Arduino code here: it builds and is tested on
// a PC too (pio test -e native). If you change a threshold here, change ride.ts too (and the other way round).
#pragma once
#include <cstdint>
#include <cmath>
#include <vector>

namespace ridecore {

// Hard brake: losing >= 3.4 m/s² (~12 km/h per second, 0.35 g) within 3 s from >= 15 km/h,
// or >= 2.0 m/s² while the accelerometer felt a jolt of >= 3.5 m/s². Brakes within 6 s merge.
constexpr double BRAKE_MS2 = 3.4, ASSIST_MS2 = 2.0, JOLT_MS2 = 3.5, MIN_FROM = 15 / 3.6;

double hav(double lat1, double lng1, double lat2, double lng2);  // metres

struct Fix { double lat, lng; int64_t t; double speed; bool hasSpeed; double acc; bool hasAcc; };  // t: epoch ms, speed m/s
struct LivePt { double lat, lng; int64_t t; double v; };                                       // v: m/s
struct Brake { double lat, lng; int64_t t; double from, to, g; bool jolt; };                    // from/to: km/h

class Recorder {
 public:
  explicit Recorder(int64_t t0) : t0(t0) {}
  void motion(int64_t t, double mag);
  // Returns true and fills `out` when the fix is kept as a ride point (bad or jumping fixes are dropped).
  bool fix(const Fix& f, LivePt* out = nullptr);
  double avg() const { return moving > 0 ? dist / moving * 3.6 : 0; }  // km/h
  bool hasPoints() const { return count > 0; }
  const LivePt& last() const { return ring[(head + RING - 1) % RING]; }

  int64_t t0;
  int64_t firstT = 0;     // time of the first kept point (the ride's "start" in the app)
  size_t count = 0;       // points kept
  double dist = 0;        // m
  double max = 0;         // m/s
  double moving = 0;      // s
  bool motionSeen = false;
  std::vector<Brake> brakes;

 private:
  static constexpr size_t RING = 64;  // ~12 s at 5 Hz: plenty for the 3.2 s brake window
  LivePt ring[RING];
  size_t head = 0;
  bool hasSpike = false;
  int64_t spikeT = 0;
  double spikeMag = 0;
};

// "Morning ride" etc. from the local hour, as timeName() in ride.ts.
const char* timeName(int localHour);
// Days since 1970-01-01 for a civil date (proleptic Gregorian), for turning GPS date/time into epoch ms.
int64_t daysFromCivil(int y, unsigned m, unsigned d);
int64_t epochMs(int y, int mo, int d, int h, int mi, int s, int ms);

}  // namespace ridecore
