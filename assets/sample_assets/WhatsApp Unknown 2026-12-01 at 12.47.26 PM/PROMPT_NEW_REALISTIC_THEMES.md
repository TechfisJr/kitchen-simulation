# PROMPT — TẠO PHIÊN BẢN 3D THỰC TẾ & ĐA THEME CHO SOLAVITA TẦNG 3 (KHÔNG GHI ĐÈ BẢN GỐC)

> Sao chép toàn bộ nội dung trong khung bên dưới để giao việc cho AI ở phiên mới.

---

```markdown
Bạn hãy xây dựng một **PHIÊN BẢN HIỂN THỊ 3D MỚI (Realistic Floor + Multi-Theme)** cho dự án `c:\ThienDM\kitchen-simulation` (tầng 3 nhà hàng & bếp SOLAVITA, bản vẽ `OM SOLAVITA SG VERSION 11.14 — trang 7`).

## 1. NGUYÊN TẮC BẮT BUỘC: TẠO BẢN MỚI — KHÔNG THAY ĐỔI / KHÔNG PHÁ BẢN GỐC
- **Tuyệt đối giữ nguyên 100% phiên bản hiện tại làm bản gốc mặc định** (không ghi đè file dữ liệu gốc `src/data/floor3-v11.14.json`, không làm hỏng chế độ xem gốc, không phá hệ thống tìm đường A*, Vận hành ca, Layout Editor hay Object/Action Studio).
- Tạo một **phiên bản kiến trúc & theme mới tách biệt** (ví dụ: thêm tùy chọn chuyển đổi phiên bản/theme độc lập như `src/data/themes.ts` + bản dữ liệu/override riêng cho phiên bản thực tế `v11.14-realistic`, và renderer nâng cấp chỉ kích hoạt khi người dùng chọn phiên bản mới).
- Khi mở `http://localhost:5173/`, mặc định vẫn là **SOLAVITA Gốc**, kèm 1 bộ chuyển nhanh trên giao diện (cạnh chip phiên bản trên thanh trên hoặc trong Cài đặt) để bật tức thì sang:
  1. **SOLAVITA Gốc** *(giữ nguyên hoàn toàn bản hiện tại)*
  2. **Bản thực tế · Warm Indochine Heritage (Theme 02 — Khuyên dùng làm theme chính)**
  3. **Bản thực tế · Dark Oriental Zen (Theme 01 — Biến thể ca tối / Executive Night Mode)**
- Lưu lựa chọn vào `localStorage` và expose `window.__kitchen.theme` để tiện kiểm thử và quay video.

## 2. TƯ LIỆU ĐẦU VÀO PHẢI ĐỌC TRƯỚC KHI LÀM
1. **Bản vẽ CAD gốc tầng 3:** `public/refs/floor3-v11.14.png`
2. **File dữ liệu & 3D hiện tại:**
   - `src/data/floor3-v11.14.json`, `src/data/versions.ts`, `src/data/layout.ts`
   - `src/world/Architecture.tsx`, `src/world/Equipment.tsx`, `src/world/Furniture.tsx`, `src/world/Scene.tsx`
   - `src/ui/Shell.tsx`, `src/ui/App.tsx`
3. **Bộ ảnh mẫu & tài liệu đặc tả chi tiết 2 Theme (đã phân tích đầy đủ mã HEX, vật liệu, ánh sáng, nội thất):**
   - Bảng đối chiếu chuyển đổi 16 hạng mục: `assets/sample_assets/WhatsApp Unknown 2026-12-01 at 12.47.26 PM/THEMES_MASTER_GUIDE.md`
   - Theme 02 (Ưu tiên khớp ~90% mặt bằng): `assets/sample_assets/WhatsApp Unknown 2026-12-01 at 12.47.26 PM/02_Theme_Warm_Indochine_Heritage/THEME_DESCRIPTION.md`
   - Theme 01 (Chế độ tối / Night Fine-Dining): `assets/sample_assets/WhatsApp Unknown 2026-12-01 at 12.47.26 PM/01_Theme_Dark_Oriental_Zen/THEME_DESCRIPTION.md`
   - Ảnh tham chiếu gốc nằm ngay trong 2 thư mục trên (đã chia sẵn theo `Corner_Suite / King_Deluxe / Twin_Room` → `Bedroom / Lounge_Study / Bathroom / Wardrobe_Entry`).

## 3. YÊU CẦU SỬA ĐÚNG MẶT BẰNG & DỰNG TẦNG THỰC TẾ (ÁP DỤNG CHO BẢN MỚI)
Dựa theo bản vẽ `public/refs/floor3-v11.14.png`, khắc phục toàn bộ sai lệch hình học và nâng cấp thành một tầng kiến trúc thực tế:
1. **Độ cao vách & kín trần chuẩn thực tế:**
   - Nâng toàn bộ `partition_wall` lên **kịch trần `3.20 m`** (hiện tại `3.00 m` bị hở khe 20 cm so với trần `3.22 m` ở góc nhìn nội thất).
   - Bổ sung **mảng tường lanh-tô phía trên toàn bộ cửa đi (`2.20 m → 3.20 m`)** để không bị trống hoác lên trần trên đầu cửa.
   - Bổ sung **len chân tường & phào trần cổ điển** chạy liên tục quanh tường/cột; thêm nút bật/tắt nhanh chế độ **Tường cắt 1.05 m (Cutaway)** ↔ **Tầng thực tế 3.20 m** (có tùy chọn Mở trần để nhìn từ trên cao hoặc Đóng trần có đèn).
2. **Chỉnh đúng vị trí & bổ sung các hạng mục có trên bản vẽ CAD nhưng 3D còn thiếu:**
   - **`it_decor_ne` (bàn decor bán nguyệt góc Đông Bắc):** Kéo từ ngoài tường kính vào **đúng góc nhọn bên trong tường kính Đông Bắc** theo bản vẽ.
   - **`KHUNG TRANH LỚN` sau quầy pha chế (`w_bar_back`):** Thêm khung tranh nghệ thuật khổ lớn mặt hướng về khu Sofa Tây (Theme Indochine: tranh hoa lá tùng – trúc nền xanh cổ vịt `#3F5E5D`; Theme Dark Zen: tranh thủy mặc rừng tùng sơn thủy đơn sắc).
   - **`Bàn hoa 0.6 m — đèn chùm phía trên` (`pdf_flower_table` tại `8.92, 7.95`):** Bổ sung **đèn chùm đồng nhiều nhánh phát sáng ấm** thả từ trần thẳng trục tâm bàn hoa + họa tiết lát sàn hướng tâm tinh tế dưới chân.
   - **Cột trang trí (`column_square`, đặc biệt quanh Đảo trưng bày & khu Đông Nam):** Thay khối hộp trắng trơn bằng cột ốp gỗ pano + phào chỉ hạt tròn (*bead-and-reel*) + mặt giấy dán hoa mai – trúc vàng kim (Theme Indochine) hoặc gỗ than chì + đèn vách trụ vải kiểu Shoji (Theme Dark Zen).
   - **Vách gỗ CNC "Bông hoa sự sống" kẹp kính mờ** cạnh sảnh thang (`Receptionist` & `Quầy pha chế`): dựng hoa văn lưới tinh xảo hơn kèm kính mờ khung gỗ.
   - **Cầu thang bộ thoát hiểm (`staircase_fire_exit`):** Dựng đủ **20 bậc** theo đúng chú thích bản vẽ (bản gốc đang vẽ tắt 10 bậc).
   - **Trần hoàn thiện & chiếu sáng thật:** Đèn âm trần lỗ nhỏ (*pinhole downlights*), trần giật cấp vòng tròn viền tối (cho Theme Dark Zen) hoặc trần phẳng kem ấm phào cổ điển (cho Theme Indochine), đèn thả đồng trên bàn ăn, đèn LED hắt khe kệ trưng bày & quầy bar.

## 4. NÂNG CẤP ĐỘ CHÍNH XÁC & CHÂN THỰC VẬT DỤNG (FF&E) THEO 2 THEME
Nâng cấp chất lượng hình khối và vật liệu PBR (dùng procedural CanvasTexture có vân gỗ, vải dệt, đá tự nhiên thay vì màu phẳng đơn sắc) cho toàn bộ đồ nội thất chính — **giữ nguyên tính chân thực inox của thiết bị bếp**:
- **Quầy pha chế đón khách (`it_bar_counter`) & 3 ghế bar (`bar_stool`):** Mặt đá có vân tự nhiên, nan gỗ dọc tinh tế + thanh gác chân đồng, ghế bar đệm bo cong có tựa lưng mượt; thay 6 khối trụ thô bằng bộ chai/ly thủy tinh & máy pha gọn đẹp.
- **Đảo trưng bày sản phẩm (`it_display_island`):** Tủ gỗ mặt đá có chỉ phào, khung đồng mảnh, **đèn LED hắt sáng từng tầng kệ**, trưng bày bình gốm xanh coban / gốm men đen / hộp sản phẩm có tỷ lệ thực.
- **Khu bàn ăn (`dining_table_2`), Sofa (`sofa_banquette`, `sofa_lounge`) & Curved Booth (`it_booth_curved`):**
  - Vật liệu vải bọc có vân dệt, đệm & gối tựa bo tròn tự nhiên; đèn bàn ăn có chao/bầu phát sáng ấm (`emissive`), bộ đĩa – ly – dao nĩa thanh mảnh hơn.
  - Bổ sung **thảm trải sàn đặc trưng dưới khu Lounge & Curved Booth**: *Theme Indochine* dùng thảm kỷ hà Đông Dương lòng xanh navy (`#2D4260`) viền lưới kem; *Theme Dark Zen* dùng thảm len màu kem cát có 3 đường viền gân nổi đồng tâm.
  - Cập nhật màu đồng bộ (tint/material clone an toàn) cho 2 GLB `chair_dining_walnut.glb` & `table_pedestal_round.glb` khi đổi theme.
- **Bàn lễ tân bán nguyệt (`it_receptionist`) & bàn decor hành lang (`it_hall_decor`, `it_lobby_console`):** Mặt đá trắng kem, chân đồng thuôn tinh xảo, bình hoa sen / cành hoa nghệ thuật đẹp hơn.
- **Khu WC Nam / Nữ (`wc_lavabo`, `wc_toilet`):** Hoàn thiện vách ngăn + cửa kín;
  - *Theme Warm Indochine Heritage:* Tường & sàn đá **Travertine kem ấm (`#D9D1BF`) chạy viền sàn đá đen vân vàng**, **gương bo góc hoa thị Đông Dương khung gỗ óc chó**, tủ lavabo gỗ óc chó ấm xếp khăn beige, phụ kiện đá mài.
  - *Theme Dark Oriental Zen:* Toàn bộ tường & sàn **đá cẩm thạch đen vân vàng Sahara Noir (`#100E0A` / `#736250`)**, gương chữ nhật kẹp **2 thanh đèn LED dọc phát sáng ấm**, tủ lavabo than chì hắt LED gầm.
- **Quầy Pass bếp mở (`k_pass`):** Giữ công năng bếp nguyên vẹn nhưng đồng bộ mặt đá (đá kem ấm / đá xanh rêu vân vàng) và mặt ốp nan gỗ theo theme đang chọn.
- **Ánh sáng (`Scene.tsx`) & nền `.viewport`:** Đồng bộ theo từng theme (Indochine sáng ấm tự nhiên kiểu ban ngày; Dark Zen `2700K` tương phản sâu, nền tối sang trọng kiểu buổi tối).

## 5. QUY TRÌNH THỰC HIỆN & KIỂM SOÁT CHẤT LƯỢNG
1. **Lập kế hoạch chi tiết trước (chia 2–3 pha gọn) và hỏi xác nhận trước khi sửa file.**
2. **Đơn giản hóa trước, kiểm tra kết quả từng pha:**
   - Pha 1: Tách cấu trúc bản mới (không sửa bản gốc) + sửa đúng mặt bằng, độ cao vách `3.2 m`, tường trên cửa, vị trí `it_decor_ne`, cầu thang 20 bậc, nút chuyển `Tường cắt ↔ Tầng thực tế`.
   - Pha 2: Xây dựng `src/data/themes.ts` (3 preset: Gốc / Warm Indochine / Dark Zen) + nâng cấp vật liệu sàn/tường/ánh sáng + nâng cấp vật dụng FOH & WC + bổ sung đèn chùm, khung tranh lớn, cột trang trí, thảm.
   - Pha 3: Kiểm tra biên dịch `npm run build` (`tsc -b && vite build`) đảm bảo 0 lỗi TypeScript, không giảm hiệu năng dựng hình, không ảnh hưởng collision/navigation của nhân vật.
3. **Không tự chạy test global, không tự ý mở browser test hàng loạt, không tự git commit.**
```
