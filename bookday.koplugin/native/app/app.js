// BookDay page, running directly on the Kindle. ES5 only.
(function () {
  var D = window.BOOKDAY || { books: [], offset: 0, zone: 0 };
  var HELPER = "http://127.0.0.1:8127/", PER = 8, page = 0, helper = null, weatherWord = "not tried yet";
  var K = window.kindle;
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

  function checks() {
    var s = "<div>Test version " + esc(D.version || "") + ". This page is running without KOReader.</div>";
    s += "<div>Helper: " + (helper === null ? "checking\u2026" : helper ? "working" : "not answering") + ". Weather: " + weatherWord + ".</div>";
    el("checks").innerHTML = s;
  }

  function shelf() {
    var s = "", i, b, pages = Math.max(1, Math.ceil(D.books.length / PER));
    page = Math.max(0, Math.min(pages - 1, page));
    for (i = page * PER; i < Math.min(D.books.length, (page + 1) * PER); i++) {
      b = D.books[i];
      s += '<div class="book" data-n="' + b.n + '"><div class="pic">' + (b.cover ? '<img src="' + esc(b.cover) + '">' : "<div>" + esc(b.title) + "</div>") + '</div><div class="name">' + esc(b.title) + "</div></div>";
    }
    el("shelf").innerHTML = s || "No books found.";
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
    var now = new Date().getTime(), i, uri;
    if (now - busy < 4000) { return; }
    busy = now;
    wait("Opening\u2026"); setTimeout(function () { wait(null); }, 6000);
    get(HELPER + "open/" + n + "?" + now, 3000, function (t) {
      if (t === "ok") { return; }
      for (i = 0; i < D.books.length; i++) { if (D.books[i].n === n) { uri = D.books[i].uri; } }
      try { K.appmgr.start(uri); } catch (e) { wait("The book could not be opened"); }
    });
  }
  function amazon() { get(HELPER + "home?" + new Date().getTime(), 3000, function (t) { if (t !== "ok") { try { K.appmgr.start("app://com.lab126.booklet.home"); } catch (e) {} } }); }

  document.addEventListener("click", function (e) {
    var t = e.target, n;
    while (t && t !== document.body) {
      n = t.getAttribute && t.getAttribute("data-n");
      if (n) { open(parseInt(n, 10)); return; }
      if (t.id === "prev") { page--; shelf(); return; }
      if (t.id === "next") { page++; shelf(); return; }
      if (t.id === "amazon") { amazon(); return; }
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

  function shown() { chrome(); size(); wait(null); busy = 0; clock(); }
  if (K && K.appmgr) { K.appmgr.ongo = shown; }
  window.onresize = size;
  window.onerror = function (m, f, l) { note("error_" + m + "_line_" + l); };

  shown(); shelf(); checks(); tick();
  get(HELPER + "state?" + new Date().getTime(), 4000, function (t) {
    helper = t !== null; checks();
    note("started_" + window.innerWidth + "x" + window.innerHeight + "_books_" + D.books.length);
  });
  setTimeout(weather, 800);
  setInterval(weather, 3600000);
}());
