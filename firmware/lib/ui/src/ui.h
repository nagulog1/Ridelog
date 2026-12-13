// The RideLog Device screens, 320 x 240 landscape, in RideLog's three colours. Drawn through a small Gfx
// interface: LovyanGFX on the device (src/display.cpp), a PC renderer for mockups (tools/mockup).
#pragma once
#include <cstdint>
#include "views.h"

namespace ui {
constexpr int W = 320, H = 240;
constexpr uint32_t INK = 0x0B0B0A, LIGHT = 0xF3F0E8, LIME = 0xD4FF3A, DIM = 0x8F8C86, LINE = 0x2A2A27, CARD = 0x161615;

enum class Font : uint8_t { Label, Body, Bold, Title, Big, Digits };
enum class Align : uint8_t { Left, Center, Right };  // y is always the text's vertical middle

struct Gfx {
  virtual ~Gfx() = default;
  virtual void fill(uint32_t c) = 0;
  virtual void rect(int x, int y, int w, int h, uint32_t c) = 0;
  virtual void round(int x, int y, int w, int h, int r, uint32_t c, bool filled) = 0;
  virtual void line(int x0, int y0, int x1, int y1, uint32_t c) = 0;
  virtual void circle(int x, int y, int r, uint32_t c, bool filled) = 0;
  virtual void ring(int x, int y, int r0, int r1, uint32_t c) = 0;
  virtual void triangle(int x0, int y0, int x1, int y1, int x2, int y2, uint32_t c) = 0;
  virtual void text(const char* s, int x, int y, Font f, Align a, uint32_t c) = 0;
};

// Labels for the three buttons under the screen (left, middle = Start/Stop in lime, right). nullptr = blank.
struct Hints { const char* left; const char* mid; const char* right; };

void home(Gfx& g, const HomeView& v, bool flash);
void riding(Gfx& g, const StatusBar& bar, const RideView& r, int page, bool miles);
void brake(Gfx& g, const RideView& r, bool miles);
void summary(Gfx& g, const RideView& r, bool miles);
void menu(Gfx& g, const char* title, const MenuItem* items, int n, int sel);
void adjust(Gfx& g, const char* title, const char* value, const char* hint);
void pair(Gfx& g, const char digits[7], int pos);
void progress(Gfx& g, const char* title, const char* msg, int done, int total, const char* foot, bool busy, Hints h);
void crash(Gfx& g, int secondsLeft);
void message(Gfx& g, const char* title, const char* body, Hints h);

// Formatting shared with the screens
void fmtDist(char* out, int n, double m, bool miles);      // "12.4"
void fmtDuration(char* out, int n, double s);              // "1:02:09" or "42:07"
int speedNum(float kmh, bool miles);
}  // namespace ui
