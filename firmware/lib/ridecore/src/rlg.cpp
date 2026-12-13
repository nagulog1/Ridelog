#include "rlg.h"
#include <cinttypes>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>

namespace ridecore {

static std::string fmt(const char* f, ...) __attribute__((format(printf, 1, 2)));
static std::string fmt(const char* f, ...) {
  char buf[160];
  va_list ap; va_start(ap, f);
  int n = vsnprintf(buf, sizeof buf, f, ap);
  va_end(ap);
  return std::string(buf, n < 0 ? 0 : (n >= (int)sizeof buf ? sizeof buf - 1 : n));
}
// Like JavaScript's Math.round for the positive numbers used here.
static inline double round1(double x) { return std::floor(x * 10 + 0.5) / 10; }

std::string headerLine(const std::string& id, int64_t start, const char* fw) {
  return fmt("H,1,%s,%" PRId64 ",%s\n", id.c_str(), start, fw);
}
std::string pointLine(const LivePt& p, int64_t start, double altM) {
  // Seconds to the millisecond, so the app's rounding (to 0.1 s from the first point) can be redone exactly.
  return fmt("P,%.6f,%.6f,%.3f,%.1f,%.1f\n", p.lat, p.lng, (p.t - start) / 1000.0, std::floor(p.v * 36 + 0.5) / 10, altM);
}
std::string brakeLine(const Brake& b, int64_t start) {
  return fmt("B,%.6f,%.6f,%.3f,%.0f,%.0f,%.2f,%d\n", b.lat, b.lng, (b.t - start) / 1000.0, std::floor(b.from + 0.5),
             std::floor(b.to + 0.5), std::floor(b.g * 100 + 0.5) / 100, b.jolt ? 1 : 0);
}
std::string endLine(const Recorder& r, int64_t end) {
  return fmt("E,%" PRId64 ",%.1f,%.1f,%.1f,%.1f,%.2f\n", end, r.dist, r.moving, (end - r.t0) / 1000.0, r.max * 3.6, r.avg());
}

// Splits a line on commas into at most `max` fields; returns how many.
static int split(const char* line, char* buf, size_t cap, const char** f, int max) {
  size_t n = strnlen(line, cap - 1);
  memcpy(buf, line, n); buf[n] = 0;
  while (n && (buf[n - 1] == '\n' || buf[n - 1] == '\r')) buf[--n] = 0;
  int k = 0; char* p = buf;
  while (k < max) { f[k++] = p; char* c = strchr(p, ','); if (!c) break; *c = 0; p = c + 1; }
  return k;
}
static bool num(const char* s, double& out) { char* e; out = strtod(s, &e); return e != s && *e == 0 && std::isfinite(out); }
static bool i64(const char* s, int64_t& out) { char* e; out = strtoll(s, &e, 10); return e != s && *e == 0; }

bool parseLine(const char* line, RideFile& r) {
  char buf[200]; const char* f[10]; double a[7]; int64_t t;
  int n = split(line, buf, sizeof buf, f, 10);
  switch (f[0][0]) {
    case 'H':
      if (n < 5 || strcmp(f[1], "1") != 0 || !i64(f[3], t)) return false;
      r.id = f[2]; r.start = t; r.firmware = f[4]; return true;
    case 'P':
      if (n != 6) return false;
      for (int i = 0; i < 5; i++) if (!num(f[i + 1], a[i])) return false;
      r.pts.push_back({a[0], a[1], a[2], a[3], a[4]}); return true;
    case 'B':
      if (n != 8) return false;
      for (int i = 0; i < 6; i++) if (!num(f[i + 1], a[i])) return false;
      r.brakes.push_back({a[0], a[1], r.start + (int64_t)std::llround(a[2] * 1000), a[3], a[4], a[5], f[7][0] == '1'}); return true;
    case 'E':
      if (n != 7 || !i64(f[1], t)) return false;
      for (int i = 0; i < 5; i++) if (!num(f[i + 2], a[i])) return false;
      r.ended = true; r.end = t; r.dist = a[0]; r.moving = a[1]; r.elapsed = a[2]; r.max = a[3]; r.avg = a[4]; return true;
  }
  return false;
}

bool finishParse(RideFile& r) {
  if (r.id.empty() || r.pts.size() < 2) return false;
  if (!r.ended) {
    // Cut off by a power loss: replay the points to rebuild the totals. Jolts weren't saved, so brakes are GPS only.
    Recorder rec(r.start);
    for (auto& p : r.pts) rec.fix({p.lat, p.lng, r.start + (int64_t)std::llround(p.s * 1000), p.kmh / 3.6, true, 0, false});
    r.end = r.start + (int64_t)std::llround(r.pts.back().s * 1000);
    r.dist = rec.dist; r.moving = rec.moving; r.elapsed = (r.end - r.start) / 1000.0; r.max = rec.max * 3.6; r.avg = rec.avg();
    r.brakes = rec.brakes;
    r.ended = true;
  }
  return true;
}

bool parse(const std::string& text, RideFile& out) {
  out = RideFile();
  size_t i = 0;
  while (i < text.size()) {
    size_t j = text.find('\n', i);
    if (j == std::string::npos) j = text.size();
    std::string line = text.substr(i, j - i);
    if (!line.empty()) parseLine(line.c_str(), out);
    i = j + 1;
  }
  return !out.id.empty();
}

// Shortest decimal for a JSON number: 6 decimals at most, no trailing zeros.
static void jnum(std::string& o, double x, int dp) {
  char b[40]; snprintf(b, sizeof b, "%.*f", dp, x);
  if (dp > 0) { char* e = b + strlen(b) - 1; while (*e == '0') *e-- = 0; if (*e == '.') *e = 0; }
  if (strcmp(b, "-0") == 0) strcpy(b, "0");
  o += b;
}

std::string toJson(const RideFile& r, int tzOffsetMin) {
  // The app counts point and brake seconds from the first point, not from Start.
  const double s0 = r.pts.empty() ? 0 : r.pts[0].s;
  const int64_t first = r.start + (int64_t)std::llround(s0 * 1000);
  int64_t local = first / 1000 + (int64_t)tzOffsetMin * 60;
  int hour = (int)(((local % 86400) + 86400) % 86400 / 3600);
  std::string o;
  o.reserve(80 + r.pts.size() * 40 + r.brakes.size() * 100);
  o += "{\"id\":\""; o += r.id; o += "\",\"name\":\""; o += timeName(hour); o += "\",\"start\":";
  o += std::to_string(first); o += ",\"end\":"; o += std::to_string(r.end);
  o += ",\"dist\":"; jnum(o, r.dist, 1);
  o += ",\"moving\":"; jnum(o, r.moving, 1);
  o += ",\"elapsed\":"; jnum(o, r.elapsed, 1);
  o += ",\"max\":"; jnum(o, r.max, 1);
  o += ",\"avg\":"; jnum(o, r.avg, 2);
  o += ",\"pts\":[";
  for (size_t i = 0; i < r.pts.size(); i++) {
    const FilePt& p = r.pts[i];
    if (i) o += ',';
    o += '['; jnum(o, p.lat, 6); o += ','; jnum(o, p.lng, 6); o += ','; jnum(o, round1(p.s - s0), 1); o += ','; jnum(o, p.kmh, 1); o += ']';
  }
  o += "],\"brakes\":[";
  for (size_t i = 0; i < r.brakes.size(); i++) {
    const Brake& b = r.brakes[i];
    if (i) o += ',';
    o += "{\"lat\":"; jnum(o, b.lat, 6); o += ",\"lng\":"; jnum(o, b.lng, 6);
    o += ",\"s\":"; o += std::to_string((long long)std::floor((b.t - first) / 1000.0 + 0.5));
    o += ",\"from\":"; jnum(o, std::floor(b.from + 0.5), 0); o += ",\"to\":"; jnum(o, std::floor(b.to + 0.5), 0);
    o += ",\"g\":"; jnum(o, std::floor(b.g * 100 + 0.5) / 100, 2);
    o += ",\"jolt\":"; o += b.jolt ? "true" : "false"; o += '}';
  }
  o += "]}";
  return o;
}

std::string newRideId(const uint8_t b[9]) {
  static const char A[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  std::string s;
  for (int i = 0; i < 9; i += 3) {
    uint32_t v = (uint32_t)b[i] << 16 | (uint32_t)b[i + 1] << 8 | b[i + 2];
    for (int k = 18; k >= 0; k -= 6) s += A[(v >> k) & 63];
  }
  return s;
}

}  // namespace ridecore
