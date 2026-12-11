/* Antigravity Clawd Mascot — official clawd-quest pixel sprites & random clip scheduler (inspired by claude-pet). */
;(() => {
  'use strict';

  const CW = 48;
  const CH = 40;
  const AX = 20;
  const AY = 40;
  const MASCOT_W = 56;
  const MASCOT_H = 47;
  const EDGE_PAD = 6;
  const TYPING_TIMEOUT_MS = 1200;
  const DONE_DURATION_MS = 2400;
  const HAPPY_DURATION_MS = 1800;
  const PAUSE_MS = 500;
  const SLEEP_AFTER_MS = 45000;
  const MAX_DT_MS = 100;
  const PREFS_KEY = 'agyClawdMascotPrefs.v1';

  const GAITS = [['walk', 6], ['crabRun', 2], ['run', 2]];
  const GAIT_SPEED = { walk: 48, crabRun: 58, run: 128 };

  const FLOURISH = [
    ['sway', 3], ['lookAround', 3], ['LookingAroundEyesOnly', 2], ['turning', 3], ['point', 3], ['wave', 3],
    ['danceOnce', 3], ['excitedPick', 2], ['hula', 2], ['startHop', 2], ['Jumping', 2], ['breakOnce', 2],
    ['thinking', 1], ['lightbulb', 1], ['meditate', 1], ['danceCine', 1], ['confettiCine', 1], ['sparkCine', 1],
    ['facepalm', 1], ['disappointed', 1], ['Dizzy', 1], ['breakCine', 1]
  ];

  const WORK_DESK = [['laptop', 5], ['desktop', 4], ['thinking', 3]];
  const WORK_BEATS = [
    ['lookAround', 2], ['LookingAroundEyesOnly', 2], ['point', 2], ['thinking', 2], ['turning', 2],
    ['lightbulb', 1], ['excitedPick', 1], ['sway', 1], ['startHop', 1], ['wave', 1]
  ];
  const CHEER = ['danceOnce', 'startHop', 'excitedPick', 'wave', 'Jumping', 'hula', 'breakOnce', 'confettiCine', 'sparkCine'];

  function getSpriteData() {
    if (typeof globalThis !== 'undefined' && globalThis.__agyClawdSprites) {
      return globalThis.__agyClawdSprites;
    }
    if (typeof window === 'undefined' && typeof require === 'function') {
      try { return require('./clawd-sprites.js'); } catch {}
    }
    return { SPRITES: {}, CLIPS: {} };
  }

  function hexToRgba(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  const decodedCache = new Map();

  function decodeSprite(name, spriteData = getSpriteData()) {
    const t = spriteData.SPRITES && spriteData.SPRITES[name];
    if (!t) return null;
    if (decodedCache.has(name)) return decodedCache.get(name);

    const a = t.a0 && t.a0[2] > 0 ? t.a0 : [0, 0, t.w, t.h];
    const ox = Math.round(AX - (a[0] + a[2] / 2));
    const oy = AY - (a[1] + a[3]);
    const raw = Uint8Array.from([...t.base].map((c) => (c === '.' ? 255 : parseInt(c, 36))));

    const place = (src) => {
      const out = new Uint8Array(CW * CH).fill(255);
      for (let i = 0; i < src.length; i++) {
        const v = src[i];
        if (v === 255) continue;
        const x = (i % t.w) + ox;
        const y = Math.floor(i / t.w) + oy;
        if (x >= 0 && x < CW && y >= 0 && y < CH) out[y * CW + x] = v;
      }
      return out;
    };

    const frames = [place(raw)];
    for (const d of t.deltas || []) {
      if (d) {
        const toks = d.split(',');
        for (let i = 0; i < toks.length; i++) {
          const tok = toks[i];
          const k = tok.length - 1;
          raw[parseInt(tok.slice(0, k), 36)] = tok[k] === '.' ? 255 : parseInt(tok[k], 36);
        }
      }
      frames.push(place(raw));
    }

    const rgbaPalette = (t.palette || []).map(hexToRgba);
    const out = { name, fps: t.fps || 12, rgbaPalette, frames };
    decodedCache.set(name, out);
    return out;
  }

  const SVG_ANIMATIONS = {
    sleeping: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -20 40 40" width="500" height="500"><defs><style>.breathe{transform-origin:7.5px 15px;animation:breathe-squash 4.5s infinite ease-in-out}.shadow-breathe{transform-origin:7.5px 15.5px;animation:shadow-pulse 4.5s infinite ease-in-out}.z-particle{opacity:0}.z1{animation:float-1 6s infinite ease-in-out;animation-delay:0s}.z2{animation:float-2 6s infinite ease-in-out;animation-delay:2s}.z3{animation:float-3 6s infinite ease-in-out;animation-delay:4s}@keyframes breathe-squash{0%,80%,100%{transform:scale(1,1)}30%,40%{transform:scale(1.02,1.25)}}@keyframes shadow-pulse{0%,80%,100%{transform:scaleX(1);opacity:.4}30%,40%{transform:scaleX(1.05);opacity:.5}}@keyframes float-1{0%{transform:translate(5px,8px) scale(.4);opacity:0}10%{opacity:1}30%{transform:translate(9px,4px) scale(.6)}50%{transform:translate(4px,0) scale(.8)}70%{transform:translate(8px,-4px) scale(1)}90%{opacity:.8}100%{transform:translate(6px,-8px) scale(1.1);opacity:0}}@keyframes float-2{0%{transform:translate(8px,9px) scale(.3);opacity:0}10%{opacity:1}30%{transform:translate(5px,5px) scale(.5)}50%{transform:translate(9px,1px) scale(.7)}70%{transform:translate(6px,-3px) scale(.9)}90%{opacity:.8}100%{transform:translate(8px,-7px) scale(1);opacity:0}}@keyframes float-3{0%{transform:translate(6px,7px) scale(.5);opacity:0}10%{opacity:1}30%{transform:translate(9px,3px) scale(.7)}50%{transform:translate(4px,-1px) scale(.9)}70%{transform:translate(8px,-5px) scale(1.1)}90%{opacity:.8}100%{transform:translate(5px,-9px) scale(1.2);opacity:0}}</style><g id="pixel-z"><rect x="0" y="0" width="4" height="1"/><rect x="2" y="1" width="1" height="1"/><rect x="1" y="2" width="1" height="1"/><rect x="0" y="3" width="4" height="1"/></g><g id="pixel-z-small"><rect x="0" y="0" width="3" height="1"/><rect x="1" y="1" width="1" height="1"/><rect x="0" y="2" width="3" height="1"/></g></defs><rect id="ground-shadow" class="shadow-breathe" x="-1" y="15" width="17" height="1" fill="#000"/><g class="zzz-particles"><use href="#pixel-z" class="z-particle z1" fill="#90A4AE"/><use href="#pixel-z-small" class="z-particle z2" fill="#B0BEC5"/><use href="#pixel-z" class="z-particle z3" fill="#CFD8DC"/></g><g class="breathe"><g fill="#DE886D"><rect x="3" y="9" width="1" height="1"/><rect x="5" y="9" width="1" height="1"/><rect x="9" y="9" width="1" height="1"/><rect x="11" y="9" width="1" height="1"/></g><g fill="#DE886D"><rect x="1" y="10" width="13" height="5"/><rect x="-1" y="13" width="2" height="2"/><rect x="14" y="13" width="2" height="2"/></g><g fill="#000"><rect x="3.5" y="12.5" width="2" height=".4"/><rect x="9.5" y="12.5" width="2" height=".4"/></g></g></svg>'
  };

  function resolveClip(clipName, spriteData = getSpriteData()) {
    if (clipName === 'stand') {
      return { kind: 'canvas', sp: 'Swaying', start: 0, end: 0, fps: 1, loop: true };
    }
    if (SVG_ANIMATIONS[clipName]) {
      return { kind: 'svg', key: clipName, sp: clipName, start: 0, end: 0, fps: 12, loop: true };
    }
    if (clipName === 'laptop') return { kind: 'canvas', sp: 'Laptop', start: 2, end: 33, fps: 12, loop: true };
    if (clipName === 'desktop') return { kind: 'canvas', sp: 'Desktop', start: 2, end: 75, fps: 12, loop: true };
    const CLIPS = spriteData.CLIPS || {};
    const c = CLIPS[clipName];
    if (c) {
      const sp = decodeSprite(c.sp, spriteData);
      const maxIdx = sp ? sp.frames.length - 1 : 0;
      return {
        sp: c.sp,
        start: c.start || 0,
        end: c.end !== undefined ? Math.min(c.end, maxIdx) : maxIdx,
        fps: c.fps || (sp ? sp.fps : 12),
        loop: c.end === undefined
      };
    }
    const sp = decodeSprite(clipName, spriteData);
    const maxIdx = sp ? sp.frames.length - 1 : 0;
    return {
      sp: clipName,
      start: 0,
      end: maxIdx,
      fps: sp ? sp.fps : 12,
      loop: true
    };
  }

  function clampX(x, composerWidth, mascotWidth = MASCOT_W) {
    if (!Number.isFinite(composerWidth) || composerWidth <= mascotWidth + 8) return 0;
    const min = 4;
    const max = Math.max(min, composerWidth - mascotWidth - 4);
    if (!Number.isFinite(x)) return min;
    return Math.min(max, Math.max(min, x));
  }

  function pickWeighted(items, rand, recent = []) {
    const filtered = items.filter(([name]) => !recent.includes(name));
    const pool = filtered.length ? filtered : items;
    let total = 0;
    for (let i = 0; i < pool.length; i++) total += pool[i][1];
    let r = rand() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i][1];
      if (r <= 0) return pool[i][0];
    }
    return pool[pool.length - 1][0];
  }

  function createClawdEngine(opts = {}) {
    const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    const rand = typeof opts.random === 'function' ? opts.random : () => Math.random();
    const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;
    const onClipChange = typeof opts.onClipChange === 'function' ? opts.onClipChange : null;
    const spriteData = opts.spriteData || getSpriteData();

    let state = 'idle';
    let clipName = 'stand';
    let clip = resolveClip('stand', spriteData);
    let clipStartedAt = now();
    let clipUntil = 0;
    let x = 24;
    let targetX = null;
    let dir = 1; // 1 = right, -1 = left
    let activeAgents = 0;
    let lastActivityAt = now();
    let typingUntil = 0;
    let transientUntil = 0;
    let pendingDoneCheer = null;
    let nextDecisionAt = now() + PAUSE_MS;
    let pinned = Boolean(opts.pinned);
    let reducedMotion = Boolean(opts.reducedMotion);
    const recentClips = [];

    function rememberClip(name) {
      if (name === 'stand' || name in GAIT_SPEED) return;
      recentClips.push(name);
      if (recentClips.length > 5) recentClips.shift();
    }

    function setClip(name, untilMs = 0) {
      clipName = name;
      clip = resolveClip(name, spriteData);
      clipStartedAt = now();
      clipUntil = untilMs;
      rememberClip(name);
      if (onClipChange) onClipChange(clipName);
    }

    function clipDurationMs(c) {
      const count = Math.max(1, c.end - c.start + 1);
      return (count * 1000) / Math.max(1, c.fps);
    }

    function setState(next) {
      if (state === next) return;
      state = next;
      if (onStateChange) onStateChange(state);
    }

    function touch(t) {
      lastActivityAt = t;
    }

    function startRandomFlourish(t) {
      const picked = pickWeighted(FLOURISH, rand, recentClips);
      const resolved = resolveClip(picked, spriteData);
      const dur = resolved.loop ? Math.min(3600, clipDurationMs(resolved) * 2) : clipDurationMs(resolved);
      setClip(picked, t + dur);
      targetX = null;
    }

    function startRandomWalk(t, composerWidth) {
      if (pinned || reducedMotion || composerWidth <= MASCOT_W + 24) {
        startRandomFlourish(t);
        return;
      }
      const gait = pickWeighted(GAITS, rand);
      const min = EDGE_PAD;
      const max = Math.max(min, composerWidth - MASCOT_W - EDGE_PAD);
      const span = Math.min(220, max - min);
      const lo = Math.max(min, x - span / 2);
      const hi = Math.min(max, lo + span);
      let dest = lo + rand() * Math.max(0, hi - lo);
      if (Math.abs(dest - x) < 24) {
        dest = x + (x < (min + max) / 2 ? 48 : -48);
      }
      dest = clampX(dest, composerWidth, MASCOT_W);
      if (Math.abs(dest - x) < 12) {
        startRandomFlourish(t);
        return;
      }
      dir = dest >= x ? 1 : -1;
      targetX = dest;
      setState('walk');
      setClip(gait, t + 6000);
    }

    function onTyping() {
      const t = now();
      touch(t);
      typingUntil = t + TYPING_TIMEOUT_MS;
      targetX = null;
      if (activeAgents > 0) {
        setState('thinking');
        return;
      }
      if (state !== 'typing') {
        setState('typing');
        setClip('LookingAroundEyesOnly', t + TYPING_TIMEOUT_MS);
      }
    }

    function onAgents(count) {
      const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
      const t = now();
      const prev = activeAgents;
      activeAgents = n;
      if (n > 0 || prev > 0) touch(t);
      if (n > 0) {
        transientUntil = 0;
        pendingDoneCheer = null;
        targetX = null;
        setState('thinking');
        if (prev === 0) {
          const desk = pickWeighted(WORK_DESK, rand);
          setClip(desk, t + 4500 + Math.floor(rand() * 3500));
        }
      } else if (prev > 0 && n === 0) {
        targetX = null;
        const cheer = CHEER[Math.floor(rand() * CHEER.length)] || 'danceOnce';
        if (clipName === 'laptop' || clipName === 'desktop') {
          const outClip = clipName === 'laptop' ? 'laptopOut' : 'desktopOut';
          const outDur = clipDurationMs(resolveClip(outClip, spriteData));
          pendingDoneCheer = cheer;
          transientUntil = t + outDur + Math.max(DONE_DURATION_MS, clipDurationMs(resolveClip(cheer, spriteData)));
          setState('done');
          setClip(outClip, t + outDur);
        } else {
          pendingDoneCheer = null;
          const dur = Math.max(DONE_DURATION_MS, clipDurationMs(resolveClip(cheer, spriteData)));
          transientUntil = t + dur;
          setState('done');
          setClip(cheer, transientUntil);
        }
      }
    }

    function onClick() {
      const t = now();
      touch(t);
      if (activeAgents > 0) return;
      targetX = null;
      const reaction = CHEER[Math.floor(rand() * CHEER.length)] || 'startHop';
      const dur = Math.max(HAPPY_DURATION_MS, clipDurationMs(resolveClip(reaction, spriteData)));
      transientUntil = t + dur;
      setState('happy');
      setClip(reaction, transientUntil);
    }

    function triggerFlourish() {
      const t = now();
      touch(t);
      if (activeAgents > 0) return;
      setState('idle');
      startRandomFlourish(t);
    }

    function setPinned(v) {
      pinned = Boolean(v);
      if (pinned && state === 'walk') {
        targetX = null;
        setState('idle');
        setClip('stand', 0);
      }
    }

    function setReducedMotion(v) {
      reducedMotion = Boolean(v);
      if (reducedMotion) {
        targetX = null;
        setClip('stand', 0);
        if (state === 'walk') setState('idle');
      }
    }

    function setWalkForTest(direction = 1) {
      dir = direction >= 0 ? 1 : -1;
      targetX = dir > 0 ? x + 120 : Math.max(EDGE_PAD, x - 120);
      setState('walk');
      setClip('walk', now() + 3000);
    }

    function step(dtMs, composerWidth = 360) {
      const t = now();
      const dt = Math.min(MAX_DT_MS, Math.max(0, Number(dtMs) || 0));
      const canMove = !pinned && !reducedMotion && composerWidth > MASCOT_W + 24;

      if (activeAgents > 0) {
        setState('thinking');
        if (targetX !== null && canMove && dt > 0) {
          const speed = GAIT_SPEED[clipName] || 48;
          const stepPx = (speed * dt) / 1000;
          if (Math.abs(targetX - x) <= stepPx) {
            x = targetX;
            targetX = null;
            setClip('stand', t + PAUSE_MS);
          } else {
            x += Math.sign(targetX - x) * stepPx;
          }
        } else if (t >= clipUntil) {
          if (clipName === 'laptop' || clipName === 'desktop') {
            const outClip = clipName === 'laptop' ? 'laptopOut' : 'desktopOut';
            setClip(outClip, t + clipDurationMs(resolveClip(outClip, spriteData)));
          } else if (clipName !== 'stand') {
            setClip('stand', t + PAUSE_MS);
          } else if (canMove && rand() < 0.38) {
            const dest = clampX(EDGE_PAD + rand() * (composerWidth - MASCOT_W - EDGE_PAD * 2), composerWidth, MASCOT_W);
            dir = dest >= x ? 1 : -1;
            targetX = dest;
            setClip('walk', t + 4000);
          } else {
            const beat = rand() < 0.6 ? pickWeighted(WORK_DESK, rand) : pickWeighted(WORK_BEATS, rand, recentClips);
            setClip(beat, t + 2800 + Math.floor(rand() * 3200));
          }
        }
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if ((state === 'done' || state === 'happy') && t < transientUntil) {
        if (state === 'done' && pendingDoneCheer && t >= clipUntil) {
          const cheer = pendingDoneCheer;
          pendingDoneCheer = null;
          const dur = Math.max(DONE_DURATION_MS, clipDurationMs(resolveClip(cheer, spriteData)));
          transientUntil = t + dur;
          setClip(cheer, transientUntil);
        }
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (t < typingUntil) {
        setState('typing');
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (t - lastActivityAt >= SLEEP_AFTER_MS) {
        if (state !== 'sleep') {
          setState('sleep');
          setClip('sleeping', 0);
        }
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (state === 'walk') {
        if (!canMove || targetX === null || t >= clipUntil) {
          targetX = null;
          setState('idle');
          setClip('stand', 0);
          nextDecisionAt = t + PAUSE_MS;
        } else if (dt > 0) {
          const speed = GAIT_SPEED[clipName] || 48;
          const stepPx = (speed * dt) / 1000;
          if (Math.abs(targetX - x) <= stepPx) {
            x = targetX;
            targetX = null;
            setState('idle');
            setClip('stand', 0);
            nextDecisionAt = t + PAUSE_MS;
          } else {
            x += Math.sign(targetX - x) * stepPx;
          }
        }
      } else {
        setState('idle');
        if (clipName !== 'stand') {
          if (t >= clipUntil) {
            setClip('stand', 0);
            nextDecisionAt = t + PAUSE_MS;
          }
        } else if (t >= nextDecisionAt) {
          if (canMove && rand() < 0.5) {
            startRandomWalk(t, composerWidth);
          } else {
            startRandomFlourish(t);
          }
        }
      }

      x = clampX(x, composerWidth, MASCOT_W);
      return state;
    }

    function getCurrentFrameIndex() {
      if (reducedMotion) return 0;
      const c = clip;
      const count = Math.max(1, c.end - c.start + 1);
      const fps = state === 'sleep' ? 4 : c.fps;
      const elapsed = Math.max(0, now() - clipStartedAt);
      const rawStep = Math.floor((elapsed * fps) / 1000);
      const offset = c.loop ? (rawStep % count) : Math.min(count - 1, rawStep);
      return c.start + offset;
    }

    return {
      getState: () => state,
      getClip: () => clipName,
      setClip: (name, durMs = 3600) => {
        targetX = null;
        transientUntil = 0;
        if (activeAgents === 0) setState('idle');
        setClip(name, now() + durMs);
      },
      getResolvedClip: () => clip,
      getCurrentFrameIndex,
      getPos: () => ({ x, dir, pinned }),
      setPos: (nextX) => { x = Number(nextX) || 0; },
      onTyping,
      onAgents,
      onClick,
      triggerFlourish,
      setPinned,
      setReducedMotion,
      setWalkForTest,
      step
    };
  }

  function wrapIpcInvoke(ipc, onAgents) {
    if (!ipc || typeof ipc.invoke !== 'function' || typeof onAgents !== 'function') {
      return () => {};
    }
    const original = ipc.invoke;
    let active = true;
    const wrapped = function (channel, ...args) {
      if (active && channel === 'agent:update-active-count') {
        try { onAgents(Number(args[0])); } catch {}
      }
      return original.apply(this, [channel, ...args]);
    };
    try {
      ipc.invoke = wrapped;
    } catch {
      return () => {};
    }
    return () => {
      active = false;
      if (ipc.invoke === wrapped) {
        try { ipc.invoke = original; } catch {}
      }
    };
  }

  function renderFrameToCanvas(ctx, imageData, sprite, frameIdx) {
    if (!ctx || !imageData || !sprite) return;
    const frame = sprite.frames[Math.min(sprite.frames.length - 1, Math.max(0, frameIdx))];
    if (!frame) return;
    const data = imageData.data;
    const pal = sprite.rgbaPalette;
    for (let i = 0, p = 0; i < frame.length; i++, p += 4) {
      const idx = frame[i];
      if (idx === 255 || !pal[idx]) {
        data[p + 3] = 0;
      } else {
        const c = pal[idx];
        data[p] = c[0];
        data[p + 1] = c[1];
        data[p + 2] = c[2];
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  const STYLES = `
:host {
  position: fixed;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 9990;
  pointer-events: none;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
}
.track {
  position: fixed;
  top: 0;
  left: 0;
  height: ${MASCOT_H}px;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform: translate3d(0, 0, 0) scale(0.95);
  transition: opacity 180ms var(--ease-out), visibility 180ms;
  will-change: transform, opacity;
}
.track.visible {
  visibility: visible;
  opacity: 1;
}
.carriage {
  position: absolute;
  top: 0;
  left: 0;
  width: ${MASCOT_W}px;
  height: ${MASCOT_H}px;
  transform: translate3d(24px, 0, 0);
  will-change: transform;
  pointer-events: none;
}
.sprite-flip {
  width: 100%;
  height: 100%;
  transform-origin: 50% 50%;
  transition: transform 140ms var(--ease-out);
}
.sprite-flip.left {
  transform: scaleX(-1);
}
.clawd-hit {
  position: relative;
  width: ${MASCOT_W}px;
  height: ${MASCOT_H}px;
  pointer-events: none;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  transform-origin: 50% 90%;
  transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out);
}
.track.visible .clawd-hit {
  pointer-events: auto;
}
@media (hover: hover) and (pointer: fine) {
  .clawd-hit:hover {
    transform: translate3d(0, -2px, 0) scale(1.05);
  }
}
.clawd-hit:active {
  transform: translate3d(0, 0, 0) scale(0.96);
}
.clawd-canvas {
  display: block;
  width: ${MASCOT_W}px;
  height: ${MASCOT_H}px;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.clawd-svg-slot {
  display: none;
  position: absolute;
  left: -4px;
  bottom: -6px;
  width: 64px;
  height: 64px;
  pointer-events: none;
}
.clawd-svg-slot svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.bubble {
  position: absolute;
  bottom: ${MASCOT_H - 6}px;
  left: 50%;
  transform: translate3d(-50%, 3px, 0) scale(0.95);
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(24, 21, 20, 0.88);
  border: 1px solid rgba(217, 119, 87, 0.45);
  color: #F7E8E1;
  font: 600 10px/14px ui-monospace, SFMono-Regular, Consolas, monospace;
  letter-spacing: 0.5px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
}
.bubble.show {
  opacity: 1;
  transform: translate3d(-50%, 0, 0) scale(1);
}
@media (prefers-reduced-motion: reduce) {
  .track, .clawd-hit, .sprite-flip, .bubble, .clawd-svg-slot * {
    animation: none !important;
    transition: none !important;
  }
}
`.trim();

  const EXCLUDED_EDITOR_SEL =
    '.monaco-editor, .xterm, .quick-input-widget, .find-widget, .suggest-widget, .rename-box, ' +
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], ' +
    '[data-radix-popper-content-wrapper], [data-floating-ui-portal], .agy-user-bubble, [data-clawd-ignore]';

  const POPUP_OVERLAP_SEL =
    '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], ' +
    '[data-radix-popper-content-wrapper], [data-floating-ui-portal]';

  function isExcludedEditor(el) {
    if (!el || !el.closest) return true;
    return Boolean(el.closest(EXCLUDED_EDITOR_SEL));
  }

  function climbToComposerCard(editor, win) {
    let best = editor;
    const baseRect = editor.getBoundingClientRect();
    let cur = editor.parentElement;
    for (let depth = 0; depth < 7 && cur && cur !== editor.ownerDocument.body; depth++, cur = cur.parentElement) {
      const r = cur.getBoundingClientRect();
      if (r.width < 160 || r.height < 28) continue;
      if (r.height > 360 || r.width > Math.max(baseRect.width * 1.45, baseRect.width + 180)) break;
      const st = win.getComputedStyle(cur);
      const radius = parseFloat(st.borderRadius) || 0;
      const hasBorder = (parseFloat(st.borderTopWidth) || 0) > 0 || st.boxShadow !== 'none';
      const cls = String(cur.className || '');
      if (radius >= 6 || hasBorder || /surface-composer|composer|chat-input|prompt|input-box|message-box/i.test(cls)) {
        best = cur;
      }
    }
    return best;
  }

  function findComposerBox(doc, win) {
    const direct = doc.querySelectorAll('.agy-sheet .surface-composer, .surface-composer, [data-clawd-composer]');
    for (const box of direct) {
      const r = box.getBoundingClientRect();
      if (r.width >= 140 && r.height >= 24 && r.bottom > 40 && r.top < win.innerHeight - 8 && r.top >= MASCOT_H - 12) {
        const st = win.getComputedStyle(box);
        if (st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) !== 0) {
          return box;
        }
      }
    }

    const candidates = doc.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""]');
    let bestBox = null;
    let bestScore = -Infinity;

    for (const el of candidates) {
      if (isExcludedEditor(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 16) continue;
      if (r.bottom <= 40 || r.top >= win.innerHeight - 8) continue;
      const st = win.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;

      const box = climbToComposerCard(el, win);
      const br = box.getBoundingClientRect();
      if (br.top < MASCOT_H - 12) continue;

      const hint = `${el.getAttribute('placeholder') || ''} ${el.getAttribute('aria-label') || ''} ${box.className || ''}`;
      let score = br.top * 0.4 + Math.min(br.width, 680) * 0.3;
      if (/ask|chat|message|prompt|antigravity|agent|composer|follow/i.test(hint)) score += 500;
      if (score > bestScore) {
        bestScore = score;
        bestBox = box;
      }
    }
    return bestBox;
  }

  function hasOverlappingPopup(doc, win, left, top, width) {
    const popups = doc.querySelectorAll(POPUP_OVERLAP_SEL);
    const right = left + width;
    const bottom = top + MASCOT_H;
    for (const p of popups) {
      const r = p.getBoundingClientRect();
      if (r.width < 20 || r.height < 16) continue;
      if (r.right < left || r.left > right || r.bottom < top || r.top > bottom) continue;
      const st = win.getComputedStyle(p);
      if (st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) !== 0) {
        return true;
      }
    }
    return false;
  }

  function bubbleTextFor(state, pinned, clipName) {
    if (state === 'thinking') return '•••';
    if (state === 'sleep') return clipName === 'sleeping' ? '' : 'zZz';
    if (state === 'done') return '✦ done';
    if (state === 'happy' && pinned) return '📌';
    return '';
  }

  function mountClawdMascot(win = window) {
    const doc = win.document;
    if (!doc || !doc.documentElement) return null;

    let prefs = { pinned: false };
    let sessionHidden = false;
    let destroyed = false;
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const listenOpts = (extra = {}) => (ac ? { ...extra, signal: ac.signal } : extra);

    try {
      const saved = JSON.parse(win.localStorage.getItem(PREFS_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        prefs.pinned = Boolean(saved.pinned);
      }
    } catch {}
    const savePrefs = () => {
      try { win.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
    };

    const host = doc.createElement('div');
    host.id = 'agy-clawd-mascot-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = doc.createElement('style');
    styleEl.textContent = STYLES;

    const track = doc.createElement('div');
    track.className = 'track';
    track.dataset.state = 'idle';

    const carriage = doc.createElement('div');
    carriage.className = 'carriage';

    const bubble = doc.createElement('div');
    bubble.className = 'bubble';

    const hit = doc.createElement('div');
    hit.className = 'clawd-hit';
    hit.title = 'Clawd — Click: jump/cheer • Double-click: pin/unpin';

    const flip = doc.createElement('div');
    flip.className = 'sprite-flip';

    const canvas = doc.createElement('canvas');
    canvas.className = 'clawd-canvas';
    canvas.width = CW;
    canvas.height = CH;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (ctx) ctx.imageSmoothingEnabled = false;
    const imageData = ctx && typeof ctx.createImageData === 'function' ? ctx.createImageData(CW, CH) : null;

    const svgSlot = doc.createElement('div');
    svgSlot.className = 'clawd-svg-slot';

    flip.appendChild(canvas);
    flip.appendChild(svgSlot);
    hit.appendChild(flip);
    carriage.appendChild(bubble);
    carriage.appendChild(hit);
    track.appendChild(carriage);
    shadow.appendChild(styleEl);
    shadow.appendChild(track);
    (doc.body || doc.documentElement).appendChild(host);

    const mediaQuery = typeof win.matchMedia === 'function'
      ? win.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

    const spriteData = getSpriteData();
    let lastSpriteKey = '';
    let activeSvgKey = '';

    function applyVisualState(s) {
      track.dataset.state = s;
      const text = bubbleTextFor(s, engine.getPos().pinned, engine.getClip());
      if (text) {
        bubble.textContent = text;
        bubble.classList.add('show');
      } else {
        bubble.classList.remove('show');
      }
    }

    const engine = createClawdEngine({
      pinned: prefs.pinned,
      reducedMotion: Boolean(mediaQuery && mediaQuery.matches),
      spriteData,
      onStateChange: applyVisualState
    });

    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', (e) => engine.setReducedMotion(e.matches), listenOpts());
    }

    hit.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.onClick();
      applyVisualState(engine.getState());
    });

    hit.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      prefs.pinned = !prefs.pinned;
      engine.setPinned(prefs.pinned);
      savePrefs();
      engine.onClick();
      applyVisualState(engine.getState());
    });

    let currentBox = null;
    let observedBox = null;
    let boxWidth = 360;
    let resizeObs = null;
    let scanTimer = 0;
    let lastScanTs = -1000;
    let lastPopupCheckTs = -1000;
    let popupBlocked = false;
    let lastLeft = NaN, lastTop = NaN, lastW = NaN, lastX = NaN, lastDir = 0;

    function bindResizeObserver(nextBox) {
      if (!resizeObs || nextBox === observedBox) return;
      resizeObs.disconnect();
      observedBox = nextBox || null;
      if (observedBox) resizeObs.observe(observedBox);
    }

    function syncTrackPosition(allowScan = false, ts = 0) {
      if (destroyed || sessionHidden) {
        track.classList.remove('visible');
        return;
      }
      if (!currentBox || !currentBox.isConnected) {
        if (allowScan && ts - lastScanTs >= 600) {
          lastScanTs = ts;
          currentBox = findComposerBox(doc, win);
        } else if (!currentBox || !currentBox.isConnected) {
          currentBox = null;
        }
      }
      bindResizeObserver(currentBox);
      if (!currentBox) {
        track.classList.remove('visible');
        return;
      }
      const r = currentBox.getBoundingClientRect();
      if (r.width < MASCOT_W + 16 || r.height < 20 || r.bottom < 0 || r.top > win.innerHeight) {
        track.classList.remove('visible');
        return;
      }
      boxWidth = r.width;
      const topY = Math.max(2, Math.round(r.top - MASCOT_H + 2));
      const leftX = Math.round(r.left);
      const w = Math.round(r.width);

      if (allowScan || ts - lastPopupCheckTs >= 250) {
        lastPopupCheckTs = ts;
        popupBlocked = hasOverlappingPopup(doc, win, leftX, topY, w);
      }
      if (popupBlocked) {
        track.classList.remove('visible');
        return;
      }

      if (w !== lastW) {
        lastW = w;
        track.style.width = `${w}px`;
      }
      if (leftX !== lastLeft || topY !== lastTop) {
        lastLeft = leftX;
        lastTop = topY;
        track.style.transform = `translate3d(${leftX}px, ${topY}px, 0) scale(1)`;
      }
      track.classList.add('visible');
    }

    if (typeof win.ResizeObserver === 'function') {
      resizeObs = new win.ResizeObserver(() => syncTrackPosition(false, lastTs));
    }

    const scheduleScan = () => {
      if (destroyed || scanTimer) return;
      scanTimer = win.setTimeout(() => {
        scanTimer = 0;
        if (destroyed) return;
        currentBox = findComposerBox(doc, win);
        popupBlocked = false;
        lastPopupCheckTs = -1000;
        syncTrackPosition(false, lastTs);
      }, 250);
    };

    const mutObs = typeof win.MutationObserver === 'function'
      ? new win.MutationObserver(scheduleScan)
      : null;
    if (mutObs) {
      mutObs.observe(doc.documentElement, { childList: true, subtree: true });
    }

    const onEditorInput = (e) => {
      if (destroyed) return;
      const target = e.target;
      if (!target || !target.closest) return;
      const editor = target.closest('textarea, [contenteditable="true"], [contenteditable=""]');
      if (!editor || isExcludedEditor(editor)) return;
      if (!currentBox || !currentBox.contains || !currentBox.contains(editor)) {
        currentBox = climbToComposerCard(editor, win);
        bindResizeObserver(currentBox);
      }
      engine.onTyping();
    };

    doc.addEventListener('input', onEditorInput, listenOpts({ capture: true }));
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
      onEditorInput(e);
    }, listenOpts({ capture: true }));
    win.addEventListener('resize', () => syncTrackPosition(false, lastTs), listenOpts({ passive: true }));
    win.addEventListener('scroll', () => syncTrackPosition(false, lastTs), listenOpts({ passive: true, capture: true }));

    let unhookIpc = () => {};
    try {
      const ipc = typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer
        ? electron_1.ipcRenderer
        : (typeof require === 'function' ? require('electron').ipcRenderer : null);
      if (ipc) unhookIpc = wrapIpcInvoke(ipc, (n) => engine.onAgents(n));
    } catch {}

    let rafId = 0;
    let lastTs = 0;

    function drawCurrentFrame() {
      const resolved = engine.getResolvedClip();
      if (resolved.kind === 'svg') {
        if (activeSvgKey !== resolved.key) {
          activeSvgKey = resolved.key;
          lastSpriteKey = '';
          canvas.style.display = 'none';
          svgSlot.style.display = 'block';
          svgSlot.innerHTML = SVG_ANIMATIONS[resolved.key] || '';
        }
        return;
      }
      if (activeSvgKey) {
        activeSvgKey = '';
        svgSlot.style.display = 'none';
        svgSlot.innerHTML = '';
        canvas.style.display = 'block';
      }
      if (!ctx || !imageData) return;
      const idx = engine.getCurrentFrameIndex();
      const key = `${resolved.sp}@${idx}`;
      if (key === lastSpriteKey) return;
      lastSpriteKey = key;
      const sprite = decodeSprite(resolved.sp, spriteData);
      if (sprite) renderFrameToCanvas(ctx, imageData, sprite, idx);
    }

    function frame(ts) {
      if (destroyed || doc.hidden) {
        rafId = 0;
        lastTs = 0;
        return;
      }
      const dt = lastTs ? ts - lastTs : 16;
      lastTs = ts;
      syncTrackPosition(true, ts);
      engine.step(dt, boxWidth);
      drawCurrentFrame();
      const pos = engine.getPos();
      const rx = Number(pos.x.toFixed(1));
      if (rx !== lastX) {
        lastX = rx;
        carriage.style.transform = `translate3d(${rx}px, 0, 0)`;
      }
      if (pos.dir !== lastDir) {
        lastDir = pos.dir;
        flip.classList.toggle('left', pos.dir < 0);
      }
      rafId = win.requestAnimationFrame(frame);
    }

    function startLoop() {
      if (!destroyed && !rafId && !doc.hidden) {
        lastTs = 0;
        rafId = win.requestAnimationFrame(frame);
      }
    }

    doc.addEventListener('visibilitychange', () => {
      if (destroyed) return;
      if (doc.hidden) {
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      } else {
        startLoop();
      }
    }, listenOpts());

    currentBox = findComposerBox(doc, win);
    lastScanTs = 0;
    syncTrackPosition(false, 0);
    drawCurrentFrame();
    startLoop();

    return {
      engine,
      host,
      syncTrackPosition: () => syncTrackPosition(false, lastTs),
      setHidden(v) {
        sessionHidden = Boolean(v);
        syncTrackPosition(false, lastTs);
      },
      destroy() {
        destroyed = true;
        if (ac) ac.abort();
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (scanTimer) { win.clearTimeout(scanTimer); scanTimer = 0; }
        if (resizeObs) resizeObs.disconnect();
        if (mutObs) mutObs.disconnect();
        unhookIpc();
        host.remove();
      }
    };
  }

  const api = {
    CW,
    CH,
    MASCOT_W,
    MASCOT_H,
    STYLES,
    SVG_ANIMATIONS,
    GAITS,
    FLOURISH,
    CHEER,
    clampX,
    decodeSprite,
    resolveClip,
    createClawdEngine,
    wrapIpcInvoke,
    isExcludedEditor,
    findComposerBox,
    mountClawdMascot
  };

  if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  try {
    if (typeof window !== 'undefined') {
      if (window.self !== window.top) return;
      if (window.__agyClawdInstalled) return;
      window.__agyClawdInstalled = true;
      window.__agyClawd = api;
      if (!window.__agyClawdNoAutoMount) {
        const boot = () => {
          try {
            if (!window.document || !window.document.body) {
              window.addEventListener('DOMContentLoaded', boot, { once: true });
              return;
            }
            window.__agyClawdInstance = mountClawdMascot(window);
          } catch {}
        };
        boot();
      }
    }
  } catch {}
})();
