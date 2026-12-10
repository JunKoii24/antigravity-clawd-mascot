'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createClawdEngine,
  clampX,
  wrapIpcInvoke,
  buildClawdSvg
} = require('../clawd-mascot.js');

test('clampX handles narrow composer and normal bounds safely', () => {
  assert.equal(clampX(50, 20, 36), 0);
  assert.equal(clampX(-10, 300, 36), 4);
  assert.equal(clampX(500, 300, 36), 300 - 36 - 4);
  assert.equal(clampX(120, 300, 36), 120);
});

test('typing state enters immediately and decays back to idle after 1300ms', () => {
  let clock = 1000;
  const states = [];
  const engine = createClawdEngine({
    now: () => clock,
    random: () => 0.9, // prevent random walk trigger during idle check
    onStateChange: (s) => states.push(s)
  });

  assert.equal(engine.getState(), 'idle');
  engine.onTyping();
  assert.equal(engine.getState(), 'typing');

  clock += 800;
  engine.step(16, 400);
  assert.equal(engine.getState(), 'typing');

  clock += 600; // total 1400ms > 1200ms
  engine.step(16, 400);
  assert.equal(engine.getState(), 'idle');
  assert.deepEqual(states, ['typing', 'idle']);
});

test('agent active count drives thinking -> done -> idle transitions', () => {
  let clock = 5000;
  const engine = createClawdEngine({
    now: () => clock,
    random: () => 0.9
  });

  engine.onAgents(1);
  assert.equal(engine.getState(), 'thinking');

  // Typing while agent is thinking keeps thinking priority
  engine.onTyping();
  assert.equal(engine.getState(), 'thinking');

  // Agent finishes -> done celebration
  engine.onAgents(0);
  assert.equal(engine.getState(), 'done');

  clock += 1000;
  engine.step(16, 400);
  assert.equal(engine.getState(), 'done');

  clock += 700; // 1700ms > 1500ms
  engine.step(16, 400);
  assert.equal(engine.getState(), 'idle');
});

test('long inactivity enters sleep, and click triggers happy jump', () => {
  let clock = 0;
  const engine = createClawdEngine({
    now: () => clock,
    random: () => 0.9
  });

  clock = 46000;
  engine.step(16, 400);
  assert.equal(engine.getState(), 'sleep');

  engine.onClick();
  assert.equal(engine.getState(), 'happy');

  clock += 1300;
  engine.step(16, 400);
  assert.equal(engine.getState(), 'idle');
});

test('step caps large dt at 100ms to prevent tab-switch teleporting', () => {
  let clock = 0;
  const engine = createClawdEngine({
    now: () => clock,
    random: () => 0.0 // trigger walk immediately
  });

  // Trigger walk
  engine.setWalkForTest(1);
  const startX = engine.getPos().x;
  engine.step(5000, 500); // 5s tab switch! Should cap at 100ms
  const moved = Math.abs(engine.getPos().x - startX);
  assert.ok(moved > 0 && moved <= 15, `expected capped movement <= 15px, got ${moved}`);
});

test('wrapIpcInvoke chains cleanly with existing wrappers like ascii-wallpapers', async () => {
  const seenByPrior = [];
  const seenAgents = [];
  const ipc = {
    async invoke(channel, ...args) {
      seenByPrior.push([channel, ...args]);
      return 'ok:' + channel;
    }
  };

  const unhook = wrapIpcInvoke(ipc, (n) => seenAgents.push(n));
  const res1 = await ipc.invoke('agent:update-active-count', 2);
  const res2 = await ipc.invoke('other:channel', 'abc');

  assert.equal(res1, 'ok:agent:update-active-count');
  assert.equal(res2, 'ok:other:channel');
  assert.deepEqual(seenAgents, [2]);
  assert.equal(seenByPrior.length, 2);

  unhook();
  await ipc.invoke('agent:update-active-count', 0);
  assert.deepEqual(seenAgents, [2]);
});

test('buildClawdSvg includes terracotta Clawd pixel artwork and status bubbles', () => {
  const svg = buildClawdSvg();
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('#D97757'));
  assert.ok(svg.includes('clawd-leg'));
  assert.ok(svg.includes('clawd-eye'));
});

// --- Task 2: ASAR Patcher & CLI Tests ---
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const {
  inspect,
  repack,
  packedText,
  MARKER
} = require('../manage-clawd.cjs');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function makeSyntheticAsar(filesMap) {
  const tree = { files: {} };
  const chunks = [];
  let offset = 0;

  for (const [relPath, text] of Object.entries(filesMap)) {
    const parts = relPath.split('/');
    let cur = tree;
    for (let i = 0; i < parts.length - 1; i++) {
      cur.files[parts[i]] = cur.files[parts[i]] || { files: {} };
      cur = cur.files[parts[i]];
    }
    const buf = Buffer.from(text, 'utf8');
    cur.files[parts[parts.length - 1]] = {
      size: buf.length,
      offset: String(offset),
      integrity: {
        algorithm: 'SHA256',
        hash: sha256(buf),
        blockSize: 4194304,
        blocks: [sha256(buf)]
      }
    };
    offset += buf.length;
    chunks.push(buf);
  }

  const json = Buffer.from(JSON.stringify(tree), 'utf8');
  const padded = Math.ceil((4 + json.length) / 4) * 4;
  const head = Buffer.alloc(4 + padded);
  head.writeUInt32LE(padded, 0);
  head.writeUInt32LE(json.length, 4);
  json.copy(head, 8);
  const size = Buffer.alloc(8);
  size.writeUInt32LE(4, 0);
  size.writeUInt32LE(head.length, 4);
  return Buffer.concat([size, head, ...chunks]);
}

test('inspect and repack validate synthetic app.asar and reject broken JS', () => {
  const clean = makeSyntheticAsar({
    'package.json': JSON.stringify({ productName: 'Antigravity', version: '2.36.0', main: 'dist/main.js' }),
    'dist/main.js': '"use strict";\nmodule.exports = {};\n',
    'dist/preload.js': '"use strict";\nconst electron_1 = require("electron");\n'
  });

  const script = fs.readFileSync(path.join(__dirname, '..', 'clawd-mascot.js'), 'utf8');
  const rep = inspect(clean, script, os.tmpdir());
  assert.deepEqual(rep.errors, []);

  const bad = inspect(clean, 'function broken( {', os.tmpdir());
  assert.ok(bad.errors.some((e) => e.includes('would not compile')));

  const patched = repack(clean, script);
  const preload = packedText(patched, 'dist/preload.js');
  assert.ok(preload.includes(MARKER));
  assert.ok(preload.includes('__agyClawdInstalled'));
});

test('CLI install -> status -> verify -> restore round-trips byte-identically and coexists with ascii-wallpapers', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clawd-asar-test-'));
  try {
    const resDir = path.join(tmpDir, 'resources');
    fs.mkdirSync(resDir, { recursive: true });
    const asarPath = path.join(resDir, 'app.asar');

    const withWallpapers = makeSyntheticAsar({
      'package.json': JSON.stringify({ productName: 'Antigravity', version: '2.36.0', main: 'dist/main.js' }),
      'dist/main.js': '"use strict";\n',
      'dist/preload.js': '"use strict";\nconst electron_1 = require("electron");\n// BEGIN LOCAL ASCII WALLPAPERS\nwindow.__agyAsciiInstalled = true;\n'
    });
    fs.writeFileSync(asarPath, withWallpapers);

    const cli = path.join(__dirname, '..', 'manage-clawd.cjs');
    const outInstall = execFileSync(process.execPath, [cli, 'install', asarPath], { encoding: 'utf8' });
    assert.match(outInstall, /Installed Clawd mascot/i);

    const outStatus = execFileSync(process.execPath, [cli, 'status', asarPath], { encoding: 'utf8' });
    assert.match(outStatus, /installed/i);

    const outVerify = execFileSync(process.execPath, [cli, 'verify', asarPath], { encoding: 'utf8' });
    assert.match(outVerify, /verified/i);

    const patchedBytes = fs.readFileSync(asarPath);
    assert.notEqual(sha256(patchedBytes), sha256(withWallpapers));
    assert.ok(packedText(patchedBytes, 'dist/preload.js').includes('// BEGIN LOCAL ASCII WALLPAPERS'));
    assert.ok(packedText(patchedBytes, 'dist/preload.js').includes(MARKER));

    const outRestore = execFileSync(process.execPath, [cli, 'restore', asarPath], { encoding: 'utf8' });
    assert.match(outRestore, /restored/i);

    const restoredBytes = fs.readFileSync(asarPath);
    assert.equal(sha256(restoredBytes), sha256(withWallpapers));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
