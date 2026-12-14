import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchCapacitorTar } from '../../../../scripts/patch-capacitor-tar.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const readAllHooks = () =>
  [
    read('pocketbase/pb_hooks/main.pb.js'),
    read('pocketbase/pb_hooks/lib/runtime.js'),
    read('pocketbase/pb_hooks/lib/helpers.js'),
  ].join('\n');

describe('Production Readiness Hardening Suite', () => {
  it('enforces ENCRYPTION_KEY, PB_ENV, REQUIRE_EMAIL_VERIFICATION, and Google OAuth in compose & .env.example', () => {
    const compose = read('docker-compose.yml');
    const envExample = read('.env.example');
    const hooks = readAllHooks();

    for (const key of [
      'PB_ENV',
      'ENCRYPTION_KEY',
      'REQUIRE_EMAIL_VERIFICATION',
      'GOOGLE_OAUTH_CLIENT_ID',
      'GOOGLE_OAUTH_CLIENT_SECRET',
    ]) {
      assert.ok(compose.includes(key), `docker-compose.yml missing ${key}`);
      assert.ok(envExample.includes(key), `.env.example missing ${key}`);
    }
    assert.ok(
      hooks.includes('ENCRYPTION_KEY environment variable is mandatory in production'),
      'main.pb.js fails fast if ENCRYPTION_KEY is absent in production'
    );
  });

  it('ships TLS reverse proxy config with HSTS & security headers', () => {
    const caddy = read('deploy/Caddyfile');
    const nginx = read('frontend/nginx.conf');
    const compose = read('docker-compose.yml');

    assert.ok(caddy.includes('Strict-Transport-Security'));
    assert.ok(caddy.includes('reverse_proxy pocketbase:8090'));
    assert.ok(nginx.includes('X-Frame-Options'));
    assert.ok(nginx.includes('X-Content-Type-Options'));
    assert.ok(nginx.includes('X-Forwarded-Proto'));
    assert.ok(compose.includes('caddy:'));
  });

  it('persists team_members with multi-tenant owner isolation and SMTP invite dispatch', () => {
    const schema = JSON.parse(read('pocketbase/pb_schema.json')) as Array<{
      name: string;
      listRule?: string;
      createRule?: string;
      indexes?: string[];
    }>;
    const teamCol = schema.find((c) => c.name === 'team_members');
    assert.ok(teamCol, 'team_members exists in pb_schema.json');
    assert.match(String(teamCol?.listRule), /owner = @request\.auth\.id/);
    assert.match(String(teamCol?.createRule), /owner = @request\.auth\.id/);
    assert.ok(teamCol?.indexes?.some((i) => i.includes('(owner, email)')));

    const hooks = read('pocketbase/pb_hooks/main.pb.js');
    assert.ok(hooks.includes('/api/junction/team/invite'));
    assert.ok(hooks.includes('newMailClient()'));
  });

  it('provides server-side Gmail OAuth token refresh, parsing, and sync endpoints', () => {
    const hooks = readAllHooks();
    assert.ok(hooks.includes('https://oauth2.googleapis.com/token'));
    assert.ok(hooks.includes('https://gmail.googleapis.com/gmail/v1/users/me/messages'));
    assert.ok(hooks.includes('/api/junction/gmail/connect'));
    assert.ok(hooks.includes('/api/junction/gmail/sync'));
    assert.ok(hooks.includes('/api/junction/gmail/disconnect'));
    assert.ok(hooks.includes('junctionParseRecruitmentEmail'));
  });

  it('supports email verification tokens without length truncation on AuthScreen', () => {
    const authScreen = read('frontend/src/components/AuthScreen.tsx');
    assert.ok(authScreen.includes('requestVerification'));
    assert.ok(authScreen.includes('confirmVerification'));
    assert.equal(authScreen.includes('maxLength={6}'), false, 'Verification token input must not truncate at 6 chars');
  });

  it('patches @capacitor/cli template extraction for tar v7+ compatibility across CI workflows', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts?: Record<string, string> };
    assert.equal(pkg.scripts?.postinstall, 'node scripts/patch-capacitor-tar.mjs');

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-patch-test-'));
    try {
      const utilDir = path.join(tmpRoot, 'node_modules', '@capacitor', 'cli', 'dist', 'util');
      fs.mkdirSync(utilDir, { recursive: true });
      const tplPath = path.join(utilDir, 'template.js');
      fs.writeFileSync(
        tplPath,
        'const tar_1 = tslib_1.__importDefault(require("tar"));\nawait tar_1.default.extract({ file: src, cwd: dir });\n',
        'utf8'
      );

      const first = patchCapacitorTar(tmpRoot);
      assert.equal(first.status, 'patched');
      const patchedContent = fs.readFileSync(tplPath, 'utf8');
      assert.ok(patchedContent.includes('(tar_1.default && tar_1.default.extract) || tar_1.extract'));

      const second = patchCapacitorTar(tmpRoot);
      assert.equal(second.status, 'unchanged');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }

    const mobileWf = read('.github/workflows/build-and-sync-vps.yml');
    const webWf = read('.github/workflows/ci-cd-web-vps.yml');
    assert.ok(mobileWf.includes('node scripts/patch-capacitor-tar.mjs'));
    assert.ok(mobileWf.includes('ENABLE_USER_SCRIPT_SANDBOXING=NO'));
    assert.ok(mobileWf.includes('pod install --repo-update'));
    assert.ok(mobileWf.includes('runs-on: macos-15'));
    assert.equal(mobileWf.includes('macos-14'), false, 'macos-14 runner image is retired');
    assert.equal(mobileWf.includes('@v4'), false, 'mobile workflow should not use deprecated Node 20 @v4 actions');
    assert.equal(webWf.includes('@v4'), false, 'web workflow should not use deprecated Node 20 @v4 actions');
    assert.ok(mobileWf.includes('softprops/action-gh-release@v3'));
    assert.ok(mobileWf.includes('capacitor.plugins.json'));
    assert.ok(mobileWf.includes('CapacitorBrowser'));

    const manifest = read('android/app/src/main/AndroidManifest.xml');
    assert.ok(manifest.includes('android.intent.action.VIEW'));
    assert.ok(manifest.includes('com.applyflow.app'));

    const infoPlist = read('ios/App/App/Info.plist');
    assert.ok(infoPlist.includes('CFBundleURLSchemes'));
    assert.ok(infoPlist.includes('com.applyflow.app'));

    const fePkg = JSON.parse(read('frontend/package.json')) as { dependencies?: Record<string, string> };
    assert.ok(fePkg.dependencies?.['@capacitor/app']);
    assert.ok(fePkg.dependencies?.['@capacitor/browser']);
    assert.ok(fePkg.dependencies?.['@capacitor/local-notifications']);
  });

  it('ships WebCal live feed, server AI assist fallback, RSS scout, and PNG PWA icons', () => {
    const hooks = readAllHooks();
    assert.ok(hooks.includes('/api/junction/calendar/token'));
    assert.ok(hooks.includes('/api/junction/calendar/feed.ics'));
    assert.ok(hooks.includes('/api/junction/ai/assist'));
    assert.ok(hooks.includes('/api/junction/scout/fetch-feeds'));

    const compose = read('docker-compose.yml');
    const envExample = read('.env.example');
    assert.ok(compose.includes('LLM_API_KEY'));
    assert.ok(envExample.includes('LLM_API_KEY'));

    assert.ok(fs.existsSync(path.join(rootDir, 'frontend/public/icon-192.png')));
    assert.ok(fs.existsSync(path.join(rootDir, 'frontend/public/icon-512.png')));
    const manifest = JSON.parse(read('frontend/public/manifest.json')) as {
      icons?: Array<{ src: string }>;
    };
    assert.ok(manifest.icons?.some((i) => i.src.includes('icon-192.png')));
    assert.ok(manifest.icons?.some((i) => i.src.includes('icon-512.png')));
  });
});
