# RideLog

A ride diary that fills itself in. Tap **Start** before you ride and hold **Stop** when you arrive. RideLog draws your route on a real map, times it, and pins every spot where you braked hard. For example: *18 km in 35 min, top speed 62 km/h, 3 hard-braking spots.*

Live at [ridelog-lime.vercel.app](https://ridelog-lime.vercel.app).

## Screenshots

The screenshots use a made-up rider and generated sample rides, so no real account or location data is shown.

![RideLog landing page](docs/screenshots/landing.png)

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/live-ride.png" alt="Recording a ride: live speed, distance and numbered hard-brake pins on the map" width="260"><br><sub><b>Live ride</b><br>Speed, distance and hard brakes as you ride</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/rides-feed.png" alt="Rides feed with this week's distance, streak and a card for each ride" width="260"><br><sub><b>Rides</b><br>Your week at a glance and a card per ride</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/ride-detail.png" alt="Ride detail with the route coloured by speed and the hard-brake spots numbered" width="260"><br><sub><b>Ride detail</b><br>Route shaded by speed, brakes pinned</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/progress.png" alt="Progress tab with distance per month, ride days calendar and heatmap" width="260"><br><sub><b>Progress</b><br>Monthly distance, ride days and a heatmap</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/following.png" alt="Following feed showing rides from riders you follow, with kudos" width="260"><br><sub><b>Following</b><br>Rides from people you follow, with kudos</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/profile.png" alt="Profile page with avatar, bio and riding stats" width="260"><br><sub><b>Profile</b><br>Avatar, bio and lifetime stats</sub></td>
  </tr>
</table>

## Stack

| Part | Choice |
| --- | --- |
| Frontend | Vite, React 19, TypeScript, React Router, Tailwind CSS v4 with shadcn-style components |
| Maps | MapLibre GL with CARTO's free dark vector basemap (the same engine and tiles mapcn uses, no API key) |
| API | Hono, code in `backend/`, served from `api/index.ts` on Vercel and `backend/dev.ts` locally |
| Auth | Better Auth: email and password, plus Google and GitHub sign-in |
| Database | Postgres (Neon in production) through Drizzle ORM |

Rides are saved on the phone first, so the app works offline and without an account. When you sign in, rides on the phone are imported and everything syncs to your account.

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Rider's phone"]
    Browser["Web browser"]
    Shell["Android app<br/>Capacitor shell + background GPS"]
    React["React app (Vite)<br/>MapLibre GL map"]
    Local[("Local store<br/>rides saved offline first")]
  end

  subgraph Vercel["Vercel · ridelog-lime.vercel.app"]
    Static["Static site<br/>React build in dist/"]
    API["Hono API<br/>api/index.ts → backend/app.ts"]
    Auth["Better Auth<br/>email, Google, GitHub"]
    Nav["Navigation proxy<br/>/api/nav"]
  end

  DB[("Neon Postgres<br/>via Drizzle ORM")]

  subgraph Ext["Outside services"]
    Tiles["CARTO<br/>map tiles"]
    Meteo["Open-Meteo<br/>ride weather"]
    OSM["OSM Overpass<br/>speed limits"]
    ORS["openrouteservice<br/>routes and search"]
    Photon["Photon<br/>search fallback"]
    OAuth["Google / GitHub<br/>sign-in"]
  end

  CI["GitHub Actions<br/>build + sign the APK"]

  Browser --> React
  Shell -- "loads /app" --> React
  Static -- "serves" --> React
  React <--> Local
  React -- "/api/*" --> API
  API --> Auth
  API --> Nav
  API --> DB
  Auth --> DB
  Auth <--> OAuth
  Nav --> ORS
  Nav -.-> Photon
  React --> Tiles
  React --> Meteo
  React --> OSM
  CI -- "GitHub release +<br/>/download/RideLog.apk" --> Static
```

- **One web app, two ways in.** The site and the Android app run the same React build. The app is a Capacitor shell that loads `ridelog-lime.vercel.app/app` and adds background GPS, so a ride keeps recording with the screen off.
- **Offline first.** Rides and places are saved on the phone, then synced to Neon through the API once you sign in.
- **The browser talks to the map, weather and speed-limit services directly.** Navigation goes through `/api/nav`, which keeps the openrouteservice key on the server.
- **The APK is built in GitHub Actions** (`.github/workflows/android.yml`), signed with a key from repository secrets, published as the latest GitHub release and copied to the website's download link.

## Project layout

```
frontend/              the React app (Vite)
  index.html
  public/              static files: icons, avatars, manifest, service worker
  src/
    main.tsx           routes
    pages/             one file per screen
    components/        shared UI (ui/ holds the base buttons, cards, inputs)
    lib/               ride maths, recorder, local store, settings, auth client
  vite.config.ts
backend/               the Hono API
  app.ts               all /api routes
  auth.ts              Better Auth setup
  limit.ts             rate limiting
  dev.ts               local API server on :8787
  db/
    schema.ts          Drizzle tables
    client.ts, migrate.ts
    migrations/        SQL migrations (drizzle-kit output)
  drizzle.config.ts
api/index.ts           Vercel function entry; hands every /api/* request to backend/app.ts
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
```

`BETTER_AUTH_SECRET` can be any long random string, for example from `openssl rand -base64 32`.

## Deploy (Vercel + Neon)

1. Create a Neon project and copy its **pooled** connection string.
2. Run `DATABASE_URL=... npm run db:migrate` once against it.
3. Import this repo in Vercel. It picks up `vercel.json` (Vite build, `/api/*` goes to the Hono function).
4. Set environment variables in Vercel: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (your site URL), `TRUSTED_ORIGINS` (the same URL).

GPS only works on https pages, so test real rides on the deployed site or with a tunnel. The demo ride works anywhere.

## Changing the map look

Set `VITE_MAP_STYLE_DARK` to any MapLibre style URL (MapTiler, Stadia, your own). To use mapcn's React components instead, run `npx shadcn@latest add @mapcn/map` and swap them into `frontend/src/components/maps.tsx`. They wrap the same MapLibre engine.

## Friends and places

- **Friends** work like Instagram: send a request, the other rider accepts or declines. Only friends see your rides, your kudos button and four numbers: this week, total distance, ride count and longest ride.
- **Places**: pin where you are, long-press the map, or tap the pin button mid-ride, then add a caption. Each place is *Only me* or *Friends*. Pins are saved on the phone first and sync to your account.

## How hard brakes are detected

A hard brake is a speed loss of at least 3.4 m/s² (about 0.35 g, or 12 km/h in one second) within 3 seconds, starting above 15 km/h. A softer loss of 2.0 m/s² also counts if the phone's motion sensor felt a jolt of 3.5 m/s² at the same time. Brakes within 6 seconds of each other count as one. The maths is in `frontend/src/lib/ride.ts`.

## Demo rides

The demo ride and the two sample rides follow real streets in Munich. Their routes are baked into `frontend/src/lib/demo-routes.json` from OpenStreetMap data (© OpenStreetMap contributors, ODbL), routed with the free OSRM bike router at routing.openstreetmap.de. To change the loops, edit the waypoints in `scripts/bake-demo-routes.mjs` and run `npm run bake:routes`.
