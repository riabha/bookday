// The lock screens. Each one draws on a canvas of 1072 by 1448. ES5 only.
var Screens = (function () {
  var W = 1072, H = 1448;
  function text(g, s, x, y, size, o) {
    o = o || {};
    g.font = (o.bold ? "bold " : "") + size + "px BD, serif";
    g.fillStyle = o.color || "#000"; g.textAlign = o.align || "left"; g.textBaseline = "alphabetic";
    if (o.width) { while (size > 20 && g.measureText(s).width > o.width) { size -= 2; g.font = (o.bold ? "bold " : "") + size + "px BD, serif"; } }
    g.fillText(s, x, y);
  }
  // Splits words over lines and returns the lines.
  function wrap(g, s, size, width, bold) {
    var words = s.split(/\s+/), out = [], line = "", i, t;
    g.font = (bold ? "bold " : "") + size + "px BD, serif";
    for (i = 0; i < words.length; i++) {
      t = line ? line + " " + words[i] : words[i];
      if (g.measureText(t).width > width && line) { out.push(line); line = words[i]; } else { line = t; }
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
    text(g, c.month, 60, 170, 130, { bold: true }); text(g, String(c.y), W - 64, 165, 60, { align: "right", color: "#3c3c3c" });
    for (d = 0; d < 7; d++) { text(g, L.charAt(d), 64 + (d + 0.5) * 135, 296, 38, { align: "center", color: "#505050" }); }
    for (d = 1; d <= days; d++) {
      n = first + d - 1; x = 64 + (n % 7 + 0.5) * 135; y = 340 + Math.floor(n / 7) * 134; on = d === c.d;
      if (on) { g.fillStyle = "#000"; round(g, x - 56, y - 18, 112, 104, 20); }
      text(g, String(d), x, y + 53, 58, { align: "center", bold: on, color: on ? "#fff" : (c.sunday ? n % 7 === 0 || n % 7 === 6 : n % 7 > 4) ? "#6e6e6e" : "#000" });
    }
    rule(g, 1180);
    text(g, c.day + " " + c.d, 64, 1256, 56, { bold: true });
    text(g, c.wx ? c.wx.temp + "\u00b0  " + c.wx.sky : c.city, 64, 1350, 42);
    if (c.wx) { text(g, c.city, W - 64, 1350, 42, { align: "right", color: "#3c3c3c", width: 480 }); }
  }
  function today(g, c) {
    var q, i, y;
    text(g, c.day, 64, 170, 110, { bold: true, width: 940 });
    text(g, String(c.d), 52, 520, 380, { bold: true });
    text(g, c.month, W - 64, 420, 80, { align: "right", width: 520 }); text(g, String(c.y), W - 64, 516, 80, { align: "right", color: "#505050" });
    rule(g, 610);
    if (c.wx) {
      text(g, c.wx.temp + "\u00b0", 64, 790, 170, { bold: true }); text(g, c.wx.sky, W - 64, 712, 54, { align: "right", width: 560 });
      text(g, "High " + c.wx.high + "\u00b0, low " + c.wx.low + "\u00b0", W - 64, 786, 44, { align: "right", color: "#3c3c3c" });
      text(g, "Sunrise " + c.wx.rise + "   Sunset " + c.wx.set, 64, 880, 40, { color: "#3c3c3c" }); text(g, c.city, W - 64, 880, 40, { align: "right", color: "#3c3c3c", width: 360 });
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
      text(g, i ? d.day : "Today", 64, y + 98, 54, { bold: !i }); text(g, d.sky, 420, y + 98, 42, { color: "#3c3c3c", width: 340 });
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
    text(g, String(r.week), 64, 500, 190, { bold: true }); text(g, "minutes in 7 days", 64, 570, 44, { color: "#3c3c3c" });
    text(g, String(r.streak), W - 64, 500, 190, { bold: true, align: "right" }); text(g, r.streak === 1 ? "day in a row" : "days in a row", W - 64, 570, 44, { align: "right", color: "#3c3c3c" });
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
  var list = [
    { id: "calendar", name: "Calendar", draw: calendar }, { id: "today", name: "Today", draw: today }, { id: "week", name: "Weather week", draw: week }, { id: "highlight", name: "Highlight", draw: highlight },
    { id: "reading", name: "My reading", draw: reading }, { id: "mountains", name: "Mountains", draw: mountains }, { id: "moon", name: "Moon", draw: moon }, { id: "todo", name: "To do", draw: todo }
  ];
  function get(id, c) { var i; if (id === "mix") { return list[Math.floor(Date.UTC(c.y, c.m, c.d) / 86400000) % list.length]; } for (i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } } return list[0]; }
  function draw(canvas, id, c, width) {
    var g = canvas.getContext("2d"), s = width / W;
    canvas.width = width; canvas.height = Math.round(H * s);
    g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height); g.scale(s, s); get(id, c).draw(g, c);
  }
  return { list: list, draw: draw };
}());
