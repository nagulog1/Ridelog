// Draws every device screen with sample data through a recording Gfx, so render.py can turn the real screen code
// into PNG mockups without the hardware. Build and run: ./make-mockups.sh
#include <cstdio>
#include <cstring>
#include "ui.h"

using namespace ui;

struct Rec : Gfx {
  FILE* f;
  explicit Rec(FILE* f) : f(f) {}
  void fill(uint32_t c) override { fprintf(f, "fill %06x\n", c); }
  void rect(int x, int y, int w, int h, uint32_t c) override { fprintf(f, "rect %d %d %d %d %06x\n", x, y, w, h, c); }
  void round(int x, int y, int w, int h, int r, uint32_t c, bool fl) override { fprintf(f, "round %d %d %d %d %d %06x %d\n", x, y, w, h, r, c, fl); }
  void line(int x0, int y0, int x1, int y1, uint32_t c) override { fprintf(f, "line %d %d %d %d %06x\n", x0, y0, x1, y1, c); }
  void circle(int x, int y, int r, uint32_t c, bool fl) override { fprintf(f, "circle %d %d %d %06x %d\n", x, y, r, c, fl); }
  void ring(int x, int y, int r0, int r1, uint32_t c) override { fprintf(f, "ring %d %d %d %d %06x\n", x, y, r0, r1, c); }
  void triangle(int x0, int y0, int x1, int y1, int x2, int y2, uint32_t c) override { fprintf(f, "tri %d %d %d %d %d %d %06x\n", x0, y0, x1, y1, x2, y2, c); }
  void text(const char* s, int x, int y, Font fo, Align a, uint32_t c) override { fprintf(f, "text %d %d %d %d %06x %s\n", x, y, (int)fo, (int)a, c, s); }
};

static FILE* screen(const char* name) { printf("screen %s\n", name); return stdout; }

int main() {
  StatusBar bar; bar.gpsFix = true; bar.sats = 11; bar.battPct = 78; strcpy(bar.clock, "07:42");
  { HomeView v; v.bar = bar; v.paired = true; strcpy(v.rider, "nagul"); v.pending = 2; Rec g(screen("1-home")); home(g, v, true); }
  RideView r; r.active = true; r.kmh = 43.6f; r.dist = 12430; r.moving = 1567; r.elapsed = 1720; r.avg = 28.6f; r.max = 61.2f;
  r.brakes = 2; r.altM = 912; r.lastFrom = 46; r.lastTo = 9; r.lastG = 0.62f;
  StatusBar rb = bar; rb.rec = true;
  { Rec g(screen("2-riding")); riding(g, rb, r, 0, false); }
  { Rec g(screen("3-riding-more")); riding(g, rb, r, 1, false); }
  { Rec g(screen("4-hard-brake")); brake(g, r, false); }
  { RideView s = r; s.dist = 23142; s.moving = 2550; s.avg = 32.7f; s.max = 51.7f; Rec g(screen("5-ride-saved")); summary(g, s, false); }
  { MenuItem items[] = {{"Sync now", "2 rides"}, {"Pair with RideLog", "Paired"}, {"Wi-Fi setup", "Home"}, {"Units", "km"},
                        {"Speed alert", "Off"}, {"Time zone", "+5:30"}, {"About", nullptr}, {"Back", nullptr}};
    Rec g(screen("6-menu")); menu(g, "Menu", items, 8, 1); }
  { Rec g(screen("7-pair")); pair(g, "042900", 3); }
  { Rec g(screen("8-sync")); progress(g, "Syncing", "Uploading ride 2 of 3", 1, 3, "Home Wi-Fi", true, {nullptr, nullptr, nullptr}); }
  { Rec g(screen("9-crash")); crash(g, 14); }
  { RideView w = r; w.waitingGps = true; w.dist = 0; w.moving = 0; w.avg = 0; StatusBar wb = rb; wb.gpsFix = false; wb.sats = 0;
    Rec g(screen("10-waiting-gps")); riding(g, wb, w, 0, false); }
  return 0;
}
