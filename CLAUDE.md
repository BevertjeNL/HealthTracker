@AGENTS.md

# HealthTracker — operational contract for coding agents

This file is a contract, not a tour. It tells an AI agent what it may do, what it must check before calling work done, and where the hard lines are. Product framing, setup instructions, and "why this exists" narrative live in [README.md](README.md) — read that if you need background, read this before you touch code.

## Before writing any code

Read the Next.js 16 docs relevant to what you're about to touch, resolved from `node_modules/next/dist/docs/` (see [AGENTS.md](AGENTS.md)). This app pins a specific Next.js version; APIs and conventions in your training data may be stale. Do not assume App Router behavior — verify it.

## Architecture (current, keep this section in sync with the repo)

- **Next.js 16.4.6** (App Router, React 19.2, TypeScript, Tailwind v4) on **Vercel**. Server Components render the dashboard with `export const dynamic = "force-dynamic"`; interactivity lives in `"use client"` components.
- **Neon Postgres**, accessed via `@neondatabase/serverless` HTTP driver + **Drizzle ORM** (`drizzle-orm/neon-http`) — one-shot HTTP queries, not a pooled/long-lived connection. No transactions spanning multiple round trips; backup restore uses one atomic Neon HTTP transaction.
- **Recharts** for trend charts; `jose` for session signing.
- Single-user app: password login with a signed stateless session cookie and a persistent 10-attempts-per-IP/15-minute limiter; no accounts or multi-tenant concerns.
- Navigation: five tabs — Vandaag (`/`), Lichaam (`/lichaam`), Runs (`/runs`), Kalender (`/goal`), Cijfers (`/stats`) — plus Back-up. `/vorm` is a depth page behind Lichaam without its own tab.
- UI language is Dutch (nl-NL); product name in the UI is **Pulse**. Light and dark follow the system setting (`colorScheme: "light dark"`, a `themeColor` per scheme). Dark colours are never written by hand: `src/app/dark.css` is generated from the light stylesheets, so after changing a colour in `globals.css`, `pulse.css` or `ios.css` run `npm run theme:generate` (a test fails when it is stale). Only the root tokens and the Recharts overrides live in `scripts/generate-dark-css.mjs`. The UI design system is `src/app/pulse.css` (`p-*` classes, shared series colours so a colour always means the same signal, mobile bottom tab bar). `src/app/globals.css` keeps only the legacy `c-*`/`g-*`/`an-*`/`w-*` classes still used by run detail, goal, weight panel and login; remove a class there when its last user goes.

Files:

```
src/db/schema.ts                        Drizzle schema: strava_tokens, activities (incl. nullable kind_override: manual race/not_race choice, never written by sync), health_metrics, training_goals (multiple saved race dates with optional event name; earliest upcoming is active), login_attempts (hashed source only)
src/db/index.ts                         Neon client
src/lib/strava.ts                       Strava OAuth token exchange/refresh + storage; getDetailedActivity() for per-run detail
src/lib/strava-api.ts                   Pure: STRAVA_API_BASE_URL (the one place for the data API host; OAuth stays on strava.com/oauth), StravaHttpError, stravaFailureLog() (status only, never other error messages) and the activity:read_all scope check used by the OAuth callback
src/lib/strava-id.ts                    Exact Strava activity/athlete ID selection: prefer id_str; reject unsafe numeric fallback
src/lib/activity-id.ts                  Validate internal activities.id against PostgreSQL serial's signed 32-bit range before a query
src/lib/sync.ts                         Full-history Strava run sync (upserts runs, preserves locally stored runs absent from a Strava response); afterwards fetches Strava detail (km splits, laps) for the 6 newest runs without it, stops at the first Strava error, never fails the sync because of it
src/lib/activity-raw.ts                 preserveDetailedRaw(): conflict-update SQL that keeps fetched detail (splits_metric or _coach_detail_loaded) in activities.raw during sync; hasDetailedRaw() is the pure mirror of the 'missing detail' SQL condition in sync.ts
src/lib/format.ts                       Shared date/pace/duration/km formatters (nl-NL locale)
src/lib/health-import.ts                Apple Shortcuts/Health Auto Export payload parsing, HEALTH_METRIC_MAP, plausibility ranges, daily aggregation and unit normalization
src/lib/sleep.ts                        Pure sleep analysis (latest night, 7-day vs. 4-week basis); a short or clearly below-normal recent night tones down a hard session
src/lib/watch-plan.ts                  Exact Apple Watch custom-workout input (Dutch labels: Warming-up, Inspanning, Herstel, Cooling-down, Doel, Melding, Herhalingen); goal-plan.ts attaches it to every planned day, components/WatchSteps.tsx renders it. Labels and menu path come from Dutch third-party guides, not yet checked on watchOS 27
src/lib/watch-workout.ts                Fallback without a race goal: splits an interval prescription text into Watch steps
src/lib/weight-correction.ts            Validates date and weight for manual correction of an existing imported measurement
src/lib/insights.ts                     Rule-based weight/run-performance summaries, buildTrainingAdvice() and buildInsights()
src/lib/training-health.ts             Pure Strava × Apple Health link layer: per-run load (Banister TRIMP from heart rate, estimated without HR; max HR from the last 400 days), day/week series, acute vs. chronic load balance, health trends against a personal 7d-vs-28d baseline (newest value with its age, per-metric windows), efficiency index (m per beat vs. the median of the same run kind) fitness trend, next-day response profile per load bucket, previous-day HRV/RHR and nearby weight vs. efficiency correlations (min. 8 pairs, |r| ≥ 0.25), body alert and per-run body context (readiness judges the DAY BEFORE the run against the 21 days before it in own daily swings, z ≤ −1 for HRV or ≥ +1 for resting HR; the run day's own daily value is never used because it contains post-run readings)
src/lib/metric-guide.ts               Pure plain-language guide per Health metric (what it is, how to read it, likely causes), badge labels/tones and describeTrend(): explains nu vs. basis vs. personal swing. Type-only imports so it is client-safe
src/lib/recovery.ts                     Readiness/recovery score from HRV, resting HR, cardio recovery and walking HR vs. personal baseline (min. 5 baseline samples, freshness check)
src/lib/half-marathon.ts                buildHalfMarathonPlan(): phase, progress towards 21.1 km, adjustments and example week from the last 28/42 days of runs
src/lib/goal-plan.ts                    Pure race-goal validation, upcoming-race sorting, calendar-day arithmetic, preparation start window and rolling training schedule from goal, Strava history, recent split warning and recovery/load context; planPaces() derives easy/race/threshold/interval paces from the TARGET race pace (never from a slow long run); Tuesday = speed (interval, threshold or race pace by weeks to go), Thursday = easy with strides, Sunday = long, with race-pace blocks in the last 4 weeks; only a real race counts as "just raced"; the schedule covers every day up to race day (every fourth week of a long build-up is lighter); rest after a hard run (restDaysAfter) and body alerts are applied here; one repetition less when the last lap-recorded fast session stayed clearly under target pace; adaptToRuns() then weighs the coming days against what was really run (done long/fast sessions dropped, heavy session a day later without rest, no easy run right after a run; race week untouched)
src/lib/advice.ts                       Pure analysis + tips: buildRecoveryAdvice (HRV/RHR vs own swing, load balance, alert), buildWeightAdvice (4/12-week averages, kg/week, min. 3 measurements), buildRunAdvice (volume growth, easy/hard share, long run share, fitness), buildAdviceSet() = one call for dashboard, /lichaam and /runs
src/lib/goal-time.ts                    Pure target-time reference per distance: prediction (Riegel on the strongest run or best effort of 26 weeks, +3% without long runs, min. 3 runs), best recorded time of 12 months and the verdict voorzichtig / goed / ambitieus / te scherp by weeks left
src/lib/race-calendar.ts               Pure month grid (Monday first) with done runs, planned sessions and races per day, week km, month parsing/shifting, current week
src/lib/coach.ts                        Pure coach orchestration: 7-day load versus a 4-week basis, today’s advice and reasons, per-run Strava/Health evidence, post-run recovery comparison, split warning and next step
src/lib/coach-verdict.ts                Pure colored judgments and concrete actions for load, recovery, goal readiness and each run (no UI renders them since the de-duplication; tests keep them)
src/lib/active-plan.ts                 The one place that builds the schedule (earliest upcoming race + recovery, load, sleep, body alert); dashboard, calendar and run page all use it, never call buildGoalPlan from a page
src/lib/goal-feedback.ts               Pure rule-based advice after a run, measured against the entered target time (pace zones, km splits, laps), pointing at the next planned session; shown by components/GoalFeedbackCard.tsx
src/lib/next-run.ts                     Pure next-run planner for the dashboard headline: today if a run fits, otherwise the first day ahead where rest days after the last run, load, recovery score and body alert allow it (easyOnly = no long/quality when Health signals ask for calm); with an active goal it shows exactly the first open session of the schedule, so Vandaag and Kalender always agree. Returns date, title, detail, tone and max. 3 data-based reasons
src/lib/run-prescription.ts           Pure prescription: pace zones from the best recent effort (race-equivalent 10 km via Riegel, Daniels-style ratios; flagged unreliable without a race/tempo/hard-HR run), rest days per run type, prescribeNextRun() (rest/recovery/easy/long/quality with distance and pace, restart after a long break, hard-easy and weekly rest rules), assessPaceReserve() (only advises a faster second half with even/negative split, no HR drift/decoupling and a strong finish or low HR)
src/lib/run-structure.ts                Pure structure detection from km splits or real laps: two-class split of unit paces, abrupt step changes only (gradual slides and a lone climb/fast km are not structure), shapes fast-start / fast-finish / mid-block / intervals with in-/uitloop roles, per-part pace, heart rate, trend and spread
src/lib/interval-session.ts             Pure recognition of a watch-structured interval session from activities.raw.laps (regular fast/recovery laps, min. 3 reps, >= 30 s/km separation, not 1 km auto-laps; short time-based reps included) and assessIntervalSession(): judged per rep (fade, hot first rep, spread, recovery pace and heart rate), next-session set-up (one lever at a time) and a long-term line for a faster half marathon by weeks to the race. classifyRun/kindSource/runIntent use it (source "rondes") when no label, name or choice says otherwise; runs without loaded lap detail stay unrecognised
src/lib/run-lesson.ts                   Plain-language post-run lesson: meaning, what to keep, correction and next run from splits and run type
src/lib/run-analysis.ts                 Pure run analysis: classifyRun() (your kind_override easy/long/interval/race first, then Strava workout_type, then name, then distance), kindSource(), runIntent() (structured/steady/unknown: decides whether a fast part is judged as a workout or as going out too fast; unknown + clear step = the app asks you), raceStatus() (confirmed = Strava race flag or your choice, probable = name only, none), km-split and lap parsing, analyzePacing() (pattern, start/fade, HR drift, per-unit notes, advice), compareToSimilar(), buildRunAnalysis() (insights, training-vs-race, Riegel predictions, style profile), findRaceCandidates() (unmarked likely races), buildEventAnalysis() (per-distance race history with PR, preparation, taper, advice), buildRunDigest() (a verdict + advice for every run, from splits or from similar earlier runs). Min. 3 samples per aggregate
src/lib/run-verdicts.ts                Pure green/orange/red reading per figure of one run (tempo, half time, heart rate, pacing, distance, load) against the upcoming race, plus max. 2 recommendations; shown by components/RunVerdictPanel.tsx at the top of the run page. KmBars and the RunCoach pace chart draw the target pace as a dashed line
src/lib/half-time.ts                    Pure time at exactly 21.0975 km for every run of at least 18 km (shorter is guessing, owner's choice), computed at render so new syncs get it too: read from Strava km splits when the run was long enough (method 'splits'), otherwise Riegel (T×(D/d)^1.06, method 'geschat'; only 'splits' is a real time and is shown in gold); uses moving time
src/lib/run-visual.ts                   Pure visuals for the run page: km bars (tone against the average), heart-rate zones from km averages (max HR ever measured), badges (compared with earlier runs only)
src/lib/run-story.ts                    Pure phase-by-phase run narrative and available-Strava-metrics summary (start, middle, finish, load, lap power, best efforts)
src/lib/run-stats.ts                    Pure all-history run statistics (years without any run are skipped, the current year stays; a gap spanning a whole empty year is no 'longest break'): buildPersonalRecords() = PR per distance (1 km to marathon) from Strava best_efforts in activities.raw, with record progression and best per year; per year/month totals, comparisons with earlier periods (percentage only when the earlier period has min. 3 runs), 26-week trend, weekday/day-part spread, 53-week heatmap, streaks, records, distance mix and fun equivalents (Amsterdam calendar days)
src/lib/chart-range.ts                  Range-adaptive chart ticks/labels, point summaries, manual X/Y range validation, and parse/resolve of the saved weight-chart settings (presets, custom window, Y limits)
src/lib/weight-periods.ts              Recent-weeks versus previous-period weight averages (min. 3 measurements each), summary sentence and latest measurement
src/lib/weight-trend.ts                Centered fifteen-day smoothing at real weight-measurement dates; isolated measurements keep their original values
src/lib/security.ts                     Constant-time secret comparison, Bearer parsing and streamed JSON body limits
src/lib/login-throttle.ts                Atomic database-backed login limiter keyed by HMAC of requester IP; raw IP is never stored
src/lib/page-auth.ts                     Session guard called before every private Server Component page reads data
src/lib/session.ts                      Session signing/verification and password check
src/lib/session-server.ts               Cookie-backed server-side session check
src/lib/backup-format.ts                 Versioned portable app-data archive (activities, health_metrics, training_goals only; goal rows may carry an optional name, archives without it stay valid), gzip + scrypt + AES-256-GCM; no credentials
src/lib/backup-db.ts                     Consistent app-data snapshot and atomic restore through Neon HTTP transaction
src/lib/backup-sql.ts                    Shared snapshot/digest SQL and guarded restore statements; exercised against isolated PostgreSQL in tests
src/lib/backup-http.ts                   Backup Origin/session/password checks, bounded requests and short-lived inspection/safety tokens
src/proxy.ts                            Optimistic route protection, per-request nonce CSP and no-store; pages and write actions re-check auth
src/app/login/*                         Single-user login/logout actions and UI
src/app/api/strava/auth/route.ts        GET → redirects to Strava OAuth consent
src/app/api/strava/callback/route.ts    GET → validates OAuth state, exchanges code, saves tokens
src/app/api/strava/sync/route.ts        GET/POST, requires Authorization: Bearer $CRON_SECRET → syncs runs
src/app/api/strava/activity/[id]/route.ts POST, session-protected: fetches Strava activity detail and stores it in activities.raw with _coach_detail_loaded marker
src/app/api/health/ingest/route.ts      GET metric contract + protected POST ingest for Apple Shortcuts and legacy Health Auto Export payloads; upserts health_metrics
src/app/api/backup/*                    Authenticated export, inspection and confirmed restore; current-data safety download required before restore
src/app/backup/*                        Private backup page and styles (manual encrypted download and two-step restore)
src/app/layout.tsx                      Pulse metadata (noindex), favicon/Apple/Safari/PWA integration and authenticated shell; icon URLs carry ?v=N (also in manifest.ts), raise it when the icon design changes because Safari caches icons by URL
src/app/manifest.ts                     PWA manifest and installable app icons
src/app/globals.css                     Tailwind import plus the hand-written Pulse/coach design system
src/app/ios.css                         iPhone/iPad layer loaded last: safe areas, dvh, floating tab bar (<900px) with sticky blurred top bar, 44px tap targets and pressed states on touch, no hover tricks, 16px inputs (no iOS focus zoom), scrollable chips, segmented controls, login on small screens, pull-to-refresh and skeleton styles
src/app/loading.tsx                     Instant skeleton with navigation on every tab change
src/app/error.tsx, not-found.tsx        Generic Dutch recovery and 404 screens without private error details
src/app/dark.css                        GENERATED dark theme (prefers-color-scheme: dark) derived from globals/pulse/ios.css by colour role; never edit by hand
scripts/generate-dark-css.mjs           Generator for dark.css: role-based colour mapping (background/text/border), hand-written dark root tokens and Recharts overrides; `npm run theme:generate`
scripts/generate-icons.mjs             Draws the app icon in every format with sharp (`npm run icons:generate`); run generate-splash.py afterwards
scripts/generate-splash.py              Draws the iOS launch images in public/splash (light and dark, portrait) with Pillow
src/lib/splash-screens.ts               Device list and `appleWebApp.startupImage` entries for those launch images
public/splash/*                         Generated launch images, one per device size and colour scheme
tests/dark-theme.test.mjs               dark.css freshness, role mapping, contrast of pastel fills, launch images exist
src/app/page.tsx                        Coach home, deliberately short: next run (when, what, based on which numbers), body alert only when needed, "Jouw week" strip (WeekStrip), three advice glances (herstel, gewicht, je runs from advice.ts), race bar, latest run with the lesson only (no tiles, no charts)
src/app/vorm/page.tsx                   Depth page behind /lichaam (no tab of its own): Training × Health weekly km vs HRV/RHR, load balance, fitness trend, response profile, performance links
src/app/lichaam/page.tsx                Recovery and weight AdviceCards first (analysis + tips from advice.ts); all metric charts, weight chart and data-coverage table sit in a collapsed "Alle metingen en grafieken" block
src/app/pulse.css                       Pulse design system v2 (p-* classes, shared series colours, mobile tab bar); globals.css keeps only legacy classes still in use Journal rows: .p-jwrap/.p-jrow with fixed metric columns, .p-racebadge (.maybe), .p-jrow-tag, .p-jrow-confirm (colour stripe per run type), .p-hero, .p-kmcard; --p-on-ink is the text colour on --p-ink fills (white in light, dark in dark)
src/app/actions.ts                     Authenticated Server Action to update or clear one day's weight while preserving its other Health metrics
src/app/runs/page.tsx                   Training journal: summary tiles, filters (?type=, ?alle=1: Alles, Wedstrijd = confirmed only, Te bevestigen = name-only race guesses with confirm buttons, Rustig, Lange duur, Interval), one compact row per run (date, race badge, short verdict tag, distance, time, pace, heart rate, load, half-marathon time at 21.0975 km, coloured stripe per run type, confirmed races green); coach text and 'Doe dit' live on the run page
src/app/stats/page.tsx                  Read-only "Cijfers" tab: colourful statistics overview (totals, per year/month, comparisons, trend, run days, records, fun facts) built from run-stats.ts; ?jaar=YYYY shows the wrap-up of one year (yearSlice), without it everything ever
src/app/goal/page.tsx                   "Kalender" tab: add-race button on top (?nieuw=1), a continuously scrolling strip of months, three in view (?maand=YYYY-MM first month shown, ?dag= selected day) with solid coral race days, selected-day panel, the written-out training schedule per week with the four paces, race list with countdown, target time, verdict and edit (?wijzig=id), preparation assessment
src/app/goal/actions.ts                Session-protected Server Actions for adding, editing and deleting saved races with validation and revalidation
src/app/runs/actions.ts                 Authenticated Server Actions: manual Strava sync (syncRunsAction) and setRunKindAction (writes activities.kind_override: race, not_race, easy, long, interval or cleared)
src/app/runs/[id]/page.tsx              Post-run coach: start/middle/finish/load story, body context card (morning before, load, morning after, Watch form), next step, adjustable chart and split tools Opens with RunHero (colour per run type, key figures, half-marathon time, badges) and KmBars (pace bars per km, heart-rate zones)
src/components/PrChart.tsx              Server-rendered SVG per PR distance (/stats): one column per year with runs, y-axis with times, faint dots = attempts, line = best of each year, dashed line = next round-time milestone (MILESTONES in run-stats.ts)
src/components/MonthStrip.tsx           Client scroller around the calendar months: continuous horizontal scroll (trackpad, swipe, mouse drag, arrows)
src/components/{AdviceCard,RaceCalendar,WeekStrip,TargetAdvice}.tsx
                                        Advice card/glance, calendar months (server-rendered links) and the dashboard week strip
src/components/AppLogo.tsx              Shared Pulse wordmark used throughout the UI
src/components/CoachNav.tsx             Client component: shared navigation (desktop top bar from 900px, floating bottom tab bar below, backup utility link and logout) for the five tabs Vandaag, Lichaam, Runs, Kalender, Cijfers (/vorm belongs to Lichaam); falls back to the pathname when no `active` is passed (loading.tsx); re-tapping the active tab scrolls to top
src/components/BackupManager.tsx        Client flow for encrypted download, backup inspection, pre-restore safety download and explicit restore confirmation
src/components/PullToRefresh.tsx        Pull-to-refresh for the authenticated app (touch, or a two-finger trackpad pull from the top on the Mac) (Strava sync at most every 2 min, then router.refresh); leaves charts, sliders, inputs and scrollable tables alone
src/components/{RunHero,KmBars}.tsx       Server components: coloured run head and kilometre bars with heart-rate zones (p-hero/p-km* in pulse.css)
src/components/RunLessonCard.tsx        Post-run coaching card: meaning, what to keep, what to improve (the next run lives only on the dashboard)
src/components/LiveCoachRefresh.tsx     Refreshes authenticated dynamic pages on focus and at most once a minute while visible
src/app/login/LoginForm.tsx             Client login form
src/components/GoalEditor.tsx           Client add/edit race form (controlled fields): target as total time in hour/min/sec with live reference and verdict
src/components/DataRefreshButton.tsx    Dashboard refresh that stays in the app: Strava sync, then router refresh with a three-step animation (no Shortcuts link)
src/components/TrendChart.tsx           Recharts ComposedChart (line/area; Area needs ComposedChart, not LineChart) with range-adaptive axes, optional manual Y-domain (chart-range.ts) and optional chartAside/chartFooter slots
src/components/WeightChartPanel.tsx     Active overview weight chart: draggable X (period) and Y (kg) sliders, period presets, raw/smoothed toggle, collapsed exact inputs; settings persist in localStorage (pulse.weight-chart.v1)
src/components/RangeSlider.tsx          Two-handle draggable/keyboard range slider (horizontal or vertical); handles stretch/shrink, the band pans
src/components/SplitAnalyzer.tsx        Client-side selection and analysis of detailed kilometer splits
src/components/RunCoach.tsx             Client-side per-kilometer/per-lap coach with selectable metric, adjustable X/Y axes and detailed table
src/components/RunDetailLoader.tsx      Fetches missing Strava activity detail once when a run detail page opens
src/components/RunTypeChoice.tsx           'Wat voor training was dit?': type chips (rustig, lange duur, training met snelle delen, wedstrijd, herstel automatisch) with the source of the current type, plus the question card when laps show a step change and nothing says if it was intended
src/components/RaceMarker.tsx           Mark a run as race / not a race on the run detail page
src/components/SplitsBackfill.tsx       Journal action to fetch missing detail for 20 recent historical runs at a time; runs near the half-marathon distance come first because only splits make the 21.0975 km time exact
src/components/SyncButton.tsx           Manual Strava sync on /runs
src/components/{InteractiveSpark,MetricExplorer}.tsx
                                        Lichaam page: shared period selector, pointer/touch readout per card, detail panel with large chart (7-day mean, normal band, baseline), explanation and tips
src/components/{BodyAlert,WeekChart,BalanceChart,DotTrend,ScatterLink,ResponseBars,RunBodyCard}.tsx
                                        Training × Health UI: body alert, Recharts week/balance charts, efficiency dots, correlation scatter, response bars, per-run body card
scripts/import-apple-health-export.mjs  One-off gap fill from an Apple Health export.zip: all 19 mapped metrics, fills only NULL columns (COALESCE, existing values win), same plausibility ranges/unit normalisation as the ingest route, steps/energy take the highest single source per day (no phone+watch double count); --dry-run prints counts only
public/icons/*                          App icon (progress ring + heartbeat + coral runner dot): SVG, PNG and maskable PWA icons, generated by scripts/generate-icons.mjs
docs/audit-2026-11-18.md                Security and logic audit report
public/favicon.ico                      Multi-size browser favicon
public/apple-touch-icon.png             Apple home-screen/bookmark icon
public/safari-pinned-tab.svg            Safari pinned-tab mask icon
.github/workflows/quality.yml           Audit, lint, typecheck, tests and build in CI (Node 24, dummy env vars)
docs/apple-shortcuts.md                 iPhone setup guide for the subscription-free Apple Shortcuts Health sync
tests/activity-raw.test.mjs             Sync upsert keeps detailed raw (splits) instead of overwriting it
tests/strava-api.test.mjs              API base URL, status-only failure logging and scope check
tests/backup-format.test.mjs            Encrypted archive format, validation and limits
tests/backup-restore.test.mjs           Snapshot and atomic restore against an isolated PostgreSQL
tests/sleep.test.mjs                    Sleep baseline, freshness and concern thresholds
tests/strava-id.test.mjs                Exact Strava ID selection and unsafe-number rejection
tests/security.test.mjs                 Shared-secret and bounded JSON-body regression tests
tests/activity-id.test.mjs              Internal activity-ID range regression test
tests/health-import.test.mjs            Health payload parsing and unit-normalization regression tests
tests/weight-correction.test.mjs       Weight correction date, operation and value validation
tests/insights.test.mjs                 Insight thresholds, staleness and recommendations
tests/recovery.test.mjs                 Recovery baseline/freshness/score regression tests
tests/half-marathon.test.mjs            Personal half-marathon phase and progression regression tests
tests/goal-plan.test.mjs                Goal input, four-week schedule, taper, low-base and recovery adjustments, DST date arithmetic
tests/run-analysis.test.mjs             Classification, pacing patterns, comparison, predictions and minimum-sample regression tests, race status (confirmed/probable/none)
tests/half-time.test.mjs                Half-marathon time from splits, fading pace, long runs, missing/broken splits, 18 km minimum
tests/run-visual.test.mjs              Kilometre bars, heart-rate zones and badge minimums
tests/run-story.test.mjs                Phase narrative and missing-split regression tests
tests/coach.test.mjs                    Weekly load confidence, missing Health data, post-run recovery and same-day timing regression tests
tests/coach-verdict.test.mjs            Judgment transitions and missing-data safeguards
tests/next-run.test.mjs                 Next run after a run today, short vs long run, body alerts (let-op/stop), active-plan session, no-runs start
tests/run-prescription.test.mjs        Zones need an effort, rest per run type, distance and pace after rest, restart after a break, faster second half only with evidence
tests/run-structure.test.mjs            Fast start, fast finish, tempo block with warm-up/cool-down, repeated blocks, gradual slide and lone km not structure, intent/ask flow, kind source and overrides, digest
tests/interval-session.test.mjs          Lap-based interval recognition, auto-lap/easy/irregular rejection, classification precedence, fade/hot-start/recovery verdicts, plan per weeks to the half
tests/run-lesson.test.mjs               Actionable lessons for fading, even and summary-only runs
tests/run-stats.test.mjs                Totals, minimum-sample comparisons, Amsterdam day boundaries, streaks, trend, records, landmarks and heatmap
tests/chart-range.test.mjs              Chart tick/label, saved-settings parsing and window resolution regression tests
tests/weight-periods.test.mjs            Period averages, stable threshold, minimum samples, latest measurement
tests/weight-trend.test.mjs            Smoothing dampens daily changes without adding unmeasured dates or bridging sparse gaps
tests/metric-guide.test.mjs              Personal-swing severity, badge labels, explanations without baseline and for stale data
tests/training-health.test.mjs         Load model, 28-day balance gate, baseline/stale handling, fitness windows, response profile, correlation minimums, body alert, run body context, readiness from the day before in own swings (run-day readings ignored)
tests/advice.test.mjs                  Recovery/weight/run advice tones, minimum samples, tip caps
tests/goal-time.test.mjs                Prediction minimum, best efforts, endurance margin, verdict levels, exact target time
tests/goal-stability.test.mjs          500 seeded random situations (schedule, next run, advice never break) and target-pace rules
tests/race-calendar.test.mjs           Month grid shape, month navigation and validation, entries per day
vercel.json                             Daily cron hitting /api/strava/sync (05:00 UTC)
drizzle.config.ts                       Points at src/db/schema.ts, reads DATABASE_URL
```

Tests are plain `node --test` `.mjs` files that import the TypeScript sources directly (Node 24 type stripping); keep new pure logic in `src/lib/*` so it stays testable this way.

When you add a file that a future agent would need to know about to orient itself (new route, new table, new page), update this list in the same change. An out-of-date file list is worse than none — don't let this section rot again.

## One place per fact

Tell the user something once. The dashboard owns the next run, the alert and the body tiles; /vorm and /lichaam own the detail behind those tiles and must not repeat each other's metrics (weight, VO2max, sleep each have one home); the run page owns the lesson and the per-kilometre analysis; /runs is a plain list. Before adding a block, check that no other page or card already says it. Copy is short and direct: no filler subtitles, no lecturing, no restating a number that is already on screen. Owner's rule: show figures as label/value tiles (`p-facts`), not as sentences; add text only when it tells the user to do something; hide blocks that have no data. Playful statistics on /stats ("Gek maar waar") are wanted and are openly approximate (≈).

## UI conventions: iPhone, iPad and dark mode

The app is used mostly as an iOS home-screen web app. Keep these rules when you touch any UI:

- **Layers.** `pulse.css` and `globals.css` hold the design system, `ios.css` is the device layer loaded after them, `dark.css` is generated and loaded last (`layout.tsx` import order matters). Put touch, safe-area and breakpoint behaviour in `ios.css`, never in the page components.
- **Navigation.** Top bar from 900px, floating tab bar below. The 700px breakpoint in `pulse.css` still drives phone layouts; do not move the nav switch back to 700px (iPad portrait would get a cramped top bar).
- **Touch.** Interactive elements are at least 44px high under `@media (pointer: coarse)`, give pressed feedback with `:active`, and hover effects are neutralised under `@media (hover: none)`. Every `input`, `select` and `textarea` is 16px on touch; anything smaller makes iOS zoom the page on focus.
- **Keyboards.** Use `inputMode="decimal"` for numbers with a comma. The iOS numeric keypad has no colon, so a `m:ss` pace field must stay `inputMode="text"`. No `autoFocus` on touch screens (the keyboard covers the page).
- **Viewport.** `viewport-fit=cover` is on, so use `env(safe-area-inset-*)` for anything fixed or edge-to-edge, and `dvh` instead of `vh` for full-height shells.
- **Gestures.** `PullToRefresh` must keep ignoring elements that scroll or drag on their own (charts, `RangeSlider`, inputs, scroll tables). When you add such an element, add its selector to `OWN_GESTURE`.
- **Colours.** Write colours only in the light stylesheets, then run `npm run theme:generate` and commit `dark.css`. Role is derived from the property: `background*` goes deep, `color`/`fill`/`stroke` goes light, `border*` becomes a hairline. Use `var(--…)` tokens (not hex) in TSX and Recharts props so dark mode reaches them; the only hand-written dark values are the root tokens and Recharts overrides in `scripts/generate-dark-css.mjs`.
- **Contrast.** Dark text on a light fill is fine, white text on a mid-tone fill stays white. Check both schemes visually before merging; the test only covers a few pastel pairs.
- **What colours mean on runs.** Stripe and run head: confirmed race green, name-only race guess coral, easy blue, long purple, interval amber. Half-marathon time: gold = really run (from km splits), purple = estimate (from 18 km only; never extrapolate shorter runs). Kilometre bars: green faster than the run's average, blue around it, orange slower. These are the owner's choices; keep them.
- **Launch images.** Changing the logo or page colours means re-running `python3 scripts/generate-splash.py` (needs Pillow) and keeping `SPLASH_DEVICES` and the Python `DEVICES` list identical.
- **Previewing without real data.** The local sandbox has no database. To look at pages, preload a script (`NODE_OPTIONS=--require …`) that answers the Neon HTTP `/sql` fetch with synthetic rows, and sign a session cookie with `jose` and the dummy `SESSION_SECRET`. Never put real values in such a script.

## Upcoming: Strava API base URL (early 2027)

Strava emailed (received December 2026) that the data API moves to `https://v3.api.strava.com` in **early 2027**. No date yet; Strava will announce it. The earlier announcement (`https://api-v3.strava.com` from 4 January 2027) is withdrawn: never deploy that host, even if Strava's online changelog still shows it.

- Until Strava confirms the date, keep `https://www.strava.com/api/v3`.
- Change only `STRAVA_API_BASE_URL` in `src/lib/strava-api.ts` (and its test). OAuth stays on `https://www.strava.com/oauth/*` unless Strava says otherwise.
- After the switch: deploy, run a manual sync and open a run whose detail is not loaded yet, then remove this section.

Open risks from Strava's API Policy (effective 1 June 2026), not resolved in code; read the policy before relying on this summary:

- Standard Tier apps require an active Strava subscription.
- Section 6.2 limits caching of Strava data to 7 days and states no exception for your own data; this app keeps the full history and never removes runs deleted on Strava. Do not change that behaviour without asking the owner.
- Section 5.3 forbids using Strava data in AI applications. Do not add an AI coaching layer on Strava data.

## Data definitions and timezone policy

- `activities.start_date` is stored `timestamptz` — always in UTC as returned by Strava. Convert to local time (`Europe/Amsterdam`, via `src/lib/format.ts`) only at render time, never at write time.
- `health_metrics.date` is a plain `date` (no timezone) representing a **calendar day reported by the iPhone source**. Apple Shortcuts sends an explicit local `yyyy-MM-dd` string; Health Auto Export supplies its device-local date. Do not reinterpret either through a timezone conversion — treat the string as already being the correct local day and only use string comparison, not local/UTC date arithmetic that could shift it across a day boundary.
- `training_goals.race_date` is also a plain local calendar date, chosen by the user. The single goal row has `id = 1`; dates for race planning use Europe/Amsterdam and UTC-noon calendar arithmetic, so daylight-saving transitions cannot shift the target day. Goal edits never change imported Strava or Apple Health rows.
- Cumulative metrics (steps, active energy, exercise minutes, daylight minutes) are **summed** per calendar day. Resting HR, HRV, one-minute cardio recovery, walking heart-rate average, oxygen saturation, respiratory rate, walking speed/steadiness and the running-form metrics (power, stride length, vertical oscillation, ground contact time) are **averaged**. VO2 max, weight and six-minute-walk distance take the **last** chronological value. Values outside the plausibility ranges in `health-import.ts` are rejected. This mapping lives in `HEALTH_METRIC_MAP` in `src/lib/health-import.ts` — if you add a metric, decide its aggregation deliberately and document it there, don't default to "last" out of laziness.
- Apple Shortcuts sends already aggregated daily values in kcal/kg and the other documented canonical units. Legacy Health Auto Export samples are aggregated server-side; `active_energy` is normalized from kJ to kcal and weight from lb/lbs to kg in `src/lib/health-import.ts`. New units need explicit tests before import.
- Sleep: only time actually asleep is imported (`asleep_minutes` or `sleep_hours` into `health_metrics.sleep_hours`, last value per day, 0.5–16 h) and analysed by `src/lib/sleep.ts`. `InBed` registrations are not sleep. `sleep_score` is a legacy column; never compute an artificial score.
- `activities.raw` holds the Strava JSON for a run. `/api/strava/activity/[id]` stores the *detailed* activity with an internal `_coach_detail_loaded` marker, including any `splits_metric`, `laps` and `best_efforts` supplied by Strava. `syncStravaRuns()` writes the *summary* activity via `preserveDetailedRaw()` (`src/lib/activity-raw.ts`): existing detail is merged with refreshed summary keys, including when Strava supplied no splits. Otherwise the summary replaces raw. See Gotcha 10. No schema change is required.
- Strava activity and athlete identifiers use `id_str` as the authoritative value. `stravaObjectId()` accepts an older numeric `id` only when it is a safe JavaScript integer. The full sync resolves every run ID before any upsert or deletion, so an unusable ID cannot trigger history reconciliation. Both external ID columns already use `text`; the app's own serial `activities.id` is a signed 32-bit internal key and must be parsed with `parseActivityId()` before a query.
- `training_goals.target_time_s` is the total target time as typed (nullable for older races); `target_pace_sec_per_km` is derived from it for the training plan. Read the time through `raceTimeS()`.
- All distances in the DB are meters; pace is precomputed at ingest as `avg_pace_min_per_km`. Don't re-derive pace from raw Strava fields in the UI layer — use the stored column so there's one source of truth.

## Minimum sample size for insights

Any feature that surfaces a trend, average, correlation, or "insight" must not present a computed value derived from fewer than **3 data points** as if it were meaningful. Below that threshold, show the raw values or an explicit "not enough data yet" state instead of an average/trend line. This matters even more if an AI advice layer is added — a coaching suggestion based on one anomalous measurement is worse than no suggestion.

## Security rules (non-negotiable)

- **Never log health data.** No `console.log`/`console.error` of request bodies, parsed metric values, or DB rows from `health_metrics` or `activities.raw`, in any route, script, or debug output — including while diagnosing the "ingest silently produces zero rows" gotcha below. If you need to inspect a payload, inspect its *shape* (metric names, point counts, date ranges) — never its values — and never paste real values into commit messages, PR descriptions, or chat output.
- **Never bypass or remove auth checks.** Dashboard pages and user-triggered mutations require a valid signed session. `/api/strava/sync` requires `CRON_SECRET`; `/api/health/ingest` requires `HEALTH_INGEST_SECRET`. Every check must fail closed when its environment variable is absent.
- `src/proxy.ts` is only an optimistic first gate. Every private Server Component page, Server Action and Route Handler must check the signed session before reading private data or mutating state. Pages use `requirePageSession()` before any database query.
- Keep the Strava OAuth `state` validation and short-lived HttpOnly cookie intact. The callback must require both a logged-in session and a matching state value.
- Never commit `.env.local`, real secret values, or real health/activity data into the repo, a commit message, or a memory/scratch file. `.env.local.example` documents shape only, no real values.
- Don't add a dependency that phones home with request/response data (analytics SDKs, error-reporting tools that capture payloads) without explicit user sign-off — this app's request bodies contain health data.

## Allowed error messages and logging

- API routes may log operational metadata: which route ran, HTTP status returned, row counts (`upserted`, `synced`), timing, and non-sensitive error messages (e.g. "Strava token refresh failed: 401" is fine; the token value itself is not).
- Never include token values, health metric values, or activity `raw` JSON in a thrown error, a `NextResponse.json({ error })` body, or a log line. If an error needs the payload for debugging, redact values and keep only structure (field names present, point counts).
- User-facing errors (rendered on pages) should be generic ("Kon gegevens niet laden") — don't leak stack traces or DB error text to the browser.

## Migration policy

- Schema changes go through `src/db/schema.ts` + `npm run db:push` (direct push, no migration files currently in use — `db:generate` exists but isn't part of the workflow yet). If you introduce migration files, say so explicitly and update this section.
- Every new column used in an `onConflictDoUpdate` upsert needs an explicit `uniqueIndex` in the schema, added and pushed *before* the upsert code is tested — see the `strava_tokens.athlete_id` incident in the gotchas below.
- Never run `db:push` against production data without checking `git status`/thinking about whether the change is destructive (dropping/renaming a column drops data on Neon). For anything beyond an additive column, confirm with the user first — this is a live single-copy database, not a throwaway dev DB.
- `npm run db:push` needs `.env.local` loaded explicitly: scripts use `node --env-file=.env.local ./node_modules/.bin/drizzle-kit ...`. `NODE_OPTIONS='--env-file=...'` does not work (Node disallows `--env-file` inside `NODE_OPTIONS`).

## Required checks before calling anything done

Run all of these, in order, before telling the user a change is finished:

1. `npm audit --omit=dev --audit-level=high`
2. `npm run lint`
3. `npm run typecheck`
4. `npm test`
5. `npm run build` (a change that passes lint can still fail the production build)
6. Preview check: for anything touching a page or API route, actually load it and exercise the changed path. UI changes need the golden path plus the obvious auth/empty/error edge case.
7. Explicit database/privacy impact review: if the change touches `src/db/schema.ts`, any `onConflictDoUpdate`, the ingest route, or anything that logs/serializes a payload, state plainly what the DB/privacy impact is.

## Definition of done

A change is done when: audit, lint, typecheck, tests and build pass; it has been committed on a feature branch, reviewed through a pull request, merged into `main`, deployed to production, and the changed behavior has been verified on the live URL; CI is green; any schema change has the required constraints and is applied to the live Neon database; no health data or secrets appear in logs/errors/commits; and both README.md and this architecture list are current. If a live integration cannot be exercised, report that limitation explicitly and do not describe the task as fully complete.

**Standing instruction from the owner (explicit, applies to every task):** the agent changes every layer of the stack itself and always carries a task to the very end with all its changes: code, tests, docs, generated assets (icons, splash, dark.css), the live Neon schema (additive changes are applied by the agent, e.g. through the Neon MCP tools `run_sql`; the HealthTracker database is the Neon project `Healt_Tracker_db`; verify the table first), PR, merge to `main`, Vercel deploy, alias check and a live smoke check. Do not hand steps back to the owner ("run db:push", "merge it yourself") and do not stop at a pushed branch. Destructive schema changes (drop, rename, retype) still need explicit sign-off first. If this instruction is ever missing from the agent instructions, it must be restored here and in README.md.

The standing user preference for this repository is **always carry implementation work through to live production**, unless the user explicitly asks for a local-only prototype, analysis, or draft. "Done" and "klaar" therefore include PR, merge, CI, Vercel deployment and a live smoke check; they never mean only that files were edited locally.

## Autonomy boundary — when you may finish without asking

You may complete and consider "ready" a change that passes the required checks and CI, has been checked in a preview/dev server, and has no database schema impact beyond a straightforward additive column with its unique index in place.

You must stop and get explicit sign-off before finishing, even if all checks pass, when the change: modifies `src/db/schema.ts` in a way that could drop or reinterpret existing data (renamed/removed/retyped column); changes what gets logged or how a secret/header check works; adds a new endpoint that writes to the database; or touches anything under Security rules above. A local green build is not equivalent to green CI and a privacy review, so don't treat it as license to merge or deploy a database/privacy-sensitive change.

## Deploy and rollback

- Deploys are automatic on push to `main` via Vercel's GitHub integration — pushing to `main` is a production deploy, not a neutral git operation. Never push a change that has not been through the checks above.
- Canonical public production URL: `https://health-tracker-mu-six.vercel.app`. The `main` alias `https://health-tracker-git-main-bevertje.vercel.app` must resolve to the same deployment. After every deploy, inspect both aliases; a successful Vercel build does not guarantee that a manually managed alias moved with it.
- Verify the deployment identity with `npx vercel inspect <url>` and then exercise the changed public route or asset. Vercel CLI may print a harmless cache-update `EPERM` after returning valid deployment data in this sandbox; judge the deployment from the fetched ID/status and the live request, not that local cache write.
- Cron (`vercel.json`, daily Strava sync at 05:00 UTC) redeploys with the app; no separate step needed.
- Rollback: use the Vercel dashboard ("Instant Rollback" to a previous deployment) rather than force-pushing or reverting commits under time pressure — it's faster and doesn't touch git history. Only fall back to a `git revert` + push if the bad deploy also needs to be removed from history (e.g. it committed a secret).
- A schema migration is not automatically rolled back by an app rollback — if a deploy that included a `db:push` needs to be undone, the schema change needs its own explicit reversal; check what changed in `src/db/schema.ts` before assuming a Vercel rollback alone fixes it.

## Environment variables

| Var | Source | Notes |
|---|---|---|
| `DATABASE_URL` | Vercel's Neon integration (Storage tab) | Pulled locally via `vercel env pull .env.local` |
| `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` | strava.com/settings/api | Set in both `.env.local` and Vercel project settings |
| `CRON_SECRET` | Manually generated random string | Protects `/api/strava/sync` |
| `HEALTH_INGEST_SECRET` | Manually generated random string | Protects `/api/health/ingest`; must match the Apple Shortcut header (and any legacy Health Auto Export config) |
| `APP_PASSWORD` | Manually generated, minimum 16 characters | Single-user login; use a unique value |
| `SESSION_SECRET` | `openssl rand -base64 32` | Signs seven-day HttpOnly sessions; minimum 32 characters |

`.env.local` is gitignored except `.env.local.example` (shape only, no real values).

## Commands

```bash
npm run dev          # local dev server
npm run build        # production build
npm run lint          # eslint
npm run typecheck     # TypeScript without emitting files
npm test              # regression tests
npm run icons:generate # redraw the app icons
npm run theme:generate # regenerate src/app/dark.css after changing light colours
npm run db:push       # push schema changes to Neon
npm run db:generate   # generate SQL migration files (not currently used)
npm run db:studio     # Drizzle Studio GUI against the live DB
```

## Gotchas / non-obvious things

1. **`db:push` needs `.env.local` loaded explicitly** — see Migration policy above.
2. **Neon connection is HTTP, not a pool.** One-shot HTTP queries via `@neondatabase/serverless` + `drizzle-orm/neon-http`. Don't assume a long-lived connection or multi-statement transaction.
3. **Strava's "Authorization Callback Domain" supports one domain at a time.** It currently points at the Vercel deployment domain. Testing OAuth against `localhost` requires switching it back at strava.com/settings/api first.
4. **Every upsert-by-column needs a matching `uniqueIndex`.** Hit `NeonDbError: there is no unique or exclusion constraint matching the ON CONFLICT specification` before when `strava_tokens.athlete_id` lacked one.
5. **Vercel CLI is a local devDependency, not global** (global install fails with `EACCES`, no sudo on this machine). Always invoke via `npx vercel ...`.
6. **`vercel link` / `vercel env pull`** is the only path to a local `DATABASE_URL` — the DB was provisioned through Vercel's Storage tab, not neon.com directly, so there's no separate manual Neon dashboard step.
7. **If ingest silently produces zero rows**, inspect the payload's *shape* (metric names present, point counts, date range) — never its values, see Security rules — before assuming the DB or auth is broken.
8. **Vercel aliases can become stale.** The production deployment and `git-main` alias have diverged before. Compare deployment IDs after each merge and explicitly repair the alias before calling the work live.
9. **Only time asleep counts as sleep.** Without sleep phases from the Watch the field stays empty; never substitute time in bed.
10. **Sync must not clobber detailed splits.** The sync only has summary activities; writing `raw: <summary>` directly in the `onConflictDoUpdate` set would wipe `splits_metric` fetched via `/api/strava/activity/[id]` (this happened until the fix). Always set `raw` through `preserveDetailedRaw(activities.raw)`. Side effect: detail-only keys can go stale if an activity is edited/cropped on Strava after its detail was fetched — re-fetch detail on the run page to refresh them.
11. **The refresh button never opens Shortcuts.** A web app cannot read Apple Health or start a Shortcut in the background, so `DataRefreshButton` only syncs Strava and re-reads the database with a step animation. Health data arrives through iPhone automations (`docs/apple-shortcuts.md`, step 6).
12. **Local branches can be stale.** PRs are squash-merged; always branch from a fresh `origin/main`, not from an old `codex/*` or `claude/*` branch.
13. **`dark.css` is generated; a stale file fails `npm test`.** Edit colours in the light CSS, then `npm run theme:generate`. Never patch `dark.css` by hand, the next run overwrites it.
14. **`pkill -f "next start"` kills your own shell** when the pattern appears in the command line. Free the preview port with `fuser -k 3111/tcp` instead.
15. **iOS caches launch images per home-screen install.** After changing `public/splash`, the app has to be removed and added to the home screen again before the new image shows.
16. **Fixed elements and `fullPage` screenshots.** The floating tab bar is `position: fixed`, so full-page screenshots show it in the middle of the page. Judge the bar from viewport-sized shots.

## Not built yet (known gaps)

- No manual light/dark switch (the system setting decides), no iOS Dynamic Type support (fixed px sizes), launch images exist for portrait only, and white text on the coral fills (`.st-persona`, `.st-delta-down`) is 2.9:1 in both schemes.
- No AI-generated coaching/advice layer; current insights are deliberately rule-based observations (see also the Strava AI restriction above).
- Health payload parsing, unit conversion and insight rules have synthetic regression tests. Never add real health values as fixtures.
- Database changes still use direct `db:push`; versioned migrations and a tested provider-level Neon restore procedure remain future work. The app's portable encrypted backup restore is covered by an isolated PostgreSQL integration test.
- `health_metrics.sleep_score` and `.raw` are legacy columns and are not populated.
- Cardio recovery and walking heart-rate insights remain unavailable until enough daily samples have accumulated.
- The 11 extended Health metrics (oxygen saturation … ground contact time) are shown on `/lichaam` and feed the body alert, but stay empty until the Shortcut sends them.
- `buildInsights()` in `insights.ts` is not rendered anywhere since the redesign; `training-health.ts` supersedes it for the Health links.
- The basic Apple Shortcut sends the eight core metrics plus time asleep. Running power, stride, ground contact, vertical oscillation, exercise minutes, respiratory rate and oxygen saturation are accepted by the ingest route but arrive only via the one-off export script; see `docs/apple-shortcuts.md` for the optional extension.
