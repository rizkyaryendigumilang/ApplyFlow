# Desain Spesifikasi: Perbaikan Menyeluruh Skema Autentikasi, Isolasi OAuth, Keamanan PocketBase v0.22.57, Sesi Multi-Tab, & Mobile Capacitor

Tanggal: 2026-12-08  
Status: Menunggu Persetujuan Pengguna  

---

## 1. Latar Belakang & Tujuan (Intent & Why)

Audit paralel terhadap skema backend PocketBase (`v0.22.57`), hooks server (`pb_hooks/main.pb.js`), komponen autentikasi frontend (`AuthGate`, `AuthScreen`, `pocketbase.ts`, dan hooks data), build mobile Capacitor (`Android` & `iOS`), serta pengecekan langsung pada VPS produksi (`https://43.156.236.102/applyflow/` dan `/applyflow-pb/`) menemukan beberapa cacat arsitektur kritis:

1. **Login akun valid terblokir validasi client-side**: Pada form Login di `AuthScreen.tsx`, validasi mensyaratkan kata sandi minimal `10` karakter sebelum mengirim request ke PocketBase (`auth-with-password`), padahal akun yang sudah ada di database `users` (seperti akun yang dibuat lewat Admin UI dengan 9 karakter) maupun batas ubah sandi di `SettingsAccountTab` (`8` karakter) dapat memiliki panjang kurang dari `10` karakter. Selain itu, akun dengan field `name` terisi namun `displayName` kosong belum difallback dengan konsisten.
2. **Ketidaksesuaian UI OAuth2/Telegram vs status server + bug PocketBase `v0.22.57`**: `AuthScreen.tsx` selalu merender tombol Google, GitHub, dan Telegram walaupun server mengembalikan `authProviders: []`, sementara endpoint `POST /api/junction/telegram` memakai API `v0.23+` (`InternalServerError`, `record.setRandomPassword()`, `$apis.recordAuthResponse` tanpa argumen `$app`, dan kunci HMAC heksadesimal alih-alih biner SHA-256 32-byte). Di sisi lain, mode `2fa` di `AuthScreen.tsx` masih berupa simulasi client-side tanpa verifikasi backend.
3. **Gmail OAuth menimpa sesi login utama**: `connectGmailWithOAuth` di `useRecruitmentNotifications.ts` memanggil `pb.collection('users').authWithOAuth2({ provider: 'google', ... })`, yang langsung menimpa token `pb.authStore` dengan identitas Google dan berisiko membuat akun atau mengganti user yang sedang aktif di tengah sesi.
4. **Ketidakcocokan hook `v0.22.57` & celah aturan skema**: `pb_hooks/main.pb.js` memakai `e.auth` dan `"_superusers"` yang selalu `undefined` di PocketBase `v0.22.57` (sehingga admin tidak bisa mengubah `role` user dan hook `owner` tidak membaca aktor admin dengan benar). Di `pb_schema.json`, terdapat konflik `manageRule` top-level (`id = @request.auth.id`) vs `options.manageRule` (`null`), serta aturan `updateRule` di `users` dan 13 koleksi multi-tenant belum mengunci `@request.data.owner:changed = false`, `@request.data.role:changed = false`, atau field cron server.
5. **Kebocoran cache lokal antar-akun, sesi tab baru, deep-link, & mobile Capacitor**: `remember = false` tetap menyimpan JWT di `localStorage['pocketbase_auth']` sambil bergantung pada `sessionStorage['junction_session']` yang mematikan sesi aktif saat user membuka tab kedua; tidak ada `authRefresh()` saat startup; `clearSession()` meninggalkan 13+ kunci `localStorage` data user (kebocoran lintas akun & ke Mode Lokal); tautan verifikasi/reset password email tidak di-parse otomatis dari URL; `App.tsx` / router tidak menangani `#/privacy`, `#/terms`, `#/help` saat belum login; dan build mobile Capacitor belum punya `@capacitor/browser`, `@capacitor/app`, maupun URL scheme/deep-link untuk OAuth/verifikasi/reset.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
1. User yang memiliki akun `users` valid di PocketBase (termasuk akun terverifikasi yang dibuat via Admin UI) dapat langsung masuk ke aplikasi Web & Mobile tanpa blokade panjang kata sandi di UI Login, serta mendapatkan fallback nama tampilan (`displayName || name || email`).
2. `AuthScreen` mendeteksi kemampuan login aktif server secara dinamis (`listAuthMethods()` + `GET /api/junction/auth/capabilities`) sehingga hanya menampilkan metode login eksternal yang benar-benar terkonfigurasi di server, sambil menyiapkan endpoint `POST /api/junction/telegram` yang 100% kompatibel dengan PocketBase `v0.22.57`.
3. Simulasi palsu `Pakai 2FA` dihapus agar UI tidak memberi ilusi keamanan tanpa TOTP backend.
4. Alur koneksi Gmail OAuth terisolasi sepenuhnya melalui flow OAuth2 khusus server (`/api/junction/gmail/oauth/start` & `/api/junction/gmail/oauth/callback`) yang hanya menulis ke `gmail_connections` milik user terautentikasi dan **tidak pernah** menyentuh `pb.authStore` atau koleksi `users`.
5. Seluruh hook `pb_hooks/main.pb.js` disesuaikan penuh ke API PocketBase `v0.22.57`, ditambah migrasi `1710000013` untuk mengunci integritas `users` dan seluruh 13 koleksi multi-tenant pada `pb_schema.json`.
6. Manajemen sesi tab-aware (`localStorage` vs `sessionStorage` terpisah), `authRefresh()` startup, pemisahan total Mode Lokal vs Cloud (termasuk namespace/pembersihan cache `localStorage` tiap logout/ganti akun), auto-parsing URL verifikasi/reset + halaman legal pra-login, perbaikan subpath `telegram-briefing.ts`, dedup request `useCandidateProfile` / `useCVArtifacts`, serta dukungan native Capacitor (`@capacitor/browser`, `@capacitor/app`, deep-link scheme `com.applyflow.app`).

### Non-Goals
- Upgrade versi server PocketBase dari `v0.22.57` ke `v0.23+` (ditunda untuk menghindari migrasi SQLite berisiko pada VPS produksi).
- Pengisian secret pihak ketiga (`GOOGLE_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_*`, `TELEGRAM_BOT_TOKEN`, `SMTP_*`) maupun pembelian/wiring domain DNS baru pada VPS (akan dikonfigurasi terpisah saat aktivasi login sosial).
- Sinkronisasi/penggabungan otomatis data Mode Lokal ke akun Cloud saat login (keputusan pengguna: Mode Lokal dipisahkan total dan cache dibersihkan saat berpindah sesi).
- Implementasi sharing data lintas-akun untuk `team_members` (`coach`/`recruiter` tetap terisolasi `owner = @request.auth.id` pada iterasi ini).

### Anti-Goals
- Menyimpan kredensial plaintext pengguna, token OAuth, atau bot token di `localStorage` atau file repositori.
- Menggunakan `pb.collection('users').authWithOAuth2` untuk menghubungkan Gmail Inbox.
- Melakukan polling atau mutasi destruktif pada database produksi VPS tanpa persetujuan.

---

## 3. Batasan Teknis (Constraints)

1. **PocketBase Runtime (`v0.22.57`)**: Hooks di `pb_hooks/main.pb.js` berjalan pada JSVM Goja `v0.22.57`. Admin diakses melalui `$apis.requestInfo(ctx).admin` (bukan `e.auth` atau `"_superusers"`), dan `$apis.recordAuthResponse($app, c, record, meta)` wajib menerima `$app` sebagai argumen pertama.
2. **Deployment Subpath VPS (`/applyflow/` & `/applyflow-pb/`)**: Semua endpoint API frontend harus menggunakan `pb.send(...)` atau `pb.buildUrl(...)` (tidak boleh hardcoded root `/api/...`), dan mailer reset/verifikasi wajib menghormati `PUBLIC_APP_URL` / `APP_URL` env agar link email mengarah ke aplikasi frontend `/applyflow/` tanpa mengekspos `/_/` Admin UI.
3. **Zero Em-Dash / En-Dash**: Tidak boleh ada karakter em-dash atau en-dash di kode, UI, maupun dokumentasi baru.
4. **Kesesuaian Kontrak & Test**: Tidak memutus skema `backend-contract.mjs` tanpa memperbarui kontrak terkait, dan seluruh validasi schema/auth (`npm test`) harus tetap berjalan bersih dengan `node --experimental-strip-types`.

---

## 4. Pendekatan yang Dipilih (Approaches)

Dari tiga alternatif yang dievaluasi bersama pengguna:
- **Pendekatan A (Dipilih): Arsitektur Dinamis + Isolasi Penuh pada PocketBase `v0.22.57`**. Semua perbaikan kode backend/frontend/mobile diterapkan penuh, tombol sosial mengikuti status konfigurasi aktif dari server (`auth-methods` + capabilities), Gmail OAuth dipisahkan di server, Mode Lokal terpisah total dari Cloud dengan pembersihan cache lengkap saat logout/ganti akun, dan simulasi 2FA palsu dihapus.
- **Pendekatan B (Ditolak sementara)**: Sama seperti A ditambah pengaktifan provider Google/GitHub/Telegram/SMTP langsung di VPS. Ditolak sementara sesuai arahan pengguna untuk fokus pada kesiapan arsitektur dan autentikasi akun utama terlebih dahulu (`"2 saja dahuu karena loginnya nanti kita beres kan"`).
- **Pendekatan C (Ditolak)**: Upgrade ke PocketBase `v0.23+`. Terlalu berisiko terhadap data SQLite VPS yang sudah berjalan.

---

## 5. Rancangan Detail Perbaikan (Architecture & Components)

### 5.1 Arsitektur Dinamis OAuth2, Telegram, & Unblock Login Akun (`AuthScreen.tsx`, `SettingsAccountTab.tsx`, `main.pb.js`)

1. **Validasi Login & Konsistensi Profil**
   - `AuthScreen.tsx` (`mode === 'login'`): Hanya memvalidasi email non-kosong dan kata sandi non-kosong (`!email.trim() || !password`) sebelum memanggil `pb.collection('users').authWithPassword(email.trim(), password)`. Aturan minimal `10` karakter tetap berlaku hanya saat **`register`** dan **`reset`**, sejalan dengan `minPasswordLength: 10` di `pb_schema.json`.
   - `SettingsAccountTab.tsx`: Menyamakan validasi minimal kata sandi baru menjadi `10` karakter + field konfirmasi kata sandi eksplisit + pesan informatif bila gagal karena `oldPassword` kosong/salah.
   - `AuthScreen.tsx`: Menghapus pesan error hardcoded berbahasa Indonesia saat `locale === 'en'`; seluruh pesan validasi form & catch mengikuti helper terlokalisasi (`isId`).
   - Identitas tampilan user di `TwentySidebar.tsx`, `UserManagementView.tsx`, dan `SettingsView.tsx`: Menyeragamkan fallback `displayName || name || email?.split('@')[0]` agar user yang dibuat dari PocketBase Admin (yang mengisi `name`) tampil dengan benar. Mengaktifkan `AuthScreen.tsx` agar membaca error auth PocketBase secara bersih tanpa terjebak regex sempit `'/verification/i'`.

2. **Penghapusan Simulasi 2FA Palsu**
   - Menghapus `'2fa'` dari `AuthMode`, menghapus tautan `"Pakai 2FA"` / `"Use 2FA"`, state `twoFactorCode`/`useBackupCode`, serta blok simulasi `location.reload()` di `AuthScreen.tsx`. Menyesuaikan assertion test di `production-readiness.test.ts` (yang sebelumnya memeriksa ketidakhadiran `maxLength={6}` tetap terpenuhi bersih).

3. **Capability-Aware Social Login & Perbaikan Endpoint Telegram `v0.22.57`**
   - Tambahkan endpoint publik ringan `GET /api/junction/auth/capabilities` di `pb_hooks/main.pb.js` yang mengembalikan:
     ```json
     {
       "telegramEnabled": true|false,
       "gmailOAuthEnabled": true|false
     }
     ```
     (`telegramEnabled` bernilai `true` hanya jika `TELEGRAM_BOT_TOKEN` non-kosong dan bukan placeholder `your_telegram_bot_token`; `gmailOAuthEnabled` bernilai `true` jika `GOOGLE_OAUTH_CLIENT_ID` & `GOOGLE_OAUTH_CLIENT_SECRET` non-kosong).
   - Pada mount `AuthScreen.tsx`, jalankan pemuatan paralel `pb.collection('users').listAuthMethods()` dan `pb.send('/api/junction/auth/capabilities', { method: 'GET' })` (fallback aman ke `[]` / `false` saat offline).
   - Render bagian tombol sosial **hanya** untuk provider yang benar-benar siap:
     - `Google` tampil hanya jika `authMethods.authProviders` memiliki `name === 'google'`.
     - `GitHub` tampil hanya jika `authMethods.authProviders` memiliki `name === 'github'`.
     - `Telegram` tampil hanya jika `Boolean(telegramBot)` dan `capabilities.telegramEnabled === true`.
     - Jika tidak ada satu pun provider eksternal aktif, bagian pemisah `"atau lanjutkan dengan email"` ikut disembunyikan dan ditampilkan keterangan ringkas bahwa login saat ini menggunakan Email & Kata Sandi.
   - Perbaiki `POST /api/junction/telegram` di `pb_hooks/main.pb.js`:
     - Ganti `throw new InternalServerError(...)` dengan `throw new ApiError(500, "Telegram login is not configured")`.
     - Validasi `TELEGRAM_BOT_TOKEN` tidak kosong dan bukan placeholder, lalu implementasikan helper pure-JS **RFC 6234 SHA-256 + RFC 2104 HMAC-SHA256** pada byte array UTF-8 sehingga `secretKey = sha256Bytes(utf8(botToken))` menghasilkan kunci biner 32-byte mentah sesuai spesifikasi resmi Telegram Login Widget (menghindari korupsinya string hex/UTF-8 di Goja). Bandingkan hash secara constant-time memakai `$security.equal(expectedHex, receivedHash.toLowerCase())`.
     - Bangun `checkString` dari seluruh key payload Telegram terurut alfabet (kecuali `hash`, nilai tidak kosong) dan pastikan payload tidak kedaluwarsa (`0 <= now - authDate <= 300`).
     - Cari user berdasarkan `telegramChatId = {:tid}` terlebih dahulu, lalu fallback ke email `telegram_<id>@telegram.local`. Pada pembuatan record baru, gunakan `record.setPassword($security.randomString(32))` (bukan `setRandomPassword()`), isi `telegramChatId = String(data.id)`, `role = "candidate"`, `briefingHour = 8`, `timezone = "Asia/Jakarta"`, panggil `record.setVerified(true)`, simpan dengan `dao.saveRecord(record)`, dan kembalikan token via `$apis.recordAuthResponse($app, e, record, "email");` (memasukkan `$app` sebagai argumen pertama).
     - Pastikan `TelegramButton` di `AuthScreen.tsx` mengirim `user` via `POST` JSON dengan benar, memicu indikator `busy`, memanggil `pb.authStore.save(auth.token, auth.record)` setelah/selaras dengan `setSessionPersistence(remember)`, dan mencegah script widget gagal tanpa feedback.

---

### 5.2 Isolasi Gmail OAuth agar Tidak Menimpa Sesi Login Utama (`main.pb.js`, `useRecruitmentNotifications.ts`, `SettingsIntegrationsTab.tsx`)

1. **Alur Server-Side OAuth2 Terpisah di `main.pb.js`**
   - Tambahkan `GET /api/junction/gmail/oauth/start`:
     - Memerlukan user terautentikasi (`$apis.requireRecordAuth()`, atau menerima token otorisasi jangka pendek / signed handshake melalui endpoint terautentikasi **`POST /api/junction/gmail/oauth/init`** agar popup browser tidak perlu menaruh JWT PocketBase di query string URL!).
     - **Mekanisme bebas JWT di URL (`POST /api/junction/gmail/oauth/init`)**:
       1. Frontend (saat user klik `"Hubungkan Gmail via OAuth"`) memanggil `POST /api/junction/gmail/oauth/init` dengan header `Authorization: Bearer <pb_token>` (terkirim lewat `pb.send`).
       2. Backend memvalidasi `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, dan menentukan `redirectUri = resolvePublicBackendUrl(e) + "/api/junction/gmail/oauth/callback"`.
       3. Backend men-generate token `nonce` acak (`$security.randomString(24)`), membuat payload `statePayload = { uid: user.id, origin: allowedFrontendOrigin, exp: now + 600, nonce }` yang ditandatangani HMAC-SHA256 (`stateSig`) menggunakan kunci dari `junctionGetEncryptionKey()`, lalu mengembalikan JSON `{ authUrl }`.
       4. Frontend membuka `authUrl` di popup window (`window.open` di web) atau `@capacitor/browser` (di mobile), sambil menunggu event `postMessage` (`origin`-checked) dari popup callback (atau deep-link di mobile).
   - Tambahkan `GET /api/junction/gmail/oauth/callback`:
     - Memvalidasi parameter query `state` (`stateSig` cocok, belum kedaluwarsa `exp`) dan menangani `error` Google (`access_denied`, dll.).
     - Menukar `code` ke `https://oauth2.googleapis.com/token` dengan `grant_type=authorization_code`, `client_id`, `client_secret`, `redirect_uri`.
     - Memanggil `https://www.googleapis.com/oauth2/v2/userinfo` (atau Gmail `users/me/profile`) menggunakan `access_token` baru untuk mendapatkan alamat email Gmail asli secara terverifikasi di server.
     - Menyimpan/memperbarui record `gmail_connections` hanya untuk `owner = statePayload.uid` dengan `accessToken` dan `refreshToken` terenkripsi `junctionEncryptToken(...)` serta `tokenExpiry` format ISO-8601.
     - Mengembalikan halaman HTML ringkas (dengan CSP aman) yang mengirim `window.opener?.postMessage({ type: 'applyflow-gmail-oauth', status: 'success', email }, allowedOrigin)` lalu `window.close()`, atau mengarahkan ke deep-link `com.applyflow.app://gmail-callback?status=success` jika berasal dari mobile, tanpa menyentuh cookie/token sesi `pb.authStore` sama sekali.
   - Pertahankan `POST /api/junction/gmail/connect` sebagai fallback terautentikasi bagi skenario manual/test (`backend-contract.mjs`), tetapi tambahkan pengecekan normalisasi `tokenExpiry` (mengubah format space UTC PocketBase ke ISO bila perlu saat parse di `junctionRefreshGmailAccessToken`) dan pastikan response JSON tidak pernah mengembalikan plaintext token.

2. **Pembaruan Frontend (`useRecruitmentNotifications.ts` & `SettingsIntegrationsTab.tsx`)**
   - `connectGmailWithOAuth` tidak lagi memanggil `pb.collection('users').authWithOAuth2(...)`. Sebaliknya ia memanggil `POST /api/junction/gmail/oauth/init`, membuka `authUrl` via helper lintas-platform (sync window popup di web untuk mencegah Safari popup block, atau `Browser.open` di Capacitor), menunggu `postMessage` (`applyflow-gmail-oauth`) dengan timeout 120 detik (atau event deep-link), lalu memuat ulang `gmail_connections` & memanggil `syncGmailNow()`.
   - Sebelum membuka popup/OAuth, jika `capabilities.gmailOAuthEnabled === false`, tampilkan pesan error yang jelas dan terlokalisasi bahwa `GOOGLE_OAUTH_CLIENT_ID` / `SECRET` belum dikonfigurasi di server.

---

### 5.3 Perbaikan Hook `v0.22.57`, Skema `users`, & Migrasi `1710000013`

1. **Penggantian Total Pola `v0.23+` di `pb_hooks/main.pb.js`**
   - Buat helper `junctionGetActor(e)` yang memanggil `$apis.requestInfo(e.httpContext || e)` dan mengembalikan `{ isAdmin: Boolean(info && info.admin), authRecord: (info && info.authRecord) || null }`.
   - Ganti seluruh referensi `e.auth` dan `e.auth.collection().name !== "_superusers"` di:
     - `onRecordBeforeCreateRequest` (untuk `junctionUserScopedCollections` & `cv_artifacts`)
     - `onRecordBeforeUpdateRequest` (untuk `junctionUserScopedCollections` & `cv_artifacts`)
     - `onRecordBeforeCreateRequest` & `onRecordBeforeUpdateRequest` pada `"users"`
     - `onRecordViewRequest` & `onRecordsListRequest` pada `"gmail_connections"` dan `"users"`
   - Pada `users` `onRecordBeforeCreateRequest`: perbaiki bug falsy `briefingHour === 0` memakai `const rawHour = e.record.get("briefingHour"); if (rawHour === null || rawHour === undefined || rawHour === "") e.record.set("briefingHour", 8);`.
   - Tambahkan hook `onRecordAfterAuthWithOAuth2Request((e) => ..., "users")`: jika `e.isNewRecord && e.record`, set default `role: "candidate"`, `briefingHour: 8`, `timezone: "Asia/Jakarta"`, dan `displayName` dari `e.oAuth2User?.name` bila kosong lalu `dao.saveRecord(e.record)`.
   - Perbaiki `junctionGetEncryptionKey()`: hapus `|| $os.getenv("TELEGRAM_BOT_TOKEN")` agar `TELEGRAM_BOT_TOKEN` tidak pernah menjadi kunci enkripsi cadangan yang mengacaukan enkripsi saat rotasi token bot.
   - Hapus silent plaintext fallback di helper lokal `encryptToken` dalam `main.pb.js` agar kegagalan `$security.encrypt` gagal eksplisit alih-alih menyimpan plaintext ke DB.
   - Perbaiki `application_events` Telegram webhook `$http.send` dari `data: JSON.stringify(...)` menjadi `body: JSON.stringify(...)`.
   - Validasi format `botToken` (`/^\d+:[A-Za-z0-9_-]{20,}$/`) di `POST /api/junction/telegram/send` dan escape karakter HTML saat menyisipkan input user ke email HTML di `/api/junction/team/invite`.
   - Pertahankan perilaku `scripts/backend-contract.mjs` baris 293 pada `PATCH /users/:id` yang mengecek `telegramBotToken.startsWith("enc:")` pada update, sementara endpoint View/List/Auth dan `gmail_connections` View/List tetap melakukan sanitasi penuh. *(Catatan: pada `onRecordAfterCreateRequest` dan `onRecordAfterUpdateRequest` untuk `gmail_connections`, sanitasi `accessToken` dan `refreshToken` menjadi `""` untuk non-admin).*

2. **Mailer Verification / Password Reset Subpath Hook (`main.pb.js`)**
   - Tambahkan `onMailerBeforeRecordVerificationSend` dan `onMailerBeforeRecordResetPasswordSend` (untuk `"users"`):
     - Baca `PUBLIC_APP_URL` / `APP_URL` env var (atau fallback ke `https://43.156.236.102/applyflow` hanya bila env tidak diisi; namun rekomendasikan pengisian `PUBLIC_APP_URL` di `.env.example` dan deploy).
     - Sisipkan ulang URL konfirmasi pada `e.message.html` agar menunjuk langsung ke aplikasi frontend (`<PUBLIC_APP_URL>/?verify=<TOKEN>` dan `<PUBLIC_APP_URL>/?reset=<TOKEN>`), sehingga klik tautan di email langsung membuka mode Verifikasi / Reset di `AuthScreen` tanpa mengekspos `/_/` Admin PocketBase.

3. **Skema `pb_schema.json` & Migrasi `1710000013_auth_and_update_rule_hardening.js`**
   - **Koleksi `users`:**
     - Hapus key top-level `"manageRule": "id = @request.auth.id"` dari `pb_schema.json` (pertahankan `options.manageRule: null`) dan bersihkan di migrasi `1710000013` bila ada.
     - Perketat `createRule`: `'@request.data.role:isset = false || @request.data.role = "candidate"'`.
     - Perketat `listRule`, `viewRule`, `deleteRule`: `'@request.auth.id != "" && id = @request.auth.id'`.
     - Perketat `updateRule`: `'@request.auth.id != "" && id = @request.auth.id && @request.data.role:changed = false && @request.data.lastBriefingAt:changed = false && @request.data.telegramDeliveryStatus:changed = false'`.
     - Hapus `"image/svg+xml"` dari `users.avatar.options.mimeTypes` (izinkan `image/jpeg`, `image/png`, `image/webp` saja).
     - Sinkronkan index metadata `idx_users_email` & `idx_users_telegram_chat` pada `users.indexes`.
   - **13 Koleksi Multi-Tenant Base:**
     - Perketat seluruh `updateRule` di `1710000013` dan `pb_schema.json` agar mencakup:
       - `@request.data.owner:changed = false`
       - Validasi kepemilikan relasi saat payload mengubah relasi (`@request.data.<rel>:isset = false || @request.data.<rel> = "" || @request.data.<rel>.owner = @request.auth.id` untuk relasi opsional, dan tanpa `= ""` untuk relasi wajib `application` pada `interviews` / `application_events`).
   - **Perkuat Validator & Test (`scripts/validate-schema.mjs`, `scripts/validate-auth-config.mjs`, `production-readiness.test.ts`, `pb-schema-alignment.test.ts`):**
     - Validasi semua 5 rule (`listRule`, `viewRule`, `createRule`, `updateRule`, `deleteRule`) pada 13 koleksi + `users`, pastikan tidak ada `e.auth` atau `_superusers` tersisa di `pb_hooks/main.pb.js`, dan pastikan unit test baru memverifikasi store sesi, pembersihan cache, parsing URL token/deep-link, dan kalkulasi HMAC Telegram.

---

### 5.4 Perbaikan Sesi Tab-Aware, Pemisahan Total Cache Lokal, Deep-Link URL, & Mobile Capacitor

1. **AuthStore Tab-Aware & Token Lifecycle (`frontend/src/lib/pocketbase.ts`, `AuthGate.tsx`, `SettingsSecurityTab.tsx`)**
   - Buat kelas `ApplyFlowAuthStore extends BaseAuthStore`:
     - Menentukan mode persistensi (`remember = true` -> key `localStorage` `'applyflow_pb_auth_local'`; `remember = false` -> key `sessionStorage` `'applyflow_pb_auth_session'`, sambil membersihkan key di `localStorage`).
     - Saat `Remember Me` dimatikan, token JWT **hanya** berada di memori + `sessionStorage` tab tersebut dan tidak pernah menyentuh `localStorage`. Saat `Remember Me` aktif, membuka tab baru tetap otomatis terautentikasi; saat `Remember Me` nonaktif, tab lain tetap tidak menghancurkan sesi tab asli karena tidak ada logika `pb.authStore.clear()` lintas-tab saat boot!
     - Melakukan migrasi satu-kali dari legacy key `'pocketbase_auth'` jika `'junction_remember' === 'true'`, lalu membersihkan key lama `'pocketbase_auth'`, `'junction_remember'`, dan `'junction_session'`.
     - Ekspor `getSessionPersistenceMode(): 'persistent' | 'session' | 'local'` dan perbarui `SettingsSecurityTab.tsx` agar menampilkan mode sesi yang sebenarnya (termasuk status verifikasi email akun dan tombol `"Kirim Ulang Verifikasi Email"` bila `!pb.authStore.model?.verified`).
   - Di `AuthGate.tsx`:
     - Saat aplikasi boot dengan `pb.authStore.isValid`, panggil `pb.collection('users').authRefresh({ requestKey: null })` secara non-blocking / guarded:
       - Jika error adalah status `401`, `403`, atau `404` (akun dihapus, diblokir, atau token dicabut server), jalankan `clearSession()` agar user kembali ke layar login bersih.
       - Jika error jaringan (offline/timeout), pertahankan sesi cache lokal sementara.
     - Simpan flag Mode Lokal di `sessionStorage` (`'applyflow_local_mode' === 'true'`) sehingga reload halaman (atau pembersihan cache data lokal) tidak menjatuhkan pengguna Mode Lokal keluar secara tak sengaja, dan hapus flag tersebut saat `clearSession()` dipanggil.
     - Di `TwentyTopBar.tsx`, saat berada di Mode Lokal, buat indikator `'Mode Lokal'` / tombol header dapat langsung mengarah ke login Cloud (`Keluar Mode Lokal / Masuk Cloud`) selain tombol di Settings.

2. **Pemisahan Total & Pembersihan Cache `localStorage` Lintas Akun (`frontend/src/lib/storage-scope.ts` & hooks)**
   - Buat modul terpusat `frontend/src/lib/storage-scope.ts`:
     - `getStorageScopeKey()`: mengembalikan `'guest'` saat Mode Lokal / tidak terautentikasi, atau `'user_' + pb.authStore.model.id` saat terautentikasi di Cloud.
     - `scopedStorageKey(baseKey)`: menghasilkan `baseKey + '::' + getStorageScopeKey()` untuk seluruh penyimpanan data user (aplikasi, wawancara, CV, leads, offers, contacts, notifications, gmail connection, team members, candidate profile, scraped jobs, auto-backup config/snapshot, recent searches, read notifications, linkedin quota, onboarding flags). Theme & Locale tetap bersifat preferensi perangkat global.
     - `clearScopedCache(scope)`: menghapus seluruh kunci data user pada scope tertentu (plus membersihkan sisa-sisa kunci legacy global tak ber-prefix dari versi lama agar tidak terjadi kebocoran lintas-akun saat logout atau login akun baru).
   - `clearSession()` di `pocketbase.ts`:
     - Saat keluar dari akun **Cloud** (`user_<id>`): menghapus `clearScopedCache('user_' + id)` **serta** seluruh kunci legacy global tak ber-prefix (dan token auth di `ApplyFlowAuthStore`), sehingga **nol data akun Cloud sebelumnya** tersisa di Mode Lokal maupun akun berikutnya.
     - Saat keluar dari **Mode Lokal** lewat tombol `"Keluar Mode Lokal / Masuk Cloud"` di `TwentyTopBar.tsx` atau Settings: menghapus flag `sessionStorage('applyflow_local_mode')` agar kembali ke `AuthScreen`, sambil **mempertahankan namespace `::guest` tetap terpisah di `localStorage`** agar catatan offline pengguna tidak terhapus diam-diam saat beralih ke Cloud (`::guest` tidak pernah dibaca oleh sesi Cloud `::user_<id>`). Penghapusan data `::guest` hanya dilakukan bila pengguna secara eksplisit menekan tombol `"Bersihkan Cache Lokal"` di `SettingsDataTab.tsx`.
   - Perbarui seluruh data hooks (`useApplications`, `useInterviews`, `useCVArtifacts`, `useCandidateProfile`, `useJobLeads`, `useOffers`, `useProfessionalContacts`, `useRecruitmentNotifications`, `useTeamMembers`, `useScrapedJobs`, `useJobPlatforms`, `usePreferences`) untuk:
     - Memasukkan `authUserId = pb.authStore.model?.id || ''` dalam dependency array `useEffect` agar pergantian akun otomatis me-reload data baru.
     - Menggunakan `{ requestKey: null }` pada fetch paralel (`useCandidateProfile`, `useCVArtifacts`, `useRecruitmentNotifications`) atau shared cache agar tidak memicu PocketBase `autoCancellation` palsu di startup.
     - Menghindari mempertahankan cache state lama jika koleksi user Cloud baru masih kosong (`[]`).
   - Perbarui `AppRouter.tsx` & `SettingsDataTab.tsx` tombol `"Bersihkan Cache Lokal"` agar memanggil `clearScopedCache()` menyeluruh, bukan hanya menghapus `career_crm_mock_applications`.
   - Perbaiki `frontend/src/lib/telegram-briefing.ts` fungsi `sendTelegramMessage` untuk memanggil `pb.send('/api/junction/telegram/send', ...)` agar mengikuti subpath `/applyflow-pb` dengan benar.

3. **Auto-Parsing URL Token, Unauthenticated Legal Pages, & Mobile Capacitor (`main.tsx`, `AuthGate.tsx`, `AuthScreen.tsx`, `App.tsx`, `android/`, `ios/`)**
   - Buat parser URL terpusat `parseAuthUrlAction(href)` (diuji unit test):
     - Mendeteksi `?verify=<token>` / `?verification_token=<token>` / `#/confirm-verification/<token>` / `#/auth/confirm-verification/<token>` -> otomatis membuka `AuthScreen` pada `mode = 'verify'` dengan `verificationCode` terisi (dan bila parameter token hadir + klik tombol/auto-submit opsional aman dengan konfirmasi atau 1 klik siap pakai; bersihkan query/hash sensitif dari URL lewat `window.history.replaceState` agar token tidak bocor ke header `Referer`).
     - Mendeteksi `?reset=<token>` / `?reset_token=<token>` / `#/confirm-password-reset/<token>` / `#/auth/confirm-password-reset/<token>` -> otomatis membuka `AuthScreen` pada `mode = 'reset'` dengan `resetToken` terisi dan membersihkan URL.
     - Mendeteksi `#/privacy`, `#/terms`, `#/help` saat user belum login -> menampilkan modal atau panel baca `SystemPagesView` yang ringkas di `AuthGate` / `AuthScreen` alih-alih dead hash links.
   - **Mobile Capacitor Support:**
     - Tambahkan `@capacitor/browser` (`^6.0.x`) dan `@capacitor/app` (`^6.0.x`) di root `package.json` serta sinkronkan ke Android/iOS (`npx cap sync`).
     - Di `frontend/src/main.tsx`: skip registrasi Service Worker (`sw.js`) ketika `Capacitor.isNativePlatform()` bernilai `true` agar WebView `https://localhost` tidak terkena cache SW PWA web.
     - Buat `frontend/src/lib/capacitor-auth.ts`:
       - Registrasi listener `App.addListener('appUrlOpen', ({ url }) => ...)` saat `Capacitor.isNativePlatform()` aktif untuk menangani deep link `com.applyflow.app://auth-callback`, `com.applyflow.app://gmail-callback`, `com.applyflow.app://verify?token=...`, `com.applyflow.app://reset?token=...`.
       - Menyediakan `urlCallback` untuk OAuth2 dan opener Gmail OAuth menggunakan `Browser.open({ url })` di platform native (menghindari blokade popup `window.open` / `disallowed_useragent` di Google Mobile WebView).
     - Konfigurasi native deep-link:
       - `android/app/src/main/AndroidManifest.xml`: tambahkan `<intent-filter>` dengan `ACTION_VIEW`, `CATEGORY_DEFAULT`, `CATEGORY_BROWSABLE`, `android:scheme="com.applyflow.app"` pada `.MainActivity`.
       - `ios/App/App/Info.plist`: tambahkan `CFBundleURLTypes` dengan `CFBundleURLSchemes: ["com.applyflow.app"]`.
     - Validasi build mobile di `scripts/validate-auth-config.mjs` & `capacitor`: pastikan `npm run build` memvalidasi/mencantumkan konfigurasi deep-link dan memeriksa `VITE_POCKETBASE_URL` saat build native agar tidak membundle `127.0.0.1:8090` pada build produksi CI.

---

## 6. Keputusan Arsitektur & Hal yang Diserahkan ke Implementasi (Calls Made & Left to Builder)

- **Keputusan eksplisit yang diambil untuk kesesuaian desain:**
  1. **Hapus simulasi 2FA di `AuthScreen.tsx`**: Daripada mempertahankan form simulasi `length >= 6` + `location.reload()` yang menipu, tombol `"Pakai 2FA"` dihapus hingga server di-upgrade ke `v0.23+` dengan MFA TOTP asli.
  2. **Sanitasi `gmail_connections` vs `users` terkait kontrak test**: `gmail_connections` Create/Update tetap menyaring `accessToken` dan `refreshToken` menjadi `""`, sementara `users` `onRecordBeforeUpdateRequest` / response tetap menjaga enkripsi `enc:...` kompatibel dengan assertion `scripts/backend-contract.mjs:293` (yang hanya menuntut sanitasi ke `[CONFIGURED]` pada GET/View/List/Auth).
  3. **Auto-confirm link vs klik konfirmasi**: Ketika user membuka URL `?verify=<token>`, UI langsung membuka mode `verify` dengan token terisi dan menjalankan konfirmasi aman (atau menampilkan status langsung) sambil segera membersihkan token dari address bar (`history.replaceState`). Untuk `?reset=<token>`, UI wajib meminta user memasukkan kata sandi baru (tidak pernah otomatis mengubah sandi).
  4. **Isolasi Data Mode Lokal (`::guest`) saat Logout**: Ketika logout dari akun Cloud (`user_<id>`), seluruh cache scope user tersebut dan legacy global langsung dihapus total. Sebaliknya, ketika pengguna beralih dari Mode Lokal (`::guest`) ke layar Login Cloud, data `::guest` tetap dipertahankan secara terpisah (tidak digabung ke Cloud dan tidak terhapus diam-diam), dan hanya dibersihkan lewat aksi eksplisit `"Bersihkan Cache Lokal"` di Settings.
  5. **Diserahkan ke Builder**: Penamaan helper internal, pemecahan modul UI komponen kecil untuk modal legal pra-login, serta struktur detail unit test baru (selama menguji Telegram HMAC, `parseAuthUrlAction`, `ApplyFlowAuthStore`, `clearScopedCache`, dan Gmail OAuth state signing).

---

## 7. Kriteria Verifikasi Akhir

1. Seluruh unit test & validator (`npm run typecheck`, `npm run test`, `npm run build`) lolos dengan `0` kegagalan dan `0` skema drift.
2. Pada aplikasi live VPS (`https://43.156.236.102/applyflow/`), user dengan akun `users` terverifikasi (termasuk kata sandi 9 karakter yang sebelumnya ditolak UI) berhasil login penuh ke `Dasbor Karier` (`HTTP 200`), nama profil tampil benar, `AuthScreen` hanya menampilkan metode login yang aktif di server tanpa error tombol mati, tab kedua tidak merusak sesi, Mode Lokal terpisah penuh dari Cloud, dan `clearSession()` membersihkan seluruh cache lokal.
3. Workflow CI/CD GitHub Actions (`Web CI/CD to VPS` dan `Build Mobile Apps`) lolos ceklis hijau semua (`0` errors, `0` warnings).
