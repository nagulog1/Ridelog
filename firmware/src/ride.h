// The ride being recorded: GPS fixes and jolts in (from the gps and motion tasks), totals and alerts out.
// The maths is ridecore::Recorder, the app's own rule ported to C++ (lib/ridecore).
#pragma once
#include <Arduino.h>
#include "gps.h"
#include "views.h"

namespace ride {
void begin();
bool start();                // false if the card isn't there
RideView stop();             // finishes and closes the file; returns the final totals
bool active();
void onFix(const GpsFix& f);                     // from the gps task (5 Hz)
void onMotion(int64_t t, float linMs2, float g); // from the motion task (100 Hz)
void onAltitude(float baroAltM);                 // from the motion task (1 Hz)
void clearCrash();
RideView view();
}  // namespace ride
