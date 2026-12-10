# Antigravity Clawd Mascot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the standalone `antigravity-clawd-mascot` repository that patches Antigravity's `app.asar` (`dist/preload.js`) to render an animated pixel-art Clawd mascot walking along the chat composer bar and reacting to typing, agent activity, completion, idle sleep, and clicks.

**Architecture:** Zero-dependency Node.js CLI (`manage-clawd.cjs`) safely backs up, inspects, repacks, and restores Antigravity's `app.asar` with SHA-256 verification and `vm.Script` compile checks. The injected `clawd-mascot.js` runs in the top window preload, mounts a Shadow DOM `position: fixed` overlay tracked to the chat composer's `getBoundingClientRect()`, and drives a pixel SVG sprite via a testable state machine + chain-safe `ipcRenderer.invoke` hook.

**Tech Stack:** Node.js 18+ (built-in `fs`, `path`, `crypto`, `vm`, `os`, `assert`), Vanilla JS/CSS/SVG, PowerShell (`install.ps1`), Bash (`install.sh`).

**Spec:** `docs/superpowers/specs/2026-12-10-clawd-mascot-design.md`

## Global Constraints
- Zero runtime or CLI external dependencies (Node.js 18+ built-ins and browser/Electron APIs only).
- Must guard `window.self === window.top` and `window.__agyClawdInstalled` in `clawd-mascot.js`.
- Must preserve existing `ipcRenderer.invoke` handlers (chain-safe wrapping) so `antigravity-ascii-wallpapers` and native Antigravity calls keep working.
- Track overlay uses `pointer-events: none`; only the Clawd sprite uses `pointer-events: auto`.
- Never patch signed macOS `.app` bundles (`CodeResources`) or builds with Electron ASAR integrity fuse enabled.

## Review Focus
- `ipcRenderer.invoke` already wrapped by `antigravity-ascii-wallpapers`: `hookAgents` must chain-call the prior `ipc.invoke` and never overwrite or break return promises (tested in Task 1).
- Composer hidden, scrolled off-screen, or resized to width `< mascotWidth`: tracker hides/clamps cleanly without `NaN` or negative `x` (tested in Task 1).
- `document.hidden === true`: animation loop pauses and resumes cleanly without huge `dt` jump (tested in Task 1).
- Re-running `install` when `app.asar` is already patched by `clawd-mascot` or by `antigravity-ascii-wallpapers`: `install` reads clean backup or appends safely without duplicating `MARKER` (tested in Task 2).
- Corrupted/truncated `app.asar` or `vm.Script` syntax error: `inspect` rejects before touching `app.asar`, and failed `replace` rolls back backup/receipt (tested in Task 2).

---

### Task 1: `clawd-mascot.js` (State Machine, Pixel SVG & Composer Tracker)

**Files:**
- Create: `clawd-mascot.js`
- Test: `test/clawd.test.cjs`

**Interfaces:**
- Produces: `createClawdEngine({ now, onStateChange }) -> { getState, getPos, onTyping, onAgents, onClick, step, clampX }` (exposed when `typeof module !== 'undefined' && module.exports` for unit testing; auto-mounts DOM overlay when `typeof window !== 'undefined' && window.self === window.top`).

- [ ] **Step 1: Write failing tests for state machine, clamping, `dt` cap, and chain-safe `hookAgents`**
  In `test/clawd.test.cjs`, assert:
  - `onTyping()` transitions `idle`/`walk`/`sleep` -> `typing`, and `step()` after `1300ms` returns to `idle`.
  - `onAgents(1)` transitions -> `thinking`; `onAgents(0)` after `>0` transitions -> `done`, then after `1600ms` -> `idle`.
  - `step()` after `46000ms` of inactivity transitions -> `sleep`; `onClick()` -> `happy`.
  - `clampX(x, composerWidth, mascotWidth)` returns `0` when `composerWidth <= mascotWidth` and clamps within `[4, composerWidth - mascotWidth - 4]` otherwise.
  - `step(largeDt)` caps `dt` at `100ms` so tab-switch does not teleport Clawd.
  - Wrapping a mock `ipcRenderer.invoke` preserves its return value and calls the original handler.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test test/clawd.test.cjs`
  Expected: FAIL (`Cannot find module '../clawd-mascot.js'`).

- [ ] **Step 3: Implement `clawd-mascot.js`**
  Implement `createClawdEngine`, `clampX`, pixel-art SVG sprite for Clawd (`#D97757` body, animated legs/claws/eyes, status bubble `...` / `zZz` / `!`), Shadow DOM host (`position: fixed`, `pointer-events: none`), `MutationObserver` + `ResizeObserver` composer tracker, `input`/`keydown` typing listener, `visibilitychange` pause, and chain-safe `ipcRenderer.invoke` hook for `agent:update-active-count`.

- [ ] **Step 4: Run tests and verify they pass**
  Run: `node --test test/clawd.test.cjs`
  Expected: PASS (all Task 1 assertions green).

- [ ] **Step 5: Commit**
  ```bash
  git add clawd-mascot.js test/clawd.test.cjs
  git commit -m "feat: add Clawd mascot state machine, pixel SVG, and composer tracker"
  ```

---

### Task 2: `manage-clawd.cjs` (ASAR Patcher, Verifier & Rollback)

**Files:**
- Create: `manage-clawd.cjs`
- Create: `version.json`
- Modify: `test/clawd.test.cjs`

**Interfaces:**
- Consumes: `clawd-mascot.js`, `version.json`
- Produces: CLI (`node manage-clawd.cjs install|verify|status|restore|uninstall [app-or-asar-path]`) and exported `{ resolveArchive, inspect, repack, replace, parse, asarIntegrityFuse, MARKER }`.

- [ ] **Step 1: Add failing ASAR patcher tests to `test/clawd.test.cjs`**
  Build a synthetic `app.asar` in `os.tmpdir()` containing `package.json` (`productName: "Antigravity"`, `main: "dist/main.js"`), `dist/main.js`, and `dist/preload.js`. Assert:
  - `inspect()` returns `{ errors: [] }` on clean synthetic `app.asar`.
  - `repack()` produces valid ASAR where `dist/preload.js` ends with `MARKER` + `clawd-mascot.js` and passes SHA-256 block integrity checks.
  - `install` -> `status` -> `verify` -> `restore` CLI flow restores byte-identical original `app.asar`.
  - Re-running `install` when `dist/preload.js` already contains `antigravity-ascii-wallpapers` marker succeeds without error.
  - `inspect()` rejects when `dist/preload.js` fails `vm.Script` syntax check.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test test/clawd.test.cjs`
  Expected: FAIL (`Cannot find module '../manage-clawd.cjs'`).

- [ ] **Step 3: Implement `manage-clawd.cjs` and `version.json`**
  Implement ASAR parser/repacker with SHA-256 block integrity, `vm.Script` compile check, Electron fuse check, signed macOS bundle guard, atomic replace with rollback, and `.clawd-mascot.backup` / `.clawd-mascot.json` receipt handling.

- [ ] **Step 4: Run tests and verify they pass**
  Run: `node --test test/clawd.test.cjs`
  Expected: PASS (all unit + synthetic ASAR CLI tests green).

- [ ] **Step 5: Commit**
  ```bash
  git add manage-clawd.cjs version.json test/clawd.test.cjs
  git commit -m "feat: add app.asar patcher CLI with backup, verify, and restore"
  ```

---

### Task 3: Installers, Documentation & Repo Initialization

**Files:**
- Create: `install.ps1`
- Create: `install.sh`
- Create: `README.md`
- Create: `.gitignore`

**Interfaces:**
- Consumes: `manage-clawd.cjs`, `clawd-mascot.js`, `version.json`

- [ ] **Step 1: Create `install.ps1`, `install.sh`, `README.md`, and `.gitignore`**
  `install.ps1` checks Node.js 18+ and ensures Antigravity is closed before `install`/`uninstall`/`restore`, then invokes `manage-clawd.cjs`. `install.sh` does the same for Linux. `README.md` documents features, states, install/uninstall commands, and compatibility.

- [ ] **Step 2: Verify PowerShell script syntax and full test suite**
  Run: `node --test test/clawd.test.cjs` and PowerShell parser check on `install.ps1`.
  Expected: 0 errors, all tests pass.

- [ ] **Step 3: Commit**
  ```bash
  git add install.ps1 install.sh README.md .gitignore
  git commit -m "docs: add Windows/Linux installers and README"
  ```
