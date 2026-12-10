# Antigravity Clawd Mascot — Clawd lives on your Antigravity chat bar

<p align="center">
  <a href="#install">Install</a> ·
  <a href="https://github.com/JunKoii24/antigravity-clawd-mascot"><strong>⭐ Star this repo</strong></a> ·
  <a href="#moves--animations">Moves</a> ·
  <a href="#controls">Controls</a>
</p>

<p align="center"><img src="docs/hero.gif" alt="Clawd walking on Antigravity chat bar" width="640"></p>

**Clawd** is a pixel-art companion that strolls along the top border of your **Antigravity IDE** chat composer bar and reacts in real time to what you and the AI agent are doing: glancing down while you type, working on a laptop or thinking while the agent runs, celebrating with confetti when a task finishes, wandering with random gaits and flourishes when idle, and meditating to sleep when left alone.

> **Like Clawd? [Give Antigravity Clawd Mascot a star ⭐](https://github.com/JunKoii24/antigravity-clawd-mascot)** — click **Star** at the top right of this repository.

## Requirements

- **Antigravity IDE** on **Windows** or **Linux** (unsigned Electron `app.asar` build; signed macOS `.app` bundles are safely refused).
- **Node.js 18+** (`node --version`).
- Zero external npm dependencies.

## Install

> **Important:** Close Antigravity completely (including the system tray icon) before running `install`, `update`, or `uninstall`.

### Windows (PowerShell)

```powershell
git clone https://github.com/JunKoii24/antigravity-clawd-mascot.git
cd antigravity-clawd-mascot
.\install.ps1 -Action install
```

### Linux (Bash)

```bash
git clone https://github.com/JunKoii24/antigravity-clawd-mascot.git
cd antigravity-clawd-mascot
chmod +x install.sh
./install.sh install
```

**Update** (pull latest & re-run `install` — upgrades in-place while keeping your original clean backup):

```powershell
git pull
.\install.ps1 -Action install
```

**Uninstall** (restores original `app.asar` byte-for-byte, or removes only the Clawd block if other mods were installed):

```powershell
.\install.ps1 -Action uninstall
```

**Check status / dry-run verify** (safe to run even while Antigravity is open):

```powershell
.\install.ps1 -Action status
.\install.ps1 -Action verify
```

<details>
<summary>Custom Antigravity installation path</summary>

```powershell
node manage-clawd.cjs install "C:\Path\To\Antigravity\resources\app.asar"
```

</details>

## Moves & Animations

| | | | |
|:-:|:-:|:-:|:-:|
| <img src="docs/think.gif" width="144" alt="thinking"> | <img src="docs/laptop.gif" width="144" alt="working on laptop"> | <img src="docs/wave.gif" width="144" alt="waving"> | <img src="docs/lightbulb.gif" width="144" alt="bright idea"> |
| thinking | working | waving | bright idea |
| <img src="docs/dance.gif" width="144" alt="dance"> | <img src="docs/breakdance.gif" width="144" alt="breakdance"> | <img src="docs/hula.gif" width="144" alt="hula"> | <img src="docs/jump.gif" width="144" alt="jump"> |
| dance | breakdance | hula | jump |
| <img src="docs/confetti.gif" width="144" alt="confetti"> | <img src="docs/meditate.gif" width="144" alt="meditate"> | <img src="docs/dizzy.gif" width="144" alt="dizzy"> | <img src="docs/crab.gif" width="144" alt="crab walk"> |
| confetti / done | meditate / sleep | dizzy | crab walk |

Uses **25 official `clawd-quest` pixel sprites (26 clips)** from [yuyongyan29-dev/claude-pet](https://github.com/yuyongyan29-dev/claude-pet) **plus all 147 animated SVGs** from [abderrahimghazali/clawd-pet](https://clawd-pet.vercel.app/) (**173 total animations**):

| Mood / Trigger | Animations & Random Behaviors |
| --- | --- |
| **Idle & Random Wander** | Alternates between `stand`, random gaits (`walk`, `crabRun`, `run`), and weighted random flourishes across all `clawd-quest` + `clawd-pet.vercel.app` emotions, activities, and seasonal SVGs (`coffee`, `coding`, `gaming`, `music`, `dj`, `ninja`, `pirate`, `astronaut`, `magic`, `king`, `superhero`, `skateboard`, `surfing`, `rocket`, `love`, `cool`, `mindblown`, `yawning`, `halloween`, `christmas`, `confettiCine`, `sparkCine`, ...) with recent-clip anti-repeat history |
| **Typing** | `working-typing` (furious laptop typing with floating data bits) when typing in the chat composer (decays back to `idle` after `1.2s`) |
| **Agent Thinking** | Triggered via `agent:update-active-count > 0` — alternates between all 25 `working-*` / desk animations (`laptop`, `desktop`, `thinking`, `coding`, `working-debugger`, `working-building`, `working-testing`, `working-deploying`, `working-wizard`, `working-juggling`, `working-rubber-duck`, `working-firefighting`, `working-reviewing`, `working-merging`, `working-pushing`, ...) and pacing / work beats (`•••` bubble) |
| **Task Done** | Triggered when `activeCount` drops `> 0 → 0` — random celebration (`confettiCine`, `sparkCine`, `danceOnce`, `Jumping`, `hula`, `breakOnce`, `celebrating`, `clapping`, `trophy`, `happy`, `star`) with `✦ done` bubble |
| **Sleep** | After `45s` of inactivity — `sleeping` / `Meditating` with `zZz` bubble |
| **Click Reaction** | Random cheer jump/dance on click |

## Features

- **Pixel-perfect official Clawd**: Exact `clawd-quest` base + delta-decoded sprites, crisp at any DPI.
- **State-reactive & alive**: Reacts to typing, running AI agents, task completion, inactivity, and clicks, plus spontaneous random animations while idle.
- **Non-intrusive overlay**: Isolated inside a `Shadow DOM` `position: fixed` track following `.surface-composer` via `ResizeObserver` + `MutationObserver`. `pointer-events: none` on the track ensures chat buttons and inputs are never blocked; automatically hides when dropdown menus (`@`, `/`, model picker, dialogs) overlap.
- **Compositor-friendly**: Pauses `requestAnimationFrame` automatically when `document.hidden` is true, and respects `prefers-reduced-motion`.
- **Safe `app.asar` patcher**: Verifies `vm.Script` compilation, checks Electron ASAR integrity fuses, computes full SHA-256 block hashes, and rolls back automatically on error.
- **Multi-mod friendly**: Chain-wraps `ipcRenderer.invoke` and uses independent markers (`// BEGIN LOCAL CLAWD MASCOT`), so it coexists cleanly with `antigravity-ascii-wallpapers`.

## Controls

| Action | What it does |
| --- | --- |
| **Click Clawd** | Plays a random cheer / jump animation |
| **Double-click Clawd** | Pins / unpins Clawd in place (saved in `localStorage`) |
| **`Ctrl + Shift + M`** (or **Right-click Clawd**) | Opens the **Animation Picker** menu to check/uncheck which of the 173 animations can play, search, preview any move, or hide/show Clawd |

## Try Without Closing Antigravity

Open [`demo.html`](demo.html) directly in any browser to test typing, agent states, and random flourishes interactively.

## Compatibility and Development

Run the test suite (covers state machine, sprite decoding, random clips, DOM exclusion/throttling, IPC chaining, and synthetic `app.asar` install/verify/restore/coexistence):

```bash
node --test test/clawd.test.cjs
```

## Repository Layout

```text
clawd-sprites.js    Official clawd-quest pixel sprite data & clips (25 sprites, 26 clips)
clawd-svg-pets.js   All 147 animated SVG pets from clawd-pet.vercel.app (MIT License)
clawd-mascot.js     Canvas + SVG renderer, state machine, random clip scheduler & DOM tracker
manage-clawd.cjs    Zero-dependency app.asar patcher CLI (install/verify/status/restore)
install.ps1         Windows PowerShell installer wrapper
install.sh          Linux Bash installer wrapper
demo.html           Interactive browser preview
test/clawd.test.cjs Node.js unit & ASAR integration tests
NOTICE              Artwork attribution notice
```

## License & Credits

- Code in this repository (`manage-clawd.cjs`, `clawd-mascot.js`, installers, and tests) is open source.
- The **Clawd** character, sprites, and animations in `clawd-sprites.js` belong to **Anthropic** (`clawd-quest` sprites), referenced via [yuyongyan29-dev/claude-pet](https://github.com/yuyongyan29-dev/claude-pet) (see [NOTICE](NOTICE)).
- This is an unofficial fan project, not affiliated with or endorsed by Anthropic or Google.
