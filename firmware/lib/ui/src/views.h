// Plain data the screens draw from. No Arduino here, so the screens also build on a PC (tools/mockup).
#pragma once
#include <cmath>
#include <cstdint>

struct RideView {            // a copy of the live ride for the screen, taken under the ride lock
  bool active = false, waitingGps = false, paused = false;
  float kmh = 0;             // live speed (5 Hz)
  double dist = 0;           // m
  double moving = 0;         // s
  double elapsed = 0;        // s
  float max = 0, avg = 0;    // km/h
  int brakes = 0;
  uint32_t brakeSeq = 0;     // bumps on every new or growing hard brake
  float lastFrom = 0, lastTo = 0, lastG = 0;
  float altM = NAN, climbM = 0;
  bool crashSuspect = false; // a jolt over 4 g, then no riding on for 30 s
  char id[16] = "";
};

struct StatusBar {
  bool rec = false, paused = false;
  bool gpsFix = false;
  int sats = 0;
  int battPct = 100;
  bool charging = false, battLow = false;
  char clock[8] = "--:--";
};

struct HomeView {
  StatusBar bar;
  bool paired = false, sdOk = true, hasWifi = false;
  char rider[40] = "";
  int pending = 0;
  char note[96] = "";        // last sync result, in lime
};

struct MenuItem { const char* label; const char* value; };
