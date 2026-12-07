import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

/**
 * Patch @capacitor/cli@6 template extraction for tar v7+ CommonJS compatibility.
 * With tar@7+, tslib __importDefault yields tar_1.default === undefined while
 * tar_1.extract holds the function directly.
 */
export function patchCapacitorTar(rootDir = process.cwd()) {
  const target = path.join(rootDir, 'node_modules', '@capacitor', 'cli', 'dist', 'util', 'template.js');
  if (!fs.existsSync(target)) {
    return { status: 'skipped', reason: 'template.js not found', target };
  }

  const original = fs.readFileSync(target, 'utf8');
  if (original.includes('tar_1.default.extract) || tar_1.extract')) {
    return { status: 'unchanged', reason: 'already patched', target };
  }

  const needle = 'await tar_1.default.extract({ file: src, cwd: dir });';
  if (!original.includes(needle)) {
    return { status: 'skipped', reason: 'expected extract line not present', target };
  }

  const replacement =
    'const extractTar = (tar_1.default && tar_1.default.extract) || tar_1.extract;\n    await extractTar({ file: src, cwd: dir });';

  fs.writeFileSync(target, original.replace(needle, replacement), 'utf8');
  return { status: 'patched', target };
}

const isMain = process.argv[1] && url.fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const res = patchCapacitorTar();
  console.log(`[patch-capacitor-tar] ${res.status} (${res.reason || res.target})`);
}
