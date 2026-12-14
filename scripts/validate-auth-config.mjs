import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const schema = await readFile(new URL('../pocketbase/pb_schema.json', import.meta.url), 'utf8');
const hooks = [
  await readFile(new URL('../pocketbase/pb_hooks/main.pb.js', import.meta.url), 'utf8'),
  await readFile(new URL('../pocketbase/pb_hooks/lib/runtime.js', import.meta.url), 'utf8'),
  await readFile(new URL('../pocketbase/pb_hooks/lib/helpers.js', import.meta.url), 'utf8'),
].join('\n');
const settingsMigration = await readFile(new URL('../pocketbase/pb_migrations/1710000002_production_settings.js', import.meta.url), 'utf8');
const nginx = await readFile(new URL('../frontend/nginx.conf', import.meta.url), 'utf8');
const caddy = await readFile(new URL('../deploy/Caddyfile', import.meta.url), 'utf8');
const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');
const authScreen = await readFile(new URL('../frontend/src/components/AuthScreen.tsx', import.meta.url), 'utf8');

assert.match(schema, /"allowOAuth2Auth":\s*true/);
assert.match(schema, /cvArtifact\.owner = @request\.auth\.id/);
assert.match(hooks, /TELEGRAM_BOT_TOKEN/);
assert.match(hooks, /junctionGetEncryptionKey/);
assert.match(hooks, /onRecordAuthRequest/);
assert.match(hooks, /\/api\/junction\/telegram\/config/);
assert.match(hooks, /\/api\/junction\/gmail\/connect/);
assert.match(hooks, /\/api\/junction\/gmail\/sync/);
assert.match(hooks, /\/api\/junction\/team\/invite/);
assert.match(hooks, /\/api\/junction\/auth\/capabilities/);
assert.match(hooks, /\/api\/junction\/gmail\/oauth\/init/);
assert.match(hooks, /\/api\/junction\/gmail\/oauth\/callback/);
assert.match(hooks, /onRecordAfterAuthWithOAuth2Request/);
assert.match(hooks, /onMailerBeforeRecordVerificationSend/);
assert.match(hooks, /onMailerBeforeRecordResetPasswordSend/);
assert.match(hooks, /\$apis\.recordAuthResponse\(\$app,/);
assert.doesNotMatch(hooks, /\be\.auth\b/, 'PocketBase v0.22 hooks must not reference unsupported e.auth');
assert.doesNotMatch(hooks, /_superusers/, 'PocketBase v0.22 hooks must not reference _superusers');
assert.doesNotMatch(hooks, /InternalServerError/, 'PocketBase v0.22 does not define InternalServerError');
assert.doesNotMatch(hooks, /setRandomPassword/, 'PocketBase v0.22 Record does not define setRandomPassword');
assert.match(hooks, /auth_date/);
assert.match(hooks, /onRecordBeforeCreateRequest/);
assert.match(hooks, /requireGuestOnly/);
assert.match(hooks, /bodyLimit\(16 \* 1024\)/);
assert.match(hooks, /cv_artifacts/);
assert.match(settingsMigration, /settings\.backups\.cron/);
assert.match(nginx, /limit_req_zone/);
assert.match(nginx, /auth-with-password/);
assert.match(nginx, /request-password-reset/);
assert.match(nginx, /junction\/telegram/);
assert.match(nginx, /X-Frame-Options/);
assert.match(nginx, /X-Content-Type-Options/);
assert.match(caddy, /Strict-Transport-Security/);
assert.match(compose, /ENCRYPTION_KEY/);
assert.match(compose, /PB_ENV/);
assert.match(compose, /GOOGLE_OAUTH_CLIENT_ID/);
assert.match(authScreen, /listAuthMethods/);
assert.match(authScreen, /authWithOAuth2/);
assert.match(authScreen, /requestPasswordReset/);
assert.match(authScreen, /requestVerification/);
assert.match(authScreen, /onTelegramAuth/);
console.log('auth config ok: OAuth, password reset, email verification, TLS, Gmail sync, and Telegram are wired');
