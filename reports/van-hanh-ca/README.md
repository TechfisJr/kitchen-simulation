# Vận hành ca: chạy thử, so sánh bố trí bếp SOLAVITA tầng 3

Nhánh `feature/van-hanh-ca` · 2026-11-30

Mục tiêu: dùng mô phỏng để trả lời câu hỏi trước khi thi công, ví dụ "lối đi theo bản vẽ có ùn tắc lúc cao điểm không", "thêm một người phục vụ được gì", "dời thiết bị này thì bếp đi ít hơn bao nhiêu".

## 1. Cách dùng

Thanh trên cùng có 3 chế độ: **Khám phá**, **Vận hành ca**, **Studio**.

1. Vào **Vận hành ca**, chọn:
   - kích thước: **Theo bản vẽ** để đo đạc, hoặc **Đã giãn lối đi** để trình bày;
   - phương án bố trí;
   - lượng khách, số phục vụ, có/không người rửa chén;
   - luật khi có sự cố, và seed.
2. Bấm **▶ Bắt đầu ca**. Chỉnh tốc độ ×1 đến ×16. Đầu bếp, phục vụ, rửa chén và khách tự hoạt động.
3. Muốn thả sự cố, dùng một trong hai cách:
   - các nút **Rác/đổ tràn** (bấm rồi nhấp lên sàn), **Món gấp**, **Hết nguyên liệu**, **Hỏng thiết bị**;
   - hoặc nhấp trực tiếp vào thiết bị để mở thẻ trạm.
4. Hết ca, phần **Kết quả ca** hiện ra với chỉ số, **chẩn đoán & khuyến nghị**, **điểm ùn tắc** (bấm để bay tới) và bảng sự cố. Bấm **Lưu kết quả**.
5. **↻ Chạy lại kịch bản** phát lại đúng khách đến và đúng sự cố. Dùng cách này để so sánh công bằng.
6. **⚡ Đánh giá cấu hình hiện tại** chạy ngầm 5 seed rồi lấy trung bình và khoảng dao động. **⇆ So sánh** đặt các lần chạy cạnh nhau, ô xanh là tốt nhất. Có nút **Xuất CSV**.
7. **✎ Chỉnh bố trí thiết bị** mở trình chỉnh:
   - nhấp thiết bị để chọn;
   - mũi tên dời 5 cm (Shift: 25 cm), phím R xoay 90°, hoặc nhấp sàn để đặt tới đó;
   - viền đỏ nghĩa là đang chạm vật khác.

   Bấm **Lưu & áp dụng** để tạo phương án mới (trang sẽ tải lại), rồi chạy lại để so sánh.

![Thiết lập ca](1-thiet-lap-ca.png)
![Ca đang chạy](2-ca-dang-chay.png)
![Kết quả ca](3-ket-qua-ca.png)
![Chẩn đoán và sự cố](4-chan-doan-va-su-co.png)
![Chỉnh bố trí](5-chinh-bo-tri.png)

## 2. Mô hình

**Trạm** gắn vào đúng thiết bị trên bản vẽ (`src/service/model.ts`):
- tủ mát/đông ở line có tồn kho, hết thì đi lấy từ tủ mát đứng ở bếp trong;
- bếp có công suất: bếp từ 4 vùng, frytop 3, chiên 2 giỏ, wok 1, combi 6 khay;
- frytop và wok khi hỏng thì chuyển sang bếp từ; chiên và combi không có thiết bị thay thế.

**Luồng theo bản vẽ:**
- món nóng: tủ line → bếp → bàn ra món → quầy pass đá → phục vụ;
- món nguội, tráng miệng: đảo bếp trong → **cửa đông** (luồng `fl_cold_out`) → phục vụ;
- chén dơ: bàn → bàn gom chén dơ → vòi tráng → máy rửa chụp → kệ chén sạch → đĩa sạch.

**Vệ sinh ATTP:** đầu bếp làm việc bẩn (lau đổ tràn, rửa chén) phải rửa tay trước khi chạm món. Hệ thống đếm số lần luồng chén dơ và luồng món sạch đi qua nhau trong vòng 0,8 m.

**Nhân sự:**
- Linh phụ trách bếp nóng, Minh bếp nguội và tráng miệng; có thể bật hỗ trợ chéo;
- phục vụ ưu tiên theo thứ tự: mang món → tính tiền → (dọn bàn nếu sắp hết đĩa) → ghi món → pha nước → dọn bàn;
- người rửa chén rửa theo mẻ, và dọn bàn khi rảnh.

**Khách:** đến theo nhóm 1–2 người, dồn vào giữa khung giờ. Vòng đời: xếp bàn → ghi món → ăn → (40% gọi tráng miệng) → tính tiền → về. Chờ bàn quá 4 phút thì bỏ về.

**Luật sự cố:**
- **A**: người gần nhất bỏ việc để xử lý ngay;
- **B**: ưu tiên người rảnh, nếu không có thì người được giao làm xong việc hiện tại rồi mới đi;
- **C**: đổ tràn (nguy hiểm) xử lý như A, còn lại như B.

**Tính tất định:** bước mô phỏng cố định 0,05 giây. Cùng seed và cùng sự cố thì ra cùng kết quả ở mọi tốc độ.

**Di chuyển đám đông:** lưới 10 cm đã tính bán kính người, cộng một trường dòng chảy (flow field) cho mỗi đích, dùng chung và lưu cache (`src/service/flow.ts`). Một ca đầy đủ chạy ngầm mất khoảng 1,5 giây.

## 3. Giới hạn cần biết

- Thời gian thao tác đã **rút gọn** cho mô phỏng (ví dụ áp chảo cá 60 giây). Nên so sánh **tương đối** giữa các phương án, không đọc như số đo tuyệt đối.
- Điểm hài lòng là công thức quy ước: 100, trừ khi chờ ghi món quá 1 phút và chờ món quá 7 phút. Chưa có dữ liệu khảo sát thật.
- Thực đơn có 9 món mẫu. Chưa mô phỏng điện nước (MEP), nhiệt độ, hay chi phí.
- Chỉ có 2 đầu bếp, vì chỉ có 2 mô hình nhân vật GLB. Phục vụ, rửa chén và khách dùng mô hình nhẹ.
- Bàn trong phòng riêng không xếp khách vãng lai. Bàn không tới được từ lối vào hoặc từ quầy pass sẽ bị loại khi bắt đầu ca.
- Đổi kích thước không gian hoặc phương án bố trí sẽ **tải lại trang**, vì lưới điều hướng được dựng một lần lúc khởi động.

## 4. Kết quả thí nghiệm mẫu (5 seed, cao điểm 26 nhóm, 3 sự cố)

Kịch bản sự cố gồm: đổ tràn ở lối bếp mở (giây 300), hỏng wok (giây 420), hết hàng bàn đông (giây 600). Mỗi ô là trung bình của 5 seed (2026–2030); phần trong ngoặc là min–max.

| Cấu hình | Kích thước | Ra món TB | 90% món | Hài lòng | Nhóm bỏ về | Thiếu đĩa | Đầu bếp đi bộ |
|---|---|---|---|---|---|---|---|
| 2 phục vụ + rửa chén (luật C) | Theo bản vẽ | 212 giây | 339 giây | 77 (63–90) | 0,4 | 0 | 514 m |
| 3 phục vụ + rửa chén | Theo bản vẽ | 248 giây | 428 giây | **97** (96–97) | 0 | 0 | 502 m |
| 2 phục vụ, không rửa chén | Theo bản vẽ | 219 giây | 339 giây | 81 (74–87) | **4,8** | **188 giây** | 519 m |
| 2 phục vụ + rửa chén, luật B | Theo bản vẽ | 196 giây | 293 giây | 71 (63–86) | 0,2 | 0 | 538 m |
| 2 phục vụ + rửa chén (luật C) | Đã giãn | 183 giây | 289 giây | 61 (55–67) | 0 | 0 | 562 m |
| 3 phục vụ + rửa chén | Đã giãn | 258 giây | 443 giây | 94 (88–97) | 0 | 0 | 524 m |

Rút ra:
- **Phục vụ là điểm nghẽn đầu tiên** (bận khoảng 84%). Thêm người thứ 3 đẩy hài lòng lên trên 94. Nhưng khi đó món vào bếp dồn hơn, nên thời gian ra món tăng: **điểm nghẽn chuyển vào bếp**. Nên xem tiếp phương án tăng công suất line nóng.
- **Bỏ người rửa chén** gây thiếu đĩa 2–3 phút mỗi ca, và 3–5 nhóm khách bỏ về.
- Điểm ùn tắc (top 3 của mỗi seed, cùng 5 seed):
  - **Theo bản vẽ:** lặp lại nhiều nhất là **lối bếp trong quanh đảo đồ nguội** (chậu rửa và bàn mát đồ nguội), có mặt ở 4/5 seed. Đầu bếp nguội làm việc ngay trên lối mà phục vụ và người rửa chén phải đi qua. Cửa đông vào top 3 ở 2/5 seed.
  - **Đã giãn:** cửa đông (cửa lật bếp ↔ khu bàn ăn) đứng đầu ở 4/5 seed, vì lối bếp trong đã rộng ra nên điểm nghẽn dời sang cửa.

  Đây là hai ứng viên đầu tiên để thử phương án bố trí.
- Lối đi đã giãn khiến đầu bếp đi xa hơn (562 m so với 514 m) nhưng ít va nhau hơn. Mọi số liệu dùng để ra quyết định nên lấy ở chế độ **Theo bản vẽ**.

## 5. Kiểm thử

Chạy trong console của trang dev:

```
await (await import('/scripts/shift-checks.js?t='+Date.now())).shiftChecks()
```

Kết quả: 219/219 đạt. Bộ này gồm 54 tổ hợp (3 mức khách × 1–3 phục vụ × có/không rửa chén × luật A/B/C), mỗi tổ hợp có 6 sự cố. Các mục kiểm tra:
- tính tất định;
- ca tự kết thúc, không món nào treo;
- bất biến: không âm đĩa, không âm tồn kho, không giữ khóa trạm khi không có việc;
- mọi sự cố đều được xử lý;
- mỗi ca chạy ngầm dưới 6 giây.

Các bộ hiện có vẫn đạt: `phase3-checks` (43 và 11 phép thử), `full-floor-checks` (9/9 khu, mọi bàn tới được). Hai script phase 1 (`browser-checks`, `interaction-checks`) đã chuyển sang gọi các bộ hiện hành, vì kịch bản cũ của chúng không còn tồn tại. `npm run build` đạt.

## 6. Mã nguồn

| File | Nội dung |
|---|---|
| `src/service/model.ts` | Trạm, thực đơn, điểm đứng, bàn, lối vào, điểm giao món nguội |
| `src/service/sim.ts` | Engine ca: nhân sự, khách, đơn, sự cố, luật, chỉ số, chẩn đoán, lưu và so sánh, đánh giá nhiều seed |
| `src/service/flow.ts` | Lưới và trường dòng chảy, điều khiển di chuyển đám đông |
| `src/world/ServiceWorld.tsx` | Hiển thị 3D: người, đồ đang cầm, biểu tượng bàn, đĩa, vũng đổ, nhãn trạm, bản đồ nhiệt |
| `src/ui/ShiftPanel.tsx` | Bảng vận hành ca, thẻ trạm, so sánh, xuất CSV |
| `src/ui/LayoutEditor.tsx` | Trình chỉnh bố trí và bóng xem trước |
| `src/ui/mode.ts` | 3 chế độ làm việc |
| `src/data/layout.ts` | Công tắc kích thước, phương án bố trí, chữ ký bố trí |
| `scripts/shift-checks.js` | Bộ kiểm thử vận hành ca |
