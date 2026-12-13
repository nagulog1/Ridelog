// The .rlg ride file on the microSD card, and the JSON the RideLog API takes (PUT /api/rides/:id).
//
//   H,1,<id>,<startEpochMs>,<firmwareVersion>          start = when Start was pressed
//   P,<lat>,<lng>,<secondsFromStart>,<kmh>,<altM>      one per kept GPS point (1 per second); seconds to 0.001
//   B,<lat>,<lng>,<s>,<fromKmh>,<toKmh>,<g>,<jolt 0|1>  hard brakes, written when the ride ends
//   E,<endEpochMs>,<distM>,<movingS>,<elapsedS>,<maxKmh>,<avgKmh>
//
// Text, one line per record, so a power cut loses at most the last unflushed seconds. A file with no E line was
// cut off: parse() then rebuilds the totals and brakes by replaying its points through the Recorder (GPS only).
#pragma once
#include <cstdint>
#include <string>
#include <vector>
#include "recorder.h"

namespace ridecore {

struct FilePt { double lat, lng, s, kmh, alt; };
struct RideFile {
  std::string id, firmware;
  int64_t start = 0;  // epoch ms when Start was pressed
  std::vector<FilePt> pts;
  std::vector<Brake> brakes;  // t = epoch ms
  bool ended = false;
  int64_t end = 0;
  double dist = 0, moving = 0, elapsed = 0, max = 0, avg = 0;  // m, s, s, km/h, km/h
};

std::string headerLine(const std::string& id, int64_t start, const char* fw);
std::string pointLine(const LivePt& p, int64_t start, double altM);
std::string brakeLine(const Brake& b, int64_t start);
std::string endLine(const Recorder& r, int64_t end);

// Reads a whole file's text. Returns false if it isn't a ride file (no H line). Unknown or broken lines are skipped.
bool parse(const std::string& text, RideFile& out);
// Feeds one line at a time (for reading big files from the SD card without holding the text twice).
bool parseLine(const char* line, RideFile& out);
// Call after the last parseLine(): closes a ride that was cut off. False if there's nothing to upload (<2 points).
bool finishParse(RideFile& out);

// The body for PUT /api/rides/:id, in the shape the app sends (see rideIn in backend/app.ts).
// tzOffsetMin picks the "Morning ride" style name from the rider's local time.
std::string toJson(const RideFile& r, int tzOffsetMin);

// 12 URL-safe characters from 9 random bytes (fits the server's ^[A-Za-z0-9_-]{4,64}$ check).
std::string newRideId(const uint8_t random9[9]);

}  // namespace ridecore
