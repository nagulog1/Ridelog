// Everything that needs Wi-Fi: first-time Wi-Fi setup (captive portal), pairing with a RideLog account, and
// uploading finished rides. Each job runs in its own task while the screen shows its progress. Never during a ride.
#pragma once
#include <Arduino.h>

enum class NetJob { None, Portal, Pair, Sync };
struct NetStatus {
  NetJob job = NetJob::None;
  bool busy = false, ok = false;
  int done = 0, total = 0;     // rides uploaded / to upload
  uint32_t portalEndsAt = 0;   // millis
  char msg[96] = "";
};

namespace net {
void runPortal();                 // join "RideLog-Setup" from a phone to pick the home Wi-Fi
void runPair(const char* code);   // 6 digits from Profile → Devices
void runSync(bool quiet);         // quiet: an automatic try, which says nothing if home Wi-Fi isn't in range
void cancel();                    // a ride started: stop after the current upload
NetStatus status();
bool hasWifi();                   // home Wi-Fi has been set up
}  // namespace net
