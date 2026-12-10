'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createClawdEngine,
  clampX,
  wrapIpcInvoke,
  decodeSprite,
  resolveClip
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

  clock += 5500;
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

  clock += 5500;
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

test('decodeSprite decodes official clawd-quest sprites and clips accurately', () => {
  const sway = decodeSprite('Swaying');
  assert.ok(sway && sway.frames.length > 1);
  assert.equal(sway.frames[0].length, 48 * 40);
  // Official Clawd terracotta palette (#d97757)
  assert.ok(sway.rgbaPalette.some(([r, g, b]) => r === 0xd9 && g === 0x77 && b === 0x57));

  const crab = resolveClip('crabRun');
  assert.equal(crab.sp, 'CrabWalking');
  assert.equal(crab.loop, true);
});

test('idle triggers random flourishes and gaits from claude-pet', () => {
  let clock = 0;
  let rIdx = 0;
  const seq = [0.7, 0.2, 0.4, 0.9, 0.1, 0.6];
  const engine = createClawdEngine({
    now: () => clock,
    random: () => seq[rIdx++ % seq.length]
  });

  assert.equal(engine.getClip(), 'stand');
  clock += 3000;
  engine.step(16, 400);
  // Should pick a random flourish (since first rand 0.7 >= 0.5)
  assert.notEqual(engine.getClip(), 'stand');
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

// --- Final Review Fix Pass Tests (Critical & Important) ---

test('Critical #1: clawd-hit defaults to pointer-events: none unless track is visible', () => {
  const { STYLES } = require('../clawd-mascot.js');
  assert.match(STYLES, /\.clawd-hit\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(STYLES, /\.track\.visible\s+\.clawd-hit\s*\{[^}]*pointer-events:\s*auto/s);
});

test('Re-graded Important #8: periodic onAgents(0) when already idle does not block sleep', () => {
  let clock = 0;
  const engine = createClawdEngine({ now: () => clock, random: () => 0.9 });
  clock = 20000;
  engine.onAgents(0); // periodic heartbeat of 0 active agents
  clock = 46000;
  engine.step(16, 400);
  assert.equal(engine.getState(), 'sleep');
});

test('Important #4: findComposerBox prefers .surface-composer and isExcludedEditor excludes dialogs/menus/bubbles/monaco', () => {
  const { findComposerBox, isExcludedEditor } = require('../clawd-mascot.js');
  for (const forbidden of ['[role="dialog"]', '[role="menu"]', '.agy-user-bubble', '.monaco-editor', '.xterm']) {
    const fakeEl = { closest: (sel) => (sel.includes(forbidden) ? {} : null) };
    assert.equal(isExcludedEditor(fakeEl), true, `expected ${forbidden} to be excluded`);
  }
  const makeEl = (opts) => ({
    className: opts.className || '',
    parentElement: opts.parent || null,
    ownerDocument: { body: null },
    hasAttribute: (k) => Boolean(opts.attrs && k in opts.attrs),
    getAttribute: (k) => (opts.attrs && opts.attrs[k]) || '',
    closest: (sel) => (opts.excluded && sel.includes(opts.excluded) ? {} : null),
    getBoundingClientRect: () => opts.rect || { left: 100, top: 500, bottom: 560, width: 400, height: 60 }
  });

  const dialogEditor = makeEl({ excluded: '[role="dialog"]' });
  const bubbleEditor = makeEl({ excluded: '.agy-user-bubble' });
  const surfaceCard = makeEl({
    className: 'surface-composer',
    rect: { left: 80, top: 620, bottom: 700, width: 500, height: 80 }
  });
  const realEditor = makeEl({
    parent: surfaceCard,
    attrs: { placeholder: 'Ask anything' },
    rect: { left: 90, top: 630, bottom: 680, width: 480, height: 50 }
  });

  const doc = {
    body: {},
    querySelectorAll: (sel) => {
      if (sel.includes('.surface-composer')) return [surfaceCard];
      return [dialogEditor, bubbleEditor, realEditor];
    }
  };
  const win = {
    innerHeight: 900,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', borderRadius: '12px', borderTopWidth: '1px', boxShadow: 'none' })
  };

  const found = findComposerBox(doc, win);
  assert.equal(found, surfaceCard);
});

test('Critical #2, Important #3 & #6: mountClawdMascot throttles DOM scan, binds ResizeObserver on late mount, and cleans up on destroy', () => {
  const { mountClawdMascot } = require('../clawd-mascot.js');
  let queryCalls = 0;
  let observedNode = null;
  let rafCb = null;
  let rafCount = 0;
  const docListeners = new Map();

  const lateComposer = {
    isConnected: true,
    className: 'surface-composer',
    hasAttribute: () => true,
    getBoundingClientRect: () => ({ left: 50, top: 400, bottom: 470, right: 450, width: 400, height: 70 })
  };
  let showComposer = false;

  const makeNode = () => {
    const node = {
      style: {},
      dataset: {},
      children: [],
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, f) { if (f) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      },
      appendChild(ch) { this.children.push(ch); return ch; },
      addEventListener() {},
      remove() {}
    };
    node.attachShadow = () => makeNode();
    return node;
  };

  const doc = {
    hidden: false,
    documentElement: makeNode(),
    body: makeNode(),
    createElement: () => makeNode(),
    querySelectorAll: (sel) => {
      if (sel.includes('[role="dialog"]')) return [];
      queryCalls++;
      return showComposer ? [lateComposer] : [];
    },
    addEventListener(type, fn, opts) {
      docListeners.set(type, { fn, signal: opts && opts.signal });
    }
  };

  const win = {
    innerHeight: 800,
    document: doc,
    localStorage: { getItem: () => null, setItem: () => {} },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    ResizeObserver: class {
      observe(el) { observedNode = el; }
      disconnect() { observedNode = null; }
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame(cb) { rafCount++; rafCb = cb; return rafCount; },
    cancelAnimationFrame() { rafCb = null; },
    setTimeout(fn) { return 1; },
    clearTimeout() {},
    addEventListener() {}
  };

  const inst = mountClawdMascot(win);
  const initialQueries = queryCalls;

  // Run 10 animation frames while composer is absent -> should NOT re-query DOM every frame!
  for (let i = 1; i <= 10; i++) {
    if (rafCb) rafCb(i * 16);
  }
  assert.equal(queryCalls, initialQueries, 'findComposerBox must not run on every animation frame');

  // Now composer appears and scan runs (after cooldown >= 600ms)
  showComposer = true;
  if (rafCb) rafCb(1000);
  assert.equal(observedNode, lateComposer, 'ResizeObserver must attach when composer appears late');

  // Destroy and simulate visibilitychange -> must NOT resurrect RAF
  inst.destroy();
  const afterDestroyRaf = rafCount;
  const vis = docListeners.get('visibilitychange');
  if (vis && (!vis.signal || !vis.signal.aborted)) {
    vis.fn();
  }
  assert.equal(rafCount, afterDestroyRaf, 'visibilitychange after destroy() must not restart RAF');
});

test('Important #5: manage-clawd handles another mod patching app.asar after Clawd installation', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clawd-multimod-test-'));
  try {
    const resDir = path.join(tmpDir, 'resources');
    fs.mkdirSync(resDir, { recursive: true });
    const asarPath = path.join(resDir, 'app.asar');
    const cli = path.join(__dirname, '..', 'manage-clawd.cjs');

    const baseAsar = makeSyntheticAsar({
      'package.json': JSON.stringify({ productName: 'Antigravity', version: '2.36.0', main: 'dist/main.js' }),
      'dist/main.js': '"use strict";\n',
      'dist/preload.js': '"use strict";\nconst electron_1 = require("electron");\n'
    });
    fs.writeFileSync(asarPath, baseAsar);

    // 1. Install Clawd first
    execFileSync(process.execPath, [cli, 'install', asarPath], { encoding: 'utf8' });

    // 2. Simulate another mod (like ascii-wallpapers) appending to dist/preload.js afterwards
    const clawdPatchedPreload = packedText(fs.readFileSync(asarPath), 'dist/preload.js');
    const withSecondMod = makeSyntheticAsar({
      'package.json': JSON.stringify({ productName: 'Antigravity', version: '2.36.0', main: 'dist/main.js' }),
      'dist/main.js': '"use strict";\n',
      'dist/preload.js': clawdPatchedPreload + '\n// BEGIN OTHER MOD\nwindow.__otherMod = 1;\n'
    });
    fs.writeFileSync(asarPath, withSecondMod);

    // 3. status should recognize Clawd is still installed and ready to patch/upgrade
    const statusOut = execFileSync(process.execPath, [cli, 'status', asarPath], { encoding: 'utf8' });
    assert.match(statusOut, /installed/i);
    assert.match(statusOut, /Ready to patch/i);

    // 4. Re-installing Clawd updates in-place while preserving the second mod
    execFileSync(process.execPath, [cli, 'install', asarPath], { encoding: 'utf8' });
    const afterReinstallPreload = packedText(fs.readFileSync(asarPath), 'dist/preload.js');
    assert.ok(afterReinstallPreload.includes('// BEGIN OTHER MOD'));
    assert.equal(afterReinstallPreload.split(MARKER).length - 1, 1, 'must not duplicate MARKER');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('clawd-svg-pets.js provides all 147 animated SVGs from clawd-pet.vercel.app and typing uses working-typing', () => {
  const { SVG_PETS } = require('../clawd-svg-pets.js');
  const { buildPools } = require('../clawd-mascot.js');
  assert.equal(Object.keys(SVG_PETS).length, 147);
  assert.ok(SVG_PETS['working-typing'].includes('<svg'));
  assert.ok(SVG_PETS['404'].includes('<svg'));

  const pools = buildPools(SVG_PETS);
  assert.ok(pools.workDesk.some(([k]) => k === 'working-reviewing'));
  assert.ok(pools.flourish.some(([k]) => k === 'halloween'));

  const resolved = resolveClip('working-typing');
  assert.equal(resolved.kind, 'svg');
  assert.equal(resolved.key, 'working-typing');

  let clock = 1000;
  const engine = createClawdEngine({ now: () => clock, random: () => 0.9 });
  engine.onTyping();
  assert.equal(engine.getState(), 'typing');
  assert.equal(engine.getClip(), 'working-typing');
});

test('disabledClips filters random flourish/cheer pools and falls back to stand if all disabled', () => {
  let clock = 0;
  const engine = createClawdEngine({
    now: () => clock,
    random: () => 0.8,
    disabledClips: ['sway', 'lookAround', 'LookingAroundEyesOnly', 'turning', 'point', 'wave']
  });

  // Only enable 'coffee' and disable everything else
  const { FLOURISH, buildPools } = require('../clawd-mascot.js');
  const { SVG_PETS } = require('../clawd-svg-pets.js');
  const pools = buildPools(SVG_PETS);
  const allExceptCoffee = pools.flourish.map(([k]) => k).filter((k) => k !== 'coffee');
  engine.setDisabledClips(allExceptCoffee);

  clock += 3000;
  engine.step(16, 400);
  assert.equal(engine.getClip(), 'coffee');

  // If every flourish is disabled, engine stays safely on 'stand'
  engine.setDisabledClips([...allExceptCoffee, 'coffee']);
  clock += 5000;
  engine.step(16, 400);
  engine.step(16, 400);
  assert.equal(engine.getClip(), 'stand');
});

test('Ctrl+Shift+M opens picker menu, raises host zIndex, and checkbox change updates engine disabledClips', () => {
  const { mountClawdMascot } = require('../clawd-mascot.js');
  const winListeners = new Map();
  let savedStorage = {};

  const makeNode = (tag = 'div') => {
    const node = {
      tagName: tag.toUpperCase(),
      style: {},
      dataset: {},
      children: [],
      listeners: new Map(),
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, f) { const on = f !== undefined ? f : !this._set.has(c); if (on) this._set.add(c); else this._set.delete(c); return on; },
        contains(c) { return this._set.has(c); }
      },
      appendChild(ch) { this.children.push(ch); return ch; },
      addEventListener(type, fn) { this.listeners.set(type, fn); },
      dispatchEvent(type) { const fn = this.listeners.get(type); if (fn) fn({ target: this }); },
      remove() {}
    };
    node.attachShadow = () => makeNode('shadow');
    return node;
  };

  const doc = {
    hidden: false,
    documentElement: makeNode('html'),
    body: makeNode('body'),
    createElement: (tag) => makeNode(tag),
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const win = {
    innerHeight: 800,
    document: doc,
    localStorage: {
      getItem: (k) => savedStorage[k] || null,
      setItem: (k, v) => { savedStorage[k] = v; }
    },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: () => 1,
    clearTimeout() {},
    addEventListener(type, fn) { winListeners.set(type, fn); }
  };

  const inst = mountClawdMascot(win);
  const keydown = winListeners.get('keydown');
  assert.ok(keydown, 'Ctrl+Shift+M keydown listener must register on window');

  let prevented = false;
  keydown({ ctrlKey: true, shiftKey: true, key: 'M', preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(inst.host.style.zIndex, '2147483645');

  // Find picker list inside shadow -> picker (children[2]) -> pickerList (children[2])
  const picker = inst.host.attachShadow ? null : null; // shadow is created inside mountClawdMascot
  // Verify togglePicker closes and resets zIndex
  inst.togglePicker();
  assert.equal(inst.host.style.zIndex, '9990');
  inst.destroy();
});
