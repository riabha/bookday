// BookDay page, running directly on the Kindle. ES5 only.
(function () {
  var D = window.BOOKDAY || { offset: 0, zone: 0 };
  var HELPER = "http://127.0.0.1:8127/", PER = 8, page = 0, helper = null, weatherWord = "not tried yet";
  var K = window.kindle, BOOKS = [], koreader = false;
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
  function put(id, s) { el(id).innerHTML = "<span>" + esc(s) + "</span>"; }

  function size() { document.body.style.fontSize = (window.innerWidth / 100) + "px"; }

  // Loads an address and calls done(text or null, request).
  function get(url, wait, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(t) { if (!over) { over = true; done(t, x); } }
    x.onreadystatechange = function () { if (x.readyState === 4) { end(x.status === 200 ? x.responseText : null); } };
    try { x.open("GET", url, true); x.send(null); } catch (e) { end(null); }
    setTimeout(function () { end(null); }, wait);
  }
  function note(t) { get(HELPER + "note/" + t.replace(/[^A-Za-z0-9_.-]/g, "_").substr(0, 150) + "?" + new Date().getTime(), 3000, function () {}); }

  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function clock() {
    var t = new Date(new Date().getTime() + (D.offset + D.zone * 3600) * 1000);
    var h = t.getUTCHours(), m = two(t.getUTCMinutes());
    put("clock", D.h24 ? two(h) + ":" + m : (h % 12 || 12) + ":" + m + (h < 12 ? " am" : " pm"));
    put("day", DAYS[t.getUTCDay()] + ", " + t.getUTCDate() + " " + MONTHS[t.getUTCMonth()]);
  }
  function tick() { clock(); setTimeout(tick, 60000 - (new Date().getTime() + D.offset * 1000) % 60000 + 300); }

  var SKY = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog", 80: "Showers", 81: "Showers", 82: "Heavy showers", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm" };
  function sky(c) { return SKY[c] || (c < 60 ? "Drizzle" : c < 70 ? "Rain" : c < 80 ? "Snow" : "Snow showers"); }
  function weather() {
    if (D.lat === undefined) { put("weather", "Choose a city in BookDay settings for the weather"); weatherWord = "no city chosen"; checks(); return; }
    get("https://api.open-meteo.com/v1/forecast?latitude=" + D.lat + "&longitude=" + D.lon + "&current=temperature_2m,weather_code&timezone=auto" + (D.fahrenheit ? "&temperature_unit=fahrenheit" : ""), 20000, function (t, x) {
      var w = null;
      try { w = JSON.parse(t); } catch (e) { w = null; }
      if (w && w.current) {
        D.zone = w.utc_offset_seconds / 3600;
        put("weather", (D.city ? D.city + ", " : "") + Math.round(w.current.temperature_2m) + "\u00b0, " + sky(w.current.weather_code));
        weatherWord = "working"; clock();
      } else { put("weather", D.city || ""); weatherWord = "not loaded (is Wi-Fi on?)"; }
      note("weather_" + (w && w.current ? "ok" : "failed_" + x.status));
      checks();
    });
  }

  // Makes a readable title from a file name.
  var SMALL = { of: 1, the: 1, and: 1, on: 1, a: 1, to: 1, "in": 1 }, FREE = { pg2554: "Crime and Punishment", pg2701: "Moby Dick", pg58585: "The Prophet" };
  function title(file) {
    var names = D.names || {}, base = file.replace(/\.\w+$/, ""), t = base.replace(/_[A-Z0-9]{32}$/, ""), pg = /^(pg\d+)/.exec(t);
    if (names[t] || names[base]) { return names[t] || names[base]; }
    if (pg && FREE[pg[1]]) { return FREE[pg[1]]; }
    t = t.replace(/-by-.*/, "").replace(/-z-lib.*/, "").replace(/\(b-ok\.cc\)/g, "").replace(/^\[\]_*/, "").replace(/_compress$/, "").replace(/_optimize.*$/, "");
    if (t.indexOf(" ") >= 0) { t = t.replace(/^.*? - (.*)$/, "$1").replace(/_ .*$/, ""); } else { t = t.replace(/[-_]+/g, " "); }
    t = t.replace(/_/g, " ").replace(/\s+/g, " ").replace(/^\s|\s$/g, "");
    if (!/[A-Z]/.test(t)) { t = t.replace(/[^ ]+/g, function (w) { return SMALL[w] ? w : w.charAt(0).toUpperCase() + w.substr(1); }); }
    return t.charAt(0).toUpperCase() + t.substr(1);
  }
  function books(tries) {
    get(HELPER + "books?" + new Date().getTime(), 15000, function (t) {
      var list = null, i, own = D.covers || {};
      try { list = JSON.parse(t); } catch (e) { list = null; }
      if (!list) { if (tries > 0) { setTimeout(function () { books(tries - 1); }, 1500); } else if (!BOOKS.length) { el("shelf").innerHTML = "<p>The bookshelf did not load. Close BookDay and open it again.</p>"; } return; }
      for (i = 0; i < list.length; i++) {
        list[i].title = title(list[i].file);
        list[i].cover = own[list[i].title] ? D.root + "/bookday/covers/" + encodeURIComponent(own[list[i].title]) : list[i].cover ? D.root + "/system/thumbnails/" + list[i].cover : "";
      }
      BOOKS = list; shelf();
    });
  }

  function checks() {
    var s = "BookDay " + esc(D.version || "") + (helper === false ? ". The helper is not answering, so close BookDay and open it again." : "") + (weatherWord === "working" ? "" : ". Weather " + weatherWord + ".");
    el("checks").innerHTML = "<div>" + s + "</div>";
    el("remove").className = koreader ? "btn" : "btn off";
  }

  function shelf() {
    var s = "", i, b, pages = Math.max(1, Math.ceil(BOOKS.length / PER));
    page = Math.max(0, Math.min(pages - 1, page));
    for (i = page * PER; i < Math.min(BOOKS.length, (page + 1) * PER); i++) {
      b = BOOKS[i];
      s += '<div class="book" data-n="' + b.n + '"><div class="pic">' + (b.cover ? '<img src="' + esc(b.cover) + '">' : "<div>" + esc(b.title) + "</div>") + '</div><div class="name">' + esc(b.title) + "</div></div>";
    }
    el("shelf").innerHTML = s || "<p>No books found.</p>";
    el("page").innerHTML = "Page " + (page + 1) + " of " + pages;
    el("prev").className = page > 0 ? "btn" : "btn off";
    el("next").className = page < pages - 1 ? "btn" : "btn off";
  }

  function wait(text) {
    var w = el("wait");
    if (w) { w.parentNode.removeChild(w); }
    if (text) { w = document.createElement("div"); w.id = "wait"; w.innerHTML = "<span>" + esc(text) + "</span>"; document.body.appendChild(w); }
  }

  var busy = 0;
  function open(n) {
    var now = new Date().getTime();
    if (now - busy < 4000) { return; }
    busy = now;
    wait("Opening\u2026"); setTimeout(function () { wait(null); }, 6000);
    get(HELPER + "open/" + n + "?" + now, 4000, function (t) { if (t !== "ok") { wait("The book could not be opened"); } });
  }
  function amazon() { get(HELPER + "home?" + new Date().getTime(), 3000, function (t) { if (t !== "ok") { try { K.appmgr.start("app://com.lab126.booklet.home"); } catch (e) {} } }); }

  // Starts one of the helper's jobs and shows how it ends.
  function job(name, words) {
    var tries = 0;
    wait(words);
    function look() {
      get(HELPER + "status?" + new Date().getTime(), 3000, function (t) {
        tries++;
        t = (t || "").replace(/\s+$/, "");
        if ((!t || t === "working") && tries < 90) { setTimeout(look, 2000); return; }
        wait(t && t !== "working" ? t : "No answer. Try again later.");
        setTimeout(function () { wait(null); if (/^Installed/.test(t)) { window.location.reload(); } else { state(); } }, 4000);
      });
    }
    get(HELPER + name + "?" + new Date().getTime(), 5000, function (t) { if (t === "ok") { setTimeout(look, 2000); } else { wait("The helper is not answering"); setTimeout(function () { wait(null); }, 4000); } });
  }
  function ask() {
    wait("Remove KOReader and its settings?");
    el("wait").innerHTML += "<p>Your books stay. This cannot be undone. Do this after you have opened and closed a book here.</p><div class=\"btn\" id=\"no\">Keep it</div> <div class=\"btn\" id=\"yes\">Remove</div>";
  }

  document.addEventListener("click", function (e) {
    var t = e.target, n;
    while (t && t !== document.body) {
      n = t.getAttribute && t.getAttribute("data-n");
      if (n) { open(parseInt(n, 10)); return; }
      if (t.id === "prev") { page--; shelf(); return; }
      if (t.id === "next") { page++; shelf(); return; }
      if (t.id === "amazon") { amazon(); return; }
      if (t.id === "update") { job("update", "Looking for a new version\u2026"); return; }
      if (t.id === "remove") { ask(); return; }
      if (t.id === "no") { wait(null); return; }
      if (t.id === "yes") { job("remove-koreader", "Removing KOReader\u2026"); return; }
      t = t.parentNode;
    }
  }, false);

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

  function shown() { chrome(); size(); wait(null); busy = 0; clock(); if (again) { books(2); } again = true; }
  var again = false;
  if (K && K.appmgr) { K.appmgr.ongo = shown; }
  window.onresize = size;
  window.onerror = function (m, f, l) { note("error_" + m + "_line_" + l); };

  function state(done) {
    get(HELPER + "state?" + new Date().getTime(), 4000, function (t) {
      helper = t !== null;
      try { koreader = JSON.parse(t).koreader === 1; } catch (e) { koreader = false; }
      checks(); if (done) { done(); }
    });
  }

  shown(); checks(); tick(); books(5);
  state(function () { note("started_" + window.innerWidth + "x" + window.innerHeight); });
  setTimeout(weather, 800);
  setInterval(weather, 3600000);
}());
