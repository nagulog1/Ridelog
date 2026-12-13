#include "display.h"
#define LGFX_USE_V1
#include <LovyanGFX.hpp>
#include "config.h"

class LGFX : public lgfx::LGFX_Device {
  lgfx::Panel_ST7789 panel;
  lgfx::Bus_SPI bus;
  lgfx::Light_PWM light;

 public:
  LGFX() {
    auto b = bus.config();
    b.spi_host = SPI2_HOST;
    b.spi_mode = 0;
    b.freq_write = 40000000;
    b.freq_read = 16000000;
    b.spi_3wire = true;
    b.use_lock = true;
    b.dma_channel = SPI_DMA_CH_AUTO;
    b.pin_sclk = pins::TFT_SCLK;
    b.pin_mosi = pins::TFT_MOSI;
    b.pin_miso = -1;
    b.pin_dc = pins::TFT_DC;
    bus.config(b);
    panel.setBus(&bus);

    auto p = panel.config();
    p.pin_cs = pins::TFT_CS;
    p.pin_rst = pins::TFT_RST;
    p.pin_busy = -1;
    p.panel_width = 240;
    p.panel_height = 320;
    p.offset_rotation = 0;
    p.readable = false;
    p.invert = true;  // most 2" ST7789 IPS modules need inverted colours; set false if blacks show white
    p.rgb_order = false;
    p.bus_shared = false;
    panel.config(p);

    auto l = light.config();
    l.pin_bl = pins::TFT_BL;
    l.invert = false;
    l.freq = 12000;
    l.pwm_channel = 7;
    light.config(l);
    panel.setLight(&light);
    setPanel(&panel);
  }
};

static LGFX tft;
static LGFX_Sprite frame(&tft);

static uint16_t c565(uint32_t c) { return lgfx::color565((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF); }

// ui::Gfx on a LovyanGFX sprite.
struct SpriteGfx : ui::Gfx {
  LGFX_Sprite& s;
  explicit SpriteGfx(LGFX_Sprite& s) : s(s) {}
  void fill(uint32_t c) override { s.fillScreen(c565(c)); }
  void rect(int x, int y, int w, int h, uint32_t c) override { s.fillRect(x, y, w, h, c565(c)); }
  void round(int x, int y, int w, int h, int r, uint32_t c, bool filled) override {
    if (filled) s.fillRoundRect(x, y, w, h, r, c565(c)); else s.drawRoundRect(x, y, w, h, r, c565(c));
  }
  void line(int x0, int y0, int x1, int y1, uint32_t c) override { s.drawLine(x0, y0, x1, y1, c565(c)); }
  void circle(int x, int y, int r, uint32_t c, bool filled) override {
    if (filled) s.fillCircle(x, y, r, c565(c)); else s.drawCircle(x, y, r, c565(c));
  }
  void ring(int x, int y, int r0, int r1, uint32_t c) override { s.fillArc(x, y, r0, r1, 0, 360, c565(c)); }
  void triangle(int x0, int y0, int x1, int y1, int x2, int y2, uint32_t c) override { s.fillTriangle(x0, y0, x1, y1, x2, y2, c565(c)); }
  void text(const char* str, int x, int y, ui::Font f, ui::Align a, uint32_t c) override {
    if (!str || !*str) return;
    switch (f) {
      case ui::Font::Label: s.setFont(&fonts::FreeSansBold9pt7b); break;
      case ui::Font::Body: s.setFont(&fonts::FreeSans12pt7b); break;
      case ui::Font::Bold: s.setFont(&fonts::FreeSansBold12pt7b); break;
      case ui::Font::Title: s.setFont(&fonts::FreeSansBold18pt7b); break;
      case ui::Font::Big: s.setFont(&fonts::FreeSansBold24pt7b); break;
      case ui::Font::Digits: s.setFont(&fonts::Font8); break;
    }
    s.setTextDatum(a == ui::Align::Left ? textdatum_t::middle_left : a == ui::Align::Right ? textdatum_t::middle_right : textdatum_t::middle_center);
    s.setTextColor(c565(c));
    s.drawString(str, x, y);
  }
};
static SpriteGfx* gfx = nullptr;

namespace display {
void begin() {
  tft.init();
  tft.setRotation(1);  // landscape, connector on the left
  tft.fillScreen(c565(ui::INK));
  frame.setPsram(true);
  frame.setColorDepth(16);
  frame.createSprite(ui::W, ui::H);
  gfx = new SpriteGfx(frame);
}
ui::Gfx& canvas() { return *gfx; }
void push() { frame.pushSprite(0, 0); }
void brightness(int level) {
  static const uint8_t L[] = {255, 140, 50, 0};
  tft.setBrightness(L[level < 0 ? 0 : level > 3 ? 3 : level]);
}
void sleep() { tft.setBrightness(0); tft.sleep(); }
}  // namespace display
