# Giãn không gian tầng 3 · di chuyển mượt · làm mới hình ảnh (2026-11-27)

Nguồn: `20261014_SOLAVITA_WORK IN PROGRESS.pdf` trang 2 (Mặt bằng 3, TL 1/50), dữ liệu `src/data/floor3.json` (173 mục, giữ nguyên).

## 1. Giãn không gian (src/data/layout.ts → `EXPANSION`)
Bản vẽ giữ nguyên trình tự trạm, kích thước thiết bị và luồng phục vụ. Chỉ chèn thêm dải sàn dọc các đường không cắt qua thiết bị nào:

| Dải | Vị trí (toạ độ bản vẽ) | Thêm | Hiệu quả |
|---|---|---|---|
| y = 2.36 | lối bếp trong (BOH), giữa dãy kệ/tủ đứng và đảo sơ chế bắc | +0.35 m | ~1.25 → ~1.6 m |
| y = 4.33 | lối bếp mở (FOH), giữa đảo sơ chế nam và line nấu nóng | +0.60 m | ~0.86 → ~1.46 m |
| x = 14.3 | nhà hàng, phía đông khối bếp/quầy bar | +0.50 m | khu bàn thoáng hơn |

- `expand(x,y)` / `expand3` đổi toạ độ bản vẽ → thế giới; `contract` làm ngược lại (dùng cho `zoneAt`).
- Tường ngăn cắt qua dải được kéo dài; vật khác cắt qua dải (thang máy, cột, bàn chéo) được đặt ở giữa ô đã giãn.
- Đường bao, luồng (flows), vùng điều hướng, đạo cụ, vị trí khởi đầu đều đi qua cùng một phép giãn.
- Khóa localStorage đã đổi (`solavita.content.v3-wide`, `solavita.world.v4-wide`) để cấu hình cũ theo toạ độ cũ không ghi đè.
- Ảnh bản vẽ trong nút ▤ vẫn là bản gốc (chưa giãn).

## 2. Di chuyển (src/game/store.ts → `locomote`)
- Tăng tốc 3.4 m/s², phanh 4.2 m/s², đi 1.45 m/s, chạy 2.5 m/s; giảm tốc trước đích.
- Bám đường bằng điểm nhìn trước 0.6 m: bo góc khi đoạn tắt không va chạm; giảm tốc khi rẽ gắt; tốc độ quay giới hạn 6.5 rad/s.
- Bước đi dùng `stepWalkable` (dung sai 12 mm) + trượt dọc vật cản → hết kẹt ở góc do kiểm tra lấy mẫu 4.5 cm.
- Phá kẹt hai người: ai bị chặn > 0.5 s thì lập lại đường.
- Phím WASD được làm mượt; camera theo sau đặt sau vai phải, cao hơn, nhìn về phía trước, co/giãn mượt khi gặp tường.
- Hoạt ảnh đi/chạy đổi nhịp theo tốc độ thật (hết trượt chân).

Mô phỏng 60 Hz, 6 lộ trình bếp mở → bếp trong → khu rửa → quầy bar → nhà hàng → sảnh → bếp mở: đều tới đích, ~1.37 m/s trung bình.

## 3. Hình ảnh
Sàn theo khu với UV theo mét (gạch chống trơn 300 mm cho bếp, gỗ sồi nhà hàng, terrazzo sảnh, gỗ óc chó phòng riêng, gạch WC); tường cắt 1.05 m có chân tường và viền; ốp tường bếp; inox kim loại hơn; ACES, đổ bóng mềm mặc định, đèn kỹ thuật trong bếp; sàn đặt trên tấm nền như mô hình kiến trúc; thang máy/cầu thang hạ thấp trong chế độ tổng quan.

## 4. Kiểm tra
- `npm run build`: đạt.
- `phase3-checks.functionalChecks` 43/43, `additionalChecks` 11/11, `full-floor-checks.audit`: 9/9 khu + mọi bàn tới được.
- `browser-checks.js`, `interaction-checks.js` (phase 1) lỗi ở bước "grab" vì `toggleCarry()` đã đi qua hàng đợi thao tác từ phase 3; các script này đã lỗi thời, không do thay đổi lần này.
- Toạ độ trong `scripts/*.js` đã được giãn theo cùng phép.

Ảnh: `before-*.png` (trước), `after-*.png` (sau).
