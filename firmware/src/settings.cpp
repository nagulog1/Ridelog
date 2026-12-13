#include "settings.h"
#include <Preferences.h>

namespace settings {
Settings s;
static Preferences prefs;

void load() {
  prefs.begin("ridelog", true);
  s.miles = prefs.getBool("miles", false);
  s.speedAlert = prefs.getInt("alert", 0);
  s.tzMin = prefs.getInt("tz", 330);
  s.brightness = prefs.getInt("bright", 0);
  s.token = prefs.getString("token", "");
  s.riderName = prefs.getString("rider", "");
  s.host = prefs.getString("host", "ridelog-lime.vercel.app");
  prefs.end();
}

void save() {
  prefs.begin("ridelog", false);
  prefs.putBool("miles", s.miles);
  prefs.putInt("alert", s.speedAlert);
  prefs.putInt("tz", s.tzMin);
  prefs.putInt("bright", s.brightness);
  prefs.putString("token", s.token);
  prefs.putString("rider", s.riderName);
  prefs.putString("host", s.host);
  prefs.end();
}

void savePairing(const String& token, const String& rider, bool miles) {
  s.token = token; s.riderName = rider; s.miles = miles;
  save();
}

void clearPairing() { s.token = ""; s.riderName = ""; save(); }
}  // namespace settings
