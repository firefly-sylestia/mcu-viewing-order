# MCU Viewing Order

A clean, modern Marvel Cinematic Universe (MCU) viewing-order tracker.
Browse films, series, shorts, and specials across MCU Phases 1–6, plus a clearly
marked unofficial Phase 7 / Next Saga grouping. MCU films follow the published
Marvel phase list; TV projects and specials are grouped by release era where no
official phase assignment is published. Mark what you have seen, filter the list, and keep
your progress saved locally.

Incursion has an independent web app (Vite + React) and an Android application
being migrated to a fully native Kotlin + Jetpack Compose implementation. The
Android build no longer embeds the website in a WebView.

---

## App screenshots

<p align="center">
  <img src="docs/screenshots/home.jpg" width="31%" alt="Incursion app home screen" />
  <img src="docs/screenshots/explore.jpg" width="31%" alt="Incursion app explore screen" />
  <img src="docs/screenshots/watch.jpg" width="31%" alt="Incursion app viewing screen" />
</p>

---

## Features

- Complete viewing order across MCU Phases 1–6, with an unofficial post-Secret Wars Next Saga grouping
- Core and expanded list modes for essential or completionist watch plans
- Status tracking for each title: Watched, Watching, Plan to Watch, On Hold,
  Dropped, and Unwatched
- Quick eye-button toggle for watched/unwatched from each row
- Status dropdown on each row for changing detailed watch state
- Per-phase progress bars and overall completion percentage
- Search by title or prerequisite
- Filter by type, status, watched-only, essentials, phase, and timeline mode
- Sort chronological, by year, alphabetical, runtime, recently watched, or status
- Bookmark, like, rewatch count, progress export/import, and share-card tools
- Poster and metadata caching with optional refresh/export actions
- Premium Marvel-inspired dark UI using Inter/Rajdhani for readability and
  Bangers/Bebas Neue for display headings
- Scroll-stable list rendering tuned to avoid disappearing rows during fast
  up/down scrolling
- Native Android UI built with Kotlin and Jetpack Compose (migration in progress)

---

## Stability and data-safety guardrails

The app now includes defensive metadata fallbacks to prevent startup/render
crashes when a data entry has missing or unknown enum-like fields.

### Covered safeguards

- Safe title-type metadata resolver (fallback label/icon/color)
- Safe watch-status metadata resolver (fallback to `unwatched` semantics)
- Row list rendering uses safe resolvers instead of direct map dereferencing
- Detail and summary surfaces also use the same safe resolvers for consistency

### Why this matters

If a title object is malformed (for example, `type` not in `film|series|short`
or an unknown `status`), the app keeps rendering with graceful defaults instead
of throwing runtime errors like:

- `Cannot read properties of undefined (reading 'color')`
- `Cannot read properties of undefined (reading 'Icon')`

---

## Watch status controls

Each row has two status actions:

1. **Status pill** — opens the status menu so you can choose any watch state.
2. **Eye/status icon** — instantly toggles between `Watched` and `Unwatched`.

Progress is stored in browser local storage under the app's progress cache key,
so refreshing the page keeps your watch state on the same device/browser.

---

## Repository layout

- `src/` — web application source
- `android/` — Android application
- `public/` — web assets served by Vite
- `scripts/` — build, release, data export, and maintenance scripts
- `docs/` — screenshots, migration notes, and project guides
- `assets/` — source branding and reference images

Project guides:
- [Adding MCU titles](docs/guides/adding-titles.md)
- [Keystore and release signing](docs/guides/keystore-setup.md)
- [OpenVidu setup](docs/guides/openvidu-setup.md)
- [Product recommendations](docs/guides/product-recommendations.md)
- [Supabase setup](docs/guides/supabase-setup.md)
- [Title ID list](docs/guides/title-id-list.md)
- [UI improvements roadmap](docs/guides/ui-improvements-roadmap.md)

---

## Development

```bash
npm install
npm run dev
```

## Build the web bundle

```bash
npm run build
```

## Build the native Android APK

The Android app is built independently from the website. Its title catalogue is
exported from the shared source data before Gradle compiles the Kotlin app.

```bash
node scripts/export-native-data.mjs
cd android && ./gradlew assembleDebug
```

GitHub Actions runs the same native Gradle build for tagged releases and uploads
the resulting APK. Release signing uses the repository keystore secrets.

---

## App identity

| Field           | Value                     |
| --------------- | ------------------------- |
| App name        | MCU Viewing Order         |
| Package / appId | `com.mcuviewingorder.app` |
| Web title       | MCU Viewing Order         |
