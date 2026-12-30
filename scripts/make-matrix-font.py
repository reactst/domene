# Builds src/matrix-font.js, the dot matrix typeface of the PDF report, from VT323:
#   pip install fonttools brotli pillow && npm pack @fontsource/vt323 && tar xzf fontsource-vt323-*.tgz
#   python3 scripts/make-matrix-font.py package/files
# VT323 stands on seven rows with half steps between columns, like the letters of a 9-pin printer. Every
# stroke becomes a row of round dots; the bold strikes each dot twice, a little to the right, as printers did.
import base64, io, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROW, MID, R = 80, 32, 41
WANT = [*range(0x20, 0x7F), *range(0xA0, 0x100), 0x106, 0x107, 0x10C, 0x10D, 0x110, 0x111, 0x160, 0x161, 0x17D, 0x17E,
        0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x20AC, 0x2192, 0x2212]
# Marks that VT323 lacks: rows from the top of a capital letter, one character per column.
DRAWN = {0x2713: ["....#", "....#", "...#.", "#..#.", "#.#..", ".##..", ".#..."], 0x2717: [".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
         0x2192: [".....", "..#..", "...#.", "#####", "...#.", "..#..", "....."]}

fonts = []
for part in ("latin", "latin-ext"):
    f = TTFont(f"{sys.argv[1]}/vt323-{part}-400-normal.woff2"); f.flavor = None
    b = io.BytesIO(); f.save(b); b.seek(0)
    fonts.append((f.getBestCmap(), ImageFont.truetype(b, 1000)))

def dots(cp):
    if cp in DRAWN:
        return [(64 + 68 * c, ROW * (6 - r) + MID) for r, row in enumerate(DRAWN[cp]) for c, x in enumerate(row) if x == "#"]
    font = next((im for cmap, im in fonts if cp in cmap), None)
    if font is None: return None
    img = Image.new("L", (400, 1400)); ImageDraw.Draw(img).text((0, 1000), chr(cp), font=font, fill=255, anchor="ls")
    out = []
    for r in range(-3, 11):
        y = ROW * r + MID; line = [img.getpixel((x, 1000 - y)) > 127 for x in range(400)] + [False]
        start = None
        for x, on in enumerate(line):
            if on and start is None: start = x
            if not on and start is not None:
                n = max(1, round((x - start) / 76)); w = (x - start) / n
                if x - start > 20: out += [(round(start + w * (i + .5)), y) for i in range(n)]
                start = None
    return out

def build(bold):
    glyphs, cmap = {}, {}
    pen = TTGlyphPen(None); k = round(R * .4142)
    pen.moveTo((R, 0))
    for c, e in [((R, -k), (29, -29)), ((k, -R), (0, -R)), ((-k, -R), (-29, -29)), ((-R, -k), (-R, 0)), ((-R, k), (-29, 29)), ((-k, R), (0, R)), ((k, R), (29, 29)), ((R, k), (R, 0))]:
        pen.qCurveTo(c, e)
    pen.closePath(); glyphs["dot"] = pen.glyph(); glyphs[".notdef"] = TTGlyphPen(None).glyph()
    for cp in sorted({*WANT, *DRAWN}):
        d = dots(cp)
        if d is None: continue
        if bold: d = [(x + s, y) for x, y in d for s in (-14, 22)]
        p = TTGlyphPen(glyphs)
        for x, y in d: p.addComponent("dot", (1, 0, 0, 1, x, y))
        name = f"u{cp:04X}"; glyphs[name] = p.glyph(); cmap[cp] = name
    order = [".notdef", "dot", *[g for g in glyphs if g[0] == "u"]]
    fb = FontBuilder(1000, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({g: (400, fb.font["glyf"][g].xMin if hasattr(fb.font["glyf"][g], "xMin") else 0) for g in order})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": "Domene Matrix", "styleName": "Bold" if bold else "Regular",
        "copyright": "Based on VT323, Copyright 2011, The VT323 Project Authors (peter.hull@oikoi.com)",
        "licenseDescription": "SIL Open Font License, Version 1.1", "licenseInfoURL": "https://openfontlicense.org"})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=1000, usWinDescent=300, usWeightClass=700 if bold else 400); fb.setupPost(isFixedPitch=1)
    fb.font.flavor = "woff2"; b = io.BytesIO(); fb.font.save(b); print(len(order), "glyphs,", len(b.getvalue()), "bytes")
    return base64.b64encode(b.getvalue()).decode()

open("src/matrix-font.js", "w").write(f'''// The dot matrix typeface of the PDF report, made from VT323 by scripts/make-matrix-font.py.
// Based on VT323, Copyright 2011, The VT323 Project Authors (peter.hull@oikoi.com). Licensed under the SIL Open
// Font License 1.1: https://openfontlicense.org
const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const MATRIX = decode("{build(False)}");
export const MATRIX_BOLD = decode("{build(True)}");
''')
