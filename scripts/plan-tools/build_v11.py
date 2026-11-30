"""Build src/data/floor3-v11.14.json from the v10.14 plan (src/data/floor3.json).

Source: "OM SOLAVITA SG VERSION 11.14 - Page 7" (TẦNG NHÀ HÀNG KHÁCH, mặt bằng tầng 3).
The PDF page was registered onto the v10.14 metre frame (scripts/plan-tools/register_plan.py,
~0.0304 m per PDF point, rotation -90.03°), then read on gridded crops
(scripts/plan-tools/zone.py, assets/plans/v11.14/z-*.png) and from PDF text positions
(assets/plans/v11.14/labels.txt). Coordinates are metres in the drawing frame, item centre,
rot 0 = front faces south (+y), 90 = west, 180 = north, 270 = east.

Unchanged between revisions (kept as is): building outline, lift shafts and core walls,
columns, the hot line, the prep island, hood/lamps, stone pass, ice machine niche, kitchen doors.

Run:  python -I scripts/plan-tools/build_v11.py
"""
import json, copy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
src = json.loads((ROOT / 'src/data/floor3.json').read_text(encoding='utf-8'))
plan = copy.deepcopy(src)
items = {it['id']: it for it in plan['items']}

def move(id_, **kw):
    assert id_ in items, id_
    items[id_].update(kw)

def add(id_, key, name, x, y, w, d, h, rot=0, **kw):
    assert id_ not in items, id_
    items[id_] = {'id': id_, 'catalogKey': key, 'name': name, 'x': x, 'y': y, 'w': w, 'd': d, 'h': h, 'rot': rot,
                  'fixed': key in ('partition_wall', 'column_square'), 'mep': {}, **kw}

def drop(*ids):
    for i in ids:
        assert i in items, i
        del items[i]

# ---------------------------------------------------------------- back kitchen (BOH), re-planned
# West wall: upright freezer + upright chiller (fronts east), then the beverage station.
add('k_upright_freezer', 'freezer_2_door', 'Tủ đông đứng 2 cánh (2 doors upright freezer)', 5.17, .46, .68, .70, 1.95, 270)
move('k_upright_chiller', x=5.14, y=1.14, w=.68, d=.75, rot=270)
move('k_bev_chiller', catalogKey='counter_chiller_1door', name='Đồ uống - Bàn mát 1 cánh (1 door counter chiller)', x=5.12, y=1.98, w=.70, d=.68, rot=270)
add('k_bev_counter', 'storage_counter', 'Đồ uống - Quầy 900 đặt máy pha cà phê', 5.44, 3.06, .90, .55, .85, 180)
add('k_coffee', 'coffee_machine', 'Máy pha cà phê (coffee machine)', 5.22, 3.07, .45, .45, .45, 180, elevation=.85)
add('k_grinder', 'coffee_grinder', 'Máy xay cà phê (coffee grinder)', 5.68, 3.09, .20, .30, .45, 180, elevation=.85)
# North wall, west → east: dry-food shelves, clean-dish shelf, landing table, hood dishwasher,
# glasses washer, pre-rinse sink + soiled dish collecting table.
move('k_shelf_1220_a', name='Kệ 4 tầng thông gió 1220×530×1600 (đồ khô) A', x=6.63, y=.68, rot=90)
move('k_shelf_1220_b', name='Kệ 4 tầng thông gió 1220×530×1600 (đồ khô) B', x=7.15, y=.68, rot=90)
move('k_shelf_910', x=7.87, y=.33, rot=0)
add('k_clean_landing', 'clean_landing_table', 'Bàn hạ chén sạch (clean dish landing table)', 8.63, .47, .58, .72, .85, 0)
move('k_dish_washer', x=9.24, y=.55, rot=0)
move('k_glass_washer', x=9.87, y=.62, rot=0)
move('k_prerinse', x=10.51, y=.50, w=.50, d=.68, rot=0)
move('k_soiled_table', x=11.31, y=.50, w=1.10, d=.68, rot=0)
move('k_dish_drain', x=10.40, y=1.18, w=.64, d=.32)
# East bay (was the beverage station): utensil washing station + utensil shelf.
move('k_utensil_sink', x=12.67, y=1.76, w=1.45, d=.68, rot=0)
move('k_bin_90', x=13.45, y=1.98)
move('k_utensil_drain', x=12.56, y=2.36, w=.32, d=.31)
add('k_shelf_utensil', 'vented_shelf_4tier', 'Kệ 4 tầng thông gió cho dụng cụ (for utensils)', 12.74, 3.23, .62, .40, 1.6, 180)
add('w_44', 'partition_wall', 'Tường phòng kỹ thuật phía bắc khu rửa CCDC', 13.05, .65, 1.27, .10, 3, 90)
# No separate hand-wash at the dish area or the bar any more; staff use the island basin.
drop('k_handwash_dish', 'k_bev_sink', 'k_bev_handwash')
# Garbage room removed (waste goes to the basement A/C store); stair 1 runs down to the lift lobby wall.
drop('it_door_garbage', 'w_01')
move('it_stairs_exit', y=1.52, d=2.85)

# ---------------------------------------------------------------- lift lobby
move('it_receptionist', name='Bàn lễ tân bán nguyệt 480×1080', x=4.99, y=6.72, w=1.08, d=.48, style='half_round')
add('it_lobby_console', 'waiter_station', 'Bàn trang trí đặt bình hoa sen (sảnh thang)', 3.10, 7.85, 1.10, .32, .85, 270, style='half_round')
move('door_lobby_double', name='Cửa lùa gỗ sảnh thang ↔ lối sau bếp mở', style='sliding')
move('door_main', name='Cửa lùa gỗ chính sảnh thang → khu bàn ăn', style='sliding')
move('w_27', name='Vách gỗ CNC hoạ tiết bông hoa sự sống, phủ kính', style='screen')

# ---------------------------------------------------------------- dining: private rooms removed, open plan
drop('door_p22', 'door_p23', 'door_p23_e1', 'door_p23_e2', 'w_28', 'w_30', 'w_31', 'w_32', 'wall_p22_p23',
     'it_vip22_credenza', 'cab_wall_2', 'cab_tt_1', 'cab_tt_2', 'cab_tt_3', 'tb_side')
drop(*[i for i in list(items) if items[i]['catalogKey'] == 'dining_table_2'])

# Bar counter that doubles as guest reception ("khu pha chế kiêm đón khách") + its back wall.
add('it_bar_counter', 'bar_counter', 'Quầy pha chế kiêm đón khách (mặt đá, tủ mát âm)', 7.99, 10.16, 2.35, .89, 1.05, 180)
for n, x in enumerate((7.33, 8.07, 8.78)):
    add(f'it_bar_stool_{n + 1}', 'bar_stool', f'Ghế bar {n + 1}', x, 9.53, .42, .42, .75, 0)
add('w_bar_back', 'partition_wall', 'Tường sau quầy pha chế (treo khung tranh lớn)', 7.22, 11.53, 3.03, .12, 3, 0)
add('it_display_island', 'display_island', 'Bàn kết hợp tủ thoáng phía trên trưng bày sản phẩm đặc trưng', 12.36, 11.35, 3.41, 1.38, 1.0, 0)
add('it_decor_ne', 'waiter_station', 'Bàn decor bán nguyệt góc Đông Bắc', 21.80, 2.60, 1.10, .42, .85, 90, style='half_round')
add('w_ne_screen', 'partition_wall', 'Vách ngăn băng ghế Bắc / bàn góc', 17.90, 2.40, 1.40, .12, 3, 90)

def table(id_, name, x, y, rot=0, w=.8, d=.8, seats=None, style=None):
    extra = {}
    if seats is not None: extra['seats'] = seats
    if style: extra['style'] = style
    add(id_, 'dining_table_2', name, x, y, w, d, .75, rot, **extra)

FOUR = [{'x': 0, 'y': -.68}, {'x': 0, 'y': .68}, {'x': -.68, 'y': 0}, {'x': .68, 'y': 0}]
# Communal row of five 800 tables (chairs north and south).
for n, (x, y) in enumerate(((10.90, 8.13), (11.70, 8.16), (12.50, 8.23), (13.30, 8.29), (14.10, 8.34))):
    table(f'tb_comm_{n + 1}', f'Bàn dài ghép 800 - số {n + 1}', x, y)
table('tb_diag_n', 'Bàn 800 đặt xéo (4 ghế) - Bắc', 17.34, 5.76, 45, seats=FOUR)
table('tb_diag_s', 'Bàn 800 đặt xéo (4 ghế) - giữa', 16.93, 8.56, 45, seats=FOUR)
table('tb_e1', 'Bàn 800 dãy kính Đông 01', 20.27, 5.43)
table('tb_e2', 'Bàn 800 dãy kính Đông 02', 20.11, 7.78)
table('tb_e3', 'Bàn 800 dãy kính Đông 03', 19.97, 10.18)
table('tb_mid_s', 'Bàn 800 cạnh cột trang trí', 16.49, 10.80, 90)
table('tb_ne_corner', 'Bàn 800 góc Đông Bắc (1 ghế)', 19.18, 2.57, seats=[{'x': .68, 'y': 0}])
# North banquette: sofa along the façade, two 1200×800 tables, two armchairs each.
BANQ = [{'x': -.3, 'y': -.66, 'kind': 'sofa'}, {'x': .3, 'y': -.66, 'kind': 'sofa'}, {'x': -.37, 'y': .72}, {'x': .37, 'y': .72}]
add('it_banquette_n', 'sofa_banquette', 'Băng ghế sofa dọc kính Bắc', 16.02, 1.92, 3.72, .72, .85, 0)
table('tb_banq_1', 'Bàn 1200×800 băng ghế Bắc 01', 14.88, 2.74, w=1.2, seats=BANQ)
table('tb_banq_2', 'Bàn 1200×800 băng ghế Bắc 02', 17.08, 2.85, w=1.2, seats=BANQ)
# West sofa bay (former private room 22 m²): wall bench, two 1200 tables with armchairs.
add('it_banquette_w', 'sofa_banquette', 'Băng ghế sofa tường sau quầy pha chế', 7.35, 12.22, 3.40, .50, .85, 0)
table('tb_sofa_w1', 'Bàn 1200×800 băng ghế Tây 01', 6.27, 12.90, w=1.2, seats=BANQ)
table('tb_sofa_w2', 'Bàn 1200×800 băng ghế Tây 02', 8.45, 12.92, w=1.2, seats=BANQ)
table('tb_sw_1', 'Bàn 800 khu Tây Nam 01', 5.95, 16.47)
table('tb_sw_2', 'Bàn 800 khu Tây Nam 02', 8.50, 16.56)
# Lounge (former private room 23 m²): diagonal sofa, two coffee tables, armchairs.
LOUNGE = [{'x': -.3, 'y': .78, 'kind': 'sofa'}, {'x': .3, 'y': .78, 'kind': 'sofa'}, {'x': -.32, 'y': -.78}, {'x': .32, 'y': -.78}]
add('it_lounge_sofa', 'sofa_lounge', 'Sofa lounge dài đặt xéo', 12.02, 15.07, 3.10, .85, .8, 135)
table('tb_lounge_1', 'Bàn sofa lounge 01', 12.18, 13.99, 315, w=1.05, d=.85, seats=LOUNGE, style='coffee')
table('tb_lounge_2', 'Bàn sofa lounge 02', 10.89, 15.11, 315, w=1.05, d=.85, seats=LOUNGE, style='coffee')
# Round table D1200 in a curved booth (three booth places, three armchairs).
ROUND = [{'x': .84, 'y': -.32}, {'x': .67, 'y': .66}, {'x': -.39, 'y': .88},
         {'x': -.98, 'y': .17, 'kind': 'sofa'}, {'x': -.71, 'y': -.71, 'kind': 'sofa'}, {'x': .26, 'y': -.97, 'kind': 'sofa'}]
table('tb_round', 'Bàn tròn D1200×750 trong ghế cong', 13.41, 16.42, w=1.2, d=1.2, seats=ROUND, style='round')
add('it_booth_curved', 'curved_booth', 'Ghế sofa cong ôm bàn tròn', 13.41, 16.42, 2.9, 2.9, .85, 0,
    params={'arc': [150, 305], 'radius': 1.37, 'depth': .6})

# ---------------------------------------------------------------- washrooms (re-planned: men / women)
move('it_wc_lavabo_vip', name='Quầy 2 lavabo WC nam', x=4.90, y=11.94, w=1.10, d=.52, rot=180)
move('it_wc_lavabo_2', name='Lavabo WC nữ 01', x=3.47, y=15.69, w=.50, d=.45, rot=270)
add('it_wc_lavabo_3', 'wc_lavabo', 'Lavabo WC nữ 02', 3.47, 16.49, .50, .45, .85, 270)
add('it_wc_toilet_women', 'wc_toilet', 'Bồn cầu WC nữ', 4.99, 17.43, .42, .80, .80, 90)

# ---------------------------------------------------------------- flows that changed
flows = {f['id']: f for f in plan['flows']}
flows['fl_goods_in']['points'] = [[1.67, 4.2], [6.66, 4.26], [6.66, 1.63], [5.62, 1.63], [5.62, 1.14]]
flows['fl_goods_in']['name'] = 'Nhận hàng: thang hàng → sảnh → cửa bếp trong → tủ mát/đông đứng'
flows['fl_soiled_back']['points'] = [[11.67, 6.5], [11.67, 2.12], [11.31, 2.12], [11.31, 1.0]]
flows['fl_soiled_back']['name'] = 'Thu hồi chén dơ: khu bàn ăn → cửa bếp Đông → bàn gom chén dơ'
flows['fl_bev_out']['points'] = [[5.62, 2.6], [6.33, 2.95], [6.3, 5.63], [7.29, 6.45]]
flows['fl_bev_out']['name'] = 'Ra đồ uống: khu đồ uống → cửa bếp mở → trục ra món'

plan['items'] = list(items.values())
plan['id'] = 'restaurant_floor3_v11_14'
plan['name'] = 'Mặt bằng tầng 3 - Nhà hàng & bếp SOLAVITA (bản OM 11.14)'
plan['templateRev'] = 1
plan['bgImages'][0].update({'id': 'bg-floor3-v11.14', 'name': 'OM SOLAVITA SG 11.14 - trang 7 (đã khớp hệ mét)', 'url': 'refs/floor3-v11.14.png'})
out = ROOT / 'src/data/floor3-v11.14.json'
out.write_text(json.dumps(plan, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
seats = sum(len(it.get('seats') or [1, 1]) for it in plan['items'] if it['catalogKey'] == 'dining_table_2')
print('items', len(plan['items']), 'tables', sum(it['catalogKey'] == 'dining_table_2' for it in plan['items']), 'seats', seats, '->', out)
