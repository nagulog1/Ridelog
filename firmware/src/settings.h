// Settings kept in flash (NVS) across reboots and battery swaps.
#pragma once
#include <Arduino.h>

struct Settings {
  bool miles = false;        // km/h or mph on the screen
  int speedAlert = 0;        // in the rider's units; 0 = off
  int tzMin = 330;           // local time offset from UTC, for ride names and the clock (India: +5:30)
  int brightness = 0;        // 0 full, 1 medium, 2 low
  String token;              // device token from pairing; empty = not paired
  String riderName;          // shown on the home screen once paired
  String host = "ridelog-lime.vercel.app";
};

namespace settings {
extern Settings s;
void load();
void save();
void savePairing(const String& token, const String& rider, bool miles);
void clearPairing();
}  // namespace settings
