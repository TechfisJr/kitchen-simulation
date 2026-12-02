# SOLAVITA SAMPLE THEMES — MASTER COMPARISON & SWAPPING BLUEPRINT

> Tài liệu tổng hợp đối chiếu trực tiếp **2 Theme thiết kế** từ toàn bộ **55 ảnh mẫu** (52 ảnh duy nhất + 3 ảnh trùng) — phục vụ cho việc dựng **hệ thống chuyển đổi Theme (Theme Switcher / Material Preset / Prompt Library)** với cấu trúc phòng giữ nguyên nhưng thay đổi hoàn toàn cảm xúc không gian.

---

## 1. Cấu trúc bộ dữ liệu đã chuẩn hóa

| Theme / Thư mục | Phong cách cốt lõi | Hạng phòng & Số ảnh | File mô tả chi tiết |
| :--- | :--- | :--- | :--- |
| **`01_Theme_Dark_Oriental_Zen/`** | Đương đại Á Đông trầm tĩnh · Thủy mặc & Đá đen vân vàng | `01_Corner_Suite` (13) · `02_King_Deluxe` (10) · `03_Twin_Room` (8) = **31 ảnh** | [THEME_DESCRIPTION.md](./01_Theme_Dark_Oriental_Zen/THEME_DESCRIPTION.md) |
| **`02_Theme_Warm_Indochine_Heritage/`** | Di sản Đông Dương ấm áp · Gỗ óc chó, Đá kem & Hoa lá | `01_Corner_Suite` (13) · `02_Twin_Room` (8) = **21 ảnh** | [THEME_DESCRIPTION.md](./02_Theme_Warm_Indochine_Heritage/THEME_DESCRIPTION.md) |
| **`_duplicates/`** | Ảnh trùng lặp tuyệt đối về byte (tách riêng để dữ liệu sạch) | **3 ảnh** (`dup_indochine_suite_lounge_01..03.jpeg`) | Đối chiếu gốc tại [theme_index.json](./theme_index.json) |

---

## 2. Bảng đối chiếu quy tắc chuyển đổi từng thành phần (Theme Swapping Matrix)

> Vì `01_Corner_Suite` (13 ảnh) và `02_Twin_Room` (8 ảnh) ở hai Theme dùng **cùng mặt bằng và cùng góc máy đối xứng 100%**, bảng dưới đây cho phép bạn cấu hình **preset đổi theme trực tiếp** giữa hai phong cách:

| Thành phần không gian | **Theme 01: Dark Oriental Zen** | **Theme 02: Warm Indochine Heritage** |
| :--- | :--- | :--- |
| **Gỗ kiến trúc & tủ kệ** | Gỗ sơn mờ **than chì đậm** (`#282722` – `#3D3A33`) | Gỗ **óc chó nâu ấm** (`#4F3927` – `#6A523A`) |
| **Mảng tường pano** | Pano gỗ than chì đồng màu tối | Khung gỗ óc chó + **vải bố/cói dệt thô kem xám** (`#BBBBAC`) |
| **Trần phòng ngủ** | Trần **giật cấp vòng tròn viền đen** (Suite/King) hoặc viền chữ nhật tối (Twin) | Trần phẳng **trắng kem ấm**, không vòng tròn đen |
| **Cột phòng Suite** | Cột ốp gỗ than chì phẳng + **đèn vách trụ vải Shoji** | Cột bọc **giấy dán lụa Chinoiserie hoa mai – trúc vàng kim** (`#A38A67`) |
| **Mảng đầu giường (Twin/King)** | **Tranh thủy mặc rừng tùng sương mờ** đơn sắc xám đen | **Mảng hoa lá tùng trúc nền xanh cổ vịt trầm** (`#3F5E5D`) |
| **Sàn gỗ chính** | Óc chó hun khói sẫm (`#33261D`) | Óc chó nâu ấm (`#3B2C21`) + **ô đá âm sàn viền đồng** lối vào Twin |
| **Chăn ga & gối** | Ga trắng + **khăn trải cuối giường màu taupe/olive** + gối tựa nâu thô | **Chăn dệt waffle trắng tinh rủ chạm sàn**, không runner, 100% gối trắng |
| **Thảm phòng ngủ** | **Thảm len kem cát trơn** có 3 đường viền gân nổi đồng tâm | **Thảm kỷ hà Đông Dương** lòng xanh navy (`#2D4260`), viền lưới hình học kem |
| **Táp & đèn ngủ (Suite)** | Táp bán nguyệt than chì mặt đá xanh rêu + đèn vách trụ vải | Táp tròn gỗ óc chó chân bọc đồng mặt đá trắng + **đèn gốm xanh coban dáng bầu** |
| **Ghế lounge đan mây** | Khung gỗ tối + vải lanh trơn màu **cát/camel ấm** | Khung gỗ óc chó + **vải gấm họa tiết chim công & cây cỏ** |
| **Hệ tủ TV phòng Suite** | **Kệ sách mở** 2 tầng hắt LED bày sách & bình gốm | **4 cánh tủ kính khung gỗ óc chó** hắt LED + nền tường TV màu kem sáng |
| **Bàn làm việc (Twin)** | Bàn gỗ tối tối giản nối liền khối minibar đá xanh rêu | Bàn chân tiện cổ điển **lót da nâu hổ phách** dưới ô tường vải bố |
| **Tường & sàn phòng tắm** | 100% **đá Marble đen vân vàng** (*Sahara Noir*) bóng gương | Tường **đá Travertine kem ấm** + phào trần trắng + sàn kem **chạy viền đá đen vân vàng** |
| **Gương phòng tắm** | Gương chữ nhật không khung + **2 thanh LED đứng phát sáng** | **Gương hoa thị bo góc khuyết Đông Dương** khung gỗ óc chó |
| **Tủ lavabo phòng tắm** | Tủ treo **gỗ than chì tối** | Tủ treo **gỗ óc chó nâu đỏ ấm**, xếp khăn màu beige gân nổi phía trên |
| **Vách kính & sen tắm** | Kính không khung nẹp đỉnh đen + **sen mưa tròn** gắn tường | Kính **đóng khung viền đồng sâm-panh** + **sen mưa vuông** âm/gắn trần |
| **Cảm xúc phục vụ gợi ý** | **Evening / VIP Executive / Zen Retreat** — trầm lắng, riêng tư, kịch tính, sang trọng hiện đại | **Daylight Heritage / Resort Hospitality / Romantic Classic** — ấm áp, tinh tế, giàu bản sắc văn hóa Á – Âu |

---

## 3. Gợi ý ứng dụng nhanh làm các "Theme phục vụ"

1. **Theme Phục vụ 01 — `Dark Oriental Zen` (Executive / Fine-Dining / Night Lounge):**
   - Hợp cho kịch bản phục vụ buổi tối, khách doanh nhân / VIP, không gian tĩnh tại, ánh sáng tập trung điểm nhấn (`2700K`, độ tương phản cao, đồng phục nhân viên tông đen/than chì/đồng xước, gốm sứ men đen – xanh rêu).
2. **Theme Phục vụ 02 — `Warm Indochine Heritage` (Boutique Resort / Afternoon Tea / Heritage Dining):**
   - Hợp cho kịch bản phục vụ ban ngày – trà chiều – nghỉ dưỡng gia đình/cặp đôi, không gian sáng ấm tự nhiên, đồng phục tông kem/lục bảo/nâu gỗ, bộ đồ phục vụ sứ trắng viền xanh coban – đồng vàng.
3. **Biến thể mở rộng (`King_Deluxe` của Theme 01):**
   - Bộ 10 ảnh `02_King_Deluxe` là nguồn tư liệu chuẩn riêng cho **phòng diện tích vừa có góc trà kính cong + tranh thủy mặc** — có thể nhân bản sang Theme 02 bằng đúng quy tắc hoán đổi ở Mục 2.
