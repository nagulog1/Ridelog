// microSD on its own SPI bus. Ride files live in /rides; uploaded ones move to /rides/sent, unreadable ones to
// /rides/bad. Lines for the open ride go through a queue to a logger task, which flushes every 10 s, so a slow
// card never holds up the GPS.
#pragma once
#include <Arduino.h>
#include <vector>

namespace storage {
bool begin();                // mounts the card and starts the logger task
bool ready();
void openRide(const char* id, const char* header);
void append(const char* line);   // queued; dropped (and counted) only if the card stalls for seconds
void closeRide(bool keep);       // waits for the queue to drain; keep=false deletes the file
void recover();                  // closes rides cut off by a power loss (adds their brakes and E line)
std::vector<String> pending();   // ride files waiting to upload, oldest first
bool readRide(const String& path, String& out);  // whole file text (into PSRAM)
void markSent(const String& path);
void markBad(const String& path);
uint32_t dropped();
uint64_t freeMB();
}  // namespace storage
