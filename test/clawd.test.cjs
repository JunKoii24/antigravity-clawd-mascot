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
