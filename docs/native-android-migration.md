# Incursion native Android migration

The website remains the reference implementation and continues to ship independently.
The Android APK is being rebuilt as a native Kotlin application using Jetpack Compose.
The native app must not embed the website in a WebView.

## Current foundation

- [x] Kotlin Activity and Jetpack Compose app entry point
- [x] Native dark/light appearance and system-bar handling
- [x] Universe switching for MCU, X-Men, Sony and DC
- [x] Shared source catalogue exported from the existing JavaScript data modules
- [x] Existing poster manifest resolved to the deployed poster assets
- [x] Native home, searchable timeline, title detail, stats, watch and profile destinations
- [x] Android release workflow builds the Kotlin app directly with Gradle; no Vite build or Capacitor sync
- [ ] Build verification on GitHub Actions and physical Android devices

## Feature parity still required

- [ ] Recreate the website's hero carousel, poster cards, list density, phase/order/filter sheets and all universe-specific timeline rules
- [ ] Watch status, progress, rewatch counts, bookmarks, likes and local persistence
- [ ] Search, filters, sorting, essentials/core modes and title guidance
- [ ] Title detail metadata, trailers, recommendations and story connections
- [ ] Player provider selection, episode/season selection, playback hand-off and download links
- [ ] Supabase sign-in, sign-up, password recovery, session refresh and profile
- [ ] Cloud sync, guest-to-account merge and multi-device conflict resolution
- [ ] Watch Together rooms, host/operator/viewer permissions, chat and playback sync
- [ ] Offline catalogue/poster caching, import/export, share cards and settings
- [ ] Native haptics, media picker, image/profile-photo handling, deep links and back navigation
- [ ] Accessibility, responsive layouts, loading/error/empty states and UI tests

## Architecture direction

Keep the Android app independent from React and Capacitor:

- `app`: Compose screens, navigation, app theme and Android entry point
- `core/model`: title, watch-state, account and room models
- `core/data`: catalogue parsing, local persistence, Supabase and TMDB clients
- `core/design`: shared colour tokens, typography, shapes, poster treatments and glass/surface components
- `feature/home`, `feature/timeline`, `feature/detail`, `feature/watch`, `feature/profile`, `feature/stats`, `feature/watchtogether`: isolated feature UI and state

The first implementation is intentionally a foundation, not a claim of complete parity. Do not remove or alter web functionality to make the native migration easier. Keep the web data modules as the source of truth until equivalent native data pipelines are verified.
