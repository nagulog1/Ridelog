# RideLog Device firmware

Firmware for the standalone RideLog handlebar unit (ESP32-S3 N16R8, NEO-M8N GPS, MPU6050, BMP280, 2" ST7789,
microSD, 3 buttons, buzzer, vibration motor, 2x18650). It records a ride with no phone, keeps it on the microSD card
and uploads it to your RideLog account over home Wi-Fi. The hardware, pin map and wiring are in the
[hardware documentation](https://claude.ai/artifact/UCYRrnRiyH9ueYMSsu2URh).

## Build and flash

Install [PlatformIO](https://platformio.org/install/cli) (or the VS Code extension), then from this folder:

```sh
pio run                  # build
pio run -t upload        # flash over the board's USB-C port (first flash: lid open)
pio device monitor       # serial log
pio test -e native       # unit tests on your PC, no board needed
```

GitHub Actions builds every change to `firmware/` (`.github/workflows/firmware.yml`) and keeps `firmware.bin`
as a download on the run's page.

## Using it

| Screen | Left | Middle (lime) | Right |
| --- | --- | --- | --- |
| Home | Menu | Start a ride | Screen brightness |
| Riding | More stats | Hold 1.2 s to stop and save | Screen brightness |
| Menu | Up | Select (hold: back) | Down |
| Pairing code | Digit down | Next digit (hold: back) | Digit up |

First time:
1. **Menu → Wi-Fi setup.** On your phone, join the `RideLog-Setup` network and pick your home Wi-Fi.
2. In the RideLog app, **Profile → Devices → Pair a device** shows a 6-digit code for 10 minutes.
3. **Menu → Pair with RideLog** on the device, enter the code. The device keeps a token; the server keeps only its hash.

After that, finished rides upload by themselves when the device is home and idle (a try every 10 minutes, and
20 seconds after a ride ends), or straight away from **Menu → Sync now**. Uploaded files move to `/rides/sent/`.

## How it works

| Part | Where |
| --- | --- |
| Hard-brake rule, distance, moving time | `lib/ridecore/src/recorder.*`: a line-for-line port of `Recorder` in `frontend/src/lib/ride.ts` |
| Ride file (`/rides/<id>.rlg`) and upload JSON | `lib/ridecore/src/rlg.*` |
| Screens | `lib/ui/src/ui.cpp` (drawn through LovyanGFX on the device, or to PNGs by `tools/mockup`) |
| GPS (5 Hz, automotive model) | `src/gps.cpp` |
| Jolts (100 Hz), altitude | `src/sensors.cpp` |
| microSD logging, power-loss recovery | `src/storage.cpp` |
| Wi-Fi setup, pairing, upload | `src/net.cpp` (HTTPS with the Let's Encrypt roots in `src/certs.h`) |
| Buttons, buzzer, motor, battery | `src/io.cpp` |

The ride maths is checked against the app: `tools/fixtures.ts` runs the app's own ride simulator and `Recorder`
on three demo rides and writes `test/fixtures/`; the native tests replay them through the C++ code and require the
same distance, points and hard brakes, character for character in the upload JSON. `npm test` fails if the fixtures
fall behind `ride.ts`; regenerate them with `npx tsx firmware/tools/fixtures.ts`.

Not in this version yet: over-the-air updates (the partition table already has two app slots), live tracking, and
encrypting the token in flash (it is in plain NVS; anyone with the device and a USB cable could read it, and
removing the device in Profile revokes it).

## Screen mockups

`tools/mockup/make-mockups.sh` builds the real screen code for your PC and renders every screen to
`tools/mockup/out/` (needs g++ and Python with Pillow). Fonts are approximated with Liberation Sans.
