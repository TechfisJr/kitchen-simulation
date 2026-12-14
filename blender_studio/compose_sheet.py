"""Standalone Pillow 4-panel studio sheet composer callable from Blender via subprocess or CLI."""
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont


def compose_quad_sheet(panel_paths, titles, out_path, header_title=""):
    imgs = [Image.open(p).convert("RGB") for p in panel_paths]
    pw, ph = imgs[0].size
    header_h = 54 if header_title else 0
    gap = 6
    canvas = Image.new("RGB", (pw * 2 + gap, ph * 2 + gap + header_h), (24, 22, 20))
    draw = ImageDraw.Draw(canvas)

    def get_font(size):
        for fp in [
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\tahoma.ttf",
        ]:
            if os.path.exists(fp):
                return ImageFont.truetype(fp, size)
        return ImageFont.load_default()

    font_hdr = get_font(23)
    font_lbl = get_font(19)

    if header_title:
        draw.rectangle([0, 0, canvas.width, header_h], fill=(32, 27, 22))
        draw.text((22, 13), header_title, fill=(242, 222, 182), font=font_hdr)

    offsets = [
        (0, header_h),
        (pw + gap, header_h),
        (0, header_h + ph + gap),
        (pw + gap, header_h + ph + gap),
    ]
    for img, title, (ox, oy) in zip(imgs, titles, offsets):
        canvas.paste(img, (ox, oy))
        tb = draw.textbbox((0, 0), title, font=font_lbl)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        pad_x, pad_y = 14, 7
        draw.rounded_rectangle(
            [ox + 14, oy + 14, ox + 14 + tw + pad_x * 2, oy + 14 + th + pad_y * 2],
            radius=8,
            fill=(20, 18, 16),
            outline=(196, 162, 102),
            width=1,
        )
        draw.text((ox + 14 + pad_x, oy + 14 + pad_y - 2), title, fill=(246, 236, 214), font=font_lbl)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path, quality=95)
    print(f"[COMPOSE] Saved 4-panel review sheet -> {out_path}")


if __name__ == "__main__":
    cfg = json.loads(sys.argv[1])
    compose_quad_sheet(cfg["panels"], cfg["titles"], cfg["out"], cfg.get("header", ""))
