// The lock screens. Each one draws on a canvas of 1072 by 1448. ES5 only.
var Screens = (function () {
  var W = 1072, H = 1448;
  function text(g, s, x, y, size, o) {
    var room, least, seen; s = String(s);
    o = o || {};
    g.font = (o.bold ? "bold " : "") + size + "px BD, SD, serif";
    g.fillStyle = o.color || "#000"; g.textAlign = o.align || "left"; g.textBaseline = "alphabetic";
    // Never past the edge: the Kindle may use a wider letter than expected.
    room = (o.align === "right" ? x : o.align === "center" ? 2 * Math.min(x, W - x) : W - x) - (o.align === "center" ? 80 : 40);
    if (o.width) { room = Math.min(room, o.width); }
    least = size * 0.62; seen = Sindhi.line(s);
    while (size > least && g.measureText(seen).width > room) { size = Math.floor(Math.max(least, Math.min(size - 1, size * room / g.measureText(seen).width))); g.font = (o.bold ? "bold " : "") + size + "px BD, SD, serif"; }
    if (g.measureText(seen).width > room) { while (s.length > 2 && g.measureText(Sindhi.line(s + "\u2026")).width > room) { s = s.substr(0, s.length - 1); } seen = Sindhi.line(s.replace(/ $/, "") + "\u2026"); }
    g.fillText(seen, x, y);
  }
  // Splits words over lines and returns the lines.
  function wrap(g, s, size, width, bold) {
    var words = s.split(/\s+/), out = [], line = "", i, t;
    g.font = (bold ? "bold " : "") + size + "px BD, SD, serif";
    for (i = 0; i < words.length; i++) {
      t = line ? line + " " + words[i] : words[i];
      if (g.measureText(Sindhi.line(t)).width > width && line) { out.push(line); line = words[i]; } else { line = t; }
    }
    if (line) { out.push(line); }
    return out;
  }
  function rule(g, y) { g.fillStyle = "#000"; g.fillRect(64, y, W - 128, 3); }
  function round(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); g.fill();
  }
  function isRtl(s) { return /[\u0600-\u06ff\u0750-\u077f]/.test(s); }

  function calendar(g, c) {
    var first = (new Date(Date.UTC(c.y, c.m, 1)).getUTCDay() + (c.sunday ? 0 : 6)) % 7, days = new Date(Date.UTC(c.y, c.m + 1, 0)).getUTCDate(), d, n, x, y, on, L = c.sunday ? "SMTWTFS" : "MTWTFSS";
    text(g, c.month, 60, 170, 130, { bold: true, width: 740 }); text(g, String(c.y), W - 64, 165, 60, { align: "right", color: "#3c3c3c" });
    for (d = 0; d < 7; d++) { text(g, L.charAt(d), 64 + (d + 0.5) * 135, 296, 38, { align: "center", color: "#505050" }); }
    for (d = 1; d <= days; d++) {
      n = first + d - 1; x = 64 + (n % 7 + 0.5) * 135; y = 340 + Math.floor(n / 7) * 134; on = d === c.d;
      if (on) { g.fillStyle = "#000"; round(g, x - 56, y - 18, 112, 104, 20); }
      text(g, String(d), x, y + 53, 58, { align: "center", bold: on, color: on ? "#fff" : (c.sunday ? n % 7 === 0 || n % 7 === 6 : n % 7 > 4) ? "#6e6e6e" : "#000" });
    }
    rule(g, 1180);
    text(g, c.day + " " + c.d, 64, 1256, 56, { bold: true, width: 900 });
    text(g, c.wx ? c.wx.temp + "\u00b0  " + c.wx.sky : c.city, 64, 1350, 42, { width: 460 });
    if (c.wx) { text(g, c.city, W - 64, 1350, 42, { align: "right", color: "#3c3c3c", width: 480 }); }
  }
  function today(g, c) {
    var q, i, y;
    text(g, c.day, 64, 170, 110, { bold: true, width: 940 });
    text(g, String(c.d), 52, 520, 380, { bold: true, width: 480 });
    text(g, c.month, W - 64, 420, 80, { align: "right", width: 430 }); text(g, String(c.y), W - 64, 516, 80, { align: "right", color: "#505050" });
    rule(g, 610);
    if (c.wx) {
      text(g, c.wx.temp + "\u00b0", 64, 790, 170, { bold: true, width: 340 }); text(g, c.wx.sky, W - 64, 712, 54, { align: "right", width: 560 });
      text(g, "High " + c.wx.high + "\u00b0, low " + c.wx.low + "\u00b0", W - 64, 786, 44, { align: "right", color: "#3c3c3c", width: 560 });
      text(g, "Sunrise " + c.wx.rise + "   Sunset " + c.wx.set, 64, 880, 40, { color: "#3c3c3c", width: 610 }); text(g, c.city, W - 64, 880, 40, { align: "right", color: "#3c3c3c", width: 300 });
      rule(g, 930);
    }
    y = c.wx ? 1010 : 720; q = c.quote;
    if (q) { q = wrap(g, q.text, 46, 944); for (i = 0; i < Math.min(q.length, 5); i++) { text(g, q[i] + (i === 4 && q.length > 5 ? "\u2026" : ""), 64, y + i * 64, 46); } text(g, c.quote.title, 64, y + Math.min(q.length, 5) * 64 + 14, 36, { color: "#505050", width: 944 }); }
    else { text(g, "Have a good day", 64, y + 20, 64); }
  }
  function week(g, c) {
    var i, d, y;
    text(g, "This week", 60, 170, 110, { bold: true }); text(g, c.city, 64, 240, 46, { color: "#505050" });
    if (!c.wx) { rule(g, 300); text(g, "The weather appears here after BookDay", 64, 400, 44); text(g, "has been online.", 64, 460, 44); return; }
    for (i = 0; i < c.wx.days.length && i < 7; i++) {
      d = c.wx.days[i]; y = 300 + i * 155; rule(g, y);
      text(g, i ? d.day : "Today", 64, y + 98, 54, { bold: !i, width: 330 }); text(g, d.sky, 420, y + 98, 42, { color: "#3c3c3c", width: 340 });
      text(g, d.high + "\u00b0", 900, y + 98, 58, { bold: true, align: "right" }); text(g, d.low + "\u00b0", W - 64, y + 98, 50, { align: "right", color: "#6e6e6e" });
    }
  }
  function highlight(g, c) {
    var q = c.quote, size = 74, l, i, y, rtl;
    if (!q) { text(g, "Highlight a line in any book", W / 2, 640, 54, { align: "center" }); text(g, "and it will appear here.", W / 2, 720, 54, { align: "center" }); return; }
    rtl = isRtl(q.text); l = wrap(g, q.text, size, 900);
    while (l.length * size * 1.4 > 900 && size > 34) { size -= 4; l = wrap(g, q.text, size, 900); }
    y = 640 - l.length * size * 0.7; if (y < 190) { y = 190; }
    text(g, "\u201c", 64, y - 10, 200, { bold: true, color: "#8a8a8a" });
    for (i = 0; i < l.length; i++) { text(g, l[i], rtl ? W - 86 : 86, y + 60 + i * size * 1.4, size, { align: rtl ? "right" : "left" }); }
    g.fillStyle = "#000"; g.fillRect(86, 1240, 160, 4);
    text(g, q.title, 86, 1310, 44, { bold: true, width: 900 }); if (q.author) { text(g, q.author, 86, 1368, 38, { color: "#505050", width: 900 }); }
  }
  function reading(g, c) {
    var r = c.reading, i, h, most = 1, x;
    text(g, "My reading", 60, 170, 110, { bold: true }); text(g, c.day + ", " + c.d + " " + c.month, 64, 240, 46, { color: "#505050" });
    rule(g, 300);
    text(g, String(r.week), 64, 500, 190, { bold: true, width: 440 }); text(g, "minutes in 7 days", 64, 570, 44, { color: "#3c3c3c", width: 440 });
    text(g, String(r.streak), W - 64, 500, 190, { bold: true, align: "right", width: 440 }); text(g, r.streak === 1 ? "day in a row" : "days in a row", W - 64, 570, 44, { align: "right", color: "#3c3c3c" });
    for (i = 0; i < 7; i++) { most = Math.max(most, r.days[i].min); }
    for (i = 0; i < 7; i++) {
      h = Math.max(4, r.days[i].min / most * 340); x = 64 + i * 135;
      g.fillStyle = i === 6 ? "#000" : "#7d7d7d"; g.fillRect(x + 25, 1020 - h, 85, h);
      if (r.days[i].min) { text(g, String(r.days[i].min), x + 67, 1006 - h, 32, { align: "center" }); }
      text(g, r.days[i].day.charAt(0), x + 67, 1074, 40, { align: "center", bold: i === 6 });
    }
    rule(g, 1130);
    if (c.book) { text(g, "Reading now", 64, 1200, 40, { color: "#505050" }); text(g, c.book, 64, 1280, 60, { bold: true, width: 944 }); }
  }
  function mountains(g, c) {
    var k, x, tone = ["#d9d9d9", "#b4b4b4", "#858585", "#4a4a4a"], base = [760, 900, 1040, 1200], h = [190, 170, 140, 90];
    g.fillStyle = "#e9e9e9"; g.beginPath(); g.arc(760, 520, 130, 0, Math.PI * 2, false); g.fill();
    for (k = 0; k < 4; k++) {
      g.fillStyle = tone[k]; g.beginPath(); g.moveTo(0, H);
      for (x = 0; x <= W; x += 8) { g.lineTo(x, base[k] - h[k] * (0.55 * Math.sin(x / (190 - k * 22) + k * 2.1) + 0.3 * Math.sin(x / (71 - k * 6) + k) + 0.15 * Math.sin(x / 27 + k * 3))); }
      g.lineTo(W, H); g.closePath(); g.fill();
    }
    text(g, c.day, W / 2, 200, 120, { bold: true, align: "center", width: 940 }); text(g, c.d + " " + c.month, W / 2, 290, 64, { align: "center", color: "#3c3c3c" });
  }
  function moon(g, c) {
    var age = ((Date.UTC(c.y, c.m, c.d, 12) - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % 29.530588, p = age / 29.530588, r = 300, cy = 560, y, w, k, lit = Math.round((1 - Math.cos(p * 2 * Math.PI)) * 50), name;
    g.fillStyle = "#3a3a3a"; g.beginPath(); g.arc(W / 2, cy, r, 0, Math.PI * 2, false); g.fill();
    g.fillStyle = "#f4f4f4"; k = Math.cos(p * 2 * Math.PI);
    for (y = -r; y < r; y++) { w = Math.sqrt(r * r - y * y); if (p < 0.5) { g.fillRect(W / 2 + w * k, cy + y, w - w * k, 1.5); } else { g.fillRect(W / 2 - w, cy + y, w - w * k, 1.5); } }
    g.strokeStyle = "#000"; g.lineWidth = 5; g.beginPath(); g.arc(W / 2, cy, r, 0, Math.PI * 2, false); g.stroke();
    name = lit < 3 ? "New moon" : lit > 97 ? "Full moon" : Math.abs(p - 0.25) < 0.03 ? "First quarter" : Math.abs(p - 0.75) < 0.03 ? "Last quarter" : (p < 0.5 ? "Waxing " : "Waning ") + (lit < 50 ? "crescent" : "gibbous");
    text(g, name, W / 2, 1050, 84, { bold: true, align: "center" }); text(g, lit + "% lit", W / 2, 1130, 48, { align: "center", color: "#3c3c3c" });
    text(g, c.day + ", " + c.d + " " + c.month, W / 2, 1330, 48, { align: "center" });
  }
  function todo(g, c) {
    var i, y;
    text(g, "To do", 60, 170, 110, { bold: true }); text(g, c.day + ", " + c.d + " " + c.month + (c.wx ? ", " + c.wx.temp + "\u00b0" : ""), 64, 240, 46, { color: "#505050" });
    if (!c.todo.length) { rule(g, 300); text(g, "All done", 64, 400, 64); }
    for (i = 0; i < Math.min(9, c.todo.length); i++) { y = 300 + i * 122; rule(g, y); g.strokeStyle = "#000"; g.lineWidth = 4; g.strokeRect(68, y + 38, 46, 46); text(g, c.todo[i].t, 150, y + 80, 48, { width: 850 }); }
    if (c.todo.length > 9) { text(g, "and " + (c.todo.length - 9) + " more", 64, 1430, 36, { color: "#505050" }); }
  }
  function disc(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2, false); g.fill(); }
  function city(g, c) {
    var i, j, k, x, h, w, seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    disc(g, 800, 430, 90, "#e2e2e2");
    for (k = 0; k < 2; k++) {
      x = -20;
      while (x < W) {
        w = 70 + rnd() * 90; h = (k ? 260 : 430) + rnd() * 260; g.fillStyle = k ? "#2e2e2e" : "#b9b9b9"; g.fillRect(x, 1300 - h, w, h + 148);
        if (k) { g.fillStyle = "#f2f2f2"; for (i = 0; i < w - 28; i += 24) { for (j = 24; j < h - 30; j += 40) { if (rnd() > 0.45) { g.fillRect(x + 14 + i, 1300 - h + j, 11, 18); } } } }
        x += w + (k ? 6 : 0);
      }
    }
    text(g, c.day, 64, 180, 120, { bold: true, width: 940 }); text(g, c.d + " " + c.month + (c.wx ? ", " + c.wx.temp + "\u00b0 " + c.wx.sky : ""), 64, 262, 52, { color: "#3c3c3c", width: 940 });
  }
  function river(g, c) {
    var i, x, y;
    disc(g, 540, 690, 170, "#cfcfcf"); g.fillStyle = "#fff"; g.fillRect(0, 700, W, 200);
    g.fillStyle = "#9a9a9a"; g.beginPath(); g.moveTo(0, 700); for (x = 0; x <= W; x += 10) { g.lineTo(x, 690 - 34 * Math.abs(Math.sin(x / 130)) - 22 * Math.sin(x / 47)); } g.lineTo(W, 712); g.lineTo(0, 712); g.closePath(); g.fill();
    g.fillStyle = "#777"; for (i = 0; i < 46; i++) { y = 740 + i * 14; x = (i * 397) % 900; g.fillRect(x, y, 60 + (i * 53) % 190, 2 + i / 16); }
    g.fillStyle = "#111"; g.beginPath(); g.moveTo(610, 960); g.quadraticCurveTo(720, 1010, 850, 955); g.quadraticCurveTo(810, 1030, 730, 1032); g.quadraticCurveTo(650, 1030, 610, 960); g.fill(); g.fillRect(728, 780, 6, 200); g.beginPath(); g.moveTo(738, 790); g.lineTo(738, 940); g.lineTo(830, 940); g.closePath(); g.fill();
    text(g, c.day, W / 2, 190, 116, { bold: true, align: "center", width: 940 }); text(g, c.d + " " + c.month, W / 2, 276, 60, { align: "center", color: "#3c3c3c" });
  }
  function year(g, c) {
    var start = Date.UTC(c.y, 0, 1), all = Math.round((Date.UTC(c.y + 1, 0, 1) - start) / 86400000), n = Math.round((Date.UTC(c.y, c.m, c.d) - start) / 86400000), i;
    text(g, String(c.y), 60, 180, 130, { bold: true, width: 480 }); text(g, (all - n - 1) + " days left", W - 64, 172, 50, { align: "right", color: "#3c3c3c", width: 420 });
    for (i = 0; i < all; i++) { disc(g, 86 + i % 19 * 50, 290 + Math.floor(i / 19) * 50, i === n ? 21 : 13, i < n ? "#8c8c8c" : i === n ? "#000" : "#dcdcdc"); }
    text(g, c.day + ", " + c.d + " " + c.month, 64, 1370, 52, { bold: true, width: 760 }); text(g, Math.round((n + 1) / all * 100) + "%", W - 64, 1370, 52, { align: "right" });
  }
  function bigdate(g, c) { text(g, c.day, W / 2, 330, 120, { bold: true, align: "center", width: 940 }); text(g, String(c.d), W / 2, 960, 640, { bold: true, align: "center" }); text(g, c.month + " " + c.y, W / 2, 1150, 84, { align: "center" }); if (c.wx) { text(g, c.wx.temp + "\u00b0 " + c.wx.sky, W / 2, 1290, 50, { align: "center", color: "#505050" }); } }
  function shelf(g, c) {
    var i, b, y;
    text(g, "My shelf", 60, 170, 110, { bold: true });
    for (i = 0; i < Math.min(7, c.books.length); i++) {
      b = c.books[i]; y = 250 + i * 160; g.fillStyle = ["#111", "#555", "#8a8a8a", "#333", "#6e6e6e", "#222", "#777"][i]; g.fillRect(64, y, 860 - (i * 137) % 260, 140); g.fillStyle = "#fff"; g.fillRect(92, y + 14, 5, 112);
      text(g, b.title, 124, y + 88, 48, { bold: true, color: "#fff", width: 760 - (i * 137) % 260 });
    }
  }
  function sky(g, c) {
    var i, x, y;
    text(g, "Sun and moon", 60, 170, 100, { bold: true }); text(g, c.city, 64, 240, 46, { color: "#505050" });
    g.strokeStyle = "#000"; g.lineWidth = 4; g.beginPath(); for (i = 0; i <= 60; i++) { x = 120 + i / 60 * 832; y = 760 - Math.sin(i / 60 * Math.PI) * 340; if (i) { g.lineTo(x, y); } else { g.moveTo(x, y); } } g.stroke(); g.fillStyle = "#000"; g.fillRect(64, 760, W - 128, 4); disc(g, 536, 420, 56, "#c4c4c4");
    if (c.wx) { text(g, "Sunrise", 120, 830, 40, { color: "#505050" }); text(g, c.wx.rise, 120, 890, 54, { bold: true }); text(g, "Sunset", 952, 830, 40, { align: "right", color: "#505050" }); text(g, c.wx.set, 952, 890, 54, { bold: true, align: "right" }); }
    g.save(); g.translate(W / 2 - 188, 1000); g.scale(0.35, 0.35); g.beginPath(); g.rect(200, 230, 680, 720); g.clip(); moon(g, c); g.restore();
    text(g, c.day + ", " + c.d + " " + c.month, W / 2, 1390, 48, { align: "center" });
  }

  // ---- Clocks, for the dashboard. A sleeping screen stands still, so these are not lock screens. ----
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function hm(c, h, m) { return c.h24 ? two(h) + ":" + two(m) : (h % 12 || 12) + ":" + two(m); }
  function line2(c) { return c.day + ", " + c.d + " " + c.month; }
  function bigclock(g, c) { text(g, hm(c, c.hh, c.mm), W / 2, 760, 400, { bold: true, align: "center", width: 1000 }); if (!c.h24) { text(g, c.hh < 12 ? "am" : "pm", W / 2, 870, 70, { align: "center", color: "#505050" }); } text(g, line2(c), W / 2, 1010, 64, { align: "center", width: 940 }); if (c.wx) { text(g, c.wx.temp + "\u00b0 " + c.wx.sky, W / 2, 1100, 52, { align: "center", color: "#505050" }); } }
  function hand(g, x, y, a, len, w) { g.strokeStyle = "#000"; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(x - Math.sin(a) * len * 0.14, y + Math.cos(a) * len * 0.14); g.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len); g.stroke(); }
  function analog(g, c) {
    var i, a, x = W / 2, y = 640, R = 460;
    g.strokeStyle = "#000"; g.lineWidth = 8; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2, false); g.stroke();
    for (i = 0; i < 60; i++) { a = i * Math.PI / 30; g.lineWidth = i % 5 ? 3 : 9; g.beginPath(); g.moveTo(x + Math.sin(a) * (R - 24), y - Math.cos(a) * (R - 24)); g.lineTo(x + Math.sin(a) * (R - (i % 5 ? 40 : 60)), y - Math.cos(a) * (R - (i % 5 ? 40 : 60))); g.stroke(); }
    for (i = 1; i < 13; i++) { a = i * Math.PI / 6; text(g, String(i), x + Math.sin(a) * (R - 115), y - Math.cos(a) * (R - 115) + 24, 68, { bold: true, align: "center" }); }
    hand(g, x, y, (c.hh % 12 + c.mm / 60) * Math.PI / 6, 240, 20); hand(g, x, y, c.mm * Math.PI / 30, 370, 11); disc(g, x, y, 20, "#000");
    text(g, line2(c), W / 2, 1250, 64, { bold: true, align: "center", width: 940 }); if (c.wx) { text(g, c.wx.temp + "\u00b0 " + c.wx.sky, W / 2, 1340, 50, { align: "center", color: "#505050" }); }
  }
  var N = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
  function words(g, c) {
    var m = Math.round(c.mm / 5) % 12, h = c.hh + (c.mm > 57 || Math.round(c.mm / 5) > 6 ? 1 : 0), l, i, P5 = ["", "five", "ten", "quarter", "twenty", "twenty-five", "half"];
    l = m === 0 ? ["It is", N[h % 12], "o\u2019clock"] : ["It is", P5[m > 6 ? 12 - m : m], m > 6 ? "to" : "past", N[h % 12]];
    for (i = 0; i < l.length; i++) { text(g, l[i], 80, 380 + i * 190, 170, { bold: i > 0 && l[i] !== "to" && l[i] !== "past", color: i ? "#000" : "#777", width: 920 }); }
    text(g, line2(c), 80, 1330, 56, { color: "#3c3c3c", width: 920 });
  }
  // Summer time: the last or nth Sunday rules of each place. Returns hours from UTC.
  function sunday(y, m, n) { var d = new Date(Date.UTC(y, m, 1)), first = 1 + (7 - d.getUTCDay()) % 7; if (n > 0) { return Date.UTC(y, m, first + (n - 1) * 7); } d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay()); }
  var PLACES = [["London", 0, "eu"], ["Paris", 1, "eu"], ["New York", -5, "us"], ["Los Angeles", -8, "us"], ["Dubai", 4], ["Karachi", 5], ["Delhi", 5.5], ["Beijing", 8], ["Tokyo", 9], ["Sydney", 10, "au"]];
  function hours(p, t) { var y = new Date(t).getUTCFullYear(), z = p[1], a, b; if (p[2] === "eu") { a = sunday(y, 2, -1) + 3600000; b = sunday(y, 9, -1) + 3600000; return t >= a && t < b ? z + 1 : z; } if (p[2] === "us") { a = sunday(y, 2, 2) + (2 - z) * 3600000; b = sunday(y, 10, 1) + (1 - z) * 3600000; return t >= a && t < b ? z + 1 : z; } if (p[2] === "au") { a = sunday(y, 9, 1) - 8 * 3600000; b = sunday(y, 3, 1) - 8 * 3600000; return t >= a || t < b ? z + 1 : z; } return z; }
  function places(t, h24) { var out = [], i, d; for (i = 0; i < PLACES.length; i++) { d = new Date(t + hours(PLACES[i], t) * 3600000); out.push({ name: PLACES[i][0], time: hm({ h24: h24 }, d.getUTCHours(), d.getUTCMinutes()) + (h24 ? "" : d.getUTCHours() < 12 ? " am" : " pm"), day: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()], night: d.getUTCHours() < 6 || d.getUTCHours() > 18 }); } return out; }
  function world(g, c) {
    var l = places(c.utc, c.h24), i, y;
    text(g, hm(c, c.hh, c.mm), 60, 230, 200, { bold: true, width: 540 }); text(g, c.city || "Here", W - 64, 150, 52, { align: "right", width: 400 }); text(g, c.day, W - 64, 220, 44, { align: "right", color: "#505050" });
    for (i = 0; i < 9; i++) { y = 300 + i * 125; rule(g, y); text(g, l[i].name, 64, y + 82, 54, { bold: true, width: 470 }); text(g, l[i].time, W - 64, y + 82, 58, { align: "right", width: 320 }); text(g, l[i].day.substr(0, 3), 560, y + 80, 40, { color: "#6e6e6e" }); }
  }
  function board(g, c) {
    var i, y = 900, d;
    text(g, hm(c, c.hh, c.mm), 56, 290, 250, { bold: true, width: 590 }); text(g, c.day, W - 64, 170, 60, { bold: true, align: "right", width: 330 }); text(g, c.d + " " + c.month, W - 64, 250, 50, { align: "right", width: 330 }); rule(g, 350);
    if (c.wx) {
      text(g, c.wx.temp + "\u00b0", 64, 540, 180, { bold: true, width: 340 }); text(g, c.wx.sky, W - 64, 460, 56, { align: "right", width: 560 }); text(g, c.city, W - 64, 535, 44, { align: "right", color: "#505050" });
      for (i = 1; i < Math.min(5, c.wx.days.length); i++) { d = c.wx.days[i]; text(g, d.day.substr(0, 3), 64 + (i - 0.5) * 236, 650, 44, { align: "center", bold: true }); text(g, d.high + "\u00b0 / " + d.low + "\u00b0", 64 + (i - 0.5) * 236, 716, 44, { align: "center", width: 216 }); text(g, d.sky, 64 + (i - 0.5) * 236, 770, 32, { align: "center", color: "#505050", width: 220 }); }
    } else { text(g, "Weather appears when Wi-Fi is on", 64, 480, 46, { color: "#505050" }); }
    rule(g, 830); text(g, "To do", 64, y, 44, { color: "#505050" });
    if (!c.todo.length) { text(g, "Nothing today", 64, y + 80, 56); } for (i = 0; i < Math.min(3, c.todo.length); i++) { text(g, "\u2022 " + c.todo[i].t, 64, y + 80 + i * 72, 50, { width: 944 }); }
    rule(g, 1170); text(g, "Reading today", 64, 1240, 44, { color: "#505050", width: 460 }); text(g, c.reading.today + " of " + c.goal + " min", W - 64, 1240, 50, { align: "right", bold: true, width: 440 }); g.strokeStyle = "#000"; g.lineWidth = 4; g.strokeRect(64, 1280, 944, 36); g.fillStyle = "#000"; g.fillRect(64, 1280, 944 * Math.min(1, c.reading.today / c.goal), 36);
    if (c.book) { text(g, c.book, 64, 1390, 46, { width: 944 }); }
  }
  var clocks = [{ id: "board", name: "Family board", draw: board }, { id: "bigclock", name: "Big clock", draw: bigclock }, { id: "analog", name: "Analog clock", draw: analog }, { id: "words", name: "Time in words", draw: words }, { id: "world", name: "World clock", draw: world }];
  var list = [
    { id: "calendar", name: "Calendar", draw: calendar }, { id: "today", name: "Today", draw: today }, { id: "week", name: "Weather week", draw: week }, { id: "highlight", name: "Highlight", draw: highlight },
    { id: "reading", name: "My reading", draw: reading }, { id: "mountains", name: "Mountains", draw: mountains }, { id: "moon", name: "Moon", draw: moon }, { id: "todo", name: "To do", draw: todo },
    { id: "bigdate", name: "Big date", draw: bigdate }, { id: "city", name: "City", draw: city }, { id: "river", name: "River", draw: river }, { id: "year", name: "Year in dots", draw: year }, { id: "sky", name: "Sun and moon", draw: sky }, { id: "shelf", name: "My shelf", draw: shelf }
  ];
  function get(id, c) { var i; if (id === "mix") { return list[Math.floor(Date.UTC(c.y, c.m, c.d) / 86400000) % list.length]; } for (i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } } for (i = 0; i < clocks.length; i++) { if (clocks[i].id === id) { return clocks[i]; } } return list[0]; }
  function draw(canvas, id, c, width) {
    var g = canvas.getContext("2d"), s = width / W;
    canvas.width = width; canvas.height = Math.round(H * s);
    g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height); g.scale(s, s); get(id, c).draw(g, c);
  }
  // The wide picture at the top of Home. Always light, so the clock is easy to read.
  // The picture at the top of Home. Each kind of weather has its own, by day and by night.
  // All tones come from this one table, so every picture stays equally easy to see.
  var TONES = {
    day: { sky: "#dedede", far: "#a8a8a8", mid: "#7c7c7c", near: "#4e4e4e", cloud: "#ffffff", edge: "#6a6a6a", mark: "#333333" },
    grey: { sky: "#d2d2d2", far: "#9c9c9c", mid: "#727272", near: "#484848", cloud: "#f4f4f4", edge: "#555555", mark: "#2c2c2c" },
    night: { sky: "#cccccc", far: "#8e8e8e", mid: "#646464", near: "#3a3a3a", cloud: "#f0f0f0", edge: "#4c4c4c", mark: "#2c2c2c" }
  };
  function kind(sky) {
    return /thunder|storm/i.test(sky) ? "thunder" : /snow|sleet|ice/i.test(sky) ? "snow" : /drizzle/i.test(sky) ? "drizzle" : /rain|shower/i.test(sky) ? "rain" : /fog|mist|haze|dust/i.test(sky) ? "fog" : /part|mostly|mainly|few/i.test(sky) ? "part" : /cloud|overcast/i.test(sky) ? "cloudy" : "clear";
  }
  function banner(canvas, c, part) {
    var g = canvas.getContext("2d"), h = Math.round(W * part), t = c.hh + c.mm / 60, day = t >= 6 && t < 18, f = day ? (t - 6) / 12 : ((t + 6) % 24) / 12, i, k, x, y, a, w = kind(c.wx ? c.wx.sky : ""), o = !day ? TONES.night : w === "clear" || w === "part" ? TONES.day : TONES.grey, list;
    canvas.width = W; canvas.height = h; g.lineCap = "round"; g.lineJoin = "round";
    g.fillStyle = o.sky; g.fillRect(0, 0, W, h);
    function line(x1, y1, x2, y2, wide) { g.lineWidth = wide; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    // A cloud with a dark edge: the same shape twice, the lower one a little larger.
    function cloud(x, y, z) {
      function shape(e, col) { disc(g, x, y, 34 * z + e, col); disc(g, x + 44 * z, y - 20 * z, 46 * z + e, col); disc(g, x + 96 * z, y - 2 * z, 36 * z + e, col); g.fillStyle = col; g.fillRect(x, y - e, 96 * z, 34 * z + e * 2); }
      shape(5, o.edge); shape(0, o.cloud);
    }
    x = 660 + f * 300; y = h * 0.6 - Math.sin(f * Math.PI) * h * 0.24;
    if (w === "clear" || w === "part" || w === "fog") {
      if (day) {
        if (w !== "fog") { g.strokeStyle = o.edge; for (i = 0; i < 12; i++) { a = i * Math.PI / 6; line(x + 66 * Math.cos(a), y + 66 * Math.sin(a), x + 84 * Math.cos(a), y + 84 * Math.sin(a), 6); } }
        disc(g, x, y, 51, o.edge); disc(g, x, y, 45, "#fff");
      } else {
        for (i = 0; i < 22; i++) { disc(g, 560 + (i * 197) % 490, 74 + (i * 83) % (h * 0.42), i % 4 ? 3 : 5, "#fff"); }
        disc(g, x, y, 51, o.edge); disc(g, x, y, 45, "#fff"); disc(g, x - 14, y - 10, 8, "#dcdcdc"); disc(g, x + 14, y + 12, 11, "#dcdcdc");
      }
    }
    list = w === "part" ? [[x - 20, y + 34, 0.9]] : w === "clear" || w === "fog" ? [] : [[640, h * 0.4, 0.95], [860, h * 0.36, 1.15]];
    for (k = 0; k < list.length; k++) {
      x = list[k][0]; y = list[k][1]; a = list[k][2]; g.strokeStyle = o.mark; g.fillStyle = o.mark;
      for (i = 0; i < 4; i++) {
        var px = x + (4 + i * 29) * a, py = y + (56 + (i % 2) * 14) * a;
        if (w === "rain") { line(px, py, px - 13, py + 34, 6); }
        if (w === "drizzle") { line(px, py, px - 5, py + 12, 5); }
        if (w === "snow") { line(px - 9, py + 8, px + 9, py + 8, 4); line(px - 5, py, px + 5, py + 16, 4); line(px + 5, py, px - 5, py + 16, 4); }
      }
      if (w === "thunder") { g.fillStyle = o.mark; g.beginPath(); g.moveTo(x + 58 * a, y + 24 * a); g.lineTo(x + 26 * a, y + 72 * a); g.lineTo(x + 48 * a, y + 72 * a); g.lineTo(x + 36 * a, y + 110 * a); g.lineTo(x + 78 * a, y + 58 * a); g.lineTo(x + 55 * a, y + 58 * a); g.closePath(); g.fill(); line(x + 2, y + 56 * a, x - 11, y + 90 * a, 6); line(x + 100 * a, y + 56 * a, x + 88 * a, y + 90 * a, 6); }
      cloud(x, y, a);
    }
    for (k = 0; k < 3; k++) {
      g.fillStyle = [o.far, o.mid, o.near][k]; g.beginPath(); g.moveTo(0, h);
      for (x = 0; x <= W; x += 8) { g.lineTo(x, h * (0.84 + k * 0.055) - h * (0.13 - k * 0.03) * (0.5 * Math.sin(x / (170 - k * 30) + k * 2.2 + 3.6) + 0.3 * Math.sin(x / 67 + k) + 0.6 * x / W - 0.3)); }
      g.lineTo(W, h); g.closePath(); g.fill();
    }
    if (w === "fog") { for (i = 0; i < 5; i++) { g.strokeStyle = i % 2 ? "#ffffff" : o.edge; y = h * (0.42 + i * 0.09); line(620 + (i % 3) * 50, y, 940 + (i * 37) % 90, y, 8); } }
    if (day && (w === "clear" || w === "part")) { g.strokeStyle = o.mark; for (i = 0; i < 3; i++) { x = 520 + i * 48; y = h * 0.34 + (i % 2) * 22; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 15, y - 7); g.quadraticCurveTo(x - 6, y - 12, x, y); g.quadraticCurveTo(x + 6, y - 12, x + 15, y - 7); g.stroke(); } }
  }
  return { banner: banner, list: list, clocks: clocks, boards: clocks.concat(list), places: places, draw: draw };
}());
