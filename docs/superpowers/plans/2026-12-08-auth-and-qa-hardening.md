# Auth Hardening, PocketBase v0.22.57 Fixes & Live QA Remediation Plan

> **For agentic workers:** Implementing via native task-by-task execution (`executing-plans`) with fresh verification after each milestone. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve all 4 approved authentication/security/session/mobile workstreams from the design spec plus every functional/UI bug surfaced during live QA testing on `https://43.156.236.102/applyflow/`, then verify live authenticated user login on VPS.

**Architecture:** Align PocketBase server hooks and migration `1710000013` strictly to `v0.22.57` APIs (`$apis.requestInfo(ctx)` and `$security`/`RFC 2104` pure-JS HMAC for Telegram), isolate Gmail OAuth into backend state-signed code exchange routes targeting `gmail_connections` only, replace `LocalAuthStore` with tab-safe `ApplyFlowAuthStore` paired with `::guest` / `::user_<id>` `localStorage` scoping, add Capacitor `@capacitor/browser` + `@capacitor/app` deep links, and repair dashboard/studio/notification UI defects.

**Tech Stack:** PocketBase `v0.22.57` (Go + Goja JSVM), React 18, TypeScript 5.5, Vite 5, Tailwind CSS, Capacitor 6, Node Test Runner (`node --experimental-strip-types --test`).

**Spec:** `docs/superpowers/specs/2026-12-08-auth-hardening-design.md`

## Global Constraints

- PocketBase binary is pinned to `PB_VERSION=0.22.57` (never use `e.auth`, `"_superusers"`, `InternalServerError`, `record.setRandomPassword()`, or `$apis.recordAuthResponse(e, ...)` without `$app`).
- Frontend requests to PocketBase on subpath `/applyflow-pb` MUST use `pb.send(...)` or `pb.buildUrl(...)` (no hardcoded root `/api/...`).
- Zero em-dash or en-dash characters anywhere in added/modified code, comments, UI text, or docs.
- Never write user passwords, tokens, or secrets into repository files, `localStorage`, or tests.
- All changes must pass `npm run typecheck`, `npm run test`, `npm run build`, and `npx cap sync` cleanly.

## Review Focus

1. Users created via PocketBase Admin with 8 or 9 character passwords and `name` set (`displayName` empty) must log into Cloud without client-side length rejection or blank header name.
2. Opening a second browser tab when `Remember me` is unchecked must never log out the original tab's `sessionStorage` auth session, and JWT must never touch `localStorage` when `Remember me` is unchecked.
3. Connecting Gmail OAuth (`connectGmailWithOAuth`) must never alter `pb.authStore.model` or `pb.authStore.token` for the logged-in CRM user, and must reject unauthenticated or forged `state` callbacks.
4. Cloud logout (`clearSession`) must wipe `::user_<id>` cached records and legacy un-prefixed keys so zero data leaks into `::guest` Mode Lokal or another Cloud account, while exiting Mode Lokal preserves `::guest`.
5. `AI Agent Studio` (`/rank`), `Dasbor Utama` priority/status/salary aggregation, `NotificationCenter` drawer, `Ubah Avatar`, and empty-query `Job Hunter`/`Auto Job Scout` must handle single-value salaries (`salaryMax === 0`), empty skill lists, and zero-record states gracefully without blank panels or horizontal clipping.

---

### Task 1: Schema Hardening Migration `1710000013` & Stronger Validators

**Files:**
- Create: `pocketbase/pb_migrations/1710000013_auth_and_update_rule_hardening.js`
- Modify: `pocketbase/pb_schema.json`
- Modify: `scripts/validate-schema.mjs`
- Modify: `frontend/src/lib/__tests__/pb-schema-alignment.test.ts`

- [ ] **Step 1:** Update `frontend/src/lib/__tests__/pb-schema-alignment.test.ts` and `scripts/validate-schema.mjs` to assert:
  - `users` collection has no top-level `manageRule`, `options.manageRule === null`, `createRule` guards `role`, and `updateRule` guards `@request.data.role:changed = false`, `@request.data.lastBriefingAt:changed = false`, `@request.data.telegramDeliveryStatus:changed = false`.
  - `users.avatar` `mimeTypes` excludes `image/svg+xml`.
  - All 13 base collections enforce all 5 rules (`listRule`, `viewRule`, `createRule`, `updateRule`, `deleteRule`) with `@request.auth.id != ""` and `owner = @request.auth.id`, plus `@request.data.owner:changed = false` on all 13 `updateRule`s and relation-owner update checks.
- [ ] **Step 2:** Run `node scripts/validate-schema.mjs` to verify it fails before migration/schema updates.
- [ ] **Step 3:** Create `pocketbase/pb_migrations/1710000013_auth_and_update_rule_hardening.js` (idempotent up & down migration) and apply matching updates in `pocketbase/pb_schema.json` (including registering `idx_users_email` & `idx_users_telegram_chat` on `users.indexes`).
- [ ] **Step 4:** Run `node scripts/validate-schema.mjs` and `pb-schema-alignment.test.ts` to verify PASS.

### Task 2: PocketBase `v0.22.57` Hook Fixes, Telegram Crypto, Capabilities & Isolated Gmail OAuth

**Files:**
- Modify: `pocketbase/pb_hooks/main.pb.js`
- Create: `frontend/src/lib/telegram-widget-verify.ts` (mirrored reference verifier for unit tests)
- Modify: `.env.example`
- Modify: `scripts/validate-auth-config.mjs`
- Modify: `frontend/src/lib/__tests__/production-readiness.test.ts`

- [ ] **Step 1:** Add failing assertions in `scripts/validate-auth-config.mjs` and `production-readiness.test.ts` verifying:
  - Zero `e.auth` or `_superusers` or `InternalServerError` or `setRandomPassword` in `pocketbase/pb_hooks/main.pb.js`.
  - Presence of `GET /api/junction/auth/capabilities`, `POST /api/junction/gmail/oauth/init`, `GET /api/junction/gmail/oauth/callback`, `onRecordAfterAuthWithOAuth2Request`, `onMailerBeforeRecordVerificationSend`, `onMailerBeforeRecordResetPasswordSend`, `$apis.recordAuthResponse($app,`, and `TELEGRAM_BOT_TOKEN` NOT in `junctionGetEncryptionKey`.
- [ ] **Step 2:** Run `node scripts/validate-auth-config.mjs` to verify it fails before edits.
- [ ] **Step 3:** Update `pocketbase/pb_hooks/main.pb.js`:
  - Add `junctionGetActor(e)` (`$apis.requestInfo(ctx)`) and replace every `e.auth` / `"_superusers"` usage.
  - Fix `junctionGetEncryptionKey()`, remove plaintext fallback in `gmail_connections` hook, sanitize `accessToken`/`refreshToken` on `gmail_connections` Create/Update too, fix `briefingHour === 0`, fix `$http.send` `body` on `application_events`, escape invite email HTML, validate `botToken` format in `/api/junction/telegram/send`.
  - Add pure-JS RFC 6234 SHA-256 + RFC 2104 HMAC-SHA256 helper and rewrite `POST /api/junction/telegram` for `v0.22.57` (`ApiError`, `$apis.recordAuthResponse($app, e, record, "email")`, `setPassword`, `telegramChatId`).
  - Add `GET /api/junction/auth/capabilities`, `onRecordAfterAuthWithOAuth2Request`, mailer verification/reset subpath hooks (`PUBLIC_APP_URL` / `APP_URL`), and server-side Gmail OAuth flow (`POST /api/junction/gmail/oauth/init` + `GET /api/junction/gmail/oauth/callback` + UTC expiry date parsing in `junctionRefreshGmailAccessToken`).
  - Document `PUBLIC_APP_URL` in `.env.example`.
- [ ] **Step 4:** Add unit tests checking pure-JS SHA-256 + HMAC-SHA256 output against Node's native `crypto.createHash`/`createHmac` using Telegram's official raw-32-byte key algorithm. Run `npm test` to verify PASS.

### Task 3: Tab-Aware `ApplyFlowAuthStore`, Total `storage-scope` Separation, URL Token Parser & Hook Deduplication

**Files:**
- Create: `frontend/src/lib/storage-scope.ts`
- Create: `frontend/src/lib/auth-url.ts`
- Modify: `frontend/src/lib/pocketbase.ts`
- Modify: `frontend/src/lib/telegram-briefing.ts`
- Modify: `frontend/src/components/AuthGate.tsx`
- Modify: `frontend/src/hooks/*.ts` (all `localStorage`-backed data hooks)
- Modify: `frontend/src/lib/data-transfer.ts`
- Modify: `frontend/src/features/notifications/NotificationCenter.tsx`
- Modify: `frontend/src/features/search/GlobalSearchModal.tsx`
- Modify: `frontend/src/features/onboarding/OnboardingWizardModal.tsx`
- Create: `frontend/src/lib/__tests__/auth-hardening.test.ts`

- [ ] **Step 1:** Write unit tests in `frontend/src/lib/__tests__/auth-hardening.test.ts` covering:
  - `ApplyFlowAuthStore` (`remember: true` writes to `localStorage`, `remember: false` writes to `sessionStorage` only without overwriting `localStorage`, tab-2 reads do not wipe tab-1).
  - `scopedStorageKey`, `clearScopedCache`, Cloud logout wiping `::user_<id>` + legacy global keys while leaving `::guest` intact when exiting Mode Lokal.
  - `parseAuthUrlAction` for `?verify=`, `?verification_token=`, `#/confirm-verification/...`, `?reset=`, `?reset_token=`, `#/confirm-password-reset/...`, `#/privacy`, `#/terms`, `#/help`, and Gmail OAuth callback params.
- [ ] **Step 2:** Run the new test file to confirm it fails before implementation.
- [ ] **Step 3:** Implement `storage-scope.ts`, `auth-url.ts`, `pocketbase.ts` (`ApplyFlowAuthStore`, `setSessionPersistence`, `getSessionPersistenceMode`, `clearSession`, `enterLocalMode`, `exitLocalMode`, `isLocalModeFlag`), update `AuthGate.tsx` (`authRefresh`, persisted local-mode session flag, unauthenticated legal modal/route trigger), fix `telegram-briefing.ts` (`pb.send`), and wire `scopedStorageKey` + `authUserId` dependency + `{ requestKey: null }` across data hooks and components.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck` to verify PASS.

### Task 4: `AuthScreen`, Capability-Aware Social Login, Isolated Gmail OAuth Hook & Settings/TopBar Polish

**Files:**
- Modify: `frontend/src/components/AuthScreen.tsx`
- Modify: `frontend/src/hooks/useRecruitmentNotifications.ts`
- Modify: `frontend/src/components/layout/TwentyTopBar.tsx`
- Modify: `frontend/src/components/layout/TwentySidebar.tsx`
- Modify: `frontend/src/features/settings/SettingsView.tsx`
- Modify: `frontend/src/features/settings/tabs/SettingsAccountTab.tsx`
- Modify: `frontend/src/features/settings/tabs/SettingsSecurityTab.tsx`
- Modify: `frontend/src/features/settings/tabs/SettingsIntegrationsTab.tsx`
- Modify: `frontend/src/features/settings/tabs/SettingsDataTab.tsx`
- Modify: `frontend/src/features/settings/tabs/SettingsAboutTab.tsx`

- [ ] **Step 1:** Update `AuthScreen.tsx`: unblock Login for valid < 10 char existing accounts (`!email.trim() || !password`), localize errors cleanly, remove `'2fa'` simulation, fetch `listAuthMethods()` + `/api/junction/auth/capabilities` and render only live configured providers, wire `parseAuthUrlAction` + `history.replaceState`, wire Privacy/Terms/Help modal before login.
- [ ] **Step 2:** Update `useRecruitmentNotifications.ts` (`connectGmailWithOAuth`) & `SettingsIntegrationsTab.tsx` to use `/api/junction/gmail/oauth/init` popup/`Browser.open` + `postMessage`/deep-link listener (zero mutation to `pb.authStore`).
- [ ] **Step 3:** Fix `TwentyTopBar.tsx` (interactive `'Mode Lokal'` exit/login button), `TwentySidebar.tsx` (`displayName || name || email`), `SettingsView.tsx` (replace nested `<main>` with `<section>`, sync `displayName || name`), `SettingsAccountTab.tsx` (working `"Ubah Avatar"` upload + 10-char password + confirm field), `SettingsSecurityTab.tsx` (real persistence label + verification badge/resend + local-mode switch CTA), `SettingsDataTab.tsx` (`Browser Local Storage (Offline)` when offline + full `clearScopedCache()`), `SettingsAboutTab.tsx` (`ApplyFlow` & `Service Worker v4 (Network-First Navigation)`).
- [ ] **Step 4:** Run `npm run typecheck` and `npm test`.

### Task 5: Mobile Capacitor Native Plugins & Deep Links

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `frontend/src/lib/capacitor-auth.ts`
- Modify: `frontend/src/main.tsx`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Modify: `ios/App/App/Info.plist`
- Modify: `.github/workflows/build-and-sync-vps.yml`

- [ ] **Step 1:** Install `@capacitor/browser@^6.0.0` and `@capacitor/app@^6.0.0` at root `package.json` cleanly; re-verify `patch-capacitor-tar.mjs` compatibility.
- [ ] **Step 2:** Implement `frontend/src/lib/capacitor-auth.ts` (`Browser.open`, `App.addListener('appUrlOpen')` dispatching `auth-url-action` / `gmail-oauth-callback`), update `frontend/src/main.tsx` to skip `sw.js` when `Capacitor.isNativePlatform()`, add deep-link scheme `com.applyflow.app` in `AndroidManifest.xml` and `Info.plist`, and wire `capacitor-auth.ts` into `AuthScreen.tsx` OAuth (`urlCallback`) and `useRecruitmentNotifications.ts`.
- [ ] **Step 3:** Build web bundle (`npm run build`), run `npx cap sync android` & `npx cap sync ios`, and confirm synced `capacitor.plugins.json` includes `@capacitor/app` and `@capacitor/browser`.

### Task 6: Live QA Bug Fixes (`AI Studio`, `Dasbor Utama`, `Statistik Karier`, `NotificationCenter`, Overflow/Copy)

**Files:**
- Modify: `frontend/src/features/ai-agent-studio/AiAgentStudioView.tsx`
- Modify: `frontend/src/features/cockpit/JobSeekerCockpitView.tsx`
- Modify: `frontend/src/features/cockpit/CansaasAnalyticsBento.tsx`
- Modify: `frontend/src/features/cockpit/PriorityActionList.tsx`
- Modify: `frontend/src/features/cockpit/OfferComparatorSnapshotWidget.tsx`
- Modify: `frontend/src/features/analytics/AnalyticsView.tsx`
- Modify: `frontend/src/features/job-scout/AutoJobScoutView.tsx`
- Modify: `frontend/src/lib/job-hunter.ts`
- Modify: `frontend/src/features/search/GlobalSearchModal.tsx`
- Modify: `frontend/src/features/recruitment-inbox/RecruitmentInboxView.tsx`
- Modify: `frontend/src/styles.css`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1:** Fix `AiAgentStudioView.tsx` starter templates on `"Muat Template Contoh JD"`, guard empty `/rank` submissions, add Back button & clear empty state on Step 2, and allow wrapped `.studio-stepper` buttons without clipping.
- [ ] **Step 2:** Fix `CansaasAnalyticsBento.tsx` (`Wishlist` & `Viewed` counted in `Status Lamaran` donut; `Sebaran Prioritas` focus metric accurate & non-zero for `Wishlist`/urgent follow-ups), `PriorityActionList.tsx` & `OfferComparatorSnapshotWidget.tsx` & `AnalyticsView.tsx` (`salaryMax || salaryMin` single-value handling without `Rp 0`), `JobSeekerCockpitView.tsx` (honest `Mode Lokal (Offline)` badge).
- [ ] **Step 3:** Move modals & `<NotificationCenter />` in `App.tsx` outside `<AppShell>` so `fixed` `z-50` drawer renders reliably above `<main>` and add dark-mode styling for `.drawer` / `.overlay`; fix `+ Tambah Platform Kustom` double plus & empty keyword URLs in `AutoJobScoutView.tsx`, empty `matchedSkills` text in `job-hunter.ts`, empty default recent searches in `GlobalSearchModal.tsx`, and wrapping filter tabs in `RecruitmentInboxView.tsx`.
- [ ] **Step 4:** Add unit tests covering single-salary formatting/aggregation and `job-hunter` empty skills copy; run `npm run typecheck`, `npm test`, and `npm run build`.

### Task 7: Full Verification, Git Push, CI Check & Live VPS Authenticated Test

- [ ] **Step 1:** Run `npm run typecheck`, `npm test`, `npm run build`, `npx cap sync android`, `npx cap sync ios`, verifying zero warnings/errors.
- [ ] **Step 2:** Commit cleanly and push to `origin/main` so `Web CI/CD to VPS` and `Build Mobile Apps` run and pass with `0` errors / `0` warnings.
- [ ] **Step 3:** Verify live `https://43.156.236.102/applyflow/`:
  - Confirm `AuthScreen` shows only Email/Password (no broken OAuth/Telegram/fake 2FA buttons when unconfigured), Privacy/Terms/Help modals open cleanly.
  - Log in with `rizkyaryendigumilang@gmail.com` + password -> confirm HTTP `200` on `auth-with-password`, entry into authenticated `Dasbor Karier`, `"Rizky Aryendi"` displayed properly, zero console/HTTP errors.
  - Check Mode Lokal isolation, `AI Studio` Step 2 `/rank`, Dashboard salary/status counts, Notification bell drawer, and `Settings` tabs cleanly.
