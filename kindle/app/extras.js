// More apps: notes, my words, world clock, timer, converter, 2048 and a random book. ES5 only.
window.Extras = function (A) {
  var P = A.P, S = A.S, esc = A.esc, btn = A.btn, el = A.el, DO = {}, gap = '<div class="gap"></div>';
  function ms() { return new Date().getTime(); }
  function trim(s) { return s.replace(/^\s+|\s+$/g, ""); }

  // ---- Notes ----
  var open = -1;
  P.notes = function () {
    var i, l = [], s = '<div class="right">' + btn("newnote", "New note") + '</div>' + A.head("Notes") + gap;
    for (i = S.notes.length - 1; i >= 0; i--) { l.push(i); }
    if (!l.length) { s += '<p class="t">No notes yet.</p>'; }
    l = A.clip(l, A.isTall() ? 10 : 8);
    for (i = 0; i < l.length; i++) { s += '<div class="row" data-do="note:' + l[i] + '"><p class="t one">' + esc(S.notes[l[i]].t.split("\n")[0] || "Empty note") + '</p><p class="s">Changed ' + A.ago(S.notes[l[i]].at) + "</p></div>"; }
    return s + A.pager();
  };
  P.note = function () { return '<div class="right">' + btn("asknote", "Delete") + btn("savenote", "Save") + '</div>' + A.head("Note") + gap + '<div class="paper"><textarea id="note" placeholder="Write here">' + esc(S.notes[open] ? S.notes[open].t : "") + "</textarea></div>"; };
  DO.newnote = function () { if (S.notes.length >= 100) { A.say("There is room for 100 notes. Delete one first."); return; } S.notes.push({ t: "", at: A.secs() }); open = S.notes.length - 1; A.go("note"); };
  DO.note = function (i) { open = +i; A.go("note"); };
  DO.savenote = function () { var t = trim(el("note").value).substr(0, 4000); el("note").blur(); if (t) { S.notes[open] = { t: t, at: A.secs() }; } else { S.notes.splice(open, 1); } A.save(); A.go("notes"); };
  DO.asknote = function () { S.notes.splice(open, 1); A.save(); A.go("notes"); A.say("Note deleted.", 1500); };

  // ---- My words: single words you highlighted while reading ----
  P.words = function () {
    var q = A.quotes(), l = [], seen = {}, i, w, s;
    for (i = 0; i < q.length; i++) { w = trim(q[i].text.replace(/^[^A-Za-z\u00c0-\u077f]+|[^A-Za-z\u00c0-\u077f]+$/g, "")); if (w && w.indexOf(" ") < 0 && !seen[w.toLowerCase()]) { seen[w.toLowerCase()] = 1; l.push({ w: w, b: q[i].title }); } }
    s = A.head("My words") + '<p class="s">' + l.length + (l.length === 1 ? " word" : " words") + " you highlighted while reading</p>" + gap;
    l = A.clip(l, A.isTall() ? 10 : 8);
    for (i = 0; i < l.length; i++) { s += '<div class="row"><p class="t">' + esc(l[i].w) + '</p><p class="s one">' + esc(l[i].b) + "</p></div>"; }
    return s + (l.length ? "" : '<p class="t">Highlight a single word in a book and it will appear here.</p>') + A.pager();
  };

  // ---- World clock ----
  P.world = function () { var l = window.Screens.places(A.secs() * 1000, S.h24), i, s = A.head("World clock"); for (i = 0; i < Math.min(l.length, A.isTall() ? 10 : 9); i++) { s += A.row(l[i].name, l[i].day + (l[i].night ? ", night" : ""), '<p class="b">' + l[i].time + "</p>"); } return s; };

  // ---- Timer: for reading, tea or a talk ----
  var ends = 0, length = 20, ring = null;
  function left() { var s = ends ? Math.max(0, Math.round((ends - ms()) / 1000)) : length * 60; return (s >= 60 && ends && s % 60 ? Math.ceil(s / 60) : Math.round(s / 60)) + " min"; }
  P.timer = function () { return A.head("Timer") + gap + '<p class="huge">' + left() + "</p>" + gap + (ends ? btn("stoptimer", "Stop") : btn("mins:5", "5") + btn("mins:10", "10") + btn("mins:20", "20") + btn("mins:30", "30") + btn("mins:45", "45") + btn("mins:60", "60") + gap + gap + btn("starttimer", "Start")) + gap + '<p class="s">The time shows in whole minutes. A message appears at the end, while BookDay is open.</p>'; };
  DO.mins = function (n) { length = +n; A.show(); };
  DO.starttimer = function () { ends = ms() + length * 60000; ring = setInterval(function () { if (ms() >= ends) { DO.stoptimer(); A.tell("clean"); setTimeout(function () { A.say("Time is up", 20000); }, 600); } else { A.tell("awake/1"); if (A.view() === "timer") { A.show(); } } }, 30000); A.tell("awake/1"); A.show(); };
  DO.stoptimer = function () { clearInterval(ring); ends = 0; A.tell("awake/0"); if (A.view() === "timer") { A.show(); } };

  // ---- Converter ----
  var KINDS = [["Length", ["m", 1], ["cm", 0.01], ["mm", 0.001], ["km", 1000], ["in", 0.0254], ["ft", 0.3048], ["yd", 0.9144], ["mi", 1609.344]], ["Weight", ["kg", 1], ["g", 0.001], ["t", 1000], ["lb", 0.45359237], ["oz", 0.028349523125]], ["Area", ["m\u00b2", 1], ["ft\u00b2", 0.09290304], ["acre", 4046.8564224], ["ha", 10000], ["km\u00b2", 1000000]], ["Volume", ["L", 1], ["mL", 0.001], ["m\u00b3", 1000], ["ft\u00b3", 28.316846592], ["US gal", 3.785411784]], ["Stress", ["kPa", 1], ["MPa", 1000], ["psi", 6.894757293], ["bar", 100], ["atm", 101.325]], ["Force", ["kN", 1], ["N", 0.001], ["kgf", 0.00980665], ["lbf", 0.0044482216153]], ["Temp", ["\u00b0C", 1], ["\u00b0F", 1], ["K", 1]]];
  var kind = 0, from = 1, num = "1";
  function kelvin(v, u) { return u === "\u00b0C" ? v + 273.15 : u === "\u00b0F" ? (v - 32) * 5 / 9 + 273.15 : v; }
  function unkelvin(v, u) { return u === "\u00b0C" ? v - 273.15 : u === "\u00b0F" ? (v - 273.15) * 9 / 5 + 32 : v; }
  P.convert = function () {
    var k = KINDS[kind], i, v = parseFloat(num), r, s = A.head("Converter") + '<div class="tabs">';
    for (i = 0; i < KINDS.length; i++) { s += btn("kind:" + i, KINDS[i][0], i === kind); }
    s += "</div>" + gap + '<div class="find"><input id="amount" type="text" value="' + esc(num) + '"></div>' + btn("convert", "Convert") + gap;
    for (i = 1; i < k.length; i++) { r = kind === 6 ? unkelvin(kelvin(v, k[from][0]), k[i][0]) : v * k[from][1] / k[i][1]; s += '<div class="row thin"><p class="t">' + (isFinite(r) ? +r.toPrecision(7) : "\u2013") + " " + k[i][0] + '</p><div class="val">' + (i === from ? btn("unit:" + i, "From", true) : btn("unit:" + i, "Use")) + "</div></div>"; }
    return s;
  };
  function read() { if (el("amount")) { num = trim(el("amount").value).replace(",", ".") || "0"; el("amount").blur(); } }
  DO.kind = function (i) { read(); kind = +i; from = 1; A.show(); };
  DO.unit = function (i) { read(); from = +i; A.show(); };
  DO.convert = function () { read(); A.show(); };

  // ---- 2048 ----
  var grid = null, score = 0, over = false;
  function add() { var free = [], i; for (i = 0; i < 16; i++) { if (!grid[i]) { free.push(i); } } if (free.length) { grid[free[Math.floor(Math.random() * free.length)]] = Math.random() < 0.9 ? 2 : 4; } }
  function fresh() { var i; grid = []; for (i = 0; i < 16; i++) { grid.push(0); } score = 0; over = false; add(); add(); }
  // Slides one row of four towards its start. Returns the new row and the points made.
  function slide(r) { var a = [], i, out = [], p = 0; for (i = 0; i < 4; i++) { if (r[i]) { a.push(r[i]); } } for (i = 0; i < a.length; i++) { if (a[i] === a[i + 1]) { out.push(a[i] * 2); p += a[i] * 2; i++; } else { out.push(a[i]); } } while (out.length < 4) { out.push(0); } return { r: out, p: p }; }
  function move(d, test) {
    var i, j, idx, row, m, changed = false, next = grid.slice(0), pts = 0;
    for (i = 0; i < 4; i++) {
      idx = []; for (j = 0; j < 4; j++) { idx.push(d === "left" ? i * 4 + j : d === "right" ? i * 4 + 3 - j : d === "up" ? j * 4 + i : (3 - j) * 4 + i); }
      row = []; for (j = 0; j < 4; j++) { row.push(grid[idx[j]]); }
      m = slide(row); pts += m.p; for (j = 0; j < 4; j++) { if (next[idx[j]] !== m.r[j]) { changed = true; } next[idx[j]] = m.r[j]; }
    }
    if (test || !changed) { return changed; }
    grid = next; score += pts; if (score > S.best) { S.best = score; } add();
    over = !(move("left", true) || move("right", true) || move("up", true) || move("down", true)); if (over) { A.save(); }
    return true;
  }
  P.game = function () {
    var i, s; if (!grid) { fresh(); }
    s = '<div class="right">' + btn("newgame", "New game") + '</div>' + A.head("2048") + '<p class="s">Score ' + score + ", best " + S.best + (over ? ". No more moves." : ". Swipe, or use the arrows.") + "</p>" + gap + '<div class="board">';
    for (i = 0; i < 16; i++) { s += '<div class="' + (grid[i] > 64 ? "dark" : grid[i] > 4 ? "mid" : "") + '"><p' + (grid[i] > 999 ? ' class="long"' : "") + ">" + (grid[i] || "&nbsp;") + "</p></div>"; }
    return s + '</div><div class="clear"></div>' + gap + '<div class="arrows">' + btn("move:left", "\u2190") + btn("move:up", "\u2191") + btn("move:down", "\u2193") + btn("move:right", "\u2192") + "</div>";
  };
  DO.newgame = function () { A.save(); fresh(); A.show(); };
  DO.move = function (d) { if (!over && move(d)) { A.show(); } };

  // ---- A random book you have not opened ----
  DO.surprise = function () { var l = [], b = A.books(), i; for (i = 0; i < b.length; i++) { if (!b[i].opened && !S.done[b[i].key]) { l.push(b[i]); } } if (!l.length) { l = b; } if (l.length) { A.open(l[Math.floor(Math.random() * l.length)]); } };

  return { DO: DO, swipe: function (d) { if (grid) { DO.move(d); } } };
};
