// Package the universal Tauri app. No Developer ID credentials are used here.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {copyLicenses} from './licenses.mjs';

assert.equal(process.platform, 'darwin');
const name = 'KuroCat Xiaohei';
const source = resolve('src-tauri/target/universal-apple-darwin/release/bundle/macos', name + '.app');
const out = resolve('release');
const file = 'KuroCat-Xiaohei-macos-universal.dmg';
mkdirSync(out, {recursive: true});
const staging = mkdtempSync(join(tmpdir(), 'kurocat-mac-'));
const run = (cmd, ...args) => execFileSync(cmd, args, {stdio: 'inherit'});
try {
  const app = join(staging, name + '.app');
  run('ditto', '--noextattr', '--noqtn', source, app);
  const id = execFileSync('plutil', ['-extract', 'CFBundleIdentifier', 'raw', join(app, 'Contents/Info.plist')]);
  assert.equal(id.toString().trim(), 'local.kurocat.xiaohei');
  const exe = join(app, 'Contents/MacOS/KuroCat');
  const archs = execFileSync('lipo', ['-archs', exe], {encoding: 'utf8'});
  assert.deepEqual(archs.trim().split(/\s+/).sort(), ['arm64', 'x86_64']);
  assert.ok(readFileSync(exe).includes('lxh-heixiu-tail-2d'), 'missing embedded skin');
  copyLicenses(join(app, 'Contents/Resources'), ['aarch64-apple-darwin', 'x86_64-apple-darwin']);
  run('codesign', '--force', '--sign', '-', '--timestamp=none', app);
  run('codesign', '--verify', '--deep', '--strict', app);
  copyFileSync('docs/MACOS.txt', join(staging, '安装说明.txt'));
  symlinkSync('/Applications', join(staging, 'Applications'));
  run('hdiutil', 'create', '-volname', name, '-srcfolder', staging, '-fs', 'HFS+',
      '-format', 'UDZO', '-ov', join(out, file));
  run('hdiutil', 'verify', join(out, file));
  const hash = createHash('sha256').update(readFileSync(join(out, file))).digest('hex');
  writeFileSync(join(out, file + '.sha256'), hash + '  ' + file + '\n');
  console.log(hash, file);
} finally {
  rmSync(staging, {recursive: true, force: true});
}
