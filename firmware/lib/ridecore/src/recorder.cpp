#include "recorder.h"

namespace ridecore {

static constexpr double R = 6371000;
static inline double rad(double x) { return x * M_PI / 180; }

double hav(double lat1, double lng1, double lat2, double lng2) {
  double dLa = rad(lat2 - lat1), dLo = rad(lng2 - lng1);
  double h = std::pow(std::sin(dLa / 2), 2) + std::cos(rad(lat1)) * std::cos(rad(lat2)) * std::pow(std::sin(dLo / 2), 2);
  return 2 * R * std::asin(std::sqrt(h));
}

void Recorder::motion(int64_t t, double mag) {
  motionSeen = true;
  if (mag >= JOLT_MS2 && (!hasSpike || t - spikeT > 1500 || mag > spikeMag)) { hasSpike = true; spikeT = t; spikeMag = mag; }
}

bool Recorder::fix(const Fix& f, LivePt* out) {
  if (f.hasAcc && f.acc > 40) return false;
  const LivePt* prev = count ? &last() : nullptr;
  double d = 0, dt = 0;
  if (prev) { dt = (f.t - prev->t) / 1000.0; if (dt <= 0) return false; d = hav(prev->lat, prev->lng, f.lat, f.lng); }
  double v = (f.hasSpeed && f.speed >= 0) ? f.speed : (dt ? d / dt : 0);
  if (v > 75) return false;
  if (prev && (v > 0.8 || d > std::max(f.hasAcc ? f.acc : 0.0, 8.0))) { dist += d; if (v > 1) moving += dt; }
  if (count > 2) max = std::max(max, v);
  LivePt p{f.lat, f.lng, f.t, v};
  ring[head] = p; head = (head + 1) % RING;
  if (!count) firstT = f.t;
  count++;
  // The oldest point no more than 3.2 s before this one.
  const LivePt* ref = nullptr;
  size_t n = std::min(count, RING);
  for (size_t k = 2; k <= n; k++) {
    const LivePt& q = ring[(head + RING - k) % RING];
    if (f.t - q.t > 3200) break;
    ref = &q;
  }
  if (ref) {
    double w = (f.t - ref->t) / 1000.0;
    if (w >= 0.8 && ref->v >= MIN_FROM) {
      double dec = (ref->v - v) / w;
      bool jolt = hasSpike && f.t - spikeT < 2500;
      if (dec >= BRAKE_MS2 || (dec >= ASSIST_MS2 && jolt)) {
        double g = std::max(dec, jolt ? spikeMag : 0.0) / 9.81;
        Brake* lastB = brakes.empty() ? nullptr : &brakes.back();
        if (lastB && f.t - lastB->t < 6000) {
          lastB->to = std::min(lastB->to, v * 3.6); lastB->g = std::max(lastB->g, g); lastB->t = f.t;
          lastB->lat = f.lat; lastB->lng = f.lng; lastB->jolt = lastB->jolt || jolt;
        } else {
          brakes.push_back({f.lat, f.lng, f.t, ref->v * 3.6, v * 3.6, g, jolt});
        }
      }
    }
  }
  if (out) *out = p;
  return true;
}

const char* timeName(int h) {
  return h < 4 ? "Night ride" : h < 11 ? "Morning ride" : h < 14 ? "Lunch ride" : h < 18 ? "Afternoon ride" : h < 21 ? "Evening ride" : "Night ride";
}

int64_t daysFromCivil(int y, unsigned m, unsigned d) {
  y -= m <= 2;
  const int64_t era = (y >= 0 ? y : y - 399) / 400;
  const unsigned yoe = static_cast<unsigned>(y - era * 400);
  const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return era * 146097 + static_cast<int64_t>(doe) - 719468;
}

int64_t epochMs(int y, int mo, int d, int h, int mi, int s, int ms) {
  return ((daysFromCivil(y, mo, d) * 24 + h) * 60 + mi) * 60000LL + s * 1000LL + ms;
}

}  // namespace ridecore
