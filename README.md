# RideLog

A ride diary that fills itself in. Tap **Start** before you ride and hold **Stop** when you arrive. RideLog draws your route on a real map, times it, and pins every spot where you braked hard. For example: *18 km in 35 min, top speed 62 km/h, 3 hard-braking spots.*

Live at [ridelog-lime.vercel.app](https://ridelog-lime.vercel.app). On Android, [download the app](https://ridelog-lime.vercel.app/download/RideLog.apk) to keep recording with the screen off.

## Architecture

```mermaid
flowchart TB
  Browser["Web browser"]
  Shell["Android app<br/>Capacitor, background GPS"]
  React["React app<br/>MapLibre map"]
  Local[("Offline store<br/>on the phone")]
  Direct["CARTO · Open-Meteo · Overpass<br/>tiles, weather, speed limits"]

  Browser --> React
  Shell -- "loads /app" --> React
  React <--> Local
  React --> Direct

  subgraph Vercel["Vercel · ridelog-lime.vercel.app"]
    Static["Static site<br/>+ APK download"]
    API["Hono API<br/>/api/*"]
    Auth["Better Auth<br/>email, Google, GitHub"]
    Nav["Navigation proxy<br/>/api/nav"]
  end

  React -. "served by" .-> Static
  React -- "sync" --> API
  API --> Auth
  API --> Nav

  CI["GitHub Actions<br/>builds + signs the APK"] -- "APK" --> Static
  DB[("Neon Postgres")]
  OAuth["Google / GitHub<br/>OAuth"]
  ORS["openrouteservice<br/>Photon as fallback"]
  API --> DB
  Auth --> OAuth
  Nav --> ORS

  classDef box fill:#141414,stroke:#555,color:#f5f5f5
  classDef key fill:#c6f432,stroke:#c6f432,color:#111
  classDef data fill:#141414,stroke:#c6f432,stroke-width:2px,color:#f5f5f5
  class Browser,Shell,Static,API,Auth,Nav,Direct,OAuth,ORS,CI box
  class React key
  class Local,DB data
  style Vercel fill:transparent,stroke:#888,stroke-dasharray:4 4
```

- **One web app, two ways in.** The site and the Android app run the same React build. The app is a Capacitor shell that loads `ridelog-lime.vercel.app/app` and adds background GPS, so a ride keeps recording with the screen off.
- **Offline first.** Rides and places are saved on the phone, then synced to Neon through the API once you sign in.
- **The browser talks to the map, weather and speed-limit services directly.** Navigation goes through `/api/nav`, which keeps the openrouteservice key on the server.
- **The APK is built in GitHub Actions** (`.github/workflows/android.yml`), signed with a key from repository secrets, published as the latest GitHub release and copied to the website's download link.

## What it does

- **Record rides** with GPS: live speed, distance, time and hard brakes, with speed-limit warnings from OpenStreetMap. The live ride card is yours to arrange (big number, side stat, tiles, size), and you can pick the map icon: a dot, an arrow, a motorbike, scooter, bicycle or car.
- **Navigate** with turn-by-turn directions and voice prompts. Search a place, preview the route, and recording starts when you go.
- **Look back** at each ride: the route shaded by speed, hard brakes pinned, splits, best efforts and the weather at the time. Compare two rides side by side.
- **Track progress**: distance per month, a ride-days calendar, a heatmap, records, badges and a weekly goal.
- **Ride with friends**: send friend requests, see friends' rides and give kudos.
- **Pin places** with a caption, kept to yourself or shared with friends.
- **Share** a ride as a poster-style image, sized for a post or a story.
- **Your way**: light, dark or follow the phone, and km or miles.
- **Sign in** with email, Google or GitHub, or don't: everything works on the phone without an account.

## Screenshots

The screenshots use made-up riders and generated sample rides, so no real account or location data is shown.

![RideLog landing page](docs/screenshots/landing.png)

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/live-ride.png" alt="Recording a ride: live speed, distance and numbered hard-brake pins on the map" width="260"><br><sub><b>Live ride</b><br>Speed, distance and hard brakes as you ride</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/rides-feed.png" alt="Rides feed with this week's distance, streak and a card for each ride" width="260"><br><sub><b>Rides</b><br>Your week at a glance and a card per ride</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/ride-detail.png" alt="Ride detail with the route coloured by speed and the hard-brake spots numbered" width="260"><br><sub><b>Ride detail</b><br>Route shaded by speed, brakes pinned</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/navigation.png" alt="Turn-by-turn navigation with the next turn, distance and arrival time" width="260"><br><sub><b>Navigation</b><br>Turn-by-turn, with voice prompts</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/ride-screen.png" alt="Editing the live ride card: big number, tiles, card size and presets" width="260"><br><sub><b>Your ride screen</b><br>Pick the numbers you see while riding</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/friends.png" alt="Friends page with a friend request and each friend's weekly and total distance" width="260"><br><sub><b>Friends</b><br>Requests, their rides and kudos</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/places.png" alt="Places map with pinned spots and a list of yours and friends' places" width="260"><br><sub><b>Places</b><br>Pins with captions, yours or friends'</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/progress.png" alt="Progress tab with distance per month, ride days calendar and heatmap" width="260"><br><sub><b>Progress</b><br>Monthly distance, ride days and a heatmap</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/profile.png" alt="Profile page with avatar, bio and riding stats" width="260"><br><sub><b>Profile</b><br>Avatar, bio and lifetime stats</sub></td>
  </tr>
</table>

## Stack

| Part | Choice |
| --- | --- |
| Frontend | Vite, React 19, TypeScript, React Router, Tailwind CSS v4 with shadcn-style components |
| Maps | MapLibre GL with CARTO's free dark and light vector basemaps (the same engine and tiles mapcn uses, no API key) |
| API | Hono, code in `backend/`, served from `api/index.ts` on Vercel and `backend/dev.ts` locally |
| Auth | Better Auth: email and password, plus Google and GitHub sign-in |
| Database | Postgres (Neon in production) through Drizzle ORM |
| Android | Capacitor 8 shell around the live site, with background GPS and native voice prompts |
| Outside services | Open-Meteo (weather), OpenStreetMap Overpass (speed limits), openrouteservice with Photon as fallback (navigation). Only openrouteservice needs a key. |

Rides are saved on the phone first, so the app works offline and without an account. When you sign in, rides and places on the phone are imported and everything syncs to your account.

## Project layout

```
frontend/              the React app (Vite)
  index.html
  public/              static files: icons, avatars, manifest, service worker, download/RideLog.apk
  src/
    main.tsx           routes
    pages/             one file per screen (ride, rides, places, friends, progress, profile, legal...)
    components/        shared UI (ui/ holds the base buttons, cards, inputs)
    lib/               ride maths, recorder, local store, navigation, weather, speed limits, share cards, settings
  vite.config.ts
backend/               the Hono API
  app.ts               all /api routes
  auth.ts              Better Auth setup (email, Google, GitHub)
  app-oauth.ts         Google/GitHub sign-in hand-off for the Android app
  nav.ts               /api/nav: search and routes through openrouteservice
  limit.ts             rate limiting
  dev.ts               local API server on :8787
  db/
    schema.ts          Drizzle tables
    client.ts, migrate.ts
    migrations/        SQL migrations (drizzle-kit output)
  drizzle.config.ts
api/index.ts           Vercel function entry; hands every /api/* request to backend/app.ts
android/               the Capacitor Android project
mobile/                Android extras: offline page, icon sources, README
capacitor.config.json  points the app at the live site
.github/workflows/     android.yml builds and signs the APK
scripts/               one-off tools (bake-demo-routes.mjs)
vercel.json, package.json, tsconfig.json, .env.example
```

`api/` has to stay at the top level, because that is where Vercel looks for functions. Everything installs and runs from the repo root: there is one `package.json`, and the build writes the site to `dist/`.

## Run it locally

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL and BETTER_AUTH_SECRET
npm run db:migrate            # creates the tables
npm run dev                   # web on http://localhost:5173, API on :8787
npm test                      # unit tests (Vitest)
```

`BETTER_AUTH_SECRET` can be any long random string, for example from `openssl rand -base64 32`. Everything else in `.env.example` is optional: Google and GitHub buttons only show when their keys are set, and without `ORS_API_KEY` place search falls back to Photon and routing is off.

### Tests

`npm test` runs the Vitest unit tests; `npx vitest` keeps them running while you edit. They don't need a `.env`: the API tests swap the database and sign-in for fakes (`backend/__tests__/fakedb.ts`), so they never touch Neon.

- `frontend/src/lib/__tests__/`: ride maths (distance, speed, GPS filtering, hard-brake detection), km/miles formatting, profile stats, splits, best efforts, records, badges, the year view, navigation, the live ride card and weather.
- `backend/__tests__/`: API routes (sign-in checks, ride validation, quota, ride ownership, usernames, places, cross-site protection) and the rate limiter.

GitHub Actions (`.github/workflows/test.yml`) type-checks and runs them on every pull request.

## Deploy (Vercel + Neon)

1. Create a Neon project and copy its **pooled** connection string.
2. Run `DATABASE_URL=... npm run db:migrate` once against it.
3. Import this repo in Vercel. It picks up `vercel.json` (Vite build, `/api/*` goes to the Hono function).
4. Set environment variables in Vercel: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (your site URL), `TRUSTED_ORIGINS` (the same URL).
5. Optional: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (redirect URIs `<site>/api/auth/callback/google` and `.../github`), and `ORS_API_KEY` for navigation (free at [account.heigit.org](https://account.heigit.org)).

GPS only works on https pages, so test real rides on the deployed site or with a tunnel. The demo ride works anywhere.

## Android app

The app is a Capacitor shell that opens `https://ridelog-lime.vercel.app/app`, so sign-in, sync and every web update work without a new APK. It adds recording with the screen off, voice prompts, a home screen icon and an offline page. Google and GitHub sign-in open in Chrome and hand back to the app.

`.github/workflows/android.yml` builds the APK on GitHub. Builds on the default branch are signed with the release key from two repository secrets (`ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`), published as the [latest release](https://github.com/nagulog1/ridelog/releases/latest) and copied to `frontend/public/download/RideLog.apk`. More in [mobile/README.md](mobile/README.md).

## Changing the map look

Set `VITE_MAP_STYLE_DARK` and `VITE_MAP_STYLE_LIGHT` to any MapLibre style URL (MapTiler, Stadia, your own). To use mapcn's React components instead, run `npx shadcn@latest add @mapcn/map` and swap them into `frontend/src/components/maps.tsx`. They wrap the same MapLibre engine.

## Friends and places

- **Friends** work like Instagram: send a request, the other rider accepts or declines. Only friends see your rides, your kudos button and four numbers: this week, total distance, ride count and longest ride.
- **Places**: pin where you are, long-press the map, or tap the pin button mid-ride, then add a caption. Each place is *Only me* or *Friends*. Pins are saved on the phone first and sync to your account.

## How hard brakes are detected

A hard brake is a speed loss of at least 3.4 m/s² (about 0.35 g, or 12 km/h in one second) within 3 seconds, starting above 15 km/h. A softer loss of 2.0 m/s² also counts if the phone's motion sensor felt a jolt of 3.5 m/s² at the same time. Brakes within 6 seconds of each other count as one. The maths is in `frontend/src/lib/ride.ts`.

## Demo rides

The demo ride and the two sample rides follow real streets in Chennai. Their routes are baked into `frontend/src/lib/demo-routes.json` from OpenStreetMap data (© OpenStreetMap contributors, ODbL), routed with the free OSRM bike router at routing.openstreetmap.de. To change the loops, edit the waypoints in `scripts/bake-demo-routes.mjs` and run `npm run bake:routes`.
