/* Usage: node manage-clawd.cjs install|verify|status|restore|uninstall [app-or-asar-path] */
'use strict';
if (process.versions && process.versions.electron) process.noAsar = true;

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const os = require('os');

const MARKER = '// BEGIN LOCAL CLAWD MASCOT';
const END_MARKER = '// END LOCAL CLAWD MASCOT';
const FUSE_SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');

const isFile = (p) => {
  try { return fs.existsSync(p) && fs.statSync(p).isFile(); } catch { return false; }
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const appDirOf = (arch) => path.dirname(path.dirname(arch || ''));

function resolveArchive(customArg) {
  const custom = customArg || process.argv[3] || process.env.ANTIGRAVITY_ASAR || process.env.ANTIGRAVITY_APP_PATH;
  if (custom) {
    const p = path.resolve(custom);
    if (isFile(p)) return p;
    const nested = [
      path.join(p, 'Contents', 'Resources', 'app.asar'),
      path.join(p, 'resources', 'app.asar'),
      path.join(p, 'app.asar')
    ].find(isFile);
    if (nested) return nested;
    try { if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return path.join(p, 'app.asar'); } catch {}
    return p;
  }

  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Antigravity.app/Contents/Resources/app.asar',
        path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app.asar')
      ]
    : process.platform === 'win32'
    ? [
        ...(process.env.LOCALAPPDATA ? [
          path.join(process.env.LOCALAPPDATA, 'Programs', 'antigravity', 'resources', 'app.asar'),
          path.join(process.env.LOCALAPPDATA, 'Programs', 'Antigravity', 'resources', 'app.asar')
        ] : []),
        ...(process.env.ProgramFiles ? [
          path.join(process.env.ProgramFiles, 'Antigravity', 'resources', 'app.asar'),
          path.join(process.env.ProgramFiles, 'antigravity', 'resources', 'app.asar')
        ] : [])
      ]
    : process.platform === 'linux'
    ? [
        '/opt/Antigravity/resources/app.asar',
        '/opt/antigravity/resources/app.asar',
        '/usr/lib/antigravity/resources/app.asar',
        '/usr/lib/Antigravity/resources/app.asar',
        path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources', 'app.asar'),
        path.join(os.homedir(), '.local', 'share', 'Antigravity', 'resources', 'app.asar')
      ]
    : [];

  return candidates.find(fs.existsSync) || candidates[0] || '';
}

function parse(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 16 || bytes.readUInt32LE(0) !== 4) {
    throw Error('Unexpected ASAR format');
  }
  const dataStart = 8 + bytes.readUInt32LE(4);
  const headerLen = bytes.readUInt32LE(12);
  if (dataStart < 16 || dataStart > bytes.length || 16 + headerLen > dataStart) {
    throw Error('Unexpected ASAR format');
  }
  const header = JSON.parse(bytes.subarray(16, 16 + headerLen).toString('utf8'));
  return { header, dataStart };
}

function entries(header) {
  const map = new Map();
  (function walk(tree, prefix) {
    for (const [name, item] of Object.entries(tree.files || {})) {
      const p = prefix ? prefix + '/' + name : name;
      if (item.files) walk(item, p);
      else map.set(p, item);
    }
  })(header, '');
  return map;
}

function packedText(bytes, p) {
  const { header, dataStart } = parse(bytes);
  const item = entries(header).get(p);
  if (!item || item.unpacked || item.link) return null;
  const off = Number(item.offset);
  const size = Number(item.size);
  if (!Number.isFinite(off) || !Number.isFinite(size) || off < 0 || size < 0 || dataStart + off + size > bytes.length) {
    throw Error('Unexpected ASAR format');
  }
  return bytes.subarray(dataStart + off, dataStart + off + size).toString('utf8');
}

function scanFuseWire(buf, limit = buf.length, state = { seenOff: false, seenUnknown: false }) {
  let pos = 0;
  while ((pos = buf.indexOf(FUSE_SENTINEL, pos)) >= 0 && pos < limit) {
    const w = pos + FUSE_SENTINEL.length;
    pos++;
    if (w + 2 > buf.length || buf[w] !== 1) { state.seenUnknown = true; continue; }
    const len = buf[w + 1];
    if (len <= 4 || w + 2 + len > buf.length) { state.seenUnknown = true; continue; }
    const flag = buf.subarray(w + 2, w + 2 + len).toString('latin1')[4];
    if (flag === '1') return 'on';
    if (flag === '0') state.seenOff = true; else state.seenUnknown = true;
  }
  return null;
}

function asarIntegrityFuse(targetDir = appDirOf(resolveArchive())) {
  const exe = process.platform === 'darwin'
    ? path.join(targetDir, 'Frameworks', 'Electron Framework.framework', 'Electron Framework')
    : process.platform === 'win32'
    ? path.join(targetDir, 'Antigravity.exe')
    : [path.join(targetDir, 'antigravity'), path.join(targetDir, 'Antigravity')].find(fs.existsSync) || path.join(targetDir, 'antigravity');
  if (!fs.existsSync(exe)) return 'unknown';

  const state = { seenOff: false, seenUnknown: false };
  let fd;
  try {
    fd = fs.openSync(exe, 'r');
    const CHUNK = 4 * 1024 * 1024, TAIL = 512, buf = Buffer.allocUnsafe(CHUNK + TAIL);
    let pos = 0;
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, pos);
      if (n <= 0) break;
      const eof = n < buf.length, limit = eof ? n : n - TAIL;
      const hit = scanFuseWire(buf.subarray(0, n), limit, state);
      if (hit === 'on') return 'on';
      if (eof) break;
      pos += limit;
    }
    return !state.seenUnknown && state.seenOff ? 'off' : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
  }
}

function compiles(source, name) {
  try {
    new vm.Script('(function (exports, require, module, __filename, __dirname) {' + source + '\n})', { filename: name });
    return true;
  } catch {
    return false;
  }
}

function formatPatchBlock(script) {
  return '\n\n' + MARKER + '\n;\n' + script + '\n' + END_MARKER + '\n';
}

function stripPatchBlock(preload) {
  if (typeof preload !== 'string' || !preload.includes(MARKER)) return null;
  const startIdx = preload.indexOf('\n\n' + MARKER);
  const s = startIdx >= 0 ? startIdx : preload.indexOf(MARKER);
  const endIdx = preload.indexOf(END_MARKER, s);
  if (endIdx < 0) return null;
  let after = endIdx + END_MARKER.length;
  if (preload[after] === '\r') after++;
  if (preload[after] === '\n') after++;
  return preload.slice(0, s) + preload.slice(after);
}

function rebuildPreloadAsar(sourceBytes, transformPreload) {
  const { header, dataStart } = parse(sourceBytes);
  const chunks = [];
  let offset = 0;

  function walk(tree, prefix = '') {
    for (const [name, item] of Object.entries(tree.files || {})) {
      const p = prefix ? prefix + '/' + name : name;
      if (item.files) { walk(item, p); continue; }
      if (item.unpacked || item.link) continue;
      const off = Number(item.offset), sz = Number(item.size);
      if (!Number.isFinite(off) || !Number.isFinite(sz) || off < 0 || sz < 0 || dataStart + off + sz > sourceBytes.length) {
        throw Error('Unexpected ASAR format');
      }
      let content = sourceBytes.subarray(dataStart + off, dataStart + off + sz);
      if (p === 'dist/preload.js') {
        content = Buffer.from(transformPreload(content.toString('utf8')), 'utf8');
        const blockSize = (item.integrity && item.integrity.blockSize) || 4194304;
        const blocks = [];
        for (let i = 0; i < content.length; i += blockSize) {
          blocks.push(sha(content.subarray(i, i + blockSize)));
        }
        item.integrity = { algorithm: 'SHA256', hash: sha(content), blockSize, blocks };
      }
      item.offset = String(offset);
      item.size = content.length;
      offset += content.length;
      chunks.push(content);
    }
  }

  walk(header);
  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const padded = Math.ceil((4 + json.length) / 4) * 4;
  const head = Buffer.alloc(4 + padded);
  head.writeUInt32LE(padded, 0);
  head.writeUInt32LE(json.length, 4);
  json.copy(head, 8);
  const size = Buffer.alloc(8);
  size.writeUInt32LE(4, 0);
  size.writeUInt32LE(head.length, 4);
  const output = Buffer.concat([size, head, ...chunks]);

  const decoded = parse(output);
  (function verify(tree) {
    for (const item of Object.values(tree.files || {})) {
      if (item.files) { verify(item); continue; }
      if (item.unpacked || item.link) continue;
      const data = output.subarray(decoded.dataStart + Number(item.offset), decoded.dataStart + Number(item.offset) + item.size);
      if (data.length !== item.size) throw Error('Repacked archive verification failed');
      if (item.integrity) {
        if (sha(data) !== item.integrity.hash) throw Error('Repacked archive verification failed');
        if (Array.isArray(item.integrity.blocks)) {
          const bs = item.integrity.blockSize || 4194304;
          if (data.length > 0 && Math.ceil(data.length / bs) !== item.integrity.blocks.length) {
            throw Error('Repacked archive verification failed');
          }
          for (let i = 0, bi = 0; i < data.length; i += bs, bi++) {
            if (sha(data.subarray(i, i + bs)) !== item.integrity.blocks[bi]) {
              throw Error('Repacked archive verification failed');
            }
          }
        }
      }
    }
  })(decoded.header);

  return output;
}

function inspect(original, script, targetDir = appDirOf(resolveArchive())) {
  const errors = [], warnings = [];
  let pkg = {};
  try { pkg = JSON.parse(packedText(original, 'package.json') || '{}'); } catch {}
  const preload = packedText(original, 'dist/preload.js');
  const main = packedText(original, 'dist/main.js');

  if (pkg.productName !== 'Antigravity') errors.push('package.json does not describe Antigravity');
  if (pkg.main !== 'dist/main.js') errors.push('the app entry point is no longer dist/main.js');
  if (preload === null) errors.push('dist/preload.js is missing or not packed in the archive');
  if (main === null) errors.push('dist/main.js is missing or not packed in the archive');
  if (preload && preload.includes(MARKER)) {
    errors.push('this archive already contains Clawd mascot without a matching backup; restore or reinstall Antigravity first');
  }
  if (preload !== null && !compiles(preload + formatPatchBlock(script), 'dist/preload.js')) {
    errors.push('the patched dist/preload.js would not compile');
  }

  const fuse = asarIntegrityFuse(targetDir);
  if (fuse === 'on') errors.push('Electron ASAR integrity validation is enabled for this build');
  if (fuse === 'unknown' && process.platform === 'darwin') {
    errors.push('could not verify the macOS Electron ASAR integrity fuse; refusing to modify the application');
  }

  if (preload !== null && !preload.includes("'agent:update-active-count'")) {
    warnings.push('preload no longer mentions agent:update-active-count; Clawd thinking state will stay passive');
  }

  return { version: pkg.version || 'unknown', errors, warnings };
}

function repack(original, script) {
  return rebuildPreloadAsar(original, (preload) => preload + formatPatchBlock(script));
}

function permissionError(p) {
  if (process.platform === 'win32') {
    return Error('Permission denied writing to ' + p + '. Close Antigravity completely or run PowerShell as Administrator.');
  }
  return Error('Permission denied writing to ' + p + '. Run with: sudo node manage-clawd.cjs ' + (process.argv[2] || 'install'));
}

function replace(bytes, targetArchive = resolveArchive() || 'app.asar') {
  const temp = targetArchive + '.clawd-mascot.tmp.' + process.pid;
  try {
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, targetArchive);
  } catch (e) {
    try { fs.unlinkSync(temp); } catch {}
    if (e.code === 'EBUSY') {
      throw Error('The app archive is in use. Close Antigravity completely (including the system tray icon) and try again.');
    }
    if (['EACCES', 'EPERM'].includes(e.code)) throw permissionError(targetArchive);
    throw e;
  }
}

function writeAtomic(target, data) {
  const tmp = target + '.tmp.' + process.pid + '.' + Date.now();
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, target);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    if (['EACCES', 'EPERM'].includes(e.code)) throw permissionError(target);
    throw e;
  }
}

function signedMacBundle(archive) {
  if (process.platform !== 'darwin') return null;
  const resources = path.dirname(archive);
  const contents = path.dirname(resources);
  const bundle = path.dirname(contents);
  if (path.basename(archive) !== 'app.asar' || path.basename(resources) !== 'Resources' ||
      path.basename(contents) !== 'Contents' || !bundle.endsWith('.app')) return null;
  return isFile(path.join(contents, '_CodeSignature', 'CodeResources')) ? bundle : null;
}

function readReceipt(receiptPath, backupPath) {
  if (!fs.existsSync(receiptPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('invalid');
    return parsed;
  } catch {
    throw Error('Corrupt Clawd receipt at ' + receiptPath + '; remove it or restore from ' + backupPath);
  }
}

function main() {
  let action = process.argv[2];
  if (action === 'uninstall') action = 'restore';
  if (!['install', 'restore', 'verify', 'status'].includes(action)) {
    throw Error('Usage: node manage-clawd.cjs install|verify|status|restore|uninstall [app-or-asar-path]');
  }

  const archive = resolveArchive();
  if (!archive || !isFile(archive)) throw Error('Antigravity app.asar was not found at ' + archive);
  if (signedMacBundle(archive)) {
    throw Error('Patching signed macOS builds of Antigravity breaks its code signature and is disabled for safety.');
  }

  const appDir = appDirOf(archive);
  const backup = archive + '.clawd-mascot.backup';
  const receipt = archive + '.clawd-mascot.json';
  const current = fs.readFileSync(archive);
  const digest = sha(current);
  const r = readReceipt(receipt, backup);

  if (action === 'restore') {
    const curPreload = packedText(current, 'dist/preload.js') || '';
    if (r && fs.existsSync(backup) && digest === r.patched) {
      const b = fs.readFileSync(backup);
      if (sha(b) !== r.original) throw Error('Backup checksum does not match receipt.');
      replace(b, archive);
      console.log('Original Antigravity ' + (r.version || '') + ' restored (Clawd mascot removed).');
      return;
    }
    if (r && digest === r.original) {
      console.log('Original Antigravity archive is already restored.');
      return;
    }
    if (stripPatchBlock(curPreload) !== null) {
      const stripped = rebuildPreloadAsar(current, (p) => stripPatchBlock(p));
      replace(stripped, archive);
      console.log('Removed Clawd mascot block in-place while preserving other patches.');
      return;
    }
    if (!r || !fs.existsSync(backup)) throw Error('No Clawd mascot backup found.');
    throw Error('The app archive changed since installation (likely an app update). Nothing to restore.');
  }

  let original = current;
  let state = 'not installed';
  const curPreload = packedText(current, 'dist/preload.js') || '';
  if (r && digest === r.patched) {
    if (!fs.existsSync(backup)) throw Error('Clawd mascot is installed but backup is missing at ' + backup);
    original = fs.readFileSync(backup);
    if (sha(original) !== r.original) throw Error('Original backup checksum does not match receipt.');
    state = 'installed';
  } else if (stripPatchBlock(curPreload) !== null) {
    original = rebuildPreloadAsar(current, (p) => stripPatchBlock(p));
    state = 'installed (coexisting with another patch)';
  } else if (r && digest !== r.original) {
    state = 'removed or overwritten by an app update';
  }

  let modVersion = '1.0.0';
  try {
    modVersion = String(JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).version || '1.0.0').trim();
  } catch {}
  const script = fs.readFileSync(path.join(__dirname, 'clawd-sprites.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'clawd-svg-pets.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'clawd-mascot.js'), 'utf8');
  const report = inspect(original, script, appDir);
  const label = 'Antigravity ' + report.version;

  for (const w of report.warnings) console.warn('Note: ' + w + '.');

  if (action === 'status') {
    console.log(label + ': Clawd mascot ' + state + (r ? ' (last installed for ' + r.version + ' at ' + r.installedAt + ')' : '') + '.');
    console.log(report.errors.length ? 'Cannot be patched:\n - ' + report.errors.join('\n - ') : 'Ready to patch.');
    return;
  }

  if (report.errors.length) {
    throw Error('Cannot patch ' + label + ':\n - ' + report.errors.join('\n - '));
  }

  const patched = repack(original, script);
  if (action === 'verify') {
    console.log(label + ': archive rebuild verified, with all packed file SHA-256 integrity hashes intact. No files changed.');
    return;
  }
  if (digest === sha(patched)) {
    console.log('Latest Clawd mascot (' + modVersion + ') is already installed for ' + label + '; checksum verified.');
    return;
  }

  let createdBackup = false, movedOld = '', swapped = false;
  try {
    if (fs.existsSync(backup) && sha(fs.readFileSync(backup)) !== sha(original)) {
      const old = backup + '.' + (r && r.version ? r.version : 'previous') + '-' + Date.now();
      try { fs.renameSync(backup, old); } catch (e) {
        if (['EACCES', 'EPERM'].includes(e.code)) throw permissionError(old);
        throw e;
      }
      movedOld = old;
    }
    if (!fs.existsSync(backup)) {
      try { fs.writeFileSync(backup, original, { flag: 'wx' }); } catch (e) {
        if (['EACCES', 'EPERM'].includes(e.code)) throw permissionError(backup);
        throw e;
      }
      createdBackup = true;
    }
    const next = {
      version: report.version,
      modVersion,
      original: sha(original),
      patched: sha(patched),
      installedAt: new Date().toISOString(),
      backup
    };
    replace(patched, archive);
    swapped = true;
    writeAtomic(receipt, JSON.stringify(next, null, 2));
    console.log('Installed Clawd mascot v' + modVersion + ' for ' + label + '. Backup saved at ' + backup);
  } catch (e) {
    if (swapped) { try { replace(original, archive); } catch {} }
    if (createdBackup) { try { fs.unlinkSync(backup); } catch {} }
    if (movedOld) { try { fs.renameSync(movedOld, backup); } catch {} }
    throw e;
  }
}

if (require.main === module) {
  try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}

module.exports = {
  MARKER,
  END_MARKER,
  resolveArchive,
  parse,
  packedText,
  asarIntegrityFuse,
  inspect,
  repack,
  replace,
  main
};
