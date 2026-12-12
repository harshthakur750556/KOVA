# Admin Console & Live Vercel Analytics Pro

The Creator Console at `/admin` is strictly gated to the verified Creator Google account (`harshthakur750556@gmail.com` with `email_verified === true`), enforced both server-side (`lib/server-auth.ts`, `app/api/admin/*`) and in `firestore.rules`.

## Live Real-Time Vercel Analytics Pro

KOVA harnesses the installed `@vercel/analytics` (`2.0.1`) package and pairs it with a real-time Firestore telemetry stream (`analyticsEvents`) so the Creator Console renders live, zero-mock analytics in real time:

1. **Client Instrumentation (`components/KovaVercelAnalytics.tsx` & `lib/kova-analytics-client.ts`)**
   - Initializes `@vercel/analytics` via `inject({ framework: 'next', disableAutoTrack: true, beforeSend })` and records every route transition with `pageview()`.
   - Mirrors real pageviews, custom events (`trackKovaAnalyticsEvent()`), referrer/UTM parameters, device/OS/browser metadata, timezone-derived region, and session duration into Firestore `analyticsEvents`.
   - Captures real browser **Core Web Vitals** (`TTFB`, `FCP`, `LCP`, `CLS`, `INP`) using native `PerformanceObserver` APIs.
2. **Aggregation Engine (`lib/vercel-analytics-bridge.ts`)**
   - Computes live Active Visitors (5-minute window), Total Pageviews, Unique Visitors, Custom Events, Bounce Rate, Average Session Duration, Pages/Session, P75 Core Web Vitals ratings, and time-series buckets across `30m`, `24h`, `7d`, and `30d` windows.
3. **Interactive Admin Dashboard (`components/VercelAnalyticsPanel.tsx`)**
   - Time-window selector (`30m`, `24h`, `7d`, `30d`), 6 Pro KPI cards, hoverable multi-series SVG Area/Line chart (Pageviews, Unique Visitors, Custom Events), Core Web Vitals P75 status cards, Top Pages, Top Referrers, UTM Campaigns, Regions, Devices/OS/Browsers switcher, Custom Events breakdown, and Live Event Stream.
4. **Optional Vercel REST API Enrichment (`/api/admin/vercel-analytics`)**
   - When `VERCEL_API_TOKEN` and `VERCEL_PROJECT_ID` (and optional `VERCEL_TEAM_ID`) are configured in `.env.local`, `/admin` additionally surfaces live Vercel project deployment status and Analytics enablement metadata.

## Complete Personal Listening Stats Reset

In the user's **Listening Stats** view (`components/InsightsPanel.tsx`), clicking **Reset**:
1. Paginates through and deletes 100% of `users/{uid}/listeningEvents` documents in Firestore batches (`clearAllListeningEventsFromCloud`).
2. Clears `localStorage` history and resets active in-memory listening session refs.
3. Engages a `historyClearedAtRef` guard inside `subscribeUserListeningEvents` so stale local events can never re-upload back to Firestore.
4. Zeros the user's listening stat totals in `chosenCircle/{uid}` if they are a Chosen One.
