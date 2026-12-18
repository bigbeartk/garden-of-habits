# Cây đung đưa ở màn Hôm nay

**Vì sao:** cây đứng im trong khi mây, mặt trời đã chuyển động; chủ repo muốn cây đung đưa nhẹ cho sống động.

**Đã chốt:** chỉ màn Hôm nay; có cả hai kiểu và chỉnh được.

| Mức (`plantSway`) | Chuyển động |
|---|---|
| `gentle` Nhẹ (mặc định) | ±2°, một vòng 5 giây |
| `bouncy` Nhún | ±4°, một vòng 3 giây, kèm nhún scaleY 0,97–1,02 |
| `off` Tắt | đứng im |

- Chỉnh ở *Tuỳ chọn trên trời*: ô Đung đưa, mỗi lần chạm đổi Nhẹ → Nhún → Tắt → Nhẹ, dải không đóng.
- Quay quanh mặt đất (100, 160); chậu, côn trùng, bình tưới, overlay đứng ngoài.
- Ngày nghỉ: hạt ngủ nằm yên, không có ô này. Giảm chuyển động: đứng im.

**Không làm:** Lịch (lưới ~30 cây, và ảnh chia sẻ phải khớp từng điểm ảnh với màn hình), Khu vườn, bảng chọn, ngày tương lai.

**Các cách đã cân nhắc**
- **CSS keyframes trên `<g>` bọc ngoài (chọn):** giống mây/mặt trời, không tốn JS, tắt được bằng media query.
- motion trên `motion.g` sẵn có: nhóm đó bị tạo lại mỗi lần nảy (`key={bounceKey}`) nên nhịp đung đưa giật.
- Đung đưa riêng từng lá: đẹp hơn nhưng phải sửa hình của 45 dáng.
- Mạnh nhẹ theo thời tiết: chủ repo chọn tự chỉnh.
