# Antigravity Clawd Mascot

Mascot pixel-art **Clawd** chạy dọc viền trên thanh nhập liệu khung chat của **Antigravity IDE**, có animation phản ứng trực tiếp theo trạng thái hội thoại (lấy cảm hứng từ `claude-pet`).

## Tính năng & Trạng thái Animation

| Trạng thái | Kích hoạt khi | Biểu cảm & Chuyển động |
| :--- | :--- | :--- |
| `idle` / `walk` | Đang chờ ở khung chat | Thở nhẹ, chớp mắt, đi tuần hoàn qua lại trên viền thanh chat |
| `typing` | Bạn gõ phím trong khung chat | Dừng lại, cúi mắt tập trung và gõ hai càng theo nhịp phím |
| `thinking` | AI Agent đang xử lý (`agent:update-active-count > 0`) | Đi tuần tra nhanh kèm bong bóng `•••` |
| `done` | AI Agent vừa hoàn tất câu trả lời (`>0 → 0`) | Mắt cười `^ ^`, má hồng, nhảy ăn mừng kèm `✦ done` |
| `sleep` | Không tương tác sau 45 giây | Nhắm mắt `- -`, ngồi nghỉ kèm `zZz` |
| `happy` | Click chuột trái vào Clawd | Nhảy vui tại chỗ (Double-click để ghim/bỏ ghim vị trí) |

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
