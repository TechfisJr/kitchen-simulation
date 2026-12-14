# SOLAVITA SAMPLE THEMES — MASTER COMPARISON & SWAPPING BLUEPRINT

> Tài liệu tổng hợp đối chiếu trực tiếp **4 Theme thiết kế 3D** cùng **1 Bộ tư liệu ảnh chụp thực tế vật liệu–gốm–tranh** từ toàn bộ **90 ảnh mẫu** (87 ảnh duy nhất + 3 ảnh trùng) — phục vụ cho việc dựng **hệ thống chuyển đổi Theme (Theme Switcher / Material Preset / Prop & Artwork Library)**.

---

## 1. Cấu trúc bộ dữ liệu đã chuẩn hóa

| Theme / Thư mục | Loại & Phong cách cốt lõi | Hạng phòng / Phân nhóm & Số ảnh | File mô tả chi tiết |
| :--- | :--- | :--- | :--- |
| **`01_Theme_Dark_Oriental_Zen/`** | *Render 3D* · Đương đại Á Đông trầm tĩnh · Thủy mặc & Đá đen vân vàng | `01_Corner_Suite` (13) · `02_King_Deluxe` (10) · `03_Twin_Room` (8) = **31 ảnh** | [THEME_DESCRIPTION.md](./01_Theme_Dark_Oriental_Zen/THEME_DESCRIPTION.md) |
| **`02_Theme_Warm_Indochine_Heritage/`** | *Render 3D* · Di sản Đông Dương ấm áp · Gỗ óc chó, Đá kem & Hoa lá | `01_Corner_Suite` (13) · `02_Twin_Room` (8) = **21 ảnh** | [THEME_DESCRIPTION.md](./02_Theme_Warm_Indochine_Heritage/THEME_DESCRIPTION.md) |
| **`03_Theme_Royal_Indochine_Gold/`** | *Render 3D* · Đông Dương Hoàng Gia · Tranh tùng nhũ vàng, Thảm hoa lá & Đá đen tân cổ điển | `01_King_Deluxe` (6 — đối xứng 1:1 với King Deluxe Theme 01) = **6 ảnh** | [THEME_DESCRIPTION.md](./03_Theme_Royal_Indochine_Gold/THEME_DESCRIPTION.md) |
| **`04_Real_References_Heritage_Gallery/`** | *Ảnh chụp thực tế* · Tủ gỗ óc chó nguyên khối, Bộ gốm sứ & đồ đồng cổ, Tranh phong cảnh Việt Nam | `Display_Cabinets_Ceramics` (3) · `Feature_Artwork` (1) = **4 ảnh** | [REFERENCE_DESCRIPTION.md](./04_Real_References_Heritage_Gallery/REFERENCE_DESCRIPTION.md) |
| **`05_Theme_Imperial_Indochine_Olive_Gold/`** | *Render 3D* · Đông Dương Hoàng Gia Rêu Cổ · Vách & tủ hoa thị xanh rêu ô-liu, Cột lụa Chinoiserie, Tranh đồng quê Việt Nam, Thảm chim hoa navy–vàng & Phòng tắm Portoro | `01_Grand_Corner_Suite_Lattice` (14) · `02_Panoramic_Suite_Landscape_Mural` (11) = **25 ảnh** | [THEME_DESCRIPTION.md](./05_Theme_Imperial_Indochine_Olive_Gold/THEME_DESCRIPTION.md) |
| **`_duplicates/`** | Ảnh trùng lặp tuyệt đối về byte (tách riêng để dữ liệu sạch) | **3 ảnh** (`dup_indochine_suite_lounge_01..03.jpeg`) | Đối chiếu gốc tại [theme_index.json](./theme_index.json) |

---

## 2. Bảng đối chiếu quy tắc chuyển đổi từng thành phần (Theme Swapping Matrix)

> Các hạng phòng `Corner_Suite`, `King_Deluxe` và `Twin_Room` giữ **cùng mặt bằng và cùng góc máy đối xứng 100%** giữa các Theme, cho phép cấu hình **preset đổi theme trực tiếp** giữa cả 3 phong cách:

| Thành phần không gian | **Theme 01: Dark Oriental Zen** | **Theme 02: Warm Indochine Heritage** | **Theme 03: Royal Indochine Gold** |
| :--- | :--- | :--- | :--- |
| **Gỗ kiến trúc & tủ kệ** | Gỗ sơn mờ **than chì đậm** (`#282722` – `#3D3A33`) | Gỗ **óc chó nâu ấm** (`#4F3927` – `#6A523A`) | Gỗ **gụ / óc chó nâu đỏ đậm** (`#3B261C` – `#40261B`) |
| **Mảng tường pano** | Pano gỗ than chì đồng màu tối | Khung gỗ óc chó + **vải bố/cói dệt thô kem xám** (`#BBBBAC`) | Khung gỗ gụ + **vải cói dệt ngang kem ấm** (`#B0A18C`) |
| **Trần phòng ngủ** | Trần **giật cấp vòng tròn viền đen** (Suite/King) hoặc viền chữ nhật tối (Twin) | Trần phẳng **trắng kem ấm**, không vòng tròn đen | Trần phẳng **kem ấm có khe LED hắt chu vi** + phào gỗ hạt tròn |
| **Cột / Cánh tủ đặc trưng** | Cột gỗ than chì + **đèn vách trụ vải Shoji** | Cột bọc **giấy dán lụa Chinoiserie hoa mai – trúc vàng kim** | Tủ áo **cánh hoa thị 4 cánh Đông Dương bọc vải cói kem** |
| **Mảng đầu giường** | **Tranh thủy mặc rừng tùng sương mờ** đơn sắc xám đen | **Mảng hoa lá tùng trúc nền xanh cổ vịt trầm** (`#3F5E5D`) | **Tranh sơn thủy cây tùng tán xanh chàm trên nền mây nhũ vàng** (`#D1B580`) |
| **Sàn & Thảm phòng ngủ** | Sàn óc chó hun khói + **thảm len kem cát 3 viền gân nổi** | Sàn óc chó ấm + **thảm kỷ hà Đông Dương xanh navy** | **Thảm hoa lá & chim muông xanh navy–vàng kim phủ kín toàn sàn** |
| **Giường & Chăn ga** | Đầu giường phẳng tối + **runner taupe/olive** | Đầu giường nan gỗ + **chăn waffle trắng tinh**, không runner | **Đầu giường chạm khắc mào sen + hạt tròn** + ga trắng viền xanh + **gối gấm navy–vàng** |
| **Táp & Đèn ngủ** | Táp bán nguyệt than chì đá xanh rêu + đèn vách trụ vải | Táp tròn óc chó chân đồng + **đèn gốm xanh coban dáng bầu** | Táp gỗ chân cong tay nắm vòng đồng + **đèn gốm vẽ hoa chao vải xếp ly** |
| **Tường & Sàn phòng tắm** | 100% **đá Marble đen vân vàng** (*Sahara Noir*) bóng gương | Tường **đá Travertine kem ấm** + sàn kem **chạy viền đá đen** | **Phối tương phản:** Sàn & tường ướt **đá đen vân vàng Portoro** + 1 tường **vữa kem ấm** + trần phào trắng hắt LED |
| **Gương & Đèn phòng tắm** | Gương chữ nhật không khung + **2 thanh LED đứng phát sáng** | **Gương hoa thị bo góc khuyết** khung gỗ óc chó | **Gương hoa thị khung gỗ** + **cặp đèn tường đồng cổ chao trụ vải kem** |
| **Tủ lavabo phòng tắm** | Tủ treo **gỗ than chì tối** | Tủ treo **gỗ óc chó nâu đỏ ấm**, xếp khăn beige phía trên | **Tủ đứng chân cong tân cổ điển** mặt đá kem lượn sóng + hoa rum trắng |
| **Vách kính & Sen tắm** | Kính không khung nẹp đỉnh đen + **sen mưa tròn** gắn tường | Kính **khung đồng sâm-panh** + **sen mưa vuông** chrome | Kính **khung đồng vàng xước** + **sen mưa vuông & giá khăn đứng đồng cổ** |
| **Cảm xúc phục vụ gợi ý** | **Evening / VIP Executive / Zen Retreat** — trầm tĩnh, riêng tư, kịch tính hiện đại | **Daylight Heritage / Boutique Resort** — sáng ấm, nhẹ nhàng, thanh tao | **Imperial Palace / Presidential VIP / Gala Dining** — lộng lẫy, quyền quý, sang trọng cổ điển |

---

## 3. Gợi ý ứng dụng nhanh làm các "Theme phục vụ"

1. **Theme Phục vụ 01 — `Dark Oriental Zen` (Executive / Fine-Dining / Night Lounge):**
   - Hợp cho kịch bản phục vụ buổi tối, khách doanh nhân / VIP, không gian tĩnh tại, ánh sáng tập trung điểm nhấn (`2700K`, độ tương phản cao, đồng phục tông đen/than chì/đồng xước, gốm sứ men đen – xanh rêu).
2. **Theme Phục vụ 02 — `Warm Indochine Heritage` (Boutique Resort / Afternoon Tea / Heritage Dining):**
   - Hợp cho kịch bản phục vụ ban ngày – trà chiều – nghỉ dưỡng gia đình/cặp đôi, không gian sáng ấm tự nhiên, đồng phục tông kem/lục bảo/nâu gỗ, đồ sứ trắng viền xanh coban – đồng vàng.
3. **Theme Phục vụ 03 — `Royal Indochine Gold` (Presidential VIP / Private Banquet / Palace Heritage):**
   - Hợp cho phòng VIP cao cấp nhất, tiệc chiêu đãi hoàng gia hoặc sự kiện tối trang trọng — nổi bật bằng ánh nhũ vàng, xanh navy cung đình, họa tiết chạm khắc Đông Dương và phòng tắm đá đen vân vàng kết hợp đồ đồng cổ.
4. **Bộ Tư Liệu Thực Tế — `04_Real_References_Heritage_Gallery` (Chuẩn Mộc, Gốm Cổ & Tranh Phong Cảnh):**
   - Dùng làm tham chiếu thi công/texture thực tế cho **gỗ óc chó nguyên khối, phào răng cưa, bộ gốm Satsuma/Imari/coban/ngọc lam, bình đồng cổ patina** (áp trực tiếp cho **Đảo trưng bày `3.41 m`**) và **bức tranh phong cảnh núi đá vôi – đồng lúa Việt Nam** (áp cho **`KHUNG TRANH LỚN`**).
5. **Theme Phục vụ 05 — `Imperial Indochine Olive & Gold` (Flagship Grand Suite / Signature Heritage):**
   - Bản hoàn thiện cao cấp nhất kết hợp tinh hoa của Theme 02 & Theme 03 cùng sắc nhấn **xanh rêu ô-liu cổ điển (`#465332`)** trên vách kính lưới hoa thị, tủ áo chạm hoa thị, rèm & gối tựa; tích hợp sẵn **2 cột lụa Chinoiserie**, **tranh đồng quê Việt Nam khổ lớn**, **bàn trà gỗ nu – ghế gấm chim công** và **phòng tắm đá đen Portoro lavabo đôi chân cong**.
