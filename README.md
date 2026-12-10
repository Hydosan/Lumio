# LUMIO · 说唱现场地图

Real-time, circular poster-first China hip-hop & rap (`说唱`) livehouse, concert, and festival map built with **Next.js App Router**, **Mapbox GL JS**, **Amap Web Service Geocoding (GCJ-02 → WGS-84)**, **Neon Postgres + Drizzle ORM**, **Vercel Schedules**, and **RSSHub (ShowStart 秀动)** + moderated community submissions.

**Zero mock data** — all events come strictly from live ShowStart RSSHub feeds or approved community submissions.

---

## Features

- **Native WebGL Mapbox GL JS Map** (`dark-v11`, `streets-v12`, `satellite-streets-v12`) in Mercator projection with clustered venue counts, WebGL mini poster-pin sprites (zero DOM drift on pan/zoom), and GCJ-02 → WGS-84 coordinate conversion.
- **3-Zone Circular Top Bar** — transparent sharp hip-hop `LUMIO` logo on top-left, standalone pill search bar in center, and circular Filters (presets + custom CST date range + type + city) & Settings (`中 / EN`, map style, submit show, `/admin`) buttons on top-right.
- **Redesigned Nearby Shows Card** — circular floating pill dock when collapsed, infinite auto-scrolling 2-column un-cropped `4:5` flyer grid when open, and perforated `ENTRY PASS` ticket-stub detail view with Amap navigation (`uri.amap.com/marker`) and ticket links.
- **Fast Qiniu WebP Poster Proxy** (`/api/poster-proxy`) — resizes multi-megabyte ShowStart flyers via Qiniu `imageView2/2/w/<w>/format/webp` with in-memory LRU caching.
- **Automated 30-Minute Sync via Vercel Schedules** (`src/app/api/schedules/sync-showstart/route.ts`) pulling 24 ShowStart HipHop/rap RSSHub feeds across mirror failover (`RSSHUB_BASE_URLS`).

---

## Local Development

```bash
npm install
npm run db:push      # Push Drizzle schema to Neon Postgres
npm run db:seed      # Seed real ShowStart RSSHub feed definitions (0 mock events)
npm run sync:now     # Pull live ShowStart rap shows & geocode via Amap
npm run dev          # Start Next.js dev server at http://localhost:3000
```

### Quality & Test Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
