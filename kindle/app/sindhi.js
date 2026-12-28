// Joins Arabic-script letters (Sindhi, Urdu, Arabic), because the Kindle's web view cannot. Made by make-sindhi-font.py.
var Sindhi = (function () {
  var T = {"\u0628":[57344,4],"\u067b":[57348,4],"\u067e":[57352,4],"\u0680":[57356,4],"\u062a":[57360,4],"\u067a":[57364,4],"\u067d":[57368,4],"\u067f":[57372,4],"\u062b":[57376,4],"\u062c":[57380,4],"\u0684":[57384,4],"\u0683":[57388,4],"\u0686":[57392,4],"\u0687":[57396,4],"\u062d":[57400,4],"\u062e":[57404,4],"\u0633":[57408,4],"\u0634":[57412,4],"\u0635":[57416,4],"\u0636":[57420,4],"\u0637":[57424,4],"\u0638":[57428,4],"\u0639":[57432,4],"\u063a":[57436,4],"\u0641":[57440,4],"\u06a6":[57444,4],"\u06a4":[57448,4],"\u0642":[57452,4],"\u06aa":[57456,4],"\u06a9":[57460,4],"\u0643":[57464,4],"\u06af":[57468,4],"\u06b3":[57472,4],"\u06b1":[57476,4],"\u0644":[57480,4],"\u0645":[57484,4],"\u0646":[57488,4],"\u06bb":[57492,4],"\u06ba":[57496,4],"\u0647":[57500,4],"\u06be":[57504,4],"\u06c1":[57508,4],"\u064a":[57512,4],"\u0626":[57516,4],"\u0649":[57520,4],"\u06cc":[57524,4],"\u06d2":[57528,4],"\u0627":[57532,2],"\u0622":[57534,2],"\u0623":[57536,2],"\u0625":[57538,2],"\u0671":[57540,2],"\u062f":[57542,2],"\u068a":[57544,2],"\u068c":[57546,2],"\u068f":[57548,2],"\u068d":[57550,2],"\u0688":[57552,2],"\u0630":[57554,2],"\u0631":[57556,2],"\u0699":[57558,2],"\u0691":[57560,2],"\u0632":[57562,2],"\u0698":[57564,2],"\u0648":[57566,2],"\u0624":[57568,2],"\u0629":[57570,2],"\u0621":[57572,1],"\u06fd":[57573,1],"\u06fe":[57574,1],"\u060c":[57575,1],"\u061b":[57576,1],"\u061f":[57577,1],"\u06d4":[57578,1],"\u066a":[57579,1],"\u066b":[57580,1],"\u066c":[57581,1],"\u0660":[57582,1],"\u0661":[57583,1],"\u0662":[57584,1],"\u0663":[57585,1],"\u0664":[57586,1],"\u0665":[57587,1],"\u0666":[57588,1],"\u0667":[57589,1],"\u0668":[57590,1],"\u0669":[57591,1],"\u06f0":[57592,1],"\u06f1":[57593,1],"\u06f2":[57594,1],"\u06f3":[57595,1],"\u06f4":[57596,1],"\u06f5":[57597,1],"\u06f6":[57598,1],"\u06f7":[57599,1],"\u06f8":[57600,1],"\u06f9":[57601,1],"\u0644\u0627":[57602,2],"\u0644\u0622":[57604,2],"\u0644\u0623":[57606,2],"\u0644\u0625":[57608,2]}, LAM = "\u0644";
  function is(s) { return /[\u0600-\u06ff]/.test(s); }
  // One word, with each letter in its joined shape, written from left to right as it is seen.
  function word(w) {
    var c = [], i, t, joinsNext = false, next, out = [], pair;
    w = w.replace(/[\u064b-\u065f\u0670\u200c-\u200f\u0640]/g, "").replace(/\u06be/g, T["\u06be"] ? "\u06be" : "\u0647");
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
