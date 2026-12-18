# Chia sẻ tờ lịch

Trạng thái: sửa 2026-12-18. Bản đầu (bố cục riêng 1080×1920, `src/dev/sketch/share.tsx`) đã bỏ: chủ repo muốn ảnh y hệt chụp màn hình.

## Mục đích
Gửi / đăng story tờ lịch của tháng đang xem.

## Giao diện
- Chạm vào **tên tháng** ở đầu màn Lịch để mở chia sẻ (icon nhỏ cạnh chữ). Không có nút riêng ở chân lịch, không có công tắc, không tốn chỗ.
- Bảng xem trước ảnh + nút **Chia sẻ**. Ảnh tạo xong trước khi bấm (iOS đòi cú chạm trực tiếp).
- Ảnh = đúng màn app đang thấy lúc bấm, đúng cỡ điểm ảnh của máy. Không có thanh trạng thái của điện thoại (web không đọc được).

## Cách làm
Trình duyệt không cho web chụp màn hình. `captureScreen` đọc vị trí + computed style từng phần tử đang hiện rồi vẽ lại bằng canvas. Không thêm thư viện, chạy offline. Không dùng foreignObject / html-to-image vì hay sai trên Safari.

## Kiểm
E2E so từng điểm ảnh với ảnh chụp màn hình thật, 7 nền, WebKit và Chromium.
