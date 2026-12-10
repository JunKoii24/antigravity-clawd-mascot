# Antigravity Clawd Mascot

Mascot pixel-art **Clawd** chính chủ (dùng bộ sprite & clip `clawd-quest` từ [claude-pet](https://github.com/yuyongyan29-dev/claude-pet)) chạy dọc viền trên thanh nhập liệu khung chat của **Antigravity IDE**, có 25 bộ animation + hoạt ảnh ngẫu nhiên xảy ra tự nhiên theo trạng thái hội thoại.

## Tính năng & Trạng thái Animation

| Trạng thái | Kích hoạt khi | Hoạt ảnh & Chuyển động |
| :--- | :--- | :--- |
| `idle` / `walk` | Đang chờ ở khung chat | Luân phiên đứng (`stand`), đi dạo ngẫu nhiên theo 3 dáng (`walk`, `crabRun`, `run`) và các hoạt ảnh ngẫu nhiên (`wave`, `lookAround`, `hula`, `danceOnce`, `breakOnce`, `confettiCine`, `sparkCine`, `lightbulb`, `point`, `Dizzy`, `facepalm`, ...) |
| `typing` | Bạn gõ phím trong khung chat | Liếc mắt tập trung (`LookingAroundEyesOnly`) |
| `thinking` | AI Agent đang xử lý (`agent:update-active-count > 0`) | Ngồi làm việc (`laptop`, `desktop`, `thinking`) xen kẽ đi lại suy nghĩ |
| `done` | AI Agent vừa hoàn tất câu trả lời (`>0 → 0`) | Tung hoa / nhảy ăn mừng ngẫu nhiên (`confettiCine`, `sparkCine`, `danceOnce`, `Jumping`, ...) kèm `✦ done` |
| `sleep` | Không tương tác sau 45 giây | Thiền / ngủ nhịp 4fps (`Meditating`) kèm `zZz` |
| `happy` | Click chuột trái vào Clawd | Phản ứng vui ngẫu nhiên (Double-click để ghim/bỏ ghim vị trí) |

- **Cô lập tuyệt đối**: Dùng `Shadow DOM` + `position: fixed` bám `getBoundingClientRect()` của thanh chat (không bị `overflow: hidden` cắt mất mascot và không cản click vào UI nhờ `pointer-events: none`).
- **Hiệu năng mượt**: Chỉ animate `transform` và `opacity` trên GPU compositor, tự tạm dừng `requestAnimationFrame` khi cửa sổ ẩn, hỗ trợ `prefers-reduced-motion`.
- **Tương thích song song**: Chạy chung an toàn với `antigravity-ascii-wallpapers` (chain-safe `ipcRenderer.invoke`, backup & marker độc lập).

## Xem thử ngay không cần đóng Antigravity

Mở trực tiếp file `demo.html` trong trình duyệt để test toàn bộ chuyển động và trạng thái của Clawd.

## Cài đặt vào Antigravity

> **Lưu ý:** Hãy đóng hoàn toàn Antigravity (bao gồm icon dưới khay hệ thống / system tray) trước khi chạy `install` hoặc `uninstall`.

### Windows (PowerShell)

```powershell
# Kiểm tra trạng thái & tính tương thích (chạy được ngay cả khi đang mở Antigravity)
.\install.ps1 -Action status
.\install.ps1 -Action verify

# Cài đặt (cần đóng Antigravity trước)
.\install.ps1 -Action install

# Gỡ cài đặt / khôi phục nguyên bản
.\install.ps1 -Action uninstall
```

### Linux / Node CLI trực tiếp

```bash
node manage-clawd.cjs status
node manage-clawd.cjs verify
node manage-clawd.cjs install
node manage-clawd.cjs uninstall
```

Nếu cài đặt Antigravity ở thư mục tùy chỉnh, truyền đường dẫn thư mục hoặc file `app.asar`:

```powershell
node manage-clawd.cjs install "C:\Path\To\Antigravity\resources\app.asar"
```

## Chạy Unit Tests

```bash
node --test test/clawd.test.cjs
```
