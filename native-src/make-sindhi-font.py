#!/usr/bin/env python3
"""Makes BookDaySindhi.ttf and sindhi.js. The Kindle's web view cannot join Arabic-script letters,
so every joined shape becomes a letter of its own, and sindhi.js picks the right one.
Usage: make-sindhi-font.py regular.ttf bold.ttf output-folder   (needs uharfbuzz and fonttools)"""
import json, sys
import uharfbuzz as hb
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

BOTH = "بٻپڀتٺٽٿثجڄڃچڇحخسشصضطظعغفڦڤقڪکكگڳڱلمنڻںهھہيئىیے"
RIGHT = "اآأإٱدڊڌڏڍڈذرڙڑزژوؤة"
ALONE = "ء۽۾،؛؟۔٪٫٬٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹"
LAM = ["لا", "لآ", "لأ", "لإ"]
Z = "\u200d"
def make(src, out, name, bold):
    f = TTFont(src); gs = f.getGlyphSet(); order = f.getGlyphOrder(); cmap = f.getBestCmap()
    font = hb.Font(hb.Face(hb.Blob.from_file_path(src)))
    glyphs, adv, codes, table = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph()}, {".notdef": 500, "space": f["hmtx"][cmap[32]][0]}, {32: "space"}, {}
    def shape(text):
        b = hb.Buffer(); b.add_str(text); b.direction = "rtl"; b.script = "Arab"; b.language = "sd"; hb.shape(font, b)
        pen, x = TTGlyphPen(None), 0
        for i, p in zip(b.glyph_infos, b.glyph_positions):
            g = order[i.codepoint]; rec = DecomposingRecordingPen(gs); gs[g].draw(rec)
            rec.replay(TransformPen(pen, (1, 0, 0, 1, x + p.x_offset, p.y_offset))); x += p.x_advance
        return pen.glyph(), x
    code = 0xE000
    for t in list(BOTH) + list(RIGHT) + list(ALONE) + LAM:
        if any(ord(c) not in cmap for c in t): print("no letter", t); continue
        kinds = [t, Z + t, t + Z, Z + t + Z] if t in BOTH else [t, Z + t] if t in RIGHT or t in LAM else [t]
        table[t] = [code, len(kinds)]
        for k in kinds:
            n = "u%04X" % code; glyphs[n], adv[n] = shape(k); codes[code] = n; code += 1
    fb = FontBuilder(f["head"].unitsPerEm, isTTF=True); fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(codes); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (adv[n], fb.font["glyf"][n].xMin if hasattr(fb.font["glyf"][n], "xMin") else 0) for n in glyphs})
    fb.setupHorizontalHeader(ascent=f["hhea"].ascent, descent=f["hhea"].descent)
    fb.setupNameTable({"familyName": name, "styleName": "Bold" if bold else "Regular", "licenseDescription": "SIL Open Font License 1.1. Made from Harmattan by SIL Global."})
    fb.setupOS2(sTypoAscender=f["hhea"].ascent, usWinAscent=f["hhea"].ascent, usWinDescent=-f["hhea"].descent, usWeightClass=700 if bold else 400); fb.setupPost(); fb.save(out)
    return table
o = sys.argv[3]
t = make(sys.argv[1], o + "/BookDaySindhi-Regular.ttf", "BookDay Sindhi", False)
assert t == make(sys.argv[2], o + "/BookDaySindhi-Bold.ttf", "BookDay Sindhi", True)
js = '''// Joins Arabic-script letters (Sindhi, Urdu, Arabic), because the Kindle's web view cannot. Made by make-sindhi-font.py.
var Sindhi = (function () {
  var T = %s, LAM = "\\u0644";
  function is(s) { return /[\\u0600-\\u06ff]/.test(s); }
  // One word, with each letter in its joined shape, written from left to right as it is seen.
  function word(w) {
    var c = [], i, t, joinsNext = false, next, out = [], pair;
    w = w.replace(/[\\u064b-\\u065f\\u0670\\u200c-\\u200f\\u0640]/g, "").replace(/\\u06be/g, T["\\u06be"] ? "\\u06be" : "\\u0647");
    for (i = 0; i < w.length; i++) { pair = w.substr(i, 2); if (w.charAt(i) === LAM && T[pair]) { c.push(pair); i++; } else { c.push(w.charAt(i)); } }
    for (i = 0; i < c.length; i++) {
      t = T[c[i]]; if (!t) { out.push(c[i]); joinsNext = false; continue; }
      next = i + 1 < c.length && T[c[i + 1]] && T[c[i + 1]][1] > 1;
      out.push(String.fromCharCode(t[0] + (joinsNext && t[1] > 1 ? 1 : 0) + (t[1] === 4 && next ? 2 : 0)));
      joinsNext = t[1] === 4 && next;
    }
    return out.reverse().join("").replace(/[!-~]{2,}/g, function (m) { return m.split("").reverse().join(""); });
  }
  // A line for a drawing: words from right to left.
  function line(s) { if (!is(s)) { return s; } var w = s.split(" "), i; for (i = 0; i < w.length; i++) { w[i] = is(w[i]) ? word(w[i]) : w[i]; } return w.reverse().join(" "); }
  // The same for a page. Each word is a small box, so long text still wraps correctly.
  function html(s, esc) {
    var w, i, out = []; if (!is(s)) { return esc(s); }
    w = s.split(" "); for (i = 0; i < w.length; i++) { out.push('<span class="w">' + esc(is(w[i]) ? word(w[i]) : w[i]) + "</span>"); }
    return '<span class="rtl">' + out.join(" ") + "</span>";
  }
  return { is: is, line: line, html: html };
}());
''' % json.dumps(t, separators=(",", ":"))
open(o + "/sindhi.js", "w").write(js)
