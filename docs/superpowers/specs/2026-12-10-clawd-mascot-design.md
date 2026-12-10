# Design Doc: Antigravity Clawd Mascot

## Intent & Why
Tạo repo độc lập `antigravity-clawd-mascot` để đưa mascot pixel **Clawd** chạy dọc viền trên thanh nhập liệu khung chat của Antigravity IDE, có animation phản ứng trực tiếp theo trạng thái người dùng và AI agent.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Hiển thị `Clawd` pixel-art sắc nét chạy qua lại trên mép trên thanh nhập liệu chat (`composer`).
  - State machine phản ứng theo ngữ cảnh: `idle`, `walk`, `typing`, `thinking`, `done`, `sleep`, và `interact` (click).
  - Cơ chế patch `app.asar` an toàn (backup, SHA-256 verification, `vm.Script` compile check, rollback khi lỗi, hỗ trợ `install` / `verify` / `status` / `restore` / `uninstall`).
  - Tương thích song song nếu người dùng đang cài `antigravity-ascii-wallpapers` (không đè marker, chain-safe `ipcRenderer.invoke`).
- **Non-Goals:**
  - Không dùng thư viện ngoài (zero-dependency runtime & CLI).
  - Không sửa UI nội bộ khác ngoài inject script vào `dist/preload.js`.
  - Không ép patch trên bản macOS có chữ ký số (`CodeResources`) hoặc Electron ASAR integrity fuse đang bật.
- **Anti-Goals:**
  - Không che khuất nút gửi, chọn model, hoặc cản trở nhập liệu (`pointer-events: none` trên vùng đệm).
  - Không gây lag gõ phím hoặc chạy `requestAnimationFrame` khi cửa sổ bị ẩn (`document.hidden`).

## Approaches Considered
1. **Render & Animation:**
   - **Chọn: Pixel SVG + State Machine (CSS/RAF)** — sắc nét ở mọi DPI, nhẹ, dễ đổi biểu cảm mắt/càng/chân theo trạng thái.
   - *Bỏ: Canvas 2D / GIF* — nặng hơn hoặc mờ khi scale, khó tùy biến trạng thái động.
2. **DOM Attachment trên thanh chat:**
   - **Chọn: `position: fixed` bám `getBoundingClientRect()`** (qua `ResizeObserver` + `MutationObserver`) — `Clawd` đứng hẳn trên viền trên thanh chat mà không bị `overflow: hidden` của container native cắt mất.
   - *Bỏ: `position: absolute` bên trong node composer* — dễ bị clip hoặc làm xô lệch layout của Antigravity.

## Architecture & Components
1. **`clawd-mascot.js`** (inject vào `dist/preload.js`, guard `window.self === window.top` và `window.__agyClawdInstalled`):
   - **Shadow DOM Host**: Cô lập CSS hoàn toàn khỏi stylesheet của Antigravity.
   - **Composer Tracker**: Tìm `[contenteditable="true"], textarea` trong vùng chat, lấy container khung nhập liệu để bám tọa độ mép trên (`top - mascotHeight`, giới hạn `left..right`).
   - **State Hooks**:
     - `typing`: Lắng nghe `input` / `keydown` trên editor -> chuyển `typing` (debounce ~1.2s về `idle`).
     - `thinking` / `done`: Chain-wrap `electron.ipcRenderer.invoke` để bắt `agent:update-active-count` (`n > 0` -> `thinking`, `n === 0` từ `>0` -> `done` 1.5s rồi `idle`), kèm fallback quan sát DOM nút Stop nếu cần.
     - `sleep`: Sau 45s không tương tác & `activeCount === 0` -> `sleep` (`zZz`).
     - `interact`: Click trực tiếp vào `Clawd` -> nhảy vui (`happy`); chuột phải / double-click -> bật/tắt tạm thời.
2. **`manage-clawd.cjs`**:
   - CLI quản lý `app.asar` (`install`, `verify`, `status`, `restore`, `uninstall`), kiểm tra ASAR fuse, compile check bằng `vm.Script`, tạo backup `.clawd-mascot.backup` và receipt `.clawd-mascot.json`.
3. **`install.ps1` & `install.sh`**:
   - Script cài/gỡ nhanh trên Windows và Linux, kiểm tra Node.js 18+ và nhắc đóng Antigravity trước khi patch.
4. **`test/clawd.test.cjs`**:
   - Unit test cho state machine, composer bounds clamping, và `inspect`/`repack`/`restore` trên một `app.asar` giả lập.
