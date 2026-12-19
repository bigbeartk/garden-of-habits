# Bầu trời theo thời tiết thật

> **Cập nhật 2026-12-19** (thay các phần tương ứng bên dưới): app từng hiện mưa khi Đà Nẵng đang nắng, vì mã thời tiết là của mô hình dự báo.
> - 8 kiểu: `clear`, `cloudy`, `windy`, `fog`, `drizzle`, `rain`, `heavy`, `thunder`. `kindOf` ưu tiên lượng mưa (mm/giờ) và bức xạ mặt trời hơn mã WMO.
> - Làm mới sau 20 phút.
> - Người dùng tự chọn được một kiểu (`weatherChoice`, giữ tới khi đổi, không gọi mạng) hoặc "Theo khu vực" (`auto`).

Trạng thái: đã duyệt 2026-12-17.

## Mục đích

Bầu trời ở màn Hôm nay giống thời tiết thực tế (nắng, nhiều mây, mưa) **cho vui**. Chỉ là hình nền.

**Không làm:** đổi cây, lời cây hay điểm số theo thời tiết; nhiệt độ, dự báo, thông báo; hiệu ứng tuyết hay sấm chớp; đổi hình nền màn Lịch; thời tiết của ngày đã qua / tương lai; định vị GPS.

Thất bại nếu: app chậm mở, lỗi hoặc trống khi mất mạng, mưa che cây làm khó nhìn, hoặc người chưa chọn thành phố bị gọi mạng.

## Các cách đã cân nhắc

| Cách | Đánh đổi |
|---|---|
| **1. Gõ tên thành phố rồi chọn (đã chọn)** | Dùng mọi nơi, không xin quyền; lúc tìm cần mạng |
| 2. Thêm nút "Dùng vị trí hiện tại" | Tiện hơn nhưng phải xin quyền, thêm plugin Android, xử lý từ chối. Thêm sau được |
| 3. Danh sách tỉnh thành có sẵn | Chọn được khi offline nhưng chỉ có Việt Nam |

## Dịch vụ

Open-Meteo, không cần khoá. Đã thử: tìm tên tiếng Việt có dấu và không dấu đều ra ("Sài Gòn" không ra TP.HCM, chấp nhận).

- Tìm: `https://geocoding-api.open-meteo.com/v1/search?name=…&count=8&language=vi|en&format=json`
- Thời tiết: `https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&current=weather_code`

Chỉ gửi chữ tìm kiếm và toạ độ thành phố đã chọn. Gói miễn phí chỉ cho phi thương mại (xem lại nếu lên Play có thu tiền) và yêu cầu ghi nguồn (CC BY 4.0).

| `weather_code` (WMO) | Loại |
|---|---|
| 0, 1 | `clear` |
| 2, 3, 45, 48, 71–77, 85, 86, mã lạ | `cloudy` |
| 51–67, 80–82, 95–99 | `rain` |

## Cài đặt

Thẻ mới **Thời tiết**:
- Công tắc **Hiệu ứng thời tiết** (`showWeather`, mặc định bật, thêm vào `BOOLEAN_SETTINGS`). Tắt: trời như cũ, không gọi mạng lấy thời tiết, vẫn nhớ thành phố.
- **Thành phố**: tên đang chọn (hoặc "Chưa chọn"), nút chọn / đổi mở `BottomSheet` có ô tìm và danh sách kết quả (tên, tỉnh, nước). Nút bỏ chọn.
- Trạng thái đang tìm, không thấy, lỗi mạng.
- Dòng nhỏ "Dữ liệu thời tiết: Open-Meteo" (có link).

Mọi chữ thêm vào cả `vi.ts` và `en.ts`.

## Dữ liệu

- `weatherPlace: { name, region, country, lat, lon }` (setting). Có trong sao lưu, tuỳ chọn, không tăng `SCHEMA_VERSION`; thay thế: theo file; gộp: chỉ lấy khi máy chưa có.
- `weatherNow: { lat, lon, kind, at }` (setting, bộ nhớ đệm, không sao lưu).
- Xoá toàn bộ dữ liệu xoá cả ba.

## Cập nhật thời tiết

Chỉ khi đã chọn thành phố, công tắc bật và màn Hôm nay đang mở.

- Lấy mới khi bản đệm cũ hơn 1 giờ hoặc khác toạ độ (kiểm lúc mở màn, lúc app hiện lại và theo nhịp `useNow`).
- Hiện ngay bản đệm, không chờ mạng.
- Lỗi mạng: dùng bản đệm cùng ngày (mốc 4:00) và cùng toạ độ; không có thì trời như cũ. Không báo lỗi ở màn Hôm nay. Thử lại sau tối thiểu 10 phút; mỗi yêu cầu hết hạn sau 10 giây.

## Giao diện bầu trời

Vẫn theo sáng / trưa / chiều / tối, cộng thêm:

| Loại | Thay đổi |
|---|---|
| `clear` | như hiện nay |
| `cloudy` | thêm mây, màu trời dịu; mặt trời / trăng bị che một phần, ít sao hơn |
| `rain` | trời xám hơn, mây sẫm, hạt mưa rơi nhẹ; không mặt trời, trăng, sao |

- Mưa vẽ bằng SVG + CSS, nằm sau cây, không bắt chạm. Giảm chuyển động: hạt đứng yên.
- Chữ và nút trên trời vẫn đọc rõ.
- Màn ngày tương lai giữ trời như cũ.
- `data-weather` trên `sky` cho test.

## Phần còn lại

- `docs/android.md`: sửa ghi chú quyền riêng tư (chữ tìm kiếm và toạ độ thành phố được gửi tới Open-Meteo). `CLAUDE.md`: ghi tính năng và ngoại lệ "không gọi mạng lúc chạy".
- Test không gọi mạng thật: unit test tiêm hàm `fetch`, E2E chặn route. Kiểm bố cục thẻ và bảng mới trong `layout.spec.ts`; soát ảnh WebKit 3 loại × 4 buổi.
- Người làm tự quyết: cách chia module, hình vẽ cụ thể, tìm theo nút bấm hay theo lúc ngừng gõ.
