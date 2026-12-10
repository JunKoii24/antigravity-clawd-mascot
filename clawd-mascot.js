/* Antigravity Clawd Mascot — animated pixel-art companion on the chat composer bar. */
;(() => {
  'use strict';

  const MASCOT_W = 42;
  const MASCOT_H = 36;
  const EDGE_PAD = 6;
  const TYPING_TIMEOUT_MS = 1200;
  const DONE_DURATION_MS = 1500;
  const HAPPY_DURATION_MS = 1100;
  const SLEEP_AFTER_MS = 45000;
  const MAX_DT_MS = 100;
  const WALK_SPEED_PX_S = 44;
  const THINK_SPEED_PX_S = 82;
  const PREFS_KEY = 'agyClawdMascotPrefs.v1';

  function clampX(x, composerWidth, mascotWidth = MASCOT_W) {
    if (!Number.isFinite(composerWidth) || composerWidth <= mascotWidth + 8) return 0;
    const min = 4;
    const max = Math.max(min, composerWidth - mascotWidth - 4);
    if (!Number.isFinite(x)) return min;
    return Math.min(max, Math.max(min, x));
  }

  function createClawdEngine(opts = {}) {
    const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    const rand = typeof opts.random === 'function' ? opts.random : () => Math.random();
    const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;

    let state = 'idle';
    let x = 24;
    let dir = 1; // 1 = right, -1 = left
    let activeAgents = 0;
    let lastActivityAt = now();
    let typingUntil = 0;
    let transientUntil = 0; // for 'done' or 'happy'
    let walkUntil = 0;
    let nextWalkDecisionAt = now() + 2200;
    let pinned = Boolean(opts.pinned);
    let reducedMotion = Boolean(opts.reducedMotion);

    function setState(next) {
      if (state === next) return;
      state = next;
      if (onStateChange) onStateChange(state);
    }

    function touch(t) {
      lastActivityAt = t;
    }

    function onTyping() {
      const t = now();
      touch(t);
      typingUntil = t + TYPING_TIMEOUT_MS;
      if (activeAgents > 0) {
        setState('thinking');
        return;
      }
      setState('typing');
    }

    function onAgents(count) {
      const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
      const t = now();
      const prev = activeAgents;
      activeAgents = n;
      if (n > 0 || prev > 0) touch(t);
      if (n > 0) {
        transientUntil = 0;
        setState('thinking');
      } else if (prev > 0 && n === 0) {
        transientUntil = t + DONE_DURATION_MS;
        setState('done');
      }
    }

    function onClick() {
      const t = now();
      touch(t);
      if (activeAgents > 0) return;
      transientUntil = t + HAPPY_DURATION_MS;
      setState('happy');
    }

    function setPinned(v) {
      pinned = Boolean(v);
      if (pinned && state === 'walk') setState('idle');
    }

    function setReducedMotion(v) {
      reducedMotion = Boolean(v);
      if (reducedMotion && state === 'walk') setState('idle');
    }

    function setWalkForTest(direction = 1) {
      dir = direction >= 0 ? 1 : -1;
      walkUntil = now() + 3000;
      setState('walk');
    }

    function step(dtMs, composerWidth = 360) {
      const t = now();
      const dt = Math.min(MAX_DT_MS, Math.max(0, Number(dtMs) || 0));
      const canMove = !pinned && !reducedMotion && composerWidth > MASCOT_W + 24;

      if (activeAgents > 0) {
        setState('thinking');
        if (canMove && dt > 0) {
          x += dir * (THINK_SPEED_PX_S * dt) / 1000;
          const max = composerWidth - MASCOT_W - EDGE_PAD;
          if (x >= max) { x = max; dir = -1; }
          else if (x <= EDGE_PAD) { x = EDGE_PAD; dir = 1; }
        }
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if ((state === 'done' || state === 'happy') && t < transientUntil) {
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (t < typingUntil) {
        setState('typing');
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (t - lastActivityAt >= SLEEP_AFTER_MS) {
        setState('sleep');
        x = clampX(x, composerWidth, MASCOT_W);
        return state;
      }

      if (state === 'walk') {
        if (!canMove || t >= walkUntil) {
          setState('idle');
          nextWalkDecisionAt = t + 1800 + Math.floor(rand() * 2600);
        } else if (dt > 0) {
          x += dir * (WALK_SPEED_PX_S * dt) / 1000;
          const max = composerWidth - MASCOT_W - EDGE_PAD;
          if (x >= max) { x = max; dir = -1; }
          else if (x <= EDGE_PAD) { x = EDGE_PAD; dir = 1; }
        }
      } else {
        setState('idle');
        if (canMove && t >= nextWalkDecisionAt) {
          if (rand() < 0.58) {
            if (rand() < 0.45) dir = -dir;
            walkUntil = t + 1600 + Math.floor(rand() * 2800);
            setState('walk');
          } else {
            nextWalkDecisionAt = t + 1500 + Math.floor(rand() * 2200);
          }
        }
      }

      x = clampX(x, composerWidth, MASCOT_W);
      return state;
    }

    return {
      getState: () => state,
      getPos: () => ({ x, dir, pinned }),
      setPos: (nextX) => { x = Number(nextX) || 0; },
      onTyping,
      onAgents,
      onClick,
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

  function buildClawdSvg() {
    return `
<svg class="clawd-svg" viewBox="0 0 24 20" width="${MASCOT_W}" height="${MASCOT_H}" shape-rendering="crispEdges" aria-hidden="true">
  <!-- Ground contact shadow -->
  <rect class="clawd-shadow" x="5" y="18" width="14" height="1" fill="#000000" opacity="0.22"/>
  <!-- Legs (2 alternating pairs for scuttling walk) -->
  <g class="clawd-leg clawd-leg-a">
    <rect x="6" y="14" width="2" height="4" fill="#B85A3B"/>
    <rect x="13" y="14" width="2" height="4" fill="#B85A3B"/>
  </g>
  <g class="clawd-leg clawd-leg-b">
    <rect x="9" y="14" width="2" height="4" fill="#C66646"/>
    <rect x="16" y="14" width="2" height="4" fill="#C66646"/>
  </g>
  <!-- Body group (bobs on walk/idle/happy) -->
  <g class="clawd-body">
    <!-- Left & Right Claws -->
    <g class="clawd-claw-l">
      <rect x="2" y="8" width="3" height="3" fill="#D97757"/>
      <rect x="1" y="7" width="2" height="2" fill="#E89275"/>
      <rect x="1" y="10" width="2" height="2" fill="#B85A3B"/>
    </g>
    <g class="clawd-claw-r">
      <rect x="19" y="8" width="3" height="3" fill="#D97757"/>
      <rect x="21" y="7" width="2" height="2" fill="#E89275"/>
      <rect x="21" y="10" width="2" height="2" fill="#B85A3B"/>
    </g>
    <!-- Main Blocky Pixel Torso -->
    <rect x="6" y="4" width="12" height="1" fill="#E89275"/>
    <rect x="5" y="5" width="14" height="9" fill="#D97757"/>
    <rect x="6" y="5" width="12" height="1" fill="#E89275"/>
    <rect x="5" y="13" width="14" height="1" fill="#B85A3B"/>
    <!-- Blush cheeks (shown in happy/done) -->
    <g class="clawd-blush">
      <rect x="6" y="10" width="2" height="1" fill="#FF9E8A"/>
      <rect x="16" y="10" width="2" height="1" fill="#FF9E8A"/>
    </g>
    <!-- Open eyes -->
    <g class="clawd-eye eye-open">
      <rect x="8" y="8" width="2" height="2" fill="#1F1917"/>
      <rect x="8" y="8" width="1" height="1" fill="#FFF8F2"/>
      <rect x="14" y="8" width="2" height="2" fill="#1F1917"/>
      <rect x="14" y="8" width="1" height="1" fill="#FFF8F2"/>
    </g>
    <!-- Focused downward eyes (typing / thinking) -->
    <g class="clawd-eye eye-focus">
      <rect x="8" y="9" width="2" height="2" fill="#1F1917"/>
      <rect x="14" y="9" width="2" height="2" fill="#1F1917"/>
    </g>
    <!-- Happy ^ ^ eyes (done / click) -->
    <g class="clawd-eye eye-happy">
      <rect x="8" y="8" width="1" height="1" fill="#1F1917"/>
      <rect x="9" y="7" width="1" height="1" fill="#1F1917"/>
      <rect x="10" y="8" width="1" height="1" fill="#1F1917"/>
      <rect x="13" y="8" width="1" height="1" fill="#1F1917"/>
      <rect x="14" y="7" width="1" height="1" fill="#1F1917"/>
      <rect x="15" y="8" width="1" height="1" fill="#1F1917"/>
    </g>
    <!-- Sleeping - - eyes -->
    <g class="clawd-eye eye-sleep">
      <rect x="8" y="9" width="2" height="1" fill="#1F1917"/>
      <rect x="14" y="9" width="2" height="1" fill="#1F1917"/>
    </g>
  </g>
</svg>`.trim();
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
.clawd-svg {
  display: block;
  overflow: visible;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.25));
}

/* Eye & blush visibility by state */
.eye-focus, .eye-happy, .eye-sleep, .clawd-blush { opacity: 0; }
.eye-open { opacity: 1; }

.track[data-state="idle"] .eye-open {
  animation: clawd-blink 4.6s infinite;
}
.track[data-state="typing"] .eye-open,
.track[data-state="thinking"] .eye-open { opacity: 0; }
.track[data-state="typing"] .eye-focus,
.track[data-state="thinking"] .eye-focus { opacity: 1; }

.track[data-state="done"] .eye-open,
.track[data-state="happy"] .eye-open { opacity: 0; }
.track[data-state="done"] .eye-happy,
.track[data-state="happy"] .eye-happy,
.track[data-state="done"] .clawd-blush,
.track[data-state="happy"] .clawd-blush { opacity: 1; }

.track[data-state="sleep"] .eye-open { opacity: 0; }
.track[data-state="sleep"] .eye-sleep { opacity: 1; }

/* GPU transform/opacity animations per state */
.track[data-state="idle"] .clawd-body {
  animation: clawd-breathe 2.4s ease-in-out infinite;
}
.track[data-state="walk"] .clawd-body {
  animation: clawd-bob 0.34s ease-in-out infinite;
}
.track[data-state="walk"] .clawd-leg-a {
  animation: clawd-step 0.34s steps(2, end) infinite;
}
.track[data-state="walk"] .clawd-leg-b {
  animation: clawd-step 0.34s steps(2, end) -0.17s infinite;
}
.track[data-state="typing"] .clawd-body {
  animation: clawd-type-nod 0.28s ease-in-out infinite;
}
.track[data-state="typing"] .clawd-claw-l {
  animation: clawd-tap 0.22s ease-in-out infinite;
}
.track[data-state="typing"] .clawd-claw-r {
  animation: clawd-tap 0.22s ease-in-out -0.11s infinite;
}
.track[data-state="thinking"] .clawd-body {
  animation: clawd-bob 0.22s ease-in-out infinite;
}
.track[data-state="thinking"] .clawd-leg-a {
  animation: clawd-step 0.22s steps(2, end) infinite;
}
.track[data-state="thinking"] .clawd-leg-b {
  animation: clawd-step 0.22s steps(2, end) -0.11s infinite;
}
.track[data-state="thinking"] .clawd-claw-l,
.track[data-state="thinking"] .clawd-claw-r {
  animation: clawd-tap 0.24s ease-in-out infinite;
}
.track[data-state="done"] .clawd-body,
.track[data-state="happy"] .clawd-body {
  animation: clawd-jump 0.45s var(--ease-out) 2;
}
.track[data-state="done"] .clawd-claw-l,
.track[data-state="done"] .clawd-claw-r,
.track[data-state="happy"] .clawd-claw-l,
.track[data-state="happy"] .clawd-claw-r {
  animation: clawd-cheer 0.3s ease-in-out 4;
}
.track[data-state="sleep"] .clawd-body {
  transform: translate3d(0, 1.5px, 0);
}

/* Status bubble (never flips horizontally) */
.bubble {
  position: absolute;
  bottom: ${MASCOT_H - 2}px;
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

@keyframes clawd-breathe {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -1px, 0); }
}
@keyframes clawd-bob {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -1.6px, 0); }
}
@keyframes clawd-step {
  0% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -1.8px, 0); }
}
@keyframes clawd-type-nod {
  0%, 100% { transform: translate3d(0, 0.5px, 0); }
  50% { transform: translate3d(0, -0.8px, 0); }
}
@keyframes clawd-tap {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -1.5px, 0); }
}
@keyframes clawd-jump {
  0%, 100% { transform: translate3d(0, 0, 0); }
  45% { transform: translate3d(0, -6px, 0); }
}
@keyframes clawd-cheer {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -2.5px, 0); }
}
@keyframes clawd-blink {
  0%, 92%, 100% { opacity: 1; }
  95% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .clawd-body, .clawd-leg-a, .clawd-leg-b, .clawd-claw-l, .clawd-claw-r {
    animation: none !important;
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
      if (r.width >= 140 && r.height >= 24 && r.bottom > 40 && r.top < win.innerHeight - 8 && r.top >= MASCOT_H - 6) {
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
      if (br.top < MASCOT_H - 6) continue;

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

  function bubbleTextFor(state, pinned) {
    if (state === 'thinking') return '•••';
    if (state === 'sleep') return 'zZz';
    if (state === 'done') return '✦ done';
    if (state === 'happy') return pinned ? '📌' : '✦';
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
    hit.title = 'Clawd — Click: jump • Double-click: pin/unpin';

    const flip = doc.createElement('div');
    flip.className = 'sprite-flip';
    flip.innerHTML = buildClawdSvg();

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

    function applyVisualState(s) {
      track.dataset.state = s;
      const text = bubbleTextFor(s, engine.getPos().pinned);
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
      const topY = Math.max(2, Math.round(r.top - MASCOT_H + 4));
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

    // Chain-safe IPC hook for Antigravity's running agent count
    let unhookIpc = () => {};
    try {
      const ipc = typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer
        ? electron_1.ipcRenderer
        : (typeof require === 'function' ? require('electron').ipcRenderer : null);
      if (ipc) unhookIpc = wrapIpcInvoke(ipc, (n) => engine.onAgents(n));
    } catch {}

    let rafId = 0;
    let lastTs = 0;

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
    MASCOT_W,
    MASCOT_H,
    STYLES,
    clampX,
    createClawdEngine,
    wrapIpcInvoke,
    buildClawdSvg,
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
