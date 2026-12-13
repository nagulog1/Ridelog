#include "storage.h"
#include <FS.h>
#include <SD.h>
#include <SPI.h>
#include <algorithm>
#include "config.h"
#include "rlg.h"

namespace storage {
static SPIClass sdSpi(HSPI);  // SPI3 on the ESP32-S3; the screen has SPI2 to itself
static bool mounted = false;
static File cur;
static QueueHandle_t q;
static SemaphoreHandle_t fileLock;
static volatile uint32_t nDropped = 0;
struct Line { char s[96]; };
enum : char { CMD_LINE = 0, CMD_SYNC = 1 };

static void loggerTask(void*) {
  Line l; uint32_t lastFlush = millis();
  for (;;) {
    if (xQueueReceive(q, &l, pdMS_TO_TICKS(500)) == pdTRUE) {
      xSemaphoreTake(fileLock, portMAX_DELAY);
      if (l.s[0] == CMD_SYNC) { if (cur) cur.flush(); }
      else if (cur) cur.print(l.s);
      xSemaphoreGive(fileLock);
    }
    if (millis() - lastFlush > tune::FLUSH_MS) {
      xSemaphoreTake(fileLock, portMAX_DELAY);
      if (cur) cur.flush();
      xSemaphoreGive(fileLock);
      lastFlush = millis();
    }
  }
}

bool begin() {
  sdSpi.begin(pins::SD_SCK, pins::SD_MISO, pins::SD_MOSI, pins::SD_CS);
  mounted = SD.begin(pins::SD_CS, sdSpi, 20000000, "/sd", 5);
  if (mounted) for (const char* d : {"/rides", "/rides/sent", "/rides/bad"}) if (!SD.exists(d)) SD.mkdir(d);
  if (!q) {
    q = xQueueCreate(128, sizeof(Line));
    fileLock = xSemaphoreCreateMutex();
    xTaskCreatePinnedToCore(loggerTask, "logger", 4096, nullptr, 2, nullptr, 0);
  }
  return mounted;
}

bool ready() { return mounted && SD.cardType() != CARD_NONE; }

void openRide(const char* id, const char* header) {
  xSemaphoreTake(fileLock, portMAX_DELAY);
  if (cur) cur.close();
  cur = SD.open(String("/rides/") + id + ".rlg", FILE_WRITE);
  if (cur) { cur.print(header); cur.flush(); }
  xSemaphoreGive(fileLock);
}

void append(const char* line) {
  Line l; strlcpy(l.s, line, sizeof l.s);
  if (xQueueSend(q, &l, pdMS_TO_TICKS(200)) != pdTRUE) nDropped++;
}

void closeRide(bool keep) {
  Line l; l.s[0] = CMD_SYNC; l.s[1] = 0;
  xQueueSend(q, &l, portMAX_DELAY);
  while (uxQueueMessagesWaiting(q)) vTaskDelay(pdMS_TO_TICKS(10));
  xSemaphoreTake(fileLock, portMAX_DELAY);
  String path = cur ? String("/rides/") + cur.name() : String();
  if (cur) { cur.flush(); cur.close(); }
  if (!keep && path.length()) SD.remove(path);
  xSemaphoreGive(fileLock);
}

static std::vector<String> list(const char* dir) {
  std::vector<String> out;
  File d = SD.open(dir);
  if (!d) return out;
  for (File f = d.openNextFile(); f; f = d.openNextFile()) {
    String n = f.name();
    if (!f.isDirectory() && n.endsWith(".rlg")) out.push_back(String(dir) + "/" + n);
    f.close();
  }
  std::sort(out.begin(), out.end(), [](const String& a, const String& b) { return a < b; });
  return out;
}

bool readRide(const String& path, String& out) {
  File f = SD.open(path, FILE_READ);
  if (!f) return false;
  size_t n = f.size();
  out = String();
  if (!out.reserve(n + 1)) { f.close(); return false; }
  char buf[512];
  while (f.available()) { size_t k = f.read((uint8_t*)buf, sizeof buf - 1); buf[k] = 0; out += buf; }
  f.close();
  return true;
}

void recover() {
  if (!ready()) return;
  for (const String& path : list("/rides")) {
    File f = SD.open(path, FILE_READ);
    if (!f) continue;
    size_t n = f.size();
    char tail[160] = {0};
    f.seek(n > sizeof tail - 1 ? n - (sizeof tail - 1) : 0);
    f.read((uint8_t*)tail, sizeof tail - 1);
    f.close();
    if (strstr(tail, "\nE,")) continue;  // closed normally
    // Cut off: rebuild totals and GPS-only brakes from the points, then close the file properly.
    String text;
    if (!readRide(path, text)) continue;
    ridecore::RideFile r;
    bool ok = ridecore::parse(std::string(text.c_str(), text.length()), r) && ridecore::finishParse(r);
    text = String();
    if (!ok) { markBad(path); continue; }
    File a = SD.open(path, FILE_APPEND);
    if (!a) continue;
    if (n && tail[strlen(tail) - 1] != '\n') a.print('\n');  // finish a half-written last line
    for (auto& b : r.brakes) a.print(ridecore::brakeLine(b, r.start).c_str());
    char e[120];
    snprintf(e, sizeof e, "E,%lld,%.1f,%.1f,%.1f,%.1f,%.2f\n", (long long)r.end, r.dist, r.moving, r.elapsed, r.max, r.avg);
    a.print(e);
    a.close();
  }
}

std::vector<String> pending() { return ready() ? list("/rides") : std::vector<String>(); }

static void moveTo(const String& path, const char* dir) {
  String to = String(dir) + path.substring(path.lastIndexOf('/'));
  if (SD.exists(to)) SD.remove(to);
  SD.rename(path, to);
}
void markSent(const String& path) { moveTo(path, "/rides/sent"); }
void markBad(const String& path) { moveTo(path, "/rides/bad"); }
uint32_t dropped() { return nDropped; }
uint64_t freeMB() { return ready() ? (SD.totalBytes() - SD.usedBytes()) / (1024 * 1024) : 0; }
}  // namespace storage
