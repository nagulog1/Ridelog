// Native tests (pio test -e native): the C++ ride maths against rides recorded by the app's own code.
// Fixtures come from firmware/tools/fixtures.ts, which runs frontend/src/lib/ride.ts.
#include <unity.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include "recorder.h"
#include "rlg.h"

using namespace ridecore;

#ifndef FIXTURE_DIR
#define FIXTURE_DIR "test/fixtures"
#endif

struct Expected { int64_t end; double dist, moving, elapsed, max, avg; long pts, brakes; std::string ptsJson, brakesJson, gpsBrakesJson; };

static std::vector<std::string> lines(const char* name) {
  std::string path = std::string(FIXTURE_DIR) + "/" + name;
  std::ifstream in(path);
  if (!in) TEST_FAIL_MESSAGE(("missing fixture " + path).c_str());
  std::vector<std::string> out; std::string l;
  while (std::getline(in, l)) out.push_back(l);
  return out;
}
static Fix parseFix(const std::string& l) {
  Fix f{}; char sp[32] = "", ac[32] = "";
  long long t;
  sscanf(l.c_str(), "F,%lld,%lf,%lf,%31[^,],%31s", &t, &f.lat, &f.lng, sp, ac);
  f.t = t; f.hasSpeed = sp[0] != 0; f.speed = atof(sp); f.hasAcc = ac[0] != 0; f.acc = atof(ac);
  return f;
}
static Expected expected(const std::vector<std::string>& ls) {
  Expected e{};
  for (auto& l : ls) {
    long long end;
    if (l.rfind("X,", 0) == 0) { sscanf(l.c_str(), "X,%lld,%lf,%lf,%lf,%lf,%lf,%ld,%ld", &end, &e.dist, &e.moving, &e.elapsed, &e.max, &e.avg, &e.pts, &e.brakes); e.end = end; }
    if (l.rfind("XP,", 0) == 0) e.ptsJson = l.substr(3);
    if (l.rfind("XB,", 0) == 0) e.brakesJson = l.substr(3);
    if (l.rfind("XG,", 0) == 0) e.gpsBrakesJson = l.substr(3);
  }
  return e;
}
static const int64_t T0 = 1765600000000LL;
static std::string between(const std::string& s, const char* from, const char* to) {
  size_t a = s.find(from); size_t b = s.find(to, a);
  return a == std::string::npos || b == std::string::npos ? "" : s.substr(a + strlen(from), b - a - strlen(from));
}
static void close(double want, double got, const char* what) {
  char m[120]; snprintf(m, sizeof m, "%s: want %.9f got %.9f", what, want, got);
  TEST_ASSERT_TRUE_MESSAGE(std::fabs(want - got) <= 1e-6 * std::max(1.0, std::fabs(want)), m);
}

// Replays a fixture through the C++ Recorder, writes a .rlg file, reads it back and turns it into upload JSON.
static void checkRide(const char* name) {
  auto ls = lines(name);
  Expected e = expected(ls);
  Recorder rec(T0);
  std::string file = headerLine("TestRide0001", T0, "test");
  for (auto& l : ls) {
    if (l[0] == 'M') { long long t; double mag; sscanf(l.c_str(), "M,%lld,%lf", &t, &mag); rec.motion(t, mag); }
    if (l[0] == 'F') { LivePt p; if (rec.fix(parseFix(l), &p)) file += pointLine(p, T0, 520.0); }
  }
  for (auto& b : rec.brakes) file += brakeLine(b, T0);
  file += endLine(rec, e.end);

  close(e.dist, rec.dist, "distance");
  close(e.moving, rec.moving, "moving time");
  close(e.max, rec.max * 3.6, "top speed");
  close(e.avg, rec.avg(), "average");
  TEST_ASSERT_EQUAL_INT(e.pts, (int)rec.count);
  TEST_ASSERT_EQUAL_INT(e.brakes, (int)rec.brakes.size());

  RideFile rf;
  TEST_ASSERT_TRUE(parse(file, rf));
  TEST_ASSERT_TRUE(finishParse(rf));
  TEST_ASSERT_EQUAL_STRING("TestRide0001", rf.id.c_str());
  TEST_ASSERT_EQUAL_INT(e.pts, (int)rf.pts.size());
  std::string json = toJson(rf, 330);
  // Points and brakes in the upload are character-for-character what the app would send for the same ride.
  TEST_ASSERT_EQUAL_STRING(e.ptsJson.c_str(), ("[" + between(json, "\"pts\":[", "],\"brakes\"") + "]").c_str());
  TEST_ASSERT_EQUAL_STRING(e.brakesJson.c_str(), between(json + "EOF", "\"brakes\":", "}EOF").c_str());
}

void test_ride_11() { checkRide("ride-11.txt"); }
void test_ride_4242() { checkRide("ride-4242.txt"); }
void test_ride_90210() { checkRide("ride-90210.txt"); }

// Without the accelerometer the C++ rule finds the same GPS-only brakes as the app.
void test_gps_only_brakes() {
  for (const char* name : {"ride-11.txt", "ride-4242.txt", "ride-90210.txt"}) {
    auto ls = lines(name);
    Expected e = expected(ls);
    Recorder rec(T0);
    std::string file = headerLine("GpsOnly00001", T0, "test");
    for (auto& l : ls) if (l[0] == 'F') { LivePt p; if (rec.fix(parseFix(l), &p)) file += pointLine(p, T0, 0); }
    for (auto& b : rec.brakes) file += brakeLine(b, T0);
    file += endLine(rec, e.end);
    RideFile rf; parse(file, rf); finishParse(rf);
    TEST_ASSERT_EQUAL_STRING_MESSAGE(e.gpsBrakesJson.c_str(), between(toJson(rf, 0) + "EOF", "\"brakes\":", "}EOF").c_str(), name);
  }
}

// A ride cut off by a power loss (no B or E lines) is closed from its points when it's next read.
void test_cut_off_ride_is_rebuilt() {
  auto ls = lines("ride-90210.txt");
  Expected e = expected(ls);
  Recorder rec(T0);
  std::string file = headerLine("CutOff000001", T0, "test");
  for (auto& l : ls) if (l[0] == 'F') { LivePt p; if (rec.fix(parseFix(l), &p)) file += pointLine(p, T0, 0); }
  file += "P,48.1,11.5,99";  // a half-written last line
  RideFile rf;
  TEST_ASSERT_TRUE(parse(file, rf));
  TEST_ASSERT_FALSE(rf.ended);
  TEST_ASSERT_TRUE(finishParse(rf));
  TEST_ASSERT_EQUAL_INT(e.pts, (int)rf.pts.size());
  // Points were saved to 6 decimals (about 0.1 m), so the rebuilt distance is within a metre, not exact.
  TEST_ASSERT_DOUBLE_WITHIN(1.0, e.dist, rf.dist);
  TEST_ASSERT_EQUAL_STRING(e.gpsBrakesJson.c_str(), between(toJson(rf, 0) + "EOF", "\"brakes\":", "}EOF").c_str());
}

void test_upload_header_fields() {
  RideFile rf;
  parse("H,1,Abc123_-xyzQ,1765600000000,0.2.0\n"
        "P,48.100000,11.500000,2.400,0.0,520.0\nP,48.100100,11.500100,3.400,14.4,520.5\nP,48.100300,11.500300,4.400,21.6,521.0\n"
        "E,1765600010000,42.0,2.0,10.0,21.6,18.00\n", rf);
  TEST_ASSERT_TRUE(finishParse(rf));
  std::string j = toJson(rf, 330);  // India: 04:26 UTC + 5:30 = 09:56, a morning ride
  TEST_ASSERT_EQUAL_STRING(
      "{\"id\":\"Abc123_-xyzQ\",\"name\":\"Morning ride\",\"start\":1765600002400,\"end\":1765600010000,\"dist\":42,"
      "\"moving\":2,\"elapsed\":10,\"max\":21.6,\"avg\":18,\"pts\":[[48.1,11.5,0,0],[48.1001,11.5001,1,14.4],"
      "[48.1003,11.5003,2,21.6]],\"brakes\":[]}", j.c_str());
  TEST_ASSERT_EQUAL_STRING("Night ride", ridecore::timeName(2));
  TEST_ASSERT_EQUAL_STRING("Evening ride", ridecore::timeName(20));
}

void test_not_a_ride_file() {
  RideFile rf;
  TEST_ASSERT_FALSE(parse("hello\nP,1,2,3,4,5\n", rf));
  TEST_ASSERT_FALSE(parse("H,9,newer-format,1,x\n", rf));
  parse("H,1,OnlyOnePoint,1765600000000,x\nP,48.1,11.5,0.000,0.0,0.0\n", rf);
  TEST_ASSERT_FALSE(finishParse(rf));  // nothing worth uploading
}

void test_ride_ids() {
  uint8_t a[9] = {0, 0, 0, 255, 255, 255, 1, 2, 3}, b[9] = {9, 8, 7, 6, 5, 4, 3, 2, 1};
  TEST_ASSERT_EQUAL_STRING("AAAA____AQID", newRideId(a).c_str());
  std::string id = newRideId(b);
  TEST_ASSERT_EQUAL_INT(12, (int)id.size());
  for (char c : id) TEST_ASSERT_TRUE(isalnum((unsigned char)c) || c == '-' || c == '_');
}

void test_gps_time() {
  TEST_ASSERT_EQUAL_INT64(0, epochMs(1970, 1, 1, 0, 0, 0, 0));
  TEST_ASSERT_EQUAL_INT64(1765600000000LL, epochMs(2025, 12, 13, 4, 26, 40, 0));
  TEST_ASSERT_EQUAL_INT64(951782400000LL, epochMs(2000, 2, 29, 0, 0, 0, 0));  // leap day
}

void test_distance() {
  // 1 degree of latitude is about 111.2 km
  TEST_ASSERT_DOUBLE_WITHIN(1.0, 111195.0, hav(0, 0, 1, 0));
}

void setUp() {}
void tearDown() {}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_ride_11);
  RUN_TEST(test_ride_4242);
  RUN_TEST(test_ride_90210);
  RUN_TEST(test_gps_only_brakes);
  RUN_TEST(test_cut_off_ride_is_rebuilt);
  RUN_TEST(test_upload_header_fields);
  RUN_TEST(test_not_a_ride_file);
  RUN_TEST(test_ride_ids);
  RUN_TEST(test_gps_time);
  RUN_TEST(test_distance);
  return UNITY_END();
}
