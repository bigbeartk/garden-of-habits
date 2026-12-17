# Chia sẻ tờ lịch

Trạng thái: đã duyệt 2026-12-17 (bản C trong `src/dev/sketch/share.tsx`).

## Mục đích
Gửi / đăng story tờ lịch của tháng đang xem.

## Giao diện
- Nút chia sẻ ở chân màn Lịch, cạnh nút đổi hình nền (hiện cả khi nút đổi nền bị ẩn).
- Bảng xem trước ảnh dọc 9:16 (1080×1920) + nút **Chia sẻ**. Ảnh tạo xong trước khi bấm (iOS đòi cú chạm trực tiếp).
- Ảnh: hình nền đang chọn, tên tháng, lưới ngày, "N ngày cây ra hoa", Garden of Habits. Ngày chưa tới để trống.
- **Không có** ghi chú, chấm đỏ, số việc đã lên lịch.

## Hình nền trong ảnh
Mặc định: dải màu màn Lịch. Cảnh động: một khung đứng yên. Ảnh / GIF: phủ kín (GIF một khung). Video: một khung, không lấy được thì mặc định.

## Cách làm
Canvas tự vẽ; cây và cảnh nền dựng ẩn bằng component thật rồi chụp từng SVG (nhúng computed style). Không thêm thư viện, chạy offline.

## Đã cân nhắc
Thư viện chụp DOM (html-to-image…): ít code hơn nhưng hay vẽ sai trên Safari. Chọn tự vẽ.

## Kiểm
Unit: dữ liệu ảnh, bảng chia sẻ. E2E WebKit: tải ảnh 1080×1920 cho 5 cảnh nền, soát bằng mắt.
