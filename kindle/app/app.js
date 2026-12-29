// BookDay, running directly on the Kindle. ES5 only.
(function () {
  var D = window.BOOKDAY || {}, HELPER = "http://127.0.0.1:8127/", K = window.kindle;
  var BOOKS = [], LOG = [], QUOTES = [], loaded = false, helper = null;
  var state = { battery: -1, light: -1, wifi: 0 }, view = "home", page = 0, pages = 1, filter = "All", find = "", detail = null, cities = null, cityNote = "", lastTap = 0;
  // S is kept by the helper in settings.json. The first values come from data.js.
  var S = { city: D.city || "", lat: D.lat, lon: D.lon, zone: D.zone || 0, offset: 0, h24: !!D.h24, fahrenheit: !!D.fahrenheit, goal: 20, lock: "calendar", sort: "Recent", fav: {}, done: {}, todo: [], wx: null, ink: 0, wakehome: true, list: false, full: true, back: true, sunday: false, showWeather: true, picture: true, showGoal: true, showRecent: true, showTodo: true, autoCheck: true, name: "", start: "home", clean: 5, count: true, midnight: true, dash: "board", notes: [], best: 0 };

  var down = false, pageW = 0, pageH = 0, unit = 10, tall = false;
  function px(n) { return n > 0 ? Math.max(1, Math.round(n * unit)) : 0; }
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
  function txt(s) { return Sindhi.html(String(s), esc); } // for words on a page: also joins Sindhi letters
  function ms() { return new Date().getTime(); }
  function two(n) { return (n < 10 ? "0" : "") + n; }

  // Asks for an address, or sends data to it. Calls done(text or null, request) once.
  function ask(url, wait, done, data) {
    var x = new XMLHttpRequest(), over = false;
    function end(t) { if (!over) { over = true; if (done) { done(t, x); } } }
    x.onreadystatechange = function () { if (x.readyState === 4) { end(x.status === 200 ? x.responseText : null); } };
    try { x.open(data === undefined ? "GET" : "POST", url, true); x.send(data === undefined ? null : data); } catch (e) { end(null); }
    setTimeout(function () { end(null); }, wait);
  }
  function tell(what, done, data) { ask(HELPER + what + (data === undefined ? "?" + ms() : ""), 15000, done, data); }
  // The internet goes through the helper. If this page asks while Wi-Fi is still coming back, the Kindle opens its Wi-Fi list.
  function net(url, wait, done) {
    ask(HELPER + "fetch", wait + 8000, function (t) {
      var bad = t === null || t === "offline" || t === "no";
      done(bad ? null : t, { status: t === "offline" ? "offline" : bad ? "none" : 200 });
    }, url);
  }
  function quiet() { try { K.net.setWirelessPrompt("never"); } catch (e) {} } // no Wi-Fi questions on top of BookDay
  function note(t) { tell("note/" + t.replace(/[^A-Za-z0-9_.-]/g, "_").substr(0, 150)); }
  function save() { if (loaded) { tell("save", null, JSON.stringify(S)); } }

  // ---- Time ----
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function secs() { return Math.floor(ms() / 1000) + S.offset; }
  function local(t) { return new Date((t + S.zone * 3600) * 1000); }
  function dayNumber(t) { return Math.floor((t + S.zone * 3600) / 86400); }
  function clockText(h, m) { return S.h24 ? two(h) + ":" + two(m) : (h % 12 || 12) + ":" + two(m) + (h < 12 ? " am" : " pm"); }
  function now() { var t = local(secs()); return clockText(t.getUTCHours(), t.getUTCMinutes()); }
  function ago(t) { var n = dayNumber(secs()) - dayNumber(t); return n < 1 ? "today" : n === 1 ? "yesterday" : n < 7 ? n + " days ago" : local(t).getUTCDate() + " " + MONTHS[local(t).getUTCMonth()]; }
  function minutes(s) { var m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60 ? m % 60 + " min" : ""); }

  // ---- Books ----
  var SMALL = { of: 1, the: 1, and: 1, on: 1, a: 1, to: 1, "in": 1 }, FREE = { pg2554: "Crime and Punishment", pg2701: "Moby Dick", pg58585: "The Prophet" };
  function key(file) { return file.replace(/\.\w+$/, "").replace(/_[A-Z0-9]{32}$/, ""); }
  function title(file) {
    var names = D.names || {}, t = key(file), pg = /^(pg\d+)/.exec(t);
    if (names[t]) { return names[t]; }
    if (pg && FREE[pg[1]]) { return FREE[pg[1]]; }
    t = t.replace(/-by-.*/, "").replace(/-z-lib.*/, "").replace(/\(b-ok\.cc\)/g, "").replace(/^\[\]_*/, "").replace(/_compress$/, "").replace(/_optimize.*$/, "");
    if (t.indexOf(" ") >= 0) { t = t.replace(/^.*? - (.*)$/, "$1").replace(/_ .*$/, ""); } else { t = t.replace(/[-_]+/g, " "); }
    t = t.replace(/_/g, " ").replace(/\s+/g, " ").replace(/^\s|\s$/g, "");
    if (!/[A-Z]/.test(t)) { t = t.replace(/[^ ]+/g, function (w) { return SMALL[w] ? w : w.charAt(0).toUpperCase() + w.substr(1); }); }
    return t.charAt(0).toUpperCase() + t.substr(1);
  }
  function loadBooks(tries) {
    tell("books", function (t) {
      var list = null, i, own = D.covers || {}, b;
      try { list = JSON.parse(t); } catch (e) { list = null; }
      helper = list !== null;
      if (!list) { if (tries > 0) { setTimeout(function () { loadBooks(tries - 1); }, 1500); } else { show(); } return; }
      for (i = 0; i < list.length; i++) {
        b = list[i]; b.title = title(b.file); b.key = key(b.file);
        b.cover = own[b.title] ? D.root + "/bookday/covers/" + encodeURIComponent(own[b.title]) : b.cover ? D.root + "/system/thumbnails/" + b.cover : "";
      }
      BOOKS = list; if (view === "home" || view === "books" || view === "detail") { show(); }
    });
  }
  function loadReading(done) {
    tell("reading", function (t) {
      var l = (t || "").split("\n"), i, p, out = [];
      for (i = 0; i < l.length; i++) { p = l[i].split("\t"); if (p.length === 3 && +p[0] && +p[1]) { out.push({ t: +p[0] + S.offset, s: +p[1], key: key(p[2]) }); } }
      if (t !== null) { LOG = out; }
      if (done) { done(); }
    });
  }
  function readFor(k) { var i, s = 0; for (i = 0; i < LOG.length; i++) { if (LOG[i].key === k) { s += LOG[i].s; } } return s; }
  function stats() {
    var per = {}, i, n = dayNumber(secs()), r = { days: [], week: 0, streak: 0, all: 0, today: 0 }, m;
    for (i = 0; i < LOG.length; i++) { m = dayNumber(LOG[i].t); per[m] = (per[m] || 0) + LOG[i].s; r.all += LOG[i].s; }
    for (i = 6; i >= 0; i--) { m = Math.round((per[n - i] || 0) / 60); r.days.push({ min: m, day: DAYS[(n - i + 4) % 7] }); r.week += m; }
    r.today = r.days[6].min;
    i = per[n] >= 60 ? n : n - 1; while (per[i] >= 60) { r.streak++; i--; }
    return r;
  }
  function loadQuotes() {
    tell("clippings", function (t) {
      var parts = (t || "").replace(/\r/g, "").split("=========="), i, l, m, text, out = [];
      for (i = 0; i < parts.length; i++) {
        l = parts[i].replace(/^\s+|\s+$/g, "").split("\n"); if (l.length < 3) { continue; }
        text = l.slice(2).join(" ").replace(/\s+/g, " ").replace(/^ | $/g, "");
        if (!text) { continue; }
        m = /^(.*?)(?: \(([^()]*)\))?$/.exec(l[0].replace(/\ufeff/g, ""));
        out.push({ text: text, title: title(m[1] + ".x"), author: m[2] || "" });
      }
      out.reverse(); QUOTES = [];
      // Whole lines first, then single words.
      for (i = 0; i < out.length; i++) { if (out[i].text.indexOf(" ") > 0) { QUOTES.push(out[i]); } }
      for (i = 0; i < out.length; i++) { if (out[i].text.indexOf(" ") < 1) { QUOTES.push(out[i]); } }
      if (view === "today" || view === "quotes") { show(); }
    });
  }
  function quote() { var g = [], i; for (i = 0; i < QUOTES.length; i++) { if (QUOTES[i].text.length > 24 && QUOTES[i].text.length < 420) { g.push(QUOTES[i]); } } return g.length ? g[dayNumber(secs()) % g.length] : null; }

  // ---- Weather ----
  var SKY = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog", 80: "Showers", 81: "Showers", 82: "Heavy showers", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm" };
  function sky(c) { return SKY[c] || (c < 60 ? "Drizzle" : c < 70 ? "Rain" : c < 80 ? "Snow" : "Snow showers"); }
  var later = 0; // tries again a minute later when Wi-Fi was not ready
  function loadWeather(done) {
    if (S.lat === undefined) { return; }
    net("https://api.open-meteo.com/v1/forecast?latitude=" + S.lat + "&longitude=" + S.lon + "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&forecast_days=7&timezone=auto" + (S.fahrenheit ? "&temperature_unit=fahrenheit" : ""), 25000, function (t, x) {
      var w = null, d, i, old = S.zone, at;
      try { w = JSON.parse(t); } catch (e) { w = null; }
      if (!w || !w.current || !w.daily) { if (x.status === "offline") { if (!done && !later) { later = setTimeout(function () { later = 0; if (!S.wx || secs() - S.wx.at > 3600) { loadWeather(); } }, 60000); } } else { note("weather_failed_" + x.status); }
        if (done) { done(false); } return; }
      S.zone = w.utc_offset_seconds / 3600;
      function hour(s) { s = s.substr(11).split(":"); return clockText(+s[0], +s[1]); }
      d = w.daily; at = { at: secs(), temp: Math.round(w.current.temperature_2m), sky: sky(w.current.weather_code), days: [] };
      for (i = 0; i < d.time.length; i++) { at.days.push({ n: Math.floor(Date.UTC(+d.time[i].substr(0, 4), +d.time[i].substr(5, 2) - 1, +d.time[i].substr(8, 2)) / 86400000), sky: sky(d.weather_code[i]), high: Math.round(d.temperature_2m_max[i]), low: Math.round(d.temperature_2m_min[i]), rise: hour(d.sunrise[i]), set: hour(d.sunset[i]) }); }
      S.wx = at; save();
      if (S.zone !== old) { tell("zone", null, String(Math.round(S.zone * 3600 + S.offset))); }
      if (done) { done(true); } else if (view === "home" || view === "today" || view === "weather") { show(); }
    });
  }
  // Today's weather, if it is not too old.
  function weather() {
    var w = S.wx, n = dayNumber(secs()), i, days = [], d;
    if (!w || Math.abs(secs() - w.at) > 12 * 3600) { return null; }
    for (i = 0; i < w.days.length; i++) { if (w.days[i].n >= n) { d = w.days[i]; days.push({ day: DAYS[(d.n + 4) % 7], sky: d.sky, high: d.high, low: d.low }); if (d.n === n) { w.now = d; } } }
    return w.now && days.length ? { temp: w.temp, sky: w.sky, high: w.now.high, low: w.now.low, rise: w.now.rise, set: w.now.set, days: days } : null;
  }

  // ---- Lock screen ----
  function lockInfo(ahead) {
    var n = secs() + (ahead || 0) * 86400, t = local(n), w = weather(), d;
    if (w && ahead) { d = w.days[ahead]; w = d ? { temp: d.high, sky: d.sky, high: d.high, low: d.low, rise: w.rise, set: w.set, days: w.days.slice(ahead) } : null; }
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), day: DAYS[t.getUTCDay()], month: MONTHS[t.getUTCMonth()], hh: t.getUTCHours(), mm: t.getUTCMinutes(), utc: n * 1000, h24: S.h24, city: S.city, wx: w, quote: quote(), reading: stats(), goal: S.goal, sunday: S.sunday, todo: open2do(), books: BOOKS, book: BOOKS.length && BOOKS[0].opened ? BOOKS[0].title : "" };
  }
  var lockKey = "";
  var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  // The picture as plain grey dots, for a web view that cannot make a PNG.
  function dots(canvas) {
    var g = canvas.getContext("2d"), out = [], row, d, i, a, b, c, h, buf = [];
    for (h = 0; h < 1448; h += 181) {
      d = g.getImageData(0, h, 1072, 181).data;
      for (i = 0; i < d.length; i += 4) { buf.push(d[i]); }
      row = ""; a = buf.length - buf.length % 3;
      for (i = 0; i < a; i += 3) { b = buf[i] << 16 | buf[i + 1] << 8 | buf[i + 2]; row += LETTERS.charAt(b >> 18) + LETTERS.charAt(b >> 12 & 63) + LETTERS.charAt(b >> 6 & 63) + LETTERS.charAt(b & 63); }
      buf = buf.slice(a); out.push(row);
    }
    if (buf.length) { c = buf[0] << 16 | (buf[1] || 0) << 8; out.push(LETTERS.charAt(c >> 18) + LETTERS.charAt(c >> 12 & 63) + (buf.length > 1 ? LETTERS.charAt(c >> 6 & 63) : "=") + "="); }
    return out.join("");
  }
  // The width written in a PNG: letters 21 to 28 after the header hold it.
  function pngWidth(url) { var t = url.substr(22, 32), i, v = 0, bits = 0, out = []; if (url.indexOf("data:image/png;base64,")) { return 0; } for (i = 0; i < t.length; i++) { v = v << 6 | LETTERS.indexOf(t.charAt(i)); bits += 6; if (bits >= 8) { bits -= 8; out.push(v >> bits & 255); v = v & (1 << bits) - 1; } } return out[18] << 8 | out[19]; }
  // Draws one day's lock screen and hands it to the helper: as a PNG, or as dots.
  function sendLock(id, ahead, done) {
    var canvas = document.createElement("canvas"), day = dayNumber(secs()) + ahead, png = "", w, name = "lock_" + id + "_" + ahead + "_";
    // In the page but out of sight, so the web view uses the right letters.
    canvas.style.position = "absolute"; canvas.style.left = "-3000px"; canvas.style.top = "0"; document.body.appendChild(canvas);
    var finish = done; done = function (ok) { if (canvas.parentNode) { canvas.parentNode.removeChild(canvas); } finish(ok); };
    try {
      Screens.draw(canvas, id, lockInfo(ahead), 1072); png = canvas.toDataURL("image/png"); w = pngWidth(png);
      // Some web views hand over a larger picture than was drawn. Draw it smaller by the same amount.
      if (w && w !== 1072) { note("web_view_gave_" + w); Screens.draw(canvas, id, lockInfo(ahead), Math.round(1072 * 1072 / w)); png = canvas.toDataURL("image/png"); }
    } catch (e) { png = ""; }
    if (png && png.indexOf("data:image/png;base64,") === 0) { tell("lock/png/" + day, function (t) { note(name + (t === "ok" ? "png" : "png_refused")); done(t === "ok"); }, png.substr(22)); return; }
    try { png = dots(canvas); } catch (e2) { note(name + "no_drawing_" + e2.message); done(false); return; }
    tell("lock/grey/" + day, function (t) { note(name + (t === "ok" ? "dots" : "dots_refused")); done(t === "ok"); }, png);
  }
  function lockState() { var c = lockInfo(); return [S.lock, S.sunday, S.h24, c.y, c.m, c.d, c.wx ? c.wx.temp + c.wx.sky : "", S.lock === "reading" || S.lock === "mix" ? c.reading.week + c.book : "", S.lock === "todo" || S.lock === "mix" ? JSON.stringify(c.todo) : "", QUOTES.length].join("|"); }
  function makeLock(done) { lockKey = lockState(); sendLock(S.lock, 0, function (ok) { if (ok) { ahead(1); } if (done) { done(ok); } }); }
  // Tomorrow and the day after, so the date stays right if BookDay is not opened. One at a time, while nobody taps.
  function ahead(n) { setTimeout(function () { if (S.lock === "off" || n > 2) { return; } if (ms() - lastTap < 15000) { ahead(n); return; } sendLock(S.lock, n, function (ok) { if (ok) { ahead(n + 1); } }); }, 15000); }
  // Draws again when the day, the weather or a list changed, once nobody has tapped for a while.
  function lockLater() { setTimeout(function () { if (S.lock === "off" || preview || lockState() === lockKey) { return; } if (ms() - lastTap < 12000) { lockLater(); return; } makeLock(); }, 20000); }

  // A full page picture over everything: the lock screen before saving, or the dashboard.
  var preview = null, picked = "";
  function overlay(kind, id) {
    var d = el("full"), c, list = kind === "dash" ? Screens.boards : Screens.list, i, name = "One each day";
    if (!d) { d = document.createElement("div"); d.id = "full"; document.body.appendChild(d); }
    for (i = 0; i < list.length; i++) { if (list[i].id === id) { name = list[i].name; } }
    d.style.height = pageH + "px"; d.innerHTML = '<canvas id="fullpic" data-do="bar"></canvas><div id="fullbar">' + btn("closefull", "\u2039 Back") + btn("turnfull:-1", "\u2039") + '<span class="t">' + name + "</span>" + '<div class="right">' + btn("turnfull:1", "\u203a") + (kind === "dash" ? btn("closefull", "Done") : btn("savelock", "Save", true)) + "</div></div>";
    c = el("fullpic"); preview = { kind: kind, id: id }; Screens.draw(c, id, lockInfo(), 1072); c.style.width = pageW + "px"; c.style.height = Math.round(pageW * 1448 / 1072) + "px";
    el("fullbar").style.top = (pageH - px(12)) + "px";
  }
  function closeOverlay() { var d = el("full"); if (d) { d.parentNode.removeChild(d); } if (preview && preview.kind === "dash") { tell("awake/0"); } preview = null; }
  function saved() { picked = ""; closeOverlay(); wait(null); say("Saved. You will see it when the Kindle sleeps.", 3000); go("lockset"); }

  // ---- Pages ----
  function btn(act, word, on) { return '<div class="btn' + (on ? " on" : "") + '" data-do="' + act + '"><span>' + esc(word) + "</span></div>"; }
  function pic(b, act) {
    var mark = S.done[b.key] ? "Read" : S.fav[b.key] ? "\u2665" : "";
    return '<div class="pic" data-do="' + act + '">' + (b.cover ? '<img src="' + esc(b.cover) + '">' : '<div class="made m' + (b.title.length + b.title.charCodeAt(0)) % 4 + '"><p>' + txt(b.title) + "</p></div>") + (mark ? "<i><span>" + mark + "</span></i>" : "") + "</div>";
  }
  function book(b, i, last) { return '<div class="book' + (last ? " last" : "") + '">' + pic(b, "open:" + b.n) + '<div class="name" data-do="detail:' + b.n + '"><p>' + txt(b.title) + "</p></div></div>"; }
  // The slider under a list: arrows, and one box for each page. Swiping works too.
  function pager() {
    var s, i, w;
    if (pages < 2) { return ""; }
    w = Math.floor((px(64) - 4) / pages);
    s = '<div class="pager' + (PARENT[view] ? " up" : "") + '"><div class="btn' + (page ? "" : " dim") + '" data-do="page:-1"><span>\u2039</span></div><div class="track" style="width:' + (w * pages + 4) + 'px">';
    for (i = 0; i < pages; i++) { s += '<div class="' + (i === page ? "on" : "") + '" style="width:' + w + 'px" data-do="goto:' + i + '"><p>' + (pages < 16 || i === page ? i + 1 : "") + "</p></div>"; }
    return s + '</div><div class="btn next' + (page < pages - 1 ? "" : " dim") + '" data-do="page:1"><span>\u203a</span></div></div>';
  }
  function clip(list, n) { pages = Math.max(1, Math.ceil(list.length / n)); page = Math.max(0, Math.min(pages - 1, page)); return list.slice(page * n, (page + 1) * n); }
  function goal(r) { return '<p class="s">' + (r.today >= S.goal ? "Goal reached: " + r.today + " minutes today" : "Today " + r.today + " of " + S.goal + " minutes") + (r.streak > 1 ? ", " + r.streak + " days in a row" : "") + '</p><div class="bar"><div style="width:' + Math.min(100, Math.round(r.today / S.goal * 100)) + '%"></div></div>'; }

  function open2do() { var l = [], i; for (i = 0; i < S.todo.length; i++) { if (!S.todo[i].d) { l.push(S.todo[i]); } } return l; }

  var P = {};
  P.home = function () {
    var t = local(secs()), w = weather(), b = BOOKS[0], s, i, r = stats();
    s = '<div class="hero">' + (S.newer && S.newer !== D.version ? '<div class="right">' + btn("update", "Update " + S.newer) + "</div>" : "") + (S.name ? '<div class="right hello"><p class="t">' + greeting() + '</p><p class="b">' + txt(S.name) + "</p></div>" : "") + '<p class="a" id="clock">' + now() + '</p><p class="t">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + '</p><p class="s">' + (!S.showWeather ? "&nbsp;" : w ? txt(S.city) + ", " + w.temp + "\u00b0, " + w.sky : S.lat === undefined ? "Choose your city in Settings" : txt(S.city)) + "</p></div>";
    if (!b) { return s + '<p class="t">' + (helper === null ? "Loading your books\u2026" : helper ? "No books found." : "The books did not load. Close BookDay and open it again.") + "</p>"; }
    i = readFor(b.key);
    s += '<div class="card"><div class="big">' + pic(b, "open:" + b.n) + '</div><div class="words"><p class="s">' + (b.opened ? "Continue reading" : "Start reading") + '</p><div class="two"><p class="b">' + txt(b.title) + '</p></div><p class="s">' + (b.opened ? "Opened " + ago(b.opened) + (i >= 60 ? ", " + minutes(i) + " so far" : "") : "Not opened yet") + '</p><div class="gap"></div>' + btn("open:" + b.n, b.opened ? "Continue" : "Open", true) + btn("detail:" + b.n, "Details") + '</div></div><div class="gap"></div>' + (S.showGoal ? goal(r) + '<div class="gap"></div>' : "");
    if (S.showTodo && (tall || !S.showGoal || !S.showRecent)) { i = open2do(); if (i.length) { s += '<div data-do="go:todo"><p class="s one">To do: ' + txt(i[0].t) + (i.length > 1 ? ", and " + (i.length - 1) + " more" : "") + '</p></div><div class="gap"></div>'; } }
    if (!S.showRecent) { return s; }
    for (i = 1; i < 5 && i < BOOKS.length; i++) { s += tall ? book(BOOKS[i], i, i === 4) : '<div class="book' + (i === 4 ? " last" : "") + '">' + pic(BOOKS[i], "open:" + BOOKS[i].n) + "</div>"; }
    return s;
  };
  P.home.after = function () { if (el("banner")) { Screens.banner(el("banner"), lockInfo(), tall ? 0.36 : 0.33); } };
  P.books = function () {
    var tabs = ["All", "New", "Favourites", "Finished"], s = '<div class="right"><span id="turn"></span></div><p class="h">Books</p>', i, l = [], b, f = find.toLowerCase();
    if (find || filter === "Search") { s += '<div><div class="find"><input id="find" type="text" placeholder="Title" value="' + esc(find) + '"></div>' + btn("search", "Find") + btn("clear", "Close") + "</div>"; } else { s += '<div class="tabs">'; for (i = 0; i < 4; i++) { s += btn("filter:" + tabs[i], tabs[i], filter === tabs[i]); } s += btn("filter:Search", "Find") + btn("sort", S.sort) + "</div>"; }
    s += '<div class="gap"></div>';
    for (i = 0; i < BOOKS.length; i++) {
      b = BOOKS[i];
      if (f ? b.title.toLowerCase().indexOf(f) < 0 : filter === "New" ? b.opened || S.done[b.key] : filter === "Favourites" ? !S.fav[b.key] : filter === "Finished" ? !S.done[b.key] : false) { continue; }
      l.push(b);
    }
    if (S.sort === "Title") { l.sort(function (x, y) { return x.title < y.title ? -1 : x.title > y.title ? 1 : 0; }); } else if (S.sort === "Newest") { l.sort(function (x, y) { return y.added - x.added; }); }
    b = l.length; l = clip(l, S.list ? (tall ? 9 : 6) : 8);
    for (i = 0; i < l.length; i++) {
      s += S.list ? '<div class="row" data-do="open:' + l[i].n + '"><p class="t one short">' + txt(l[i].title) + '</p><p class="s">' + (l[i].opened ? "Opened " + ago(l[i].opened) : "Not opened yet") + (S.done[l[i].key] ? ", finished" : "") + '</p><div class="val">' + btn("detail:" + l[i].n, "Details") + "</div></div>" : book(l[i], i, i % 4 === 3) + (i === 3 ? '<div class="clear"></div>' : "");
    }
    if (!b) { s += '<p class="t">' + (f ? "No title has \u201c" + esc(find) + "\u201d." : filter === "Favourites" ? "Tap a book\u2019s name, then Add to favourites." : filter === "Finished" ? "Tap a book\u2019s name, then Mark as finished." : "Nothing here yet.") + "</p>"; }
    return s.replace('<span id="turn"></span>', '<span class="s">' + b + (b === 1 ? " book" : " books") + "</span>&nbsp; " + btn("flip:list", S.list ? "Covers" : "List")) + pager();
  };
  P.detail = function () {
    var b = detail, i = readFor(b.key), n = 0, j;
    for (j = 0; j < QUOTES.length; j++) { if (QUOTES[j].title === b.title) { n++; } }
    return '<div class="gap"></div><div class="card"><div class="big">' + pic(b, "open:" + b.n) + '</div><div class="words"><p class="b">' + txt(b.title) + '</p><div class="gap"></div><p class="s">' + (b.opened ? "Opened " + ago(b.opened) : "Not opened from BookDay yet") + '</p><p class="s">' + (i ? "Read for " + minutes(i) : "No reading time yet") + '</p><p class="s">Added ' + ago(b.added) + "</p>" + (n ? '<p class="s">' + n + (n === 1 ? " highlight" : " highlights") + "</p>" : "") + '</div></div><div class="gap"></div><div class="gap"></div>' +
      btn("open:" + b.n, "Open", true) + btn("fav", S.fav[b.key] ? "Remove from favourites" : "Add to favourites") + '<div class="gap"></div>' + btn("done", S.done[b.key] ? "Mark as not finished" : "Mark as finished");
  };
  P.today = function () {
    var t = local(secs()), w = weather(), r = stats(), most = 1, i, q = quote(), s;
    s = '<p class="h">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + "</p>";
    s += w ? '<p class="t">' + w.temp + "\u00b0, " + w.sky + ". High " + w.high + "\u00b0, low " + w.low + '\u00b0</p><p class="s">Sunrise ' + w.rise + ", sunset " + w.set + (w.days[1] ? ". Tomorrow " + w.days[1].sky.toLowerCase() + ", " + w.days[1].high + "\u00b0" : "") + "</p>" : '<p class="s">The weather appears when Wi-Fi is on.</p>';
    s += '<div class="line"></div><p class="b">My reading</p>' + goal(r) + '<div class="gap"></div><div class="week">';
    for (i = 0; i < 7; i++) { most = Math.max(most, r.days[i].min); }
    for (i = 0; i < 7; i++) { s += '<div><b class="' + (i === 6 ? "on" : "") + '" style="height:' + px(Math.max(0.3, r.days[i].min / most * 12)) + 'px"></b><p>' + r.days[i].day.substr(0, 3) + "</p></div>"; }
    s += '</div><p class="s">' + r.week + " minutes in 7 days, " + minutes(r.all) + ' in all</p><div class="line"></div>';
    s += q ? '<p class="quote">\u201c' + txt(q.text.length > 230 ? q.text.substr(0, 230) + "\u2026" : q.text) + '\u201d</p><p class="s">' + txt(q.title) + '</p><div class="gap"></div>' : '<p class="s">Highlight a line in a book and it will appear here.</p><div class="gap"></div>';
    return s + (QUOTES.length ? btn("go:quotes", "All highlights") : "") + btn("go:todo", open2do().length ? "To do: " + open2do().length : "To do") + btn("go:calendar", "Calendar");
  };
  P.quotes = function () {
    var l, i, s = '<p class="h">Highlights</p>', q;
    l = clip(QUOTES, tall ? 6 : 4);
    for (i = 0; i < l.length; i++) { q = l[i]; s += '<div class="line"></div><p class="t">' + txt(q.text.length > 150 ? q.text.substr(0, 150) + "\u2026" : q.text) + '</p><p class="s one">' + txt(q.title) + "</p>"; }
    return s + pager();
  };
  function row(name, about, val) { return '<div class="row"><p class="t">' + name + '</p><p class="s">' + about + '</p><div class="val">' + val + "</div></div>"; }
  function flip(key, name, about) { return row(name, about, '<div class="switch' + (S[key] ? " on" : "") + '" data-do="flip:' + key + '"><div></div></div>'); }
  function head(name) { return '<p class="h">' + name + "</p>"; }
  function lockName() { var i; for (i = 0; i < Screens.list.length; i++) { if (Screens.list[i].id === S.lock) { return Screens.list[i].name; } } return S.lock === "mix" ? "One each day" : "Amazon\u2019s own"; }
  function space() { return state.free ? (state.free / 1024).toFixed(1) + " GB free" : "Not known"; }

  // Settings: one line for each group, like a phone.
  var GROUPS = [
    ["network", "wifi", "Wi-Fi", function () { return state.wifi === 2 ? "Connected" : state.wifi ? "On, not connected" : "Off"; }],
    ["display", "light", "Display and light", function () { return (state.light >= 0 ? "Light " + state.light + ", " : "") + (S.full === false ? "Amazon\u2019s bar on" : "full screen"); }],
    ["lockset", "locks", "Lock screen", function () { return lockName(); }],
    ["dashset", "board", "Dashboard", function () { var i; for (i = 0; i < Screens.boards.length; i++) { if (Screens.boards[i].id === S.dash) { return Screens.boards[i].name; } } return ""; }],
    ["homeset", "amazon", "Home page", function () { return "Choose what it shows"; }],
    ["readset", "book", "Reading", function () { return "Goal " + S.goal + " minutes a day"; }],
    ["timeset", "clock", "Date, time and city", function () { return (S.city || "No city") + ", " + (S.h24 ? "24-hour" : "12-hour"); }],
    ["storage", "battery", "Battery and storage", function () { return (state.battery >= 0 ? state.battery + "%, " : "") + space(); }],
    ["privacy", "locks", "Privacy", function () { return "Reading time and history"; }],
    ["system", "kindle", "System and updates", function () { return "BookDay " + (D.version || ""); }],
    ["about", "info", "About and help", function () { return "Problem report, tips"; }]
  ];
  var shownGroups = [];
  P.settings = function () {
    var s = '<p class="h">Settings</p>', i, g;
    shownGroups = clip(GROUPS, tall ? 11 : 8);
    for (i = 0; i < shownGroups.length; i++) { g = shownGroups[i]; s += '<div class="row" data-do="go:' + g[0] + '"><canvas class="ico" id="set' + i + '"></canvas><div class="in"><p class="t">' + g[2] + '</p><p class="s one">' + txt(g[3]()) + '</p></div><div class="val"><p class="b">\u203a</p></div></div>'; }
    return s + pager();
  };
  P.settings.after = function () { var i; for (i = 0; i < shownGroups.length; i++) { glyph(el("set" + i), shownGroups[i][1], false); } };
  function cycle(key, list, names, name, about) { var i = list.indexOf(S[key]); return row(name, about, btn("cycle:" + key, names[i < 0 ? 0 : i])); }
  var CYCLES = { ink: [0, 1, 2], clean: [0, 5, 10, 20], start: ["home", "books", "apps", "today"] };
  P.dashset = function () { return head("Dashboard") + row("Screen", "Clocks, weather, tasks and more", btn("go:boards", "Choose")) + row("Open now", "Stays on until you tap Back", btn("dash:" + S.dash, "Open")) + '<div class="gap"></div><p class="s">The dashboard keeps the Kindle awake, so use the charger for long times. The clock changes every minute. If you leave BookDay, the Kindle sleeps as usual again.</p>'; };
  P.privacy = function () { return head("Privacy") + flip("count", "Count reading time", "For your goal and My reading") + row("Reading history", "Minutes read on each day", btn("askforget:reading", "Clear")) + row("Last opened books", "Used by Home and Recent", btn("askforget:opened", "Clear")) + '<div class="gap"></div><p class="s">Everything stays on this Kindle. Only your city\u2019s position is sent, to get the weather.</p>'; };
  P.network = function () { return head("Wi-Fi") + row("Wi-Fi", state.wifi === 2 ? "Connected" : state.wifi ? "On, not connected" : "Off", '<div class="switch' + (state.wifi ? " on" : "") + '" data-do="tile:wifi"><div></div></div>') + row("Sync with Amazon", "New books, reading places and highlights", btn("tile:sync", "Sync")) + row("Choose a network", "Opens the Kindle\u2019s own settings", btn("app:settings", "Open")) + row("Weather", S.wx ? "Last loaded " + ago(S.wx.at) + " at " + clockAt(S.wx.at) : "Not loaded yet", btn("weather", "Load now")); };
  P.display = function () { return head("Display and light") + (state.light >= 0 ? row("Light", state.light + " of 24", btn("light:-2", "\u2212") + btn("light:2", "+")) : "") + cycle("ink", CYCLES.ink, ["Normal", "Dark", "Extra dark"], "Text darkness", "How black the words in BookDay are") + flip("full", "Full screen", "Hides Amazon\u2019s bar at the top") + flip("list", "Books as a list", "Titles in place of covers") + row("Clean screen", "Removes shadows of old pages", btn("tile:clean", "Clean")) + cycle("clean", CYCLES.clean, ["Off", "Every 5 pages", "Every 10 pages", "Every 20 pages"], "Clean by itself", "While you move around BookDay") + cycle("start", CYCLES.start, ["Home", "Books", "Apps", "Today"], "Start with", "The first page you see"); };
  P.lockset = function () { return head("Lock screen") + row("Picture", "What you see when the Kindle sleeps", btn("go:locks", lockName())) + row("Use Amazon\u2019s own", "Switches BookDay\u2019s lock screen off", '<div class="switch' + (S.lock === "off" ? " on" : "") + '" data-do="lock:' + (S.lock === "off" ? "calendar" : "off") + '"><div></div></div>') + row("Try it", "Shows the picture for a few seconds", btn("trylock", "Show")) + row("Save again", "With today\u2019s weather and reading", btn("redraw", "Save")) + flip("midnight", "New date at midnight", "Wakes for a moment to change the picture") + flip("wakehome", "Wake up at Home", "An open book stays open") + row("Lock now", "Puts the Kindle to sleep", btn("tile:sleep", "Sleep")); };
  P.homeset = function () { return head("Home page") + row("Your name", "For a greeting on Home", btn("askname", S.name || "Add")) + flip("picture", "Picture", "Changes with the hour and the weather") + flip("showWeather", "Weather", "Under the date") + flip("showGoal", "Reading goal", "Today\u2019s minutes and days in a row") + flip("showTodo", "To do", "The first thing on your list") + flip("showRecent", "Last books", "Four covers at the bottom"); };
  P.readset = function () { var r = stats(); return head("Reading") + row("Daily goal", "Minutes a day", btn("goal", S.goal + " min")) + flip("back", "Come back to BookDay", "When you close a book") + row("This week", r.streak + (r.streak === 1 ? " day" : " days") + " in a row", '<p class="t">' + r.week + " min</p>") + row("In all", "Books opened from BookDay", '<p class="t">' + minutes(r.all) + "</p>") + row("Highlights", QUOTES.length + " saved", btn("go:quotes", "Open")); };
  P.timeset = function () { return head("Date, time and city") + row("City", "For the weather, sunrise and time", btn("go:city", S.city || "Choose")) + flip("h24", "24-hour clock", now()) + flip("sunday", "Week starts on Sunday", "In the calendar") + flip("fahrenheit", "Fahrenheit", "For the weather"); };
  P.storage = function () {
    var i, open = 0, fin = 0, used = state.all ? Math.round((state.all - state.free) / state.all * 100) : 0;
    for (i = 0; i < BOOKS.length; i++) { if (BOOKS[i].opened) { open++; } if (S.done[BOOKS[i].key]) { fin++; } }
    return head("Battery and storage") + '<p class="t">Battery ' + state.battery + '%</p><div class="bar"><div style="width:' + Math.max(0, state.battery) + '%"></div></div><div class="gap"></div><p class="t">Storage ' + used + "% used, " + space() + '</p><div class="bar"><div style="width:' + used + '%"></div></div><div class="gap"></div>' + row("Books", open + " opened, " + fin + " finished", '<p class="t">' + BOOKS.length + "</p>");
  };
  P.system = function () { return head("System and updates") + row("New version", "You have BookDay " + esc(D.version || ""), btn("update", "Check")) + flip("autoCheck", "Look for updates", "Once a day, when Wi-Fi is on") + row("Reload BookDay", "Starts the page again", btn("reload", "Reload")) + row("Kindle settings", "Amazon\u2019s own settings", btn("app:settings", "Open")) + row("Software", esc(state.firmware || "Kindle"), "") + row("Restart the Kindle", "Tap BookDay again afterwards", btn("askrestart", "Restart")) + row("Exit", "Go to the Amazon home page", btn("exit", "Exit BookDay")); };
  P.name = function () { return head("Your name") + '<div class="gap"></div><div class="find"><input id="name" type="text" value="' + esc(S.name) + '" placeholder="Name"></div>' + btn("savename", "Save"); };
  P.about = function () { return head("About and help") + '<p class="t">BookDay ' + esc(D.version || "") + '</p><p class="s">Your books and your day, by Riaz Bhanbhro</p><div class="line"></div><p class="t">Tips</p><p class="s">Tap the grey line at the top for the drop-down menu.</p><p class="s">Tap a cover to open it, or its name for details.</p><p class="s">Swipe left or right in Books, or use the slider.</p><p class="s">Reading time counts for books opened from BookDay.</p><p class="s">After a restart of the Kindle, tap BookDay once.</p><div class="gap"></div>' + row("Problem report", "What BookDay did last", btn("go:report", "Open")); };
  function greeting() { var h = local(secs()).getUTCHours(); return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
  function clockAt(t) { t = local(t); return clockText(t.getUTCHours(), t.getUTCMinutes()); }

  // ---- Apps ----
  var APPS = [["go:calendar", "calendar", "Calendar"], ["go:weather", "sun", "Weather"], ["go:world", "globe", "World clock"], ["go:boards", "board", "Dashboard"], ["go:todo", "todo", "To do"], ["go:notes", "note", "Notes"], ["go:quotes", "quote", "Highlights"], ["go:words", "abc", "My words"],
    ["go:today", "stats", "My reading"], ["go:timer", "clock", "Timer"], ["go:calc", "calc", "Calculator"], ["go:convert", "swap", "Converter"], ["go:game", "game", "2048"], ["surprise", "dice", "Surprise me"], ["tile:find", "find", "Find a book"], ["go:locks", "locks", "Lock screens"], ["app:store", "store", "Kindle Store"], ["app:browser", "globe", "Browser"], ["tile:kindle", "kindle", "Kindle settings"], ["exit", "exit", "Amazon home"]];
  P.apps = function () { var s = '<p class="h">Apps</p><div class="' + (tall ? "" : "small") + '">', i; for (i = 0; i < APPS.length; i++) { s += '<div class="tile' + (i % 4 === 3 ? " last" : "") + '" data-do="' + APPS[i][0] + '"><canvas id="app' + i + '"></canvas><p>' + APPS[i][2] + "</p></div>" + (i % 4 === 3 ? '<div class="clear"></div>' : ""); } return s + "</div>"; };
  P.apps.after = function () { var i; for (i = 0; i < APPS.length; i++) { glyph(el("app" + i), APPS[i][1], false); } };

  var month = 0; // months from now
  P.calendar = function () {
    var t = local(secs()), y = t.getUTCFullYear(), m = t.getUTCMonth() + month, a = new Date(Date.UTC(y, m, 1)), first = (a.getUTCDay() + (S.sunday ? 0 : 6)) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), s, i, d;
    s = '<div class="right">' + btn("month:-1", "\u2039") + btn("month:0", "Today") + btn("month:1", "\u203a") + '</div><p class="h">' + MONTHS[a.getUTCMonth()].substr(0, tall ? 9 : 9) + '</p><p class="s">' + a.getUTCFullYear() + '</p><div class="gap"></div><div class="cal">';
    for (i = 0; i < 7; i++) { s += '<div class="hd"><p>' + DAYS[(i + (S.sunday ? 0 : 1)) % 7].substr(0, 3) + "</p></div>"; }
    for (i = 0; i < 42; i++) { d = i - first + 1; s += '<div class="' + (month === 0 && d === t.getUTCDate() ? "on" : "") + '"><p>' + (d > 0 && d <= days ? d : "&nbsp;") + "</p></div>"; }
    return s + "</div>";
  };
  P.weather = function () {
    var w = weather(), s = '<div class="right">' + btn("weather", "Load now") + '</div><p class="h">Weather</p>', i, d;
    if (!w) { return s + '<div class="gap"></div><p class="t">' + (S.lat === undefined ? "Choose your city first." : "Turn on Wi-Fi, then tap Load now.") + '</p><div class="gap"></div>' + btn("go:city", "City"); }
    s += '<p class="s">' + txt(S.city) + '</p><p class="a">' + w.temp + '\u00b0</p><p class="t">' + w.sky + ". Sunrise " + w.rise + ", sunset " + w.set + '</p><div class="gap"></div>';
    for (i = 0; i < Math.min(w.days.length, tall ? 7 : 5); i++) { d = w.days[i]; s += row(i ? d.day : "Today", d.sky, '<p class="b">' + d.high + "\u00b0&nbsp; <span style=\"color:#777\">" + d.low + "\u00b0</span></p>"); }
    return s;
  };
  P.todo = function () {
    var s = head("To do") + '<div class="gap"></div><div class="find"><input id="todo" type="text" placeholder="Something to do"></div>' + btn("addtodo", "Add", true) + '<div class="gap"></div>', i, l = [], k;
    for (i = 0; i < S.todo.length; i++) { if (!S.todo[i].d) { l.push(i); } } for (i = 0; i < S.todo.length; i++) { if (S.todo[i].d) { l.push(i); } }
    if (!l.length) { s += '<p class="t">Nothing to do. Add something above.</p>'; }
    l = clip(l, tall ? 9 : 7);
    for (i = 0; i < l.length; i++) { k = S.todo[l[i]]; s += '<div class="row thin"><div class="tick' + (k.d ? " on" : "") + '" data-do="tick:' + l[i] + '"><p>' + (k.d ? "\u2713" : "&nbsp;") + '</p></div><div class="in" data-do="tick:' + l[i] + '"><p class="t one"' + (k.d ? ' style="color:#777"' : "") + ">" + txt(k.t) + '</p></div><div class="val">' + (k.d ? btn("deltodo:" + l[i], "Remove") : "") + "</div></div>"; }
    return s + pager();
  };
  var sum = "", KEYS = ["C", "(", ")", "\u00f7", "7", "8", "9", "\u00d7", "4", "5", "6", "\u2212", "1", "2", "3", "+", "0", ".", "\u232b", "="];
  P.calc = function () { var s = head("Calculator") + '<div class="gap"></div><div class="sum"><p class="one">' + (esc(sum) || "0") + '</p></div><div class="keys">', i; for (i = 0; i < 20; i++) { s += '<div class="' + (i % 4 === 3 ? "last " : "") + (i === 19 ? "on" : "") + '" data-do="key:' + i + '"><p>' + (i === 18 ? "Del" : KEYS[i]) + "</p></div>"; } return s + "</div>"; };
  function calculate(t) {
    var e = t.replace(/\u00f7/g, "/").replace(/\u00d7/g, "*").replace(/\u2212/g, "-"), v;
    if (!/^[\d.+\-*\/() ]+$/.test(e) || /\/\/|\/\*|\*\*/.test(e)) { return "Error"; }
    try { v = (new Function("return (" + e.replace(/\b0+(?=\d)/g, "") + ")"))(); } catch (x) { return "Error"; }
    return typeof v === "number" && isFinite(v) ? String(+v.toPrecision(12)).replace("-", "\u2212") : "Error";
  }
  function gallery(all, now, act, mix) {
    var l = all.slice(0), s = "", i, n = tall ? 12 : 8;
    if (mix) { l.push({ id: "mix", name: "One each day" }); }
    l = clip(l, n);
    for (i = 0; i < l.length; i++) { s += '<div class="face' + (i % 4 === 3 ? " last" : "") + (now === l[i].id ? " on" : "") + '" data-do="' + act + ":" + l[i].id + '"><canvas id="face' + i + '"></canvas><p>' + l[i].name + "</p></div>" + (i % 4 === 3 ? '<div class="clear"></div>' : ""); }
    return s + pager();
  }
  function paint(all) { var i, l = all.slice(page * (tall ? 12 : 8), (page + 1) * (tall ? 12 : 8)), c = lockInfo(), g, v; for (i = 0; i < l.length; i++) { Screens.draw(el("face" + i), l[i].id, c, 268); } v = el("face" + i); if (v) { v.width = 268; v.height = 362; g = v.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 268, 362); g.fillStyle = "#000"; g.textAlign = "center"; g.font = "bold 60px BD, serif"; g.fillText("1 2 3", 134, 200); } }
  P.locks = function () { return '<p class="h">Lock screen</p><p class="s">Tap a picture, then Save.</p>' + gallery(Screens.list, picked || S.lock, "pickface", true); };
  P.locks.after = function () { paint(Screens.list); };
  P.boards = function () { return '<p class="h">Dashboard</p><p class="s">Stays on, best with the charger. Tap the picture for the buttons.</p>' + gallery(Screens.boards, S.dash, "dash"); };
  P.boards.after = function () { paint(Screens.boards); };
  P.city = function () {
    var s = '<p class="h">Your city</p><div class="gap"></div><div class="find"><input id="city" type="text" placeholder="City name"></div>' + btn("cities", "Search") + '<div class="gap"></div><p class="s">' + esc(cityNote) + "</p>", i;
    for (i = 0; cities && i < cities.length; i++) { s += '<div class="row" data-do="pick:' + i + '"><p class="t">' + esc(cities[i].name) + '</p><p class="s">' + esc((cities[i].admin1 ? cities[i].admin1 + ", " : "") + (cities[i].country || "")) + "</p></div>"; }
    return s;
  };
  P.report = function () { return '<p class="h">Problem report</p><p class="s">Send a photo of this page if something goes wrong.</p><div class="line"></div><div class="report" id="report"><p>Loading\u2026</p></div>'; };
  P.report.after = function () { tell("report", function (t) { var l = (t || "Nothing yet").replace(/\s+$/, "").split("\n").slice(-18), i, s = "<p>Page " + window.innerWidth + " by " + window.innerHeight + "</p>"; for (i = 0; i < l.length; i++) { s += "<p>" + esc(l[i].substr(0, 110)) + "</p>"; } if (el("report")) { el("report").innerHTML = s; } }); };

  var TABS = [["home", "Home"], ["books", "Books"], ["apps", "Apps"], ["today", "Today"], ["settings", "Settings"]];
  // Where Back leads from each inner page.
  var PARENT = { detail: "books", quotes: "apps", words: "apps", calendar: "apps", weather: "apps", todo: "apps", notes: "apps", note: "notes", name: "homeset", calc: "apps", convert: "apps", world: "apps", timer: "apps", game: "apps", boards: "apps", locks: "lockset", city: "timeset", report: "about", network: "settings", display: "settings", lockset: "settings", dashset: "settings", homeset: "settings", readset: "settings", timeset: "settings", storage: "settings", privacy: "settings", device: "settings", system: "settings", about: "settings" };
  function tabOf(v) { while (PARENT[v]) { v = PARENT[v]; } return v; }
  function icon(i, on) {
    var c = el("icon" + i), g = c.getContext("2d"), k;
    c.width = 60; c.height = 60; g.lineWidth = 4; g.strokeStyle = g.fillStyle = on ? "#fff" : "#000"; g.lineJoin = "round"; g.lineCap = "round"; g.beginPath();
    if (i === 0) { g.moveTo(8, 30); g.lineTo(30, 9); g.lineTo(52, 30); g.moveTo(14, 26); g.lineTo(14, 52); g.lineTo(46, 52); g.lineTo(46, 26); g.moveTo(25, 52); g.lineTo(25, 37); g.lineTo(35, 37); g.lineTo(35, 52); }
    else if (i === 1) { g.moveTo(30, 16); g.quadraticCurveTo(18, 9, 6, 12); g.lineTo(6, 47); g.quadraticCurveTo(18, 44, 30, 51); g.quadraticCurveTo(42, 44, 54, 47); g.lineTo(54, 12); g.quadraticCurveTo(42, 9, 30, 16); g.lineTo(30, 51); }
    else if (i === 2) { for (k = 0; k < 4; k++) { g.rect(9 + k % 2 * 25, 9 + (k >> 1) * 25, 17, 17); } }
    else if (i === 3) { g.moveTo(8, 14); g.lineTo(52, 14); g.lineTo(52, 52); g.lineTo(8, 52); g.closePath(); g.moveTo(8, 26); g.lineTo(52, 26); g.moveTo(20, 7); g.lineTo(20, 18); g.moveTo(40, 7); g.lineTo(40, 18); }
    else { for (k = 0; k < 3; k++) { g.moveTo(8, 14 + k * 16); g.lineTo(52, 14 + k * 16); } }
    g.stroke();
    if (i === 4) { for (k = 0; k < 3; k++) { g.beginPath(); g.arc([38, 20, 32][k], 14 + k * 16, 6, 0, Math.PI * 2, false); g.fill(); } }
  }
  function nav() {
    var s = "", i, on = tabOf(view);
    for (i = 0; i < 5; i++) { s += '<div class="' + (TABS[i][0] === on ? "on" : "") + '" data-do="go:' + TABS[i][0] + '"><div class="pill"><canvas id="icon' + i + '"></canvas></div><p>' + TABS[i][1] + "</p></div>"; }
    el("nav").innerHTML = s; for (i = 0; i < 5; i++) { icon(i, TABS[i][0] === on); }
  }
  function strip() {
    el("strip").innerHTML = '<p class="l">' + (view === "home" ? "BookDay" : now()) + '</p><div class="grip"></div><p class="r">' + (state.wifi === 2 ? "Wi-Fi &nbsp; " : "") + (state.battery >= 0 ? state.battery + "%" : "") + "</p>";
  }
  // The drop-down menu: tap or swipe down at the top of any page.
  var TILES = [["wifi", "Wi-Fi"], ["plane", "Aeroplane"], ["sync", "Sync"], ["sleep", "Sleep"], ["clean", "Clean screen"], ["locks", "Lock screen"], ["kindle", "Kindle settings"], ["amazon", "Amazon home"]];
  function lit(id) { return id === "wifi" ? !!state.wifi : id === "plane" && !state.wifi; }
  function glyph(c, id, white) {
    var g = c.getContext("2d"), i, P2 = Math.PI * 2;
    c.width = 112; c.height = 112; g.fillStyle = white ? "#000" : "#fff"; g.beginPath(); g.arc(56, 56, 55, 0, P2, false); g.fill(); if (white || c.id.indexOf("set") === 0) { g.translate(20, 20); g.lineWidth = 5; } else { g.translate(5.6, 5.6); g.scale(1.4, 1.4); g.lineWidth = 4.6; } g.strokeStyle = g.fillStyle = white ? "#fff" : "#000"; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    if (id === "wifi") { for (i = 1; i < 4; i++) { g.moveTo(36 + 16 * i * Math.cos(Math.PI * 1.25), 58 + 16 * i * Math.sin(Math.PI * 1.25)); g.arc(36, 58, 16 * i, Math.PI * 1.25, Math.PI * 1.75, false); } g.stroke(); g.beginPath(); g.arc(36, 57, 5, 0, P2, false); g.fill(); return; }
    if (id === "sleep") { g.arc(36, 36, 25, Math.PI * 0.12, Math.PI * 1.38, false); g.quadraticCurveTo(26, 44, 59, 45); g.fill(); return; }
    if (id === "plane") { g.lineWidth = 3; g.moveTo(36, 5); g.quadraticCurveTo(41, 9, 41, 17); g.lineTo(41, 28); g.lineTo(65, 43); g.lineTo(65, 49); g.lineTo(41, 42); g.lineTo(40, 56); g.lineTo(49, 62); g.lineTo(49, 67); g.lineTo(36, 63); g.lineTo(23, 67); g.lineTo(23, 62); g.lineTo(32, 56); g.lineTo(31, 42); g.lineTo(7, 49); g.lineTo(7, 43); g.lineTo(31, 28); g.lineTo(31, 17); g.quadraticCurveTo(31, 9, 36, 5); g.fill(); return; }
    if (id === "sync") { g.arc(36, 36, 23, Math.PI * 1.08, Math.PI * 1.8, false); g.stroke(); g.beginPath(); g.arc(36, 36, 23, Math.PI * 0.08, Math.PI * 0.8, false); g.stroke(); g.beginPath(); g.moveTo(56, 9); g.lineTo(56, 23); g.lineTo(42, 23); g.moveTo(16, 63); g.lineTo(16, 49); g.lineTo(30, 49); g.stroke(); return; }
    if (id === "clean") { g.arc(36, 36, 22, Math.PI * 0.25, Math.PI * 1.75, false); g.stroke(); g.beginPath(); g.moveTo(40, 21); g.lineTo(53, 21); g.lineTo(53, 8); g.stroke(); return; }
    if (id === "find") { g.arc(31, 31, 18, 0, P2, false); g.moveTo(45, 45); g.lineTo(61, 61); g.stroke(); return; }
    if (id === "locks") { g.rect(16, 33, 40, 28); g.moveTo(24, 33); g.lineTo(24, 24); g.arc(36, 24, 12, Math.PI, P2, false); g.lineTo(48, 33); g.stroke(); return; }
    if (id === "kindle") { g.arc(36, 36, 11, 0, P2, false); for (i = 0; i < 8; i++) { g.moveTo(36 + 19 * Math.cos(i * P2 / 8), 36 + 19 * Math.sin(i * P2 / 8)); g.lineTo(36 + 27 * Math.cos(i * P2 / 8), 36 + 27 * Math.sin(i * P2 / 8)); } g.stroke(); return; }
    if (id === "amazon") { g.moveTo(10, 36); g.lineTo(36, 11); g.lineTo(62, 36); g.moveTo(18, 31); g.lineTo(18, 61); g.lineTo(54, 61); g.lineTo(54, 31); g.stroke(); return; }
    function box(x, y, w, h) { g.rect(x, y, w, h); }
    function line(a) { var j; g.moveTo(a[0], a[1]); for (j = 2; j < a.length; j += 2) { g.lineTo(a[j], a[j + 1]); } }
    function ring(x, y, r) { g.moveTo(x + r, y); g.arc(x, y, r, 0, P2, false); }
    if (id !== "exit") {
      if (id === "light" || id === "sun") { ring(36, 36, 11); for (i = 0; i < 8; i++) { line([36 + 19 * Math.cos(i * P2 / 8), 36 + 19 * Math.sin(i * P2 / 8), 36 + 27 * Math.cos(i * P2 / 8), 36 + 27 * Math.sin(i * P2 / 8)]); } }
      else if (id === "book") { line([36, 18, 36, 60]); g.moveTo(36, 18); g.quadraticCurveTo(22, 10, 8, 14); g.lineTo(8, 55); g.quadraticCurveTo(22, 51, 36, 60); g.quadraticCurveTo(50, 51, 64, 55); g.lineTo(64, 14); g.quadraticCurveTo(50, 10, 36, 18); }
      else if (id === "clock") { ring(36, 36, 26); line([36, 20, 36, 37, 47, 44]); }
      else if (id === "battery") { box(8, 22, 50, 28); line([64, 31, 64, 41]); line([18, 32, 18, 40]); line([28, 32, 28, 40]); line([38, 32, 38, 40]); }
      else if (id === "info") { ring(36, 36, 26); line([36, 34, 36, 50]); line([36, 23, 36, 23.5]); }
      else if (id === "calendar") { box(10, 15, 52, 47); line([10, 29, 62, 29]); line([24, 8, 24, 20]); line([48, 8, 48, 20]); line([24, 41, 24.5, 41]); line([36, 41, 36.5, 41]); line([48, 41, 48.5, 41]); line([24, 52, 24.5, 52]); line([36, 52, 36.5, 52]); }
      else if (id === "todo") { line([9, 20, 15, 26, 25, 13]); line([36, 20, 63, 20]); line([9, 48, 15, 54, 25, 41]); line([36, 48, 63, 48]); }
      else if (id === "quote") { line([10, 12, 62, 12, 62, 48, 36, 48, 24, 62, 24, 48, 10, 48, 10, 12]); line([21, 25, 51, 25]); line([21, 36, 42, 36]); }
      else if (id === "stats") { line([10, 62, 64, 62]); g.stroke(); g.beginPath(); line([20, 50, 20, 40]); line([36, 50, 36, 26]); line([52, 50, 52, 12]); g.lineWidth = 8; }
      else if (id === "calc") { box(15, 8, 42, 56); line([24, 20, 48, 20]); for (i = 0; i < 6; i++) { line([25 + i % 3 * 11, 36 + (i > 2 ? 14 : 0), 25.5 + i % 3 * 11, 36 + (i > 2 ? 14 : 0)]); } }
      else if (id === "board") { box(8, 14, 56, 38); line([26, 62, 46, 62]); line([18, 26, 34, 26]); line([18, 38, 28, 38]); line([44, 26, 44, 40]); line([54, 32, 54, 40]); }
      else if (id === "note") { line([16, 8, 46, 8, 58, 20, 58, 64, 16, 64, 16, 8]); line([26, 30, 48, 30]); line([26, 42, 48, 42]); line([26, 53, 40, 53]); }
      else if (id === "abc") { line([8, 54, 20, 18, 32, 54]); line([13, 42, 27, 42]); line([42, 18, 42, 54]); ring(52, 43, 10); }
      else if (id === "swap") { line([10, 26, 60, 26]); line([48, 14, 60, 26]); line([60, 48, 10, 48]); line([22, 60, 10, 48]); }
      else if (id === "game") { box(10, 10, 52, 52); line([36, 10, 36, 62]); line([10, 36, 62, 36]); }
      else if (id === "dice") { box(10, 10, 52, 52); g.stroke(); g.beginPath(); g.lineWidth = 9; line([24, 24, 24.5, 24]); line([48, 24, 48.5, 24]); line([36, 36, 36.5, 36]); line([24, 48, 24.5, 48]); line([48, 48, 48.5, 48]); }
      else if (id === "store") { line([12, 24, 60, 24, 56, 63, 16, 63, 12, 24]); g.moveTo(25, 32); g.lineTo(25, 20); g.arc(36, 20, 11, Math.PI, P2, false); g.lineTo(47, 32); }
      else { ring(36, 36, 26); line([10, 36, 62, 36]); g.moveTo(36, 10); g.quadraticCurveTo(12, 36, 36, 62); g.moveTo(36, 10); g.quadraticCurveTo(60, 36, 36, 62); }
      g.stroke(); return;
    }
    g.moveTo(38, 12); g.lineTo(14, 12); g.lineTo(14, 60); g.lineTo(38, 60); g.moveTo(28, 36); g.lineTo(60, 36); g.moveTo(49, 25); g.lineTo(60, 36); g.lineTo(49, 47); g.stroke();
  }
  var Extra = window.Extras({ S: S, P: P, el: el, esc: esc, btn: btn, row: row, head: head, px: px, clip: clip, pager: pager, show: function () { show(); }, go: function (v) { go(v); }, save: save, say: say, tell: tell, isTall: function () { return tall; }, txt: txt, secs: secs, dayNumber: dayNumber, ago: ago, quotes: function () { return QUOTES; }, books: function () { return BOOKS; }, view: function () { return view; }, open: function (b) { detail = b; go("detail"); } });
  function drop(on) {
    var d = el("drop"), h = el("shade"), t = local(secs()), w = weather(), s, i, b = BOOKS[0];
    dropped = on;
    if (!on) { if (d) { d.parentNode.removeChild(d); h.parentNode.removeChild(h); } return; }
    if (!d) { h = document.createElement("div"); h.id = "shade"; h.style.height = pageH + "px"; h.setAttribute("data-do", "undrop"); document.body.appendChild(h); d = document.createElement("div"); d.id = "drop"; document.body.appendChild(d); }
    s = '<div class="right"><p class="t">' + (state.battery >= 0 ? "Battery " + state.battery + "%" : "") + '</p><p class="s">' + (state.wifi === 2 ? "Wi-Fi connected" : state.wifi ? "Wi-Fi on, not connected" : "Aeroplane mode") + '</p></div><p class="b">' + now() + '</p><p class="s">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + (w ? ", " + w.temp + "\u00b0" : "") + '</p><div class="gap"></div>';
    for (i = 0; i < 8; i++) { s += '<div class="tile' + (i % 4 === 3 ? " last" : "") + (lit(TILES[i][0]) ? " on" : "") + '" data-do="tile:' + TILES[i][0] + '"><canvas id="tile' + i + '"></canvas><p>' + TILES[i][1] + "</p></div>"; }
    s += '<div class="clear"></div>';
    if (state.light >= 0) {
      s += '<p class="s">Light ' + state.light + '</p><div class="slide"><div class="btn" data-do="light:-1"><span>\u2212</span></div>';
      for (i = 1; i <= 24; i++) { s += '<div class="cell' + (i <= state.light ? " on" : "") + '" data-do="lightat:' + i + '"></div>'; }
      s += '<div class="btn plus" data-do="light:1"><span>+</span></div></div>';
    }
    if (b) { s += '<div class="gap"></div><div class="right">' + btn("open:" + b.n, "Continue") + '</div><p class="s">' + (b.opened ? "Reading now" : "Next book") + '</p><p class="t one" style="width:' + px(62) + 'px">' + txt(b.title) + "</p>"; }
    d.innerHTML = s + '<div class="close" data-do="undrop"><div></div></div>';
    for (i = 0; i < 8; i++) { glyph(el("tile" + i), TILES[i][0], lit(TILES[i][0])); }
  }

  function show() {
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && el(a.id)) { return; } // do not disturb typing
    if (down) { // nothing can work without the helper, so say what to do
      el("scene").innerHTML = "";
      el("view").innerHTML = '<p class="h">One moment</p><p class="t">BookDay\u2019s helper is not answering. It usually comes back by itself in a minute.</p><div class="gap"></div><p class="t">If it does not, go to Amazon home and tap the BookDay icon in your library. Your books and settings are safe.</p><div class="gap"></div>' + btn("exit", "Amazon home", true) + '<div class="gap"></div><p class="s">BookDay ' + esc(D.version || "") + ", " + (navigator.onLine === false ? "offline" : "online") + "</p>";
      return;
    }
    el("scene").innerHTML = view === "home" && S.picture !== false ? '<canvas id="banner"></canvas>' : "";
    try { el("view").innerHTML = P[view]() + (PARENT[view] ? '<div class="foot">' + (view === "locks" ? '<div class="right">' + btn("see", "See large") + btn("saveface", "Save", true) + "</div>" : "") + btn("back", "\u2039 Back") + "</div>" : ""); if (P[view].after) { P[view].after(); } } catch (e) { note("page_" + view + "_" + e.message); el("view").innerHTML = '<p class="t">This page had a problem. ' + esc(e.message) + "</p>"; }
  }
  var turns = 0;
  function go(v) { pages = 1; drop(false); if (S.clean && ++turns % S.clean === 0) { setTimeout(function () { tell("clean"); }, 700); } var a = document.activeElement; if (a && a.blur && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { a.blur(); } view = v; page = 0; nav(); strip(); show(); }

  function wait(text) {
    var w = el("wait");
    if (w) { w.parentNode.removeChild(w); }
    if (text) { w = document.createElement("div"); w.id = "wait"; w.innerHTML = '<p class="b">' + esc(text) + "</p>"; document.body.appendChild(w); }
  }
  function say(text, time) { wait(text); setTimeout(function () { wait(null); }, time || 4000); }

  // Checks for a new version and shows how it ends.
  function update() {
    var tries = 0;
    wait("Looking for a new version\u2026");
    function look() {
      tell("status", function (t) {
        tries++; t = (t || "").replace(/\s+$/, "");
        if ((!t || t === "working") && tries < 90) { setTimeout(look, 2000); return; }
        say(t && t !== "working" ? t : "No answer. Try again later.");
        if (/^Installed/.test(t)) { setTimeout(function () { window.location.reload(); }, 4000); }
      });
    }
    tell("update", function (t) { if (t === "ok") { setTimeout(look, 2000); } else { say("The helper is not answering."); } });
  }
  function quietCheck() {
    if (!S.autoCheck || S.checked === dayNumber(secs())) { return; }
    net("https://raw.githubusercontent.com/riabha/bookday/main/release/native.txt?" + ms(), 20000, function (t) {
      var v = /^(\d+\.\d+\.\d+) /.exec(t || "");
      if (!v) { return; }
      S.checked = dayNumber(secs()); save();
      if (v[1] !== D.version) { S.newer = v[1]; } else { S.newer = ""; }
      if (view === "home") { show(); }
    });
  }
  function searchCity() {
    var v = el("city").value.replace(/^\s+|\s+$/g, "");
    if (!v) { return; }
    el("city").blur(); cities = null; cityNote = "Searching\u2026"; show();
    net("https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=" + encodeURIComponent(v), 25000, function (t) {
      try { cities = JSON.parse(t).results || []; cityNote = cities.length ? "Tap your city" : "No city found with that name."; } catch (e) { cities = null; cityNote = "The search did not work. Is Wi-Fi on?"; }
      if (view === "city") { show(); }
    });
  }

  var opening = 0, dropped = false;
  var DO = {
    go: function (v) { go(v); },
    open: function (n) {
      if (ms() - opening < 4000) { return; }
      opening = ms(); wait("Opening\u2026"); setTimeout(function () { wait(null); }, 7000);
      tell("open/" + n, function (t) { if (t !== "ok") { say("The book could not be opened."); } });
    },
    detail: function (n) { var i; for (i = 0; i < BOOKS.length; i++) { if (BOOKS[i].n === +n) { detail = BOOKS[i]; go("detail"); } } },
    page: function (n) { page = Math.max(0, Math.min(pages - 1, page + +n)); show(); },
    "goto": function (n) { page = +n; show(); },
    filter: function (f) { filter = f; page = 0; show(); },
    search: function () { find = el("find").value.replace(/^\s+|\s+$/g, ""); el("find").blur(); page = 0; show(); },
    clear: function () { find = ""; filter = "All"; if (el("find")) { el("find").blur(); } show(); },
    sort: function () { S.sort = { Recent: "Title", Title: "Newest", Newest: "Recent" }[S.sort] || "Recent"; page = 0; save(); show(); },
    fav: function () { if (S.fav[detail.key]) { delete S.fav[detail.key]; } else { S.fav[detail.key] = 1; } save(); show(); },
    done: function () { if (S.done[detail.key]) { delete S.done[detail.key]; } else { S.done[detail.key] = secs(); } save(); show(); },
    goal: function () { var l = [10, 15, 20, 30, 45, 60, 90], i = 0; while (i < l.length && l[i] <= S.goal) { i++; } S.goal = l[i % l.length]; save(); show(); },
    flip: function (k) {
      S[k] = !S[k]; page = 0;
      if (k === "count") { tell("count/" + (S.count ? 1 : 0)); }
      if (k === "midnight") { tell("midnight/" + (S.midnight ? 1 : 0)); }
      if (k === "wakehome") { tell("wakehome/" + (S.wakehome ? 1 : 0)); }
      if (k === "full") { tell("full/" + (S.full ? 1 : 0)); }
      if (k === "back") { tell("return/" + (S.back ? 1 : 0)); }
      if (k === "fahrenheit") { S.wx = null; }
      save(); show(); if (k === "fahrenheit" || k === "h24") { loadWeather(); }
    },
    cycle: function (k) { var l = CYCLES[k]; S[k] = l[(l.indexOf(S[k]) + 1) % l.length]; save(); if (k === "ink") { ink(); } show(); },
    askforget: function (w) { wait("Clear this history?"); el("wait").innerHTML += '<p class="s">This cannot be undone.</p><div class="gap"></div>' + btn("nowait", "No") + btn("forget:" + w, "Clear"); },
    forget: function (w) { tell("forget/" + w, function () { say("Cleared.", 2000); loadReading(function () { loadBooks(1); }); }); },
    askname: function () { go("name"); if (el("name")) { el("name").focus(); } },
    savename: function () { S.name = el("name").value.replace(/^\s+|\s+$/g, "").substr(0, 24); el("name").blur(); save(); go("homeset"); },
    app: function (id) { tell("app/" + id, function (t) { if (t !== "ok") { say("This could not be opened."); } }); },
    weather: function () { if (S.lat === undefined) { go("city"); return; } wait("Loading the weather\u2026"); loadWeather(function (ok) { say(ok ? "The weather is up to date." : "The weather did not load. Is Wi-Fi on?", 3000); show(); }); },
    trylock: function () { if (S.lock === "off") { say("Amazon\u2019s own is chosen."); return; } tell("trylock", function (t) { if (t !== "ok") { say("The picture could not be drawn. Please send a photo of the problem report."); } else { setTimeout(function () { tell("clean"); show(); }, 5000); } }); },
    redraw: function () { if (S.lock === "off") { S.lock = "calendar"; save(); } overlay("lock", S.lock); DO.savelock(); },
    reload: function () { wait("Starting again\u2026"); setTimeout(function () { window.location.reload(); }, 300); },
    askrestart: function () { wait("Restart the Kindle?"); el("wait").innerHTML += '<div class="gap"></div>' + btn("nowait", "No") + btn("restart", "Restart"); },
    nowait: function () { wait(null); },
    restart: function () { wait("Restarting\u2026"); tell("restart-kindle"); },
    month: function (n) { month = +n ? month + +n : 0; show(); },
    addtodo: function () { var v = el("todo").value.replace(/^\s+|\s+$/g, ""); if (v) { S.todo.push({ t: v.substr(0, 120), d: 0 }); save(); } el("todo").value = ""; el("todo").blur(); show(); },
    tick: function (i) { S.todo[+i].d = S.todo[+i].d ? 0 : secs(); save(); show(); },
    deltodo: function (i) { S.todo.splice(+i, 1); save(); show(); },
    key: function (i) { var k = KEYS[+i]; if (sum === "Error") { sum = ""; } if (k === "C") { sum = ""; } else if (+i === 18) { sum = sum.substr(0, sum.length - 1); } else if (k === "=") { if (sum) { sum = calculate(sum); } } else if (sum.length < 40) { sum += k; } show(); },
    drop: function () { drop(true); status(); },
    undrop: function () { drop(false); },
    light: function (n) { state.light = Math.max(0, Math.min(24, state.light + +n)); tell("light/" + state.light); if (dropped) { drop(true); } else { show(); } },
    lightat: function (n) { state.light = +n; tell("light/" + n); drop(true); },
    tile: function (id) {
      if (id === "sync") { drop(false); sync(); return; }
      if (id === "wifi" || id === "plane") { state.wifi = state.wifi ? 0 : 1; tell("wifi/" + state.wifi); if (dropped) { drop(true); } else { show(); } setTimeout(function () { status(function () { if (state.wifi === 2) { loadWeather(); } if (view === "network") { show(); } }); }, 9000); return; }
      drop(false);
      if (id === "sleep") { tell("sleep"); } else if (id === "clean") { setTimeout(function () { tell("clean"); }, 400); show(); } else if (id === "find") { go("books"); filter = "Search"; show(); if (el("find")) { el("find").focus(); } } else if (id === "locks") { go("locks"); } else if (id === "kindle") { DO.app("settings"); } else { DO.exit(); }
    },
lock: function (v) { S.lock = v; lockKey = ""; save(); if (v === "off") { tell("lock/off", null, "x"); show(); } else { DO.redraw(); } },
    pickface: function (id) { picked = id; show(); },
    see: function () { overlay("lock", picked || (S.lock === "off" ? "calendar" : S.lock)); },
    saveface: function () { overlay("lock", picked || (S.lock === "off" ? "calendar" : S.lock)); el("fullbar").style.display = "none"; el("full").style.left = "-3000px"; DO.savelock(); },
    dash: function (id) { S.dash = id; save(); overlay("dash", id); el("fullbar").style.display = "none"; tell("awake/1"); },
    bar: function () { var b = el("fullbar"); b.style.display = b.style.display === "none" ? "block" : "none"; },
    closefull: function () { closeOverlay(); show(); },
    turnfull: function (n) { var l = preview.kind === "dash" ? Screens.boards : Screens.list, i, k = 0; for (i = 0; i < l.length; i++) { if (l[i].id === preview.id) { k = i; } } k = (k + +n + l.length) % l.length; if (preview.kind === "dash") { S.dash = l[k].id; save(); } overlay(preview.kind, l[k].id); },
    savelock: function () {
      var id = preview.id, day = dayNumber(secs());
      S.lock = id; save(); wait("Saving\u2026");
      setTimeout(function () {
        tell("lock/style", function () {
          makeLock(function (ok) {
            if (ok) { saved(); return; }
            // Last way: show only the picture and let the helper copy the screen.
            wait(null); el("fullbar").style.display = "none"; el("full").style.left = "0";
            setTimeout(function () { tell("grab/" + day, function (t) { note("lock_" + id + "_copied_" + t); if (t === "ok") { saved(); } else { closeOverlay(); say("It could not be saved. Please send a photo of the problem report.", 6000); show(); } }); }, 2500);
          });
        }, id);
      }, 300);
    },
    back: function () { picked = ""; go(PARENT[view] || "home"); },
    cities: searchCity,
    pick: function (i) { var c = cities[+i]; S.city = c.name; S.lat = c.latitude; S.lon = c.longitude; S.wx = null; cities = null; cityNote = ""; save(); go("timeset"); loadWeather(); },
    update: update,
    exit: function () { tell("home", function (t) { if (t !== "ok") { try { K.appmgr.start("com.lab126.booklet.home"); } catch (e) {} } }); }
  };
  document.addEventListener("click", function (e) {
    var t = e.target, a, i;
    lastTap = ms();
    while (t && t !== document.body && t.getAttribute) {
      a = t.getAttribute("data-do");
      if (a) { i = a.indexOf(":"); (DO[i < 0 ? a : a.substr(0, i)] || Extra.DO[i < 0 ? a : a.substr(0, i)])(i < 0 ? "" : a.substr(i + 1)); return; }
      t = t.parentNode;
    }
  }, false);
  document.addEventListener("keydown", function (e) { if (e.keyCode === 13 && e.target) { if (e.target.id === "find") { DO.search(); } if (e.target.id === "city") { searchCity(); } if (e.target.id === "todo") { DO.addtodo(); } if (e.target.id === "name") { DO.savename(); } } }, false);
  try { if (K.gestures) { K.gestures.onswipe = function (d, x, y) { lastTap = ms(); if (d === "down" && !dropped && y < pageH / 5) { DO.drop(); return; } if (d === "up" && dropped) { drop(false); return; } if (view === "game" && !preview) { Extra.swipe(d); return; } if (pages > 1 && (!preview && view !== "game") && (d === "left" || d === "right")) { page = Math.max(0, Math.min(pages - 1, page + (d === "left" ? 1 : -1))); show(); } }; } } catch (e0) {}

  // The Kindle's own top bar, with its close button.
  function chrome() {
    try {
      if (K.chrome && K.chrome.isDecanterChromeEnabled) {
        K.messaging.sendMessage("com.lab126.chromebar", "configureChrome", { appId: "com.bookday.app", topNavBar: { template: "title", title: "BookDay", buttons: [{ id: "KPP_MORE", state: "enabled", handling: "system" }, { id: "KPP_CLOSE", state: "enabled", handling: "system" }] } });
      } else {
        K.messaging.sendMessage("com.lab126.pillow", "configureChrome", { appId: "com.bookday.app", searchBar: { clientParams: { profile: { name: "default", buttons: [{ id: "menu", state: "enabled", handling: "system" }] } } } });
      }
    } catch (e) {}
  }
  // Works out the page size and writes the layout in whole pixels.
  function size() {
    var w = window.innerWidth, h = window.innerHeight, d = document.documentElement.clientHeight, st = el("sizes");
    if (d && d < h && d > w) { h = d; }
    if (w === pageW && h === pageH) { return false; }
    pageW = w; pageH = h; unit = w / 100; tall = h / unit > 128;
    if (st) { st.parentNode.removeChild(st); }
    st = document.createElement("style"); st.id = "sizes"; st.type = "text/css";
    st.appendChild(document.createTextNode(STYLE.replace(/([\d.]+)u\b/g, function (m, n) { return px(n) + "px"; }))); document.getElementsByTagName("head")[0].appendChild(st);
    ink();
    el("view").style.height = Math.max(100, h - px(7) - px(12)) + "px"; el("nav").style.top = (h - px(11)) + "px";
    return true;
  }
  function fit() { if (size()) { drop(false); if (preview) { overlay(preview.kind, preview.id); } show(); note("page_" + pageW + "x" + pageH + "_text_" + (el("view").offsetWidth)); } }
  // Amazon's own sync: new books, reading places and highlights.
  function sync() {
    status(function () {
      if (state.wifi !== 2) { say(state.wifi ? "Wi-Fi is not connected yet. Try again in a moment." : "Turn aeroplane mode off first, then sync."); return; }
      tell("sync", function (t) { say(t === "ok" ? "Syncing with Amazon. New books can take a few minutes." : "The Kindle did not start the sync. Use Sync in Amazon\u2019s own menu.", 5000); });
      loadWeather();
    });
  }
  function ink() { document.body.className = (tall ? "tall" : "") + (S.ink ? " ink" + S.ink : ""); }
  function status(done) { tell("state", function (t) { try { var o = JSON.parse(t); if (o) { state = o; } } catch (e) {} strip(); if (dropped) { drop(true); } if (done) { done(); } }); }

  var started = false;
  // Runs when BookDay opens, and again each time it comes back.
  function shown() {
    quiet();
    chrome(); size(); drop(false); closeOverlay(); wait(null); opening = 0;
    if (!started) { return; }
    if (view === "detail") { view = S.start || "home"; nav(); }
    status(); loadReading(function () { loadBooks(2); });
    loadQuotes(); if (!S.wx || secs() - S.wx.at > 3600) { loadWeather(); }
    lockLater(); setTimeout(quietCheck, 15000);
  }
  if (K && K.appmgr) { K.appmgr.ongo = shown; }
  window.onresize = fit;
  // After each sleep, turn to Home. The lock screen covers the page until this is done.
  var sleeps = null, asking = false, misses = 0;
  setInterval(function () {
    if (ms() - opening < 8000) { return; }
    if (asking) { return; }
    asking = true;
    tell("naps", function (t) {
      asking = false;
      if (t === null) { misses++; if (misses === 5) { down = true; show(); } return; }
      misses = 0;
      if (down) { down = false; if (loaded) { shown(); show(); } else { begin(5); } }
      if (!/^\d+$/.test(t)) { return; }
      var slept = sleeps !== null && t !== sleeps; sleeps = t;
      if (slept && started) { if (view !== "note") { closeOverlay(); wait(null); go("home"); status(); } tell("turned/" + t); setTimeout(function () { tell("clean"); }, 1200); }
    });
  }, 1000);
  setInterval(fit, 3000); // the Kindle changes the page size a moment after opening
  window.onerror = function (m, f, l) { note("error_" + m + "_line_" + l); };
  (function tick() { var c = el("clock"); if (c) { c.innerHTML = now(); } if (el("strip") && pageW) { strip(); } if (preview && preview.kind === "dash") { Screens.draw(el("fullpic"), preview.id, lockInfo(), 1072); tell("awake/1"); if (new Date().getMinutes() % 15 === 0) { tell("clean"); } } setTimeout(tick, 60000 - ms() % 60000 + 300); }());

  shown(); nav(); strip(); show();
  function begin(tries) {
    tell("settings", function (t) {
      var k, o;
      if (t === null && tries > 0) { setTimeout(function () { begin(tries - 1); }, 1500); return; }
      try { o = JSON.parse(t); for (k in o) { if (o.hasOwnProperty(k)) { S[k] = o[k]; } } } catch (e) {}
      if (!S.fav) { S.fav = {}; } if (!S.done) { S.done = {}; } if (!S.todo) { S.todo = []; } if (!S.notes) { S.notes = []; }
      loaded = t !== null; started = true; ink(); if (S.start && S.start !== "home") { go(S.start); } shown(); show();
      if (loaded && D.version && S.version !== D.version) {
        if (/^1\.[0-8]\./.test(S.version) && !S.clean) { S.clean = 5; }
        if (S.version) { say("BookDay is now " + D.version, 3000); }
        S.version = D.version; S.newer = ""; save();
        // A new version may draw the lock screen differently, so make it again at the right size.
        if (S.lock !== "off") { lockKey = ""; setTimeout(function () { makeLock(); }, 2500); }
      }
      note("started_" + window.innerWidth + "x" + window.innerHeight);
    });
  }
  begin(5);
  setInterval(function () { loadWeather(); lockLater(); }, 3600000);
}());
