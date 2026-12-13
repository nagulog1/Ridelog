// The 2" ST7789 screen through LovyanGFX. Screens are drawn into a full-frame sprite in PSRAM and pushed in one
// go, so nothing flickers. What each screen looks like is in lib/ui (shared with the PC mockup tool).
#pragma once
#include <Arduino.h>
#include "ui.h"

namespace display {
void begin();
ui::Gfx& canvas();   // draw a screen into this ...
void push();         // ... then show it
void brightness(int level);  // 0 full, 1 medium, 2 low, 3 off
void sleep();
}  // namespace display
