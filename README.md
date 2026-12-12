<div align="center">

<img src="public/lumio-logo.png" alt="LUMIO" width="220" />

# LUMIO · 说唱现场地图

**Every upcoming hip-hop show in China, on one map.**<br />
Livehouse sets, arena concerts and festivals, gathered from ticketing platforms every 30 minutes, placed on a map and laid out poster first.

[![Live site](https://img.shields.io/badge/live-lumio--live.workers.dev-E51919?style=flat-square)](https://lumio.lumio-live.workers.dev)
![Next.js](https://img.shields.io/badge/Next.js-16.5-161616?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3-161616?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-161616?style=flat-square&logo=typescript)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-161616?style=flat-square&logo=cloudflare)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-161616?style=flat-square&logo=supabase)
![Mapbox GL](https://img.shields.io/badge/Mapbox%20GL-3-161616?style=flat-square&logo=mapbox)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-161616?style=flat-square&logo=tailwindcss)
![Vitest](https://img.shields.io/badge/tested%20with-Vitest-161616?style=flat-square&logo=vitest)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-E51919?style=flat-square)](LICENSE)

[Live site](https://lumio.lumio-live.workers.dev) · [Architecture](#architecture) · [Getting started](#getting-started) · [API](#api-reference)

<br />

<img src="docs/images/desktop-map.webp" alt="LUMIO on desktop: the show list on the left, venue clusters and poster pins on a map of China on the right" width="100%" />

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/images/phone-map.webp" alt="Map with the show list in a bottom sheet on a phone" width="100%" /><br /><sub>Map and bottom sheet on a phone</sub></td>
    <td align="center" width="33%"><img src="docs/images/phone-show.webp" alt="A show page on a phone with the poster, buy-ticket and navigation buttons" width="100%" /><br /><sub>Show page with tickets and navigation</sub></td>
    <td align="center" width="33%"><img src="docs/images/desktop-shows.webp" alt="The show list page with city, date, type and price filters" width="100%" /><br /><sub>Show list with city, date, type and price filters</sub></td>
  </tr>
</table>

</div>

---

## Contents

- [Why LUMIO](#why-lumio)
- [The data at a glance](#the-data-at-a-glance)
- [Features](#features)
- [Architecture](#architecture)
- [How a sync works](#how-a-sync-works)
- [Performance](#performance)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [API reference](#api-reference)
- [Testing and quality](#testing-and-quality)
- [Data sources and disclaimer](#data-sources-and-disclaimer)
- [License](#license)

## Why LUMIO

Hip-hop shows in China are announced across ticketing apps, WeChat posts and Xiaohongshu notes, one city at a time. LUMIO reads those sources on a schedule, keeps only rap and hip-hop shows, puts each one at its venue on a map and links straight to the official ticket page. It never sells tickets and never invents data: every show comes from a live source or an approved community submission.

## The data at a glance

Snapshot of the live site on **12 December 2026**: **340 upcoming shows** in **50 cities** at **179 venues**. Every show has a poster, and **329 of 340** are placed at the venue's exact coordinates (the other 11 are geocoded from the street address).

```mermaid
%%{init: {"theme": "base", "themeVariables": {"xyChart": {"plotColorPalette": "#E51919"}}}}%%
xychart-beta
    title "Upcoming shows by city (top 10)"
    x-axis ["广州", "杭州", "上海", "深圳", "北京", "成都", "郑州", "厦门", "昆明", "西安"]
    y-axis "Shows" 0 --> 40
    bar [36, 30, 29, 22, 19, 14, 14, 11, 10, 10]
```

<table>
<tr>
<td width="50%">

```mermaid
%%{init: {"theme": "base", "themeVariables": {"pie1": "#E51919", "pie2": "#8C8C8C", "pie3": "#D0D0D0", "pieOpacity": "1", "pieTitleTextColor": "#8C8C8C", "pieLegendTextColor": "#8C8C8C", "pieSectionTextColor": "#FFFFFF", "pieOuterStrokeColor": "#8C8C8C", "pieStrokeColor": "#FFFFFF"}}}%%
pie showData title Shows by type
    "Livehouse" : 315
    "Concert 演唱会" : 19
    "Festival 音乐节" : 6
```

</td>
<td width="50%">

```mermaid
%%{init: {"theme": "base", "themeVariables": {"pie1": "#E51919", "pie2": "#8C8C8C", "pie3": "#D0D0D0", "pie4": "#5A5A5A", "pie5": "#EFEFEF", "pieOpacity": "1", "pieTitleTextColor": "#8C8C8C", "pieLegendTextColor": "#8C8C8C", "pieSectionTextColor": "#FFFFFF", "pieOuterStrokeColor": "#8C8C8C", "pieStrokeColor": "#FFFFFF"}}}%%
pie showData title Lowest ticket price (CNY)
    "Up to 150" : 182
    "151 to 300" : 144
    "Over 300" : 12
    "Free" : 1
    "Not listed" : 1
```

</td>
</tr>
</table>

## Features

**Map**
- Venue clusters and poster pins drawn in WebGL with Mapbox GL, so pins never drift while you pan or zoom.
- Coordinates converted from China's GCJ-02 system to WGS-84, so venues land on the right street.
- Search by artist, tour, venue or city. Searching an artist draws their tour stops as a numbered route in date order.
- Filters for date (tonight, this weekend, next 30 days or a custom range), show type, price and city. Every filter is in the URL, so any view can be shared.
- "In view" lists only the shows inside the visible map area; "Near me" moves the map to your location.
- On phones the list lives in a bottom sheet that rests low, at half or full height. Drag or flick it, and swipe between shows.

**Shows**
- A page per show with the full poster, artists, venue, price and a direct link to the official ticket page.
- One-tap AMap (高德) navigation to the venue, sharing, and an `.ics` file for any calendar app.
- "想去" (want to go) saves shows on the device, with their own tab on the map.
- A show list page and a page per city.

**Community and admin**
- A submission form for shows the sources miss, with venue search. Submissions wait for review before they appear.
- An admin console to approve submissions, run syncs and watch Mapbox usage.
- Chinese and English throughout.

## Architecture

```mermaid
flowchart LR
    subgraph Sources
        SS["秀动 Showstart<br/>web API"]
        XHS["小红书 Xiaohongshu<br/>via EveryInfra"]
        COM["Community<br/>submissions"]
    end

    subgraph Cloudflare
        CRON["lumio-cron Worker<br/>Cron Triggers"]
        APP["lumio Worker<br/>vinext: Next.js App Router + RSC"]
        EDGE[("Edge cache<br/>resized posters")]
    end

    HD["Hyperdrive<br/>connection pool"]
    DB[("Supabase<br/>Postgres")]
    AMAP["AMap<br/>geocoding"]
    CDN["Showstart image CDN<br/>WebP resize"]
    MB["Mapbox<br/>tiles and styles"]
    USER(["Browser"])

    CRON -- "service binding" --> APP
    SS --> APP
    XHS --> APP
    COM --> APP
    APP --> AMAP
    APP --> HD --> DB
    APP --> CDN
    APP <--> EDGE
    USER --> APP
    USER --> MB
```

- **One Worker serves everything.** Pages are server-rendered React Server Components through [vinext](https://github.com/cloudflare/vinext), the Vite-based Next.js implementation for Workers. The map page arrives with every show already in it, so pins and cards appear in the first paint.
- **A second Worker keeps time.** `lumio-cron` fires Cloudflare Cron Triggers and calls the app's `/api/schedules/*` routes over a service binding, authenticated with a shared secret.
- **Postgres through Hyperdrive.** Supabase Postgres is reached through a Hyperdrive pool, with Drizzle ORM for queries and schema.
- **Posters through a proxy.** `/api/poster-proxy` asks the Showstart CDN for a WebP at 120, 180, 360, 720 or 1080 px and keeps it at the edge for a week. A multi-megabyte flyer becomes a WebP of about 15 KB for a map pin or 50 KB for a list card.

## How a sync works

```mermaid
sequenceDiagram
    autonumber
    participant Cron as lumio-cron
    participant App as lumio Worker
    participant SS as Showstart API
    participant Geo as AMap
    participant DB as Postgres

    Cron->>App: POST /api/schedules/sync-showstart (cron secret)
    App->>SS: List hip-hop shows by city and keyword
    SS-->>App: Show listings
    App->>App: Keep rap and hip-hop shows, classify type
    App->>App: Build dedupe keys, merge with other sources
    App->>Geo: Geocode new venues (GCJ-02)
    Geo-->>App: Coordinates, converted to WGS-84
    App->>DB: Upsert shows and venues
    App-->>Cron: Counts: fetched, new, updated, skipped
```

Every outbound request counts against a request budget, so a run stays inside the Workers subrequest limit. When the same show arrives from more than one source, the higher-priority source wins: admin, then Showstart, then community, then Xiaohongshu.

| Job | Schedule (UTC) | Shanghai time | Route |
|---|---|---|---|
| Showstart sync | `*/30 * * * *` | Every 30 minutes | `/api/schedules/sync-showstart` |
| Xiaohongshu sync | `0 */2 * * *` | Every 2 hours | `/api/schedules/sync-xiaohongshu` |
| Archive past shows | `15 20 * * *` | 04:15 daily | `/api/schedules/archive-past` |

## Performance

Measured on the live site with Lighthouse 13 in December 2026, before and after a performance pass. The phone runs use Lighthouse's emulated mid-range phone (4× slower CPU, throttled network).

| Page | Score | Layout shift (CLS) | Largest paint (LCP) | Transfer size |
|---|---|---|---|---|
| Map, phone | 32 → **56** | 1.005 → **0.028** | 2.5 s → 2.6 s | 3.5 MB → **2.9 MB** |
| Map, desktop | 54 → **56** | 0.012 → 0.013 | 1.6 s → **1.4 s** | 4.5 MB → **3.9 MB** |
| Show list, phone | 77 → **82** | 0 | 2.7 s → **2.2 s** | 3.0 MB → **2.5 MB** |
| Show page, phone | 95 → **97** | 0 | 2.6 s → **1.9 s** | 1.25 MB → **0.8 MB** |

What changed:
- The server picks the phone or desktop layout from the request, so phones no longer see the desktop list snap into a bottom sheet.
- Map pins load 180 px posters instead of 360 px, halving poster bytes on the map.
- Links preload their page on hover, focus or touch rather than on scroll, which cut dozens of server renders per visit to the show list.
- The schema library no longer ships to the browser; the map's main script went from 45 KB to 23 KB (gzipped).

The map page's score is held down by the Mapbox GL library and, on a first visit, a WebGL intro animation; both draw on the GPU on real devices but on the CPU in a headless test browser.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 App Router with React 19 Server Components, built and served by [vinext](https://github.com/cloudflare/vinext) on Vite 8 |
| Hosting | Cloudflare Workers (app and scheduler), Cloudflare Cron Triggers, edge Cache API |
| Database | Supabase Postgres, Cloudflare Hyperdrive, Drizzle ORM, postgres.js |
| Map | Mapbox GL JS 3, AMap Web Service geocoding, GCJ-02 → WGS-84 conversion |
| UI | Tailwind CSS 4, lucide icons, three.js for the intro |
| Data | Showstart web API, Xiaohongshu via EveryInfra, community submissions; zod for validation |
| Quality | TypeScript 5, ESLint 9, Vitest |

## Project structure

```text
.
├── src/
│   ├── app/                  Routes: pages and API handlers
│   │   ├── page.tsx          The map (server-preloaded)
│   │   ├── shows/            Show list and show pages
│   │   ├── cities/           City index and city pages
│   │   ├── submit/           Community submission form
│   │   ├── admin/            Moderation console
│   │   └── api/              Events, posters, submissions, schedules, admin
│   ├── components/
│   │   ├── map/              Map, top bar, show rail and bottom sheet
│   │   ├── site/             Header, footer, cards, filters, links
│   │   ├── landing/          First-visit intro
│   │   ├── three/            WebGL scenes for the intro
│   │   ├── submit/ admin/ ui/
│   ├── lib/
│   │   ├── ingestion/        Showstart and Xiaohongshu clients, classifier, dedupe, sync
│   │   ├── events/           Queries, filters, grouping, .ics export
│   │   ├── amap/ geo/        Geocoding and coordinate maths
│   │   ├── posters/          Poster URL building and sizes
│   │   └── i18n/             Chinese and English strings
│   └── db/                   Drizzle schema, client and seed
├── worker/                   Worker entry: per-request database scope
├── workers/cron/             lumio-cron scheduler Worker
├── cloudflare.config.ts      App Worker bindings (assets, Hyperdrive)
└── vite.config.ts            vinext and Cloudflare Vite plugins
```

## Getting started

**Requirements:** Node.js 22 or newer, a Postgres database (Supabase works out of the box) and a Mapbox access token.

```bash
git clone https://github.com/Hydosan/Lumio.git
cd Lumio
npm ci
cp .env.example .env.local   # then fill in the values below
```

```bash
npm run db:push      # create the tables
npm run db:seed      # add the feed definitions
npm run sync:now     # pull live shows from Showstart and geocode them
npm run dev:vinext   # http://localhost:3001
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Postgres connection string. In production the Worker uses the Hyperdrive binding and falls back to this. |
| `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` | Yes | Public Mapbox token for the map. Can also be served at runtime from `/api/public-config`. |
| `AMAP_WEB_SERVICE_KEY` | Yes | AMap Web Service key for geocoding venues. |
| `CRON_SECRET` | Production | Shared secret the scheduler sends to `/api/schedules/*`. |
| `ADMIN_PASSWORD` | For `/admin` | Admin console password. |
| `ADMIN_SESSION_SECRET` | For `/admin` | Signs admin session cookies. |
| `ADMIN_USERNAME` | Optional | Also asks for a username at login. |
| `EVERYINFRA_API_KEY` | Optional | Turns on the Xiaohongshu source. |
| `XIAOHONGSHU_KEYWORDS` | Optional | Comma-separated search terms that override the defaults. |

Keep real values in `.env.local` (git-ignored) locally and in the Worker's settings in production. Never commit them.

## Deployment

```bash
npm run build:vinext   # build the Worker and client assets
npm run deploy:cf      # deploy the lumio Worker
```

The `lumio-cron` scheduler in `workers/cron/` is deployed separately with its own `cloudflare.config.ts`, which defines the three triggers and the service binding to `lumio`. Set `CRON_SECRET` on both Workers, and the database, Mapbox, AMap and admin values on `lumio`.

## API reference

| Method | Route | Description |
|---|---|---|
| `GET` | `/api/events` | Upcoming shows. Query: `city`, `type`, `date`, `from`, `to`, `price`, `q`, `bbox`. Cached for 30 s. |
| `GET` | `/api/events/[slug]` | One show. |
| `GET` | `/api/poster-proxy?url=…&w=…` | Resized WebP poster for an allowed source URL. |
| `GET` | `/api/venues/search` | Venue lookup for the submission form. |
| `POST` | `/api/submissions` | Submit a show for review. |
| `POST` | `/api/telemetry/map-load` | Counts map loads for the Mapbox usage panel. |
| `GET` | `/api/public-config` | Public runtime settings such as the Mapbox token. |
| `POST` | `/api/schedules/*` | Scheduled jobs. Requires the cron secret. |
| `*` | `/api/admin/*` | Moderation, feeds, manual sync and Mapbox usage. Requires an admin session. |

## Testing and quality

```bash
npm test            # Vitest: 16 suites, 75 tests
npm run typecheck   # TypeScript
npm run lint        # ESLint
```

The tests cover the Showstart and Xiaohongshu clients, the rap classifier, deduplication, geocoding and coordinate conversion, city matching, date windows and filters, poster URLs, calendar export, admin auth and the schedule handler.

## Data sources and disclaimer

Show information comes from public listings on [Showstart 秀动](https://www.showstart.com), public Xiaohongshu notes and community submissions. Posters belong to their organisers and are shown to identify each show. LUMIO does not sell tickets: times, prices and availability are set by the organisers and the official ticketing platforms, which every show page links to. To request a correction or removal, use the copyright page on the site.

## License

LUMIO's source code is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).

You may use, study, change and share the code. If you run a modified version as a public website or service, you must offer its users the complete source of your version under the same license.

The license covers the code only. It does not cover the LUMIO name and logo, show listings and posters from third-party sources (which remain their owners' property), or third-party libraries (each under its own license).

Copyright © 2026 Hydosan.

<div align="center">
<sub>Built for the scene. 为现场而做。</sub>
</div>
