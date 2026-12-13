#include "ui.h"
#include <cstdio>
#include <cstring>

namespace ui {

static constexpr double MI = 1.609344;

void fmtDist(char* out, int n, double m, bool miles) {
  double v = m / 1000 / (miles ? MI : 1);
  snprintf(out, n, v < 100 ? "%.1f" : "%.0f", v);
}
void fmtDuration(char* out, int n, double s) {
  long t = s < 0 ? 0 : (long)s;
  if (t >= 3600) snprintf(out, n, "%ld:%02ld:%02ld", t / 3600, t / 60 % 60, t % 60);
  else snprintf(out, n, "%ld:%02ld", t / 60, t % 60);
}
int speedNum(float kmh, bool miles) { return (int)(miles ? kmh / MI + 0.5f : kmh + 0.5f); }
static const char* speedUnit(bool miles) { return miles ? "MPH" : "KM/H"; }
static const char* distUnit(bool miles) { return miles ? "MI" : "KM"; }

/* ---------- pieces ---------- */

// The compass "Route R" mark: a white ring with the lime navigation arrow inside.
static void logo(Gfx& g, int cx, int cy, int r) {
  g.ring(cx, cy, r - r / 6, r, LIGHT);
  int a = r * 72 / 100;
  g.triangle(cx + a * 7 / 10, cy - a * 7 / 10, cx - a * 6 / 10, cy + a / 10, cx + a / 10, cy + a * 6 / 10, LIME);
  g.triangle(cx - a / 8, cy + a / 8, cx + a / 10, cy + a * 6 / 10, cx - a * 6 / 10, cy + a / 10, INK);
}

static void battery(Gfx& g, int x, int y, int pct, bool charging, bool low, bool flash) {
  g.round(x, y, 26, 13, 3, low ? LIME : LIGHT, false);
  g.rect(x + 26, y + 4, 2, 5, low ? LIME : LIGHT);
  int w = pct * 22 / 100; if (w < 1 && pct > 0) w = 1;
  if (!low || flash) g.rect(x + 2, y + 2, w, 9, charging || low ? LIME : LIGHT);
}

static void gpsBars(Gfx& g, int x, int y, bool fix, int sats) {
  int n = !fix ? 0 : sats >= 10 ? 4 : sats >= 7 ? 3 : sats >= 5 ? 2 : 1;
  for (int i = 0; i < 4; i++) {
    int h = 4 + i * 3;
    g.rect(x + i * 5, y + 13 - h, 3, h, i < n ? LIGHT : LINE);
  }
}

static void statusBar(Gfx& g, const StatusBar& b, bool flash) {
  if (b.rec) {
    if (!b.paused || flash) g.circle(14, 13, 5, LIME, true);
    g.text(b.paused ? "PAUSED" : "REC", 26, 13, Font::Label, Align::Left, b.paused ? LIME : LIGHT);
  } else {
    g.text("RIDELOG", 10, 13, Font::Label, Align::Left, DIM);
  }
  g.text(b.clock, W / 2, 13, Font::Label, Align::Center, LIGHT);
  g.text("GPS", 238, 13, Font::Label, Align::Right, b.gpsFix ? LIGHT : DIM);
  gpsBars(g, 243, 6, b.gpsFix, b.sats);
  battery(g, 284, 7, b.battPct, b.charging, b.battLow, flash);
}

static void hints(Gfx& g, Hints h) {
  g.line(0, 213, W, 213, LINE);
  if (h.left) g.text(h.left, 53, 227, Font::Label, Align::Center, DIM);
  if (h.mid) {
    g.round(W / 2 - 50, 216, 100, 22, 11, LIME, true);
    g.text(h.mid, W / 2, 227, Font::Label, Align::Center, INK);
  }
  if (h.right) g.text(h.right, W - 53, 227, Font::Label, Align::Center, DIM);
}

static void stat(Gfx& g, int cx, int y, const char* label, const char* value, uint32_t valueColor = LIGHT) {
  g.text(label, cx, y, Font::Label, Align::Center, DIM);
  g.text(value, cx, y + 27, Font::Title, Align::Center, valueColor);
}

/* ---------- screens ---------- */

void home(Gfx& g, const HomeView& v, bool flash) {
  g.fill(INK);
  statusBar(g, v.bar, flash);
  logo(g, 62, 86, 34);
  g.text("RideLog", 112, 72, Font::Title, Align::Left, LIGHT);
  g.text(v.paired ? v.rider : "Not paired yet", 113, 102, Font::Body, Align::Left, DIM);

  char line[100];
  g.round(10, 136, W - 20, 68, 10, CARD, true);
  g.text("GPS", 24, 154, Font::Label, Align::Left, DIM);
  if (v.bar.gpsFix) snprintf(line, sizeof line, "Ready, %d satellites", v.bar.sats);
  g.text(v.bar.gpsFix ? line : "Looking for satellites...", 96, 154, Font::Body, Align::Left, v.bar.gpsFix ? LIGHT : DIM);
  g.text("SYNC", 24, 184, Font::Label, Align::Left, DIM);
  if (!v.sdOk) strcpy(line, "No microSD card");
  else if (v.note[0]) snprintf(line, sizeof line, "%s", v.note);
  else if (!v.paired) strcpy(line, "Pair in the menu");
  else if (!v.pending) strcpy(line, "All rides synced");
  else snprintf(line, sizeof line, v.pending == 1 ? "1 ride to sync" : "%d rides to sync", v.pending);
  g.text(line, 96, 184, Font::Body, Align::Left, !v.sdOk || v.note[0] ? LIME : LIGHT);

  hints(g, {"MENU", "START", "LIGHT"});
}

void riding(Gfx& g, const StatusBar& bar, const RideView& r, int page, bool miles) {
  g.fill(INK);
  statusBar(g, bar, true);
  char buf[24];
  if (r.waitingGps) {
    g.text("--", W / 2, 82, Font::Digits, Align::Center, DIM);
    g.text("WAITING FOR GPS", W / 2, 134, Font::Label, Align::Center, LIME);
  } else {
    snprintf(buf, sizeof buf, "%d", speedNum(r.kmh, miles));
    g.text(buf, W / 2, 82, Font::Digits, Align::Center, LIGHT);
    g.text(r.paused ? "PAUSED" : speedUnit(miles), W / 2, 134, Font::Label, Align::Center, r.paused ? LIME : DIM);
  }
  g.line(10, 148, W - 10, 148, LINE);
  g.line(107, 156, 107, 204, LINE);
  g.line(213, 156, 213, 204, LINE);

  char a[16], b[16], c[16];
  if (page == 0) {
    fmtDist(a, sizeof a, r.dist, miles);
    fmtDuration(b, sizeof b, r.moving);
    snprintf(c, sizeof c, "%d", speedNum(r.avg, miles));
    snprintf(buf, sizeof buf, "DIST %s", distUnit(miles));
    stat(g, 53, 164, buf, a);
    stat(g, 160, 164, "MOVING", b);
    stat(g, 267, 164, "AVG", c);
  } else {
    snprintf(a, sizeof a, "%d", speedNum(r.max, miles));
    snprintf(b, sizeof b, "%d", r.brakes);
    if (std::isnan(r.altM)) strcpy(c, "--"); else snprintf(c, sizeof c, "%d m", (int)(r.altM + 0.5f));
    stat(g, 53, 164, "MAX", a);
    stat(g, 160, 164, "BRAKES", b, r.brakes ? LIME : LIGHT);
    stat(g, 267, 164, "ALTITUDE", c);
  }
  hints(g, {page == 0 ? "MORE" : "BACK", "HOLD: STOP", "LIGHT"});
}

void brake(Gfx& g, const RideView& r, bool miles) {
  g.fill(LIME);
  g.text("HARD BRAKE", W / 2, 52, Font::Title, Align::Center, INK);
  char buf[32];
  snprintf(buf, sizeof buf, "%d  >  %d", speedNum(r.lastFrom, miles), speedNum(r.lastTo, miles));
  g.text(buf, W / 2, 112, Font::Big, Align::Center, INK);
  g.text(speedUnit(miles), W / 2, 150, Font::Label, Align::Center, INK);
  snprintf(buf, sizeof buf, "%.2f g   |   brake %d", r.lastG, r.brakes);
  g.text(buf, W / 2, 190, Font::Body, Align::Center, INK);
}

void summary(Gfx& g, const RideView& r, bool miles) {
  g.fill(INK);
  g.text("RIDE SAVED", W / 2, 22, Font::Label, Align::Center, LIME);
  char a[16], b[16], c[16], d[40];
  fmtDist(a, sizeof a, r.dist, miles);
  snprintf(d, sizeof d, "%s %s", a, miles ? "mi" : "km");
  g.text(d, W / 2, 68, Font::Big, Align::Center, LIGHT);
  fmtDuration(a, sizeof a, r.moving);
  snprintf(b, sizeof b, "%d", speedNum(r.avg, miles));
  snprintf(c, sizeof c, "%d", speedNum(r.max, miles));
  g.round(10, 104, W - 20, 70, 10, CARD, true);
  stat(g, 58, 120, "MOVING", a);
  snprintf(d, sizeof d, "AVG %s", speedUnit(miles));
  stat(g, 160, 120, d, b);
  snprintf(d, sizeof d, "MAX %s", speedUnit(miles));
  stat(g, 262, 120, d, c);
  snprintf(d, sizeof d, r.brakes == 1 ? "1 hard brake" : "%d hard brakes", r.brakes);
  g.text(r.brakes ? d : "No hard brakes", W / 2, 192, Font::Body, Align::Center, r.brakes ? LIME : DIM);
  hints(g, {nullptr, "OK", nullptr});
}

void menu(Gfx& g, const char* title, const MenuItem* items, int n, int sel) {
  g.fill(INK);
  g.text(title, 12, 18, Font::Bold, Align::Left, LIGHT);
  const int rows = 6, rowH = 29, top = 36;
  int first = sel - rows + 1 > 0 ? sel - rows + 1 : 0;
  for (int i = first; i < n && i < first + rows; i++) {
    int y = top + (i - first) * rowH;
    bool on = i == sel;
    if (on) g.round(6, y, W - 12, rowH - 3, 8, LIME, true);
    g.text(items[i].label, 18, y + (rowH - 3) / 2, Font::Body, Align::Left, on ? INK : LIGHT);
    if (items[i].value) g.text(items[i].value, W - 18, y + (rowH - 3) / 2, Font::Body, Align::Right, on ? INK : DIM);
  }
  hints(g, {"UP", "SELECT", "DOWN"});
}

void adjust(Gfx& g, const char* title, const char* value, const char* hint) {
  g.fill(INK);
  g.text(title, W / 2, 30, Font::Bold, Align::Center, LIGHT);
  g.text(value, W / 2, 104, Font::Big, Align::Center, LIME);
  if (hint) g.text(hint, W / 2, 170, Font::Body, Align::Center, DIM);
  hints(g, {"-", "OK", "+"});
}

void pair(Gfx& g, const char digits[7], int pos) {
  g.fill(INK);
  g.text("Pair with RideLog", W / 2, 24, Font::Bold, Align::Center, LIGHT);
  g.text("In the app: Profile > Devices >", W / 2, 54, Font::Body, Align::Center, DIM);
  g.text("Pair a device. Enter its code:", W / 2, 76, Font::Body, Align::Center, DIM);
  const int bw = 38, gap = 8, x0 = (W - (6 * bw + 5 * gap + 10)) / 2;
  for (int i = 0; i < 6; i++) {
    int x = x0 + i * (bw + gap) + (i >= 3 ? 10 : 0);
    bool on = i == pos;
    g.round(x, 104, bw, 52, 8, on ? LIME : CARD, true);
    char d[2] = {digits[i], 0};
    g.text(i <= pos ? d : "", x + bw / 2, 130, Font::Title, Align::Center, on ? INK : LIGHT);
  }
  g.text("Hold the middle button to go back", W / 2, 184, Font::Label, Align::Center, DIM);
  hints(g, {"-", pos == 5 ? "PAIR" : "NEXT", "+"});
}

void progress(Gfx& g, const char* title, const char* msg, int done, int total, const char* foot, bool busy, Hints h) {
  g.fill(INK);
  g.text(title, W / 2, 30, Font::Bold, Align::Center, LIGHT);
  logo(g, W / 2, 86, 26);
  g.text(msg, W / 2, 136, Font::Body, Align::Center, busy ? LIGHT : LIME);
  if (total > 0) {
    g.round(40, 158, W - 80, 8, 4, LINE, true);
    int w = (W - 80) * done / total;
    if (w > 0) g.round(40, 158, w < 8 ? 8 : w, 8, 4, LIME, true);
  }
  if (foot) g.text(foot, W / 2, 188, Font::Label, Align::Center, DIM);
  hints(g, h);
}

void crash(Gfx& g, int secondsLeft) {
  bool alarm = secondsLeft <= 0;
  g.fill(alarm ? LIME : INK);
  g.text("ARE YOU OK?", W / 2, 56, Font::Big, Align::Center, alarm ? INK : LIME);
  g.text("A hard fall was detected.", W / 2, 104, Font::Body, Align::Center, alarm ? INK : LIGHT);
  g.text("Press any button if you're fine.", W / 2, 128, Font::Body, Align::Center, alarm ? INK : LIGHT);
  char buf[40];
  if (alarm) strcpy(buf, "SOUNDING THE ALARM");
  else snprintf(buf, sizeof buf, "Alarm sounds in %d s", secondsLeft);
  g.text(buf, W / 2, 172, Font::Bold, Align::Center, alarm ? INK : LIGHT);
  hints(g, {"I'M OK", "I'M OK", "I'M OK"});
}

void message(Gfx& g, const char* title, const char* body, Hints h) {
  g.fill(INK);
  g.text(title, W / 2, 70, Font::Title, Align::Center, LIGHT);
  // Up to three lines, split on '\n'.
  char buf[160]; snprintf(buf, sizeof buf, "%s", body ? body : "");
  int y = 120; char* s = buf;
  for (int i = 0; i < 3 && s && *s; i++, y += 24) {
    char* nl = strchr(s, '\n'); if (nl) *nl = 0;
    g.text(s, W / 2, y, Font::Body, Align::Center, DIM);
    s = nl ? nl + 1 : nullptr;
  }
  hints(g, h);
}

}  // namespace ui
