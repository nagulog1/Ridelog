#include "net.h"
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <esp_wifi.h>
#include "certs.h"
#include "config.h"
#include "rlg.h"
#include "settings.h"
#include "storage.h"

namespace net {
static NetStatus st;
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static volatile bool cancelled = false;
static char pairCode[7];
static bool quietSync = false;

static void set(bool busy, bool ok, const char* msg) {
  portENTER_CRITICAL(&mux);
  st.busy = busy; st.ok = ok; strlcpy(st.msg, msg, sizeof st.msg);
  portEXIT_CRITICAL(&mux);
}
NetStatus status() { portENTER_CRITICAL(&mux); NetStatus s = st; portEXIT_CRITICAL(&mux); return s; }
void cancel() { cancelled = true; }

bool hasWifi() {
  wifi_config_t c;
  if (WiFi.getMode() == WIFI_OFF) WiFi.mode(WIFI_STA);
  return esp_wifi_get_config(WIFI_IF_STA, &c) == ESP_OK && c.sta.ssid[0] != 0;
}

static bool connect(uint32_t ms) {
  WiFi.mode(WIFI_STA);
  WiFi.begin();  // the network saved by the setup portal
  uint32_t t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < ms && !cancelled) delay(100);
  return WiFi.status() == WL_CONNECTED;
}
static void off() { WiFi.disconnect(true); WiFi.mode(WIFI_OFF); }

// One HTTPS request to the RideLog API. Returns the status code (or a negative HTTPClient error).
static int request(const char* method, const String& path, const uint8_t* body, size_t len, String* response, bool auth) {
  WiFiClientSecure tls;
  tls.setCACert(ROOT_CAS);
  tls.setTimeout(20);
  HTTPClient http;
  http.setTimeout(30000);
  if (!http.begin(tls, "https://" + settings::s.host + path)) return -1;
  http.addHeader("content-type", "application/json");
  http.addHeader("user-agent", "RideLogDevice/" RIDELOG_FW_VERSION);
  if (auth) http.addHeader("authorization", "Bearer " + settings::s.token);
  int code = http.sendRequest(method, const_cast<uint8_t*>(body), len);
  if (response && code > 0) *response = http.getString();
  http.end();
  return code;
}

// Pulls "key":"value" or "key":value out of a small JSON answer (enough for the pairing reply).
static String field(const String& json, const char* key) {
  String k = String("\"") + key + "\":";
  int i = json.indexOf(k);
  if (i < 0) return "";
  i += k.length();
  if (json[i] == '"') { int j = json.indexOf('"', i + 1); return json.substring(i + 1, j); }
  int j = i; while (j < (int)json.length() && json[j] != ',' && json[j] != '}') j++;
  return json.substring(i, j);
}

static void portalJob(void*) {
  set(true, false, "Join RideLog-Setup on your phone");
  WiFiManager wm;
  wm.setConfigPortalTimeout(180);
  wm.setTitle("RideLog Device");
  bool ok = wm.startConfigPortal("RideLog-Setup");
  off();
  set(false, ok, ok ? "Home Wi-Fi saved." : "Wi-Fi setup closed. Nothing changed.");
  vTaskDelete(nullptr);
}

static void pairJob(void*) {
  set(true, false, "Connecting to Wi-Fi...");
  if (!connect(15000)) { off(); set(false, false, "Can't reach your Wi-Fi. Set it up in the menu first."); vTaskDelete(nullptr); return; }
  set(true, false, "Pairing...");
  char body[120];
  snprintf(body, sizeof body, "{\"code\":\"%s\",\"name\":\"RideLog Device\",\"firmware\":\"%s\"}", pairCode, RIDELOG_FW_VERSION);
  String res;
  int code = request("POST", "/api/devices/pair", (const uint8_t*)body, strlen(body), &res, false);
  off();
  if (code == 200 && field(res, "token").startsWith("rld_")) {
    String rider = field(res, "name");
    settings::savePairing(field(res, "token"), rider, field(res, "units") == "mi");
    set(false, true, rider.length() ? ("Paired with " + rider + "'s RideLog.").c_str() : "Paired.");
  } else if (code == 400) set(false, false, "That code is wrong or has expired. Get a new one.");
  else if (code == 409) set(false, false, "Your account has 5 devices. Remove one in Profile.");
  else if (code == 429) set(false, false, "Too many tries. Wait 10 minutes.");
  else { char m[64]; snprintf(m, sizeof m, "Couldn't reach RideLog (error %d).", code); set(false, false, m); }
  vTaskDelete(nullptr);
}

static void syncJob(void*) {
  auto files = storage::pending();
  portENTER_CRITICAL(&mux); st.done = 0; st.total = files.size(); portEXIT_CRITICAL(&mux);
  if (files.empty()) { set(false, true, "All rides are synced."); vTaskDelete(nullptr); return; }
  set(true, false, "Connecting to Wi-Fi...");
  if (!connect(quietSync ? 8000 : 15000)) {
    off(); set(false, false, quietSync ? "" : "Home Wi-Fi isn't in range.");
    vTaskDelete(nullptr); return;
  }
  int done = 0;
  const char* stopMsg = nullptr;
  for (const String& path : files) {
    if (cancelled) { stopMsg = "Sync paused for your ride."; break; }
    char m[48]; snprintf(m, sizeof m, "Uploading ride %d of %d", done + 1, (int)files.size()); set(true, false, m);
    String text;
    if (!storage::readRide(path, text)) continue;
    ridecore::RideFile r;
    bool ok = ridecore::parse(std::string(text.c_str(), text.length()), r) && ridecore::finishParse(r);
    text = String();
    if (!ok) { storage::markBad(path); continue; }
    std::string body = ridecore::toJson(r, settings::s.tzMin);
    String id = r.id.c_str();
    r = ridecore::RideFile();  // the JSON is all that's needed now: free the points
    int code = request("PUT", "/api/rides/" + id, (const uint8_t*)body.data(), body.size(), nullptr, true);
    if (code == 200) { storage::markSent(path); done++; portENTER_CRITICAL(&mux); st.done = done; portEXIT_CRITICAL(&mux); }
    else if (code == 400 || code == 409) storage::markBad(path);  // the server will never take this one
    else if (code == 401) { settings::clearPairing(); stopMsg = "This device was removed. Pair it again."; break; }
    else if (code == 413) { stopMsg = "Your RideLog is full. Delete old rides in the app."; break; }
    else if (code == 429) { stopMsg = "RideLog is busy. Trying again later."; break; }
    else { stopMsg = "Upload failed. Trying again later."; break; }
  }
  off();
  char m[64];
  if (stopMsg) set(false, false, stopMsg);
  else { snprintf(m, sizeof m, done == 1 ? "1 ride synced." : "%d rides synced.", done); set(false, true, m); }
  vTaskDelete(nullptr);
}

static bool startJob(NetJob job, TaskFunction_t fn) {
  if (status().busy) return false;
  cancelled = false;
  portENTER_CRITICAL(&mux); st = NetStatus(); st.job = job; st.busy = true; portEXIT_CRITICAL(&mux);
  if (job == NetJob::Portal) st.portalEndsAt = millis() + 180000;
  xTaskCreatePinnedToCore(fn, "net", 12288, nullptr, 1, nullptr, 1);
  return true;
}

void runPortal() { startJob(NetJob::Portal, portalJob); }
void runPair(const char* code) { strlcpy(pairCode, code, sizeof pairCode); startJob(NetJob::Pair, pairJob); }
void runSync(bool quiet) {
  if (settings::s.token.isEmpty()) { set(false, false, "Pair the device with RideLog first."); st.job = NetJob::Sync; return; }
  quietSync = quiet;
  startJob(NetJob::Sync, syncJob);
}
}  // namespace net
