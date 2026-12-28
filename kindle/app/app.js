// BookDay, running directly on the Kindle. ES5 only.
(function () {
  var D = window.BOOKDAY || {}, HELPER = "http://127.0.0.1:8127/", K = window.kindle;
  var BOOKS = [], LOG = [], QUOTES = [], loaded = false, helper = null;
  var state = { battery: -1, light: -1, wifi: 0 }, view = "home", page = 0, pages = 1, filter = "All", find = "", detail = null, cities = null, cityNote = "", lastTap = 0;
  // S is kept by the helper in settings.json. The first values come from data.js.
  var S = { city: D.city || "", lat: D.lat, lon: D.lon, zone: D.zone || 0, offset: 0, h24: !!D.h24, fahrenheit: !!D.fahrenheit, goal: 20, lock: "calendar", sort: "Recent", fav: {}, done: {}, wx: null };

  var pageW = 0, pageH = 0, unit = 10, tall = false;
  function px(n) { return n > 0 ? Math.max(1, Math.round(n * unit)) : 0; }
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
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
  function loadWeather() {
    if (S.lat === undefined) { return; }
    ask("https://api.open-meteo.com/v1/forecast?latitude=" + S.lat + "&longitude=" + S.lon + "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&forecast_days=7&timezone=auto" + (S.fahrenheit ? "&temperature_unit=fahrenheit" : ""), 25000, function (t, x) {
      var w = null, d, i, old = S.zone, at;
      try { w = JSON.parse(t); } catch (e) { w = null; }
      if (!w || !w.current || !w.daily) { note("weather_failed_" + x.status); return; }
      S.zone = w.utc_offset_seconds / 3600;
      function hour(s) { s = s.substr(11).split(":"); return clockText(+s[0], +s[1]); }
      d = w.daily; at = { at: secs(), temp: Math.round(w.current.temperature_2m), sky: sky(w.current.weather_code), days: [] };
      for (i = 0; i < d.time.length; i++) { at.days.push({ n: Math.floor(Date.UTC(+d.time[i].substr(0, 4), +d.time[i].substr(5, 2) - 1, +d.time[i].substr(8, 2)) / 86400000), sky: sky(d.weather_code[i]), high: Math.round(d.temperature_2m_max[i]), low: Math.round(d.temperature_2m_min[i]), rise: hour(d.sunrise[i]), set: hour(d.sunset[i]) }); }
      S.wx = at; save();
      if (S.zone !== old) { tell("zone", null, String(Math.round(S.zone * 3600 + S.offset))); }
      if (view === "home" || view === "today") { show(); }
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
  function lockInfo() { var t = local(secs()); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), day: DAYS[t.getUTCDay()], month: MONTHS[t.getUTCMonth()], city: S.city, wx: weather(), quote: quote(), reading: stats(), book: BOOKS.length && BOOKS[0].opened ? BOOKS[0].title : "" }; }
  var lockKey = "";
  // Drawing takes a moment, so it waits until nobody has tapped for a while, and only when something changed.
  function lockLater() {
    setTimeout(function () {
      var c, k, canvas, png;
      if (ms() - lastTap < 12000) { lockLater(); return; }
      if (S.lock === "off") { return; }
      c = lockInfo(); k = [S.lock, c.y, c.m, c.d, c.wx ? c.wx.temp + c.wx.sky : "", S.lock === "reading" || S.lock === "mix" ? c.reading.week + c.book : "", QUOTES.length].join("|");
      if (k === lockKey) { return; }
      lockKey = k;
      try { canvas = document.createElement("canvas"); Screens.draw(canvas, S.lock, c, 1072); png = canvas.toDataURL("image/png"); } catch (e) { png = ""; }
      if (png.indexOf("data:image/png;base64,") === 0) { tell("lock/day", function (t) { note("lock_" + S.lock + "_" + (t === "ok" ? "ready" : "not_saved")); }, png.substr(22)); } else { note("lock_drawing_not_possible"); }
    }, 6000);
  }

  // ---- Pages ----
  function btn(act, word, on) { return '<div class="btn' + (on ? " on" : "") + '" data-do="' + act + '"><span>' + esc(word) + "</span></div>"; }
  function pic(b, act) {
    var mark = S.done[b.key] ? "Read" : S.fav[b.key] ? "\u2665" : "";
    return '<div class="pic" data-do="' + act + '">' + (b.cover ? '<img src="' + esc(b.cover) + '">' : "<p>" + esc(b.title) + "</p>") + (mark ? "<i><span>" + mark + "</span></i>" : "") + "</div>";
  }
  function book(b, i, last) { return '<div class="book' + (last ? " last" : "") + '">' + pic(b, "open:" + b.n) + '<div class="name" data-do="detail:' + b.n + '"><p>' + esc(b.title) + "</p></div></div>"; }
  function turner() { return pages < 2 ? "" : '<div class="right">' + (page > 0 ? btn("page:-1", "Back") : "") + '<span class="s">' + (page + 1) + " of " + pages + "</span>&nbsp;&nbsp;" + (page < pages - 1 ? btn("page:1", "More") : "") + "</div>"; }
  function bare() { return turner().replace(/^<div class="right">|<\/div>$/g, ""); }
  function clip(list, n) { pages = Math.max(1, Math.ceil(list.length / n)); page = Math.max(0, Math.min(pages - 1, page)); return list.slice(page * n, (page + 1) * n); }
  function goal(r) { return '<p class="s">' + (r.today >= S.goal ? "Goal reached: " + r.today + " minutes today" : "Today " + r.today + " of " + S.goal + " minutes") + (r.streak > 1 ? ", " + r.streak + " days in a row" : "") + '</p><div class="bar"><div style="width:' + Math.min(100, Math.round(r.today / S.goal * 100)) + '%"></div></div>'; }

  var P = {};
  P.home = function () {
    var t = local(secs()), w = weather(), b = BOOKS[0], s, i, r = stats();
    s = '<p class="a" id="clock">' + now() + '</p><p class="t">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + '</p><p class="s">' + (w ? esc(S.city) + ", " + w.temp + "\u00b0, " + w.sky : S.lat === undefined ? "Choose your city in Settings" : esc(S.city)) + '</p><div class="line"></div>';
    if (!b) { return s + '<p class="t">' + (helper === null ? "Loading your books\u2026" : helper ? "No books found." : "The books did not load. Close BookDay and open it again.") + "</p>"; }
    i = readFor(b.key);
    s += '<div class="card"><div class="big">' + pic(b, "open:" + b.n) + '</div><div class="words"><p class="s">' + (b.opened ? "Continue reading" : "Start reading") + '</p><div class="two"><p class="b">' + esc(b.title) + '</p></div><p class="s">' + (b.opened ? "Opened " + ago(b.opened) + (i ? ", " + minutes(i) + " so far" : "") : "Not opened yet") + '</p><div class="gap"></div>' + btn("open:" + b.n, b.opened ? "Continue" : "Open") + btn("detail:" + b.n, "Details") + '</div></div><div class="gap"></div>' + goal(r) + '<div class="gap"></div>';
    for (i = 1; i < 5 && i < BOOKS.length; i++) { s += tall ? book(BOOKS[i], i, i === 4) : '<div class="book' + (i === 4 ? " last" : "") + '">' + pic(BOOKS[i], "open:" + BOOKS[i].n) + "</div>"; }
    return s;
  };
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
    b = l.length; l = clip(l, 8);
    for (i = 0; i < l.length; i++) { s += book(l[i], i, i % 4 === 3) + (i === 3 ? '<div class="clear"></div>' : ""); }
    if (!b) { s += '<p class="t">' + (f ? "No title has \u201c" + esc(find) + "\u201d." : filter === "Favourites" ? "Tap a book\u2019s name, then Add to favourites." : filter === "Finished" ? "Tap a book\u2019s name, then Mark as finished." : "Nothing here yet.") + "</p>"; }
    return s.replace('<span id="turn"></span>', pages > 1 ? bare() : '<span class="s">' + b + (b === 1 ? " book" : " books") + "</span>");
  };
  P.detail = function () {
    var b = detail, i = readFor(b.key), n = 0, j;
    for (j = 0; j < QUOTES.length; j++) { if (QUOTES[j].title === b.title) { n++; } }
    return '<div class="gap"></div><div class="card"><div class="big">' + pic(b, "open:" + b.n) + '</div><div class="words"><p class="b">' + esc(b.title) + '</p><div class="gap"></div><p class="s">' + (b.opened ? "Opened " + ago(b.opened) : "Not opened from BookDay yet") + '</p><p class="s">' + (i ? "Read for " + minutes(i) : "No reading time yet") + '</p><p class="s">Added ' + ago(b.added) + "</p>" + (n ? '<p class="s">' + n + (n === 1 ? " highlight" : " highlights") + "</p>" : "") + '</div></div><div class="gap"></div><div class="gap"></div>' +
      btn("open:" + b.n, "Open") + btn("fav", S.fav[b.key] ? "Remove from favourites" : "Add to favourites") + '<div class="gap"></div>' + btn("done", S.done[b.key] ? "Mark as not finished" : "Mark as finished") + btn("go:books", "Back");
  };
  P.today = function () {
    var t = local(secs()), w = weather(), r = stats(), most = 1, i, q = quote(), s;
    s = '<p class="h">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + "</p>";
    s += w ? '<p class="t">' + w.temp + "\u00b0, " + w.sky + ". High " + w.high + "\u00b0, low " + w.low + '\u00b0</p><p class="s">Sunrise ' + w.rise + ", sunset " + w.set + (w.days[1] ? ". Tomorrow " + w.days[1].sky.toLowerCase() + ", " + w.days[1].high + "\u00b0" : "") + "</p>" : '<p class="s">The weather appears when Wi-Fi is on.</p>';
    s += '<div class="line"></div><p class="b">My reading</p>' + goal(r) + '<div class="gap"></div><div class="week">';
    for (i = 0; i < 7; i++) { most = Math.max(most, r.days[i].min); }
    for (i = 0; i < 7; i++) { s += '<div><b class="' + (i === 6 ? "on" : "") + '" style="height:' + px(Math.max(0.3, r.days[i].min / most * 12)) + 'px"></b><p>' + r.days[i].day.substr(0, 3) + "</p></div>"; }
    s += '</div><p class="s">' + r.week + " minutes in 7 days, " + minutes(r.all) + ' in all</p><div class="line"></div>';
    s += q ? '<p class="quote">\u201c' + esc(q.text.length > 230 ? q.text.substr(0, 230) + "\u2026" : q.text) + '\u201d</p><p class="s">' + esc(q.title) + '</p><div class="gap"></div>' : '<p class="s">Highlight a line in a book and it will appear here.</p><div class="gap"></div>';
    return s + (QUOTES.length ? btn("go:quotes", "All highlights") : "");
  };
  P.quotes = function () {
    var l, i, s = '<div class="right">' + (QUOTES.length > 5 ? '<span id="turn"></span>' : "") + btn("go:today", "Close") + '</div><p class="h">Highlights</p>', q;
    l = clip(QUOTES, 5);
    for (i = 0; i < l.length; i++) { q = l[i]; s += '<div class="line"></div><p class="t">' + esc(q.text.length > 150 ? q.text.substr(0, 150) + "\u2026" : q.text) + '</p><p class="s one">' + esc(q.title) + "</p>"; }
    return s.replace('<span id="turn"></span>', bare());
  };
  function row(name, about, val) { return '<div class="row"><p class="t">' + name + '</p><p class="s">' + about + '</p><div class="val">' + val + "</div></div>"; }
  P.settings = function () {
    var name = S.lock === "off" ? "Amazon\u2019s own" : S.lock === "mix" ? "One each day" : "", i;
    for (i = 0; i < Screens.list.length; i++) { if (Screens.list[i].id === S.lock) { name = Screens.list[i].name; } }
    return '<p class="h">Settings</p>' + row("Lock screen", "What you see when the Kindle sleeps", btn("go:locks", name)) + row("City", "For the weather, sunrise and time", btn("go:city", S.city || "Choose")) + row("New version", "You have BookDay " + esc(D.version || ""), btn("update", "Check")) + row("Exit", "Go to the Amazon home page", btn("exit", "Exit BookDay")) +
      row("Reading goal", "Minutes a day", btn("goal", S.goal + " min")) + row("Clock", "How times are written", btn("h24", S.h24 ? "24-hour" : "12-hour")) + row("Temperature", "Degrees", btn("deg", S.fahrenheit ? "Fahrenheit" : "Celsius")) + row("Full screen", "Hides Amazon\u2019s bar at the top", btn("full", S.full === false ? "Off" : "On")) + row("Problem report", "What BookDay did last", btn("go:report", "Open"));
  };
  P.locks = function () {
    var s = '<div class="right">' + btn("lock:off", "Amazon\u2019s own", S.lock === "off") + btn("go:settings", "Close") + '</div><p class="h">Lock screen</p><div class="gap"></div>', i, l = Screens.list;
    for (i = 0; i <= l.length; i++) { s += '<div class="face' + (i % 4 === 3 ? " last" : "") + (S.lock === (l[i] ? l[i].id : "mix") ? " on" : "") + '" data-do="lock:' + (l[i] ? l[i].id : "mix") + '"><canvas id="face' + i + '"></canvas><p>' + (l[i] ? l[i].name : "One each day") + "</p></div>" + (i === 3 ? '<div class="clear"></div>' : ""); }
    return s;
  };
  P.locks.after = function () {
    var i, l = Screens.list, c = lockInfo(), g, v;
    for (i = 0; i < l.length; i++) { Screens.draw(el("face" + i), l[i].id, c, 268); }
    v = el("face" + i); v.width = 268; v.height = 362; g = v.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 268, 362); g.fillStyle = "#000"; g.textAlign = "center"; g.font = "bold 60px BD, serif"; g.fillText("1 2 3", 134, 200);
  };
  P.city = function () {
    var s = '<div class="right">' + btn("go:settings", "Close") + '</div><p class="h">Your city</p><div class="gap"></div><div class="find"><input id="city" type="text" placeholder="City name"></div>' + btn("cities", "Search") + '<div class="gap"></div><p class="s">' + esc(cityNote) + "</p>", i;
    for (i = 0; cities && i < cities.length; i++) { s += '<div class="row" data-do="pick:' + i + '"><p class="t">' + esc(cities[i].name) + '</p><p class="s">' + esc((cities[i].admin1 ? cities[i].admin1 + ", " : "") + (cities[i].country || "")) + "</p></div>"; }
    return s;
  };
  P.report = function () { return '<div class="right">' + btn("go:settings", "Close") + '</div><p class="h">Problem report</p><p class="s">Send a photo of this page if something goes wrong.</p><div class="line"></div><div class="report" id="report"><p>Loading\u2026</p></div>'; };
  P.report.after = function () { tell("report", function (t) { var l = (t || "Nothing yet").replace(/\s+$/, "").split("\n").slice(-18), i, s = "<p>Page " + window.innerWidth + " by " + window.innerHeight + "</p>"; for (i = 0; i < l.length; i++) { s += "<p>" + esc(l[i].substr(0, 110)) + "</p>"; } if (el("report")) { el("report").innerHTML = s; } }); };

  var TABS = [["home", "Home"], ["books", "Books"], ["today", "Today"], ["settings", "Settings"]], UNDER = { detail: "books", quotes: "today", locks: "settings", city: "settings", report: "settings" };
  function icon(i) {
    var c = el("icon" + i), g = c.getContext("2d"), k;
    c.width = 60; c.height = 60; g.lineWidth = 4; g.strokeStyle = "#000"; g.fillStyle = "#000"; g.lineJoin = "round"; g.lineCap = "round"; g.beginPath();
    if (i === 0) { g.moveTo(8, 30); g.lineTo(30, 9); g.lineTo(52, 30); g.moveTo(14, 26); g.lineTo(14, 52); g.lineTo(46, 52); g.lineTo(46, 26); g.moveTo(25, 52); g.lineTo(25, 37); g.lineTo(35, 37); g.lineTo(35, 52); }
    else if (i === 1) { g.moveTo(30, 16); g.quadraticCurveTo(18, 9, 6, 12); g.lineTo(6, 47); g.quadraticCurveTo(18, 44, 30, 51); g.quadraticCurveTo(42, 44, 54, 47); g.lineTo(54, 12); g.quadraticCurveTo(42, 9, 30, 16); g.lineTo(30, 51); }
    else if (i === 2) { g.moveTo(8, 14); g.lineTo(52, 14); g.lineTo(52, 52); g.lineTo(8, 52); g.closePath(); g.moveTo(8, 26); g.lineTo(52, 26); g.moveTo(20, 7); g.lineTo(20, 18); g.moveTo(40, 7); g.lineTo(40, 18); }
    else { for (k = 0; k < 3; k++) { g.moveTo(8, 14 + k * 16); g.lineTo(52, 14 + k * 16); } }
    g.stroke();
    if (i === 3) { for (k = 0; k < 3; k++) { g.beginPath(); g.arc([38, 20, 32][k], 14 + k * 16, 6, 0, Math.PI * 2, false); g.fill(); } }
  }
  function nav() {
    var s = "", i, on = UNDER[view] || view;
    for (i = 0; i < 4; i++) { s += '<div class="' + (TABS[i][0] === on ? "on" : "") + '" data-do="go:' + TABS[i][0] + '"><canvas id="icon' + i + '"></canvas><p>' + TABS[i][1] + "</p></div>"; }
    el("nav").innerHTML = s; for (i = 0; i < 4; i++) { icon(i); }
  }
  function strip() {
    el("strip").innerHTML = '<p class="l">' + (view === "home" ? "BookDay" : now()) + '</p><div class="grip"></div><p class="r">' + (state.wifi === 2 ? "Wi-Fi &nbsp; " : "") + (state.battery >= 0 ? state.battery + "%" : "") + "</p>";
  }
  // The drop-down menu: tap or swipe down at the top of any page.
  var TILES = [["wifi", "Wi-Fi"], ["sleep", "Sleep"], ["clean", "Clean screen"], ["find", "Find a book"], ["locks", "Lock screen"], ["kindle", "Kindle settings"], ["amazon", "Amazon home"], ["exit", "Exit"]];
  function glyph(c, id, white) {
    var g = c.getContext("2d"), i, P2 = Math.PI * 2;
    c.width = 72; c.height = 72; g.lineWidth = 5; g.strokeStyle = g.fillStyle = white ? "#fff" : "#000"; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    if (id === "wifi") { for (i = 1; i < 4; i++) { g.moveTo(36 + 16 * i * Math.cos(Math.PI * 1.25), 58 + 16 * i * Math.sin(Math.PI * 1.25)); g.arc(36, 58, 16 * i, Math.PI * 1.25, Math.PI * 1.75, false); } g.stroke(); g.beginPath(); g.arc(36, 57, 5, 0, P2, false); g.fill(); return; }
    if (id === "sleep") { g.arc(36, 36, 25, Math.PI * 0.12, Math.PI * 1.38, false); g.quadraticCurveTo(26, 44, 59, 45); g.fill(); return; }
    if (id === "clean") { g.arc(36, 36, 22, Math.PI * 0.25, Math.PI * 1.75, false); g.stroke(); g.beginPath(); g.moveTo(40, 21); g.lineTo(53, 21); g.lineTo(53, 8); g.stroke(); return; }
    if (id === "find") { g.arc(31, 31, 18, 0, P2, false); g.moveTo(45, 45); g.lineTo(61, 61); g.stroke(); return; }
    if (id === "locks") { g.rect(16, 33, 40, 28); g.moveTo(24, 33); g.lineTo(24, 24); g.arc(36, 24, 12, Math.PI, P2, false); g.lineTo(48, 33); g.stroke(); return; }
    if (id === "kindle") { g.arc(36, 36, 11, 0, P2, false); for (i = 0; i < 8; i++) { g.moveTo(36 + 19 * Math.cos(i * P2 / 8), 36 + 19 * Math.sin(i * P2 / 8)); g.lineTo(36 + 27 * Math.cos(i * P2 / 8), 36 + 27 * Math.sin(i * P2 / 8)); } g.stroke(); return; }
    if (id === "amazon") { g.moveTo(10, 36); g.lineTo(36, 11); g.lineTo(62, 36); g.moveTo(18, 31); g.lineTo(18, 61); g.lineTo(54, 61); g.lineTo(54, 31); g.stroke(); return; }
    g.moveTo(38, 12); g.lineTo(14, 12); g.lineTo(14, 60); g.lineTo(38, 60); g.moveTo(28, 36); g.lineTo(60, 36); g.moveTo(49, 25); g.lineTo(60, 36); g.lineTo(49, 47); g.stroke();
  }
  function drop(on) {
    var d = el("drop"), h = el("shade"), t = local(secs()), w = weather(), s, i, b = BOOKS[0];
    dropped = on;
    if (!on) { if (d) { d.parentNode.removeChild(d); h.parentNode.removeChild(h); } return; }
    if (!d) { h = document.createElement("div"); h.id = "shade"; h.style.height = pageH + "px"; h.setAttribute("data-do", "undrop"); document.body.appendChild(h); d = document.createElement("div"); d.id = "drop"; document.body.appendChild(d); }
    s = '<div class="right"><p class="t">' + (state.battery >= 0 ? "Battery " + state.battery + "%" : "") + '</p><p class="s">' + (state.wifi === 2 ? "Wi-Fi connected" : state.wifi ? "Wi-Fi on, not connected" : "Wi-Fi off") + '</p></div><p class="b">' + now() + '</p><p class="s">' + DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()] + (w ? ", " + w.temp + "\u00b0" : "") + '</p><div class="gap"></div>';
    for (i = 0; i < 8; i++) { s += '<div class="tile' + (i % 4 === 3 ? " last" : "") + (i === 0 && state.wifi ? " on" : "") + '" data-do="tile:' + TILES[i][0] + '"><canvas id="tile' + i + '"></canvas><p>' + TILES[i][1] + "</p></div>"; }
    s += '<div class="clear"></div>';
    if (state.light >= 0) {
      s += '<p class="s">Light ' + state.light + '</p><div class="slide"><div class="btn" data-do="light:-1"><span>\u2212</span></div>';
      for (i = 1; i <= 24; i++) { s += '<div class="cell' + (i <= state.light ? " on" : "") + '" data-do="lightat:' + i + '"></div>'; }
      s += '<div class="btn plus" data-do="light:1"><span>+</span></div></div>';
    }
    if (b) { s += '<div class="gap"></div><div class="right">' + btn("open:" + b.n, "Continue") + '</div><p class="s">' + (b.opened ? "Reading now" : "Next book") + '</p><p class="t one" style="width:' + px(62) + 'px">' + esc(b.title) + "</p>"; }
    d.innerHTML = s + '<div class="close" data-do="undrop"><div></div></div>';
    for (i = 0; i < 8; i++) { glyph(el("tile" + i), TILES[i][0], i === 0 && state.wifi); }
  }

  function show() {
    var a = document.activeElement;
    if (a && a.tagName === "INPUT" && el(a.id)) { return; } // do not disturb typing
    try { el("view").innerHTML = P[view](); if (P[view].after) { P[view].after(); } } catch (e) { note("page_" + view + "_" + e.message); el("view").innerHTML = '<p class="t">This page had a problem. ' + esc(e.message) + "</p>"; }
  }
  function go(v) { drop(false); var a = document.activeElement; if (a && a.blur && a.tagName === "INPUT") { a.blur(); } view = v; page = 0; nav(); strip(); show(); }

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
  function searchCity() {
    var v = el("city").value.replace(/^\s+|\s+$/g, "");
    if (!v) { return; }
    el("city").blur(); cities = null; cityNote = "Searching\u2026"; show();
    ask("https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=" + encodeURIComponent(v), 25000, function (t) {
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
    page: function (n) { page += +n; show(); },
    filter: function (f) { filter = f; page = 0; show(); },
    search: function () { find = el("find").value.replace(/^\s+|\s+$/g, ""); el("find").blur(); page = 0; show(); },
    clear: function () { find = ""; filter = "All"; if (el("find")) { el("find").blur(); } show(); },
    sort: function () { S.sort = { Recent: "Title", Title: "Newest", Newest: "Recent" }[S.sort] || "Recent"; page = 0; save(); show(); },
    fav: function () { if (S.fav[detail.key]) { delete S.fav[detail.key]; } else { S.fav[detail.key] = 1; } save(); show(); },
    done: function () { if (S.done[detail.key]) { delete S.done[detail.key]; } else { S.done[detail.key] = secs(); } save(); show(); },
    goal: function () { var l = [10, 15, 20, 30, 45, 60, 90], i = 0; while (i < l.length && l[i] <= S.goal) { i++; } S.goal = l[i % l.length]; save(); show(); },
    h24: function () { S.h24 = !S.h24; save(); show(); loadWeather(); },
    deg: function () { S.fahrenheit = !S.fahrenheit; S.wx = null; save(); show(); loadWeather(); },
    drop: function () { drop(true); status(); },
    undrop: function () { drop(false); },
    light: function (n) { state.light = Math.max(0, Math.min(24, state.light + +n)); tell("light/" + state.light); drop(true); },
    lightat: function (n) { state.light = +n; tell("light/" + n); drop(true); },
    full: function () { S.full = S.full === false; tell("full/" + (S.full ? 1 : 0)); save(); show(); },
    tile: function (id) {
      if (id === "wifi") { state.wifi = state.wifi ? 0 : 1; tell("wifi/" + state.wifi); drop(true); setTimeout(function () { status(function () { if (state.wifi === 2) { loadWeather(); } }); }, 9000); return; }
      drop(false);
      if (id === "sleep") { tell("sleep"); } else if (id === "clean") { setTimeout(function () { tell("clean"); }, 400); } else if (id === "find") { go("books"); filter = "Search"; show(); if (el("find")) { el("find").focus(); } } else if (id === "locks") { go("locks"); } else if (id === "kindle") { tell("kindle-settings"); } else { DO.exit(); }
    },
    lock: function (v) { S.lock = v; lockKey = ""; save(); show(); if (v === "off") { tell("lock/off", null, "x"); } else { tell("lock/standard", null, "x"); lockLater(); } },
    cities: searchCity,
    pick: function (i) { var c = cities[+i]; S.city = c.name; S.lat = c.latitude; S.lon = c.longitude; S.wx = null; cities = null; cityNote = ""; save(); go("settings"); loadWeather(); },
    update: update,
    exit: function () { tell("home", function (t) { if (t !== "ok") { try { K.appmgr.start("app://com.lab126.booklet.home"); } catch (e) {} } }); }
  };
  document.addEventListener("click", function (e) {
    var t = e.target, a, i;
    lastTap = ms();
    while (t && t !== document.body && t.getAttribute) {
      a = t.getAttribute("data-do");
      if (a) { i = a.indexOf(":"); DO[i < 0 ? a : a.substr(0, i)](i < 0 ? "" : a.substr(i + 1)); return; }
      t = t.parentNode;
    }
  }, false);
  document.addEventListener("keydown", function (e) { if (e.keyCode === 13 && e.target) { if (e.target.id === "find") { DO.search(); } if (e.target.id === "city") { searchCity(); } } }, false);
  try { if (K.gestures) { K.gestures.onswipe = function (d, x, y) { lastTap = ms(); if (d === "down" && !dropped && y < pageH / 5) { DO.drop(); return; } if (d === "up" && dropped) { drop(false); return; } if (pages > 1 && (view === "books" || view === "quotes") && (d === "left" || d === "right")) { page = Math.max(0, Math.min(pages - 1, page + (d === "left" ? 1 : -1))); show(); } }; } } catch (e0) {}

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
    document.body.className = tall ? "tall" : "";
    el("view").style.height = Math.max(100, h - px(7) - px(12)) + "px"; el("nav").style.top = (h - px(11)) + "px";
    return true;
  }
  function fit() { if (size()) { drop(false); show(); note("page_" + pageW + "x" + pageH + "_text_" + (el("view").offsetWidth)); } }
  function status(done) { tell("state", function (t) { try { state = JSON.parse(t); } catch (e) {} strip(); if (dropped) { drop(true); } if (done) { done(); } }); }

  var started = false;
  // Runs when BookDay opens, and again each time it comes back.
  function shown() {
    chrome(); size(); drop(false); wait(null); opening = 0;
    if (!started) { return; }
    if (view === "detail") { view = "home"; nav(); }
    status(); loadReading(function () { loadBooks(2); });
    loadQuotes(); if (!S.wx || secs() - S.wx.at > 3600) { loadWeather(); }
    lockLater();
  }
  if (K && K.appmgr) { K.appmgr.ongo = shown; }
  window.onresize = fit;
  setInterval(fit, 3000); // the Kindle changes the page size a moment after opening
  window.onerror = function (m, f, l) { note("error_" + m + "_line_" + l); };
  (function tick() { var c = el("clock"); if (c) { c.innerHTML = now(); } if (el("strip") && pageW) { strip(); } setTimeout(tick, 60000 - ms() % 60000 + 300); }());

  shown(); nav(); strip(); show();
  function begin(tries) {
    tell("settings", function (t) {
      var k, o;
      if (t === null && tries > 0) { setTimeout(function () { begin(tries - 1); }, 1500); return; }
      try { o = JSON.parse(t); for (k in o) { if (o.hasOwnProperty(k)) { S[k] = o[k]; } } } catch (e) {}
      if (!S.fav) { S.fav = {}; } if (!S.done) { S.done = {}; }
      loaded = t !== null; started = true; shown(); show();
      note("started_" + window.innerWidth + "x" + window.innerHeight);
    });
  }
  begin(5);
  setInterval(function () { loadWeather(); lockLater(); }, 3600000);
}());
