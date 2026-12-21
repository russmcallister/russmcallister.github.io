/* Companion website for The Big Blue Jays Trivia Book (2027 Edition).
   free.json = the open sample (inning 1) + site settings. full.bin = every inning, AES-GCM encrypted.
   keys.json = the master key wrapped with the site code printed in the book (PBKDF2-SHA256). */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var CFG = {}, INN = {}, UNLOCKED = false;
  var KEY_LS = "bjKey", SCORE_LS = "bjScore";
  var HIT = { 1: "SINGLE", 2: "DOUBLE", 3: "TRIPLE", 4: "HOME RUN" };
  var RANKS = [[95, "Hall of Famer"], [80, "MVP"], [60, "All-Star"], [40, "Everyday Player"], [0, "Call-Up"]];
  var COLS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "X", "B"];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function b64d(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function b64e(u) { var s = ""; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function ord(n) { return n === "X" ? "Extra Innings" : n + ({ 1: "st", 2: "nd", 3: "rd" }[n] || "th") + " inning"; }
  function meta(n) { return CFG.innings.filter(function (m) { return String(m.n) === String(n); })[0]; }
  function hit(p, cls) { return "<span class='hit p" + p + " " + (cls || "") + "'>" + HIT[p] + " · " + p + (p > 1 ? " RUNS" : " RUN") + "</span>"; }
  function answerText(q) {
    if (q.type === "tf") return q.answer;
    var i = "ABCD".indexOf(q.answer);
    return q.answer + ". " + q.options[i];
  }

  // ------------------------------------------------------------ unlock
  function canUnlock() { return !!(window.crypto && crypto.subtle && window.TextEncoder && window.TextDecoder); }
  function openFull(raw) {
    return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]).then(function (k) {
      return fetch("full.bin", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw "net"; return r.arrayBuffer(); }).then(function (buf) {
        var u = new Uint8Array(buf);
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, k, u.slice(12));
      });
    }).then(function (pt) {
      JSON.parse(new TextDecoder().decode(pt)).innings.forEach(function (x) { INN[x.inning] = x; });
      UNLOCKED = true;
    });
  }
  function norm(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function tryCode(code) {
    code = norm(code);
    if (!canUnlock()) return Promise.reject("browser");
    if (code.length !== 10) return Promise.reject("format");
    return fetch("keys.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw "net"; return r.json(); }).then(function (K) {
      return crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]).then(function (base) {
        return crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64d(K.salt), iterations: K.iter, hash: "SHA-256" }, base,
          { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      }).then(function (kek) {
        var i = 0;
        function next() {
          if (i >= K.slots.length) throw "wrong";
          var u = b64d(K.slots[i++]);
          return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, kek, u.slice(12)).catch(next);
        }
        return next();
      });
    }).then(function (mk) {
      mk = new Uint8Array(mk);
      return openFull(mk).then(function () { try { localStorage.setItem(KEY_LS, b64e(mk)); } catch (e) {} });
    });
  }
  function navUnlock() {
    var a = document.getElementById("nav-unlock");
    if (UNLOCKED) { if (a) a.remove(); return; }
    if (!a) { a = document.createElement("a"); a.id = "nav-unlock"; a.href = "#/unlock"; a.className = "unl"; a.textContent = "Unlock"; document.getElementById("nav").appendChild(a); }
  }

  // ------------------------------------------------------------ pages
  function inningList(base) {
    return "<div class='innings'>" + CFG.innings.map(function (m) {
      var open = !!INN[m.n];
      return "<a class='inn" + (open ? "" : " locked") + "' href='" + (open ? base + m.n : "#/unlock") + "'><span class='no'>" + (m.n === "X" ? "X" : m.n) +
        "</span><div><b>" + esc(m.title) + "</b><span>" + (m.n === "X" ? "Extra Innings · " : ord(m.n) + " · ") + m.count + " questions" + (open ? "" : " · locked") + "</span></div></a>";
    }).join("") + "</div>" + (UNLOCKED ? "" : "<div class='note'>The 1st inning is open to everyone. <a href='#/unlock'>Unlock the other innings</a> with the site code printed in your book.</div>");
  }

  function home() {
    app.innerHTML =
      "<section class='hero'><img src='cover.jpg' alt='Cover of The Big Blue Jays Trivia Book, 2027 Edition'><div>" +
      "<p class='ed'>2027 EDITION · COMPANION WEBSITE</p><h1>The Big Blue Jays Trivia Book</h1>" +
      "<p class='lead'>Everything here goes with the book: play along on your phone, print question cards and line scores, keep score on game night, and check for corrections.</p>" +
      (UNLOCKED ? "<p class='msg ok'>Unlocked on this device: all " + CFG.total + " questions.</p>" : "<a class='btn' href='#/unlock'>Unlock with your book</a>") +
      "</div></section><div class='tiles'>" +
      tile("#/play", "Play on your phone", "Read the questions one at a time and tap to see the answer and the Did You Know? story.") +
      tile("#/cards", "Printable question cards", "One inning per set, eight cards to a page, with the answer printed upside down.") +
      tile("#/score", "Scorekeeper", "Type in each player's runs and it adds them up, inning by inning.") +
      tile("#/sheets", "Line-score sheets", "Print more of the family scoresheets from the back of the book.") +
      tile("#/updates", "Corrections and updates", "Fixes between editions, and a way to tell us about a mistake.") +
      "</div>";
  }
  function tile(h, t, p) { return "<a class='tile' href='" + h + "'><h3>" + t + "</h3><p>" + p + "</p></a>"; }

  // play mode
  function play(n, step) {
    if (n === undefined) {
      app.innerHTML = "<h1>Play on your phone</h1><p class='lead'>Pick an inning. One person reads each question aloud, then taps to show the answer. Keep score in the <a href='#/score'>scorekeeper</a>.</p>" + inningList("#/play/");
      return;
    }
    var d = INN[n];
    if (!d) { location.hash = "#/unlock"; return; }
    var qs = d.questions, total = qs.length + (d.who_am_i ? 1 : 0);
    var i = Math.max(0, Math.min(total - 1, (parseInt(step, 10) || 1) - 1));
    var bar = "<div class='bar'><i style='width:" + Math.round((i + 1) / total * 100) + "%'></i></div>";
    var nav = function (extra) {
      return "<div class='pbtns'><a class='btn ghost' href='#/play/" + n + "/" + i + "'" + (i === 0 ? " style='visibility:hidden'" : "") + ">Back</a>" + extra +
        (i + 1 < total ? "<a class='btn alt' href='#/play/" + n + "/" + (i + 2) + "'>Next</a>" : "<a class='btn alt' href='#/score'>Scorekeeper</a>") + "</div>";
    };
    if (i < qs.length) {
      var q = qs[i];
      var opts = q.type === "tf" ? ["True", "False"] : q.options;
      var letters = q.type === "tf" ? ["", ""] : ["A", "B", "C", "D"];
      app.innerHTML = "<div class='play'><div class='phead'><span>" + esc(d.title) + " · " + (n === "X" ? "Extra Innings" : ord(n)) + "</span><span>Question " + (i + 1) + " of " + qs.length + "</span></div>" + bar +
        hit(q.pts) + "<p class='q'>" + esc(q.q) + "</p><ul class='opts'>" + opts.map(function (o, k) {
          var right = q.type === "tf" ? o === q.answer : letters[k] === q.answer;
          return "<li data-r='" + (right ? 1 : 0) + "'>" + (letters[k] ? "<b>" + letters[k] + "</b>" : "") + esc(o) + "</li>";
        }).join("") + "</ul><div id='ans' class='ans' hidden><div class='a'>" + esc(answerText(q)) + "</div><div class='dyk'><b>Did you know?</b> " + esc(q.dyk) + "</div></div>" +
        nav("<button class='btn' id='show'>Show answer</button>") + "</div>";
      document.getElementById("show").onclick = function () {
        document.getElementById("ans").hidden = false; this.disabled = true;
        app.querySelectorAll(".opts li").forEach(function (li) { if (li.dataset.r === "1") li.className = "right"; });
      };
    } else {
      var w = d.who_am_i, shown = 1;
      var draw = function () {
        app.innerHTML = "<div class='play'><div class='phead'><span>" + esc(d.title) + " · " + ord(n) + "</span><span>Bonus</span></div>" + bar +
          "<span class='hit p4'>WHO AM I? · BONUS</span><p class='small'>Guess after any clue. Right on clue 1 scores 4 bonus runs, clue 2 scores 3, clue 3 scores 2, clue 4 scores 1.</p>" +
          "<ol class='clues'>" + w.clues.slice(0, shown).map(function (c, k) { return "<li><span class='pts'>" + (4 - k) + (k === 3 ? " RUN" : " RUNS") + "</span><br>" + esc(c) + "</li>"; }).join("") + "</ol>" +
          "<div id='ans' class='ans' hidden><div class='a'>" + esc(w.answer) + "</div><div class='dyk'>" + esc(w.note) + "</div></div>" +
          nav((shown < 4 ? "<button class='btn ghost' id='clue'>Next clue</button>" : "") + "<button class='btn' id='show'>Show answer</button>") + "</div>";
        var c = document.getElementById("clue");
        if (c) c.onclick = function () { shown++; draw(); };
        document.getElementById("show").onclick = function () { document.getElementById("ans").hidden = false; this.disabled = true; };
      };
      draw();
    }
  }

  // printable cards
  function cards(n) {
    if (n === undefined) {
      app.innerHTML = "<h1>Printable question cards</h1><p class='lead'>Pick an inning, then print it on letter paper and cut along the dashed lines. Each card has the question on top and the answer printed upside down at the bottom, so the reader can check without flipping.</p>" + inningList("#/cards/");
      return;
    }
    var d = INN[n];
    if (!d) { location.hash = "#/unlock"; return; }
    var label = n === "X" ? "EXTRA INNINGS" : ord(n).toUpperCase();
    var list = d.questions.map(function (q) {
      var opts = q.type === "tf" ? "<ul class='co'><li>True or false?</li></ul>" :
        "<ul class='co'>" + q.options.map(function (o, k) { return "<li><b>" + "ABCD"[k] + "</b>" + esc(o) + "</li>"; }).join("") + "</ul>";
      return "<div class='card'><div class='ch'><span>" + label + " · " + q.id + "</span>" + hit(q.pts) + "</div><div class='cq'>" + esc(q.q.replace(/^True or false: /, "")) + "</div>" + opts +
        "<div class='ca'><b>" + esc(answerText(q)) + "</b> " + esc(q.dyk) + "</div></div>";
    });
    if (d.who_am_i) {
      var w = d.who_am_i;
      list.push("<div class='card wai'><div class='ch'><span>" + label + " · WHO AM I?</span><span class='hit p4'>BONUS</span></div><ol>" +
        w.clues.map(function (c, k) { return "<li>(" + (4 - k) + ") " + esc(c) + "</li>"; }).join("") + "</ol><div class='ca'><b>" + esc(w.answer) + "</b></div></div>");
    }
    var pages = "";
    for (var p = 0; p < list.length; p += 8) pages += "<div class='page'>" + list.slice(p, p + 8).join("") + "</div>";
    app.innerHTML = "<div class='noprint'><h1>" + esc(d.title) + " cards</h1><p>" + d.questions.length + " questions" + (d.who_am_i ? " plus the Who Am I? bonus" : "") + ", " + Math.ceil(list.length / 8) +
      " pages. Print at 100% (actual size) on letter paper.</p><div class='row'><button class='btn' onclick='window.print()'>Print these cards</button><a class='btn ghost' href='#/cards'>Other innings</a></div></div><div class='sheet'>" + pages + "</div>";
  }

  // line-score sheets
  function sheetHTML() {
    var rows = "";
    for (var r = 0; r < 6; r++) rows += "<tr><td class='nm'></td>" + COLS.map(function () { return "<td></td>"; }).join("") + "<td class='tot'></td></tr>";
    return "<div class='ls'><h3>Game Night Line Score</h3><div class='meta'><span>DATE ____________________</span><span>PLACE ____________________</span></div>" +
      "<table><tr><th>PLAYER / TEAM</th>" + COLS.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "<th>R</th></tr>" + rows + "</table>" +
      "<div class='lf'><div><b>Player of the Game</b></div><div><b>Toughest question</b></div></div></div>";
  }
  function sheets() {
    app.innerHTML = "<div class='noprint'><h1>Line-score sheets</h1><p class='lead'>Two sheets to a page, the same as the family scoresheets in the back of the book. B is for Who Am I? bonus runs; R is the total.</p>" +
      "<div class='row'><button class='btn' onclick='window.print()'>Print</button></div></div>" + sheetHTML() + sheetHTML();
  }

  // scorekeeper
  function loadScore() {
    try { var s = JSON.parse(localStorage.getItem(SCORE_LS)); if (s && s.players) return s; } catch (e) {}
    return { players: [{ name: "", runs: {} }, { name: "", runs: {} }] };
  }
  function saveScore(s) { try { localStorage.setItem(SCORE_LS, JSON.stringify(s)); } catch (e) {} }
  function total(p) { return COLS.reduce(function (t, c) { return t + (parseInt(p.runs[c], 10) || 0); }, 0); }
  function score() {
    var s = loadScore();
    var draw = function () {
      app.innerHTML = "<h1>Scorekeeper</h1><p class='lead'>Type each player's or team's runs for every inning you play. B is the Who Am I? bonus. Totals add up as you go, and the game stays saved on this device.</p>" +
        "<div class='tbl'><table class='score'><tr><th>PLAYER / TEAM</th>" + COLS.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "<th>R</th><th></th></tr>" +
        s.players.map(function (p, i) {
          return "<tr data-i='" + i + "'><td class='nm'><input data-k='name' placeholder='Name' value='" + esc(p.name) + "'></td>" +
            COLS.map(function (c) { return "<td><input data-k='" + c + "' inputmode='numeric' value='" + esc(p.runs[c] == null ? "" : p.runs[c]) + "'></td>"; }).join("") +
            "<td class='tot'>" + total(p) + "</td><td class='x'><button title='Remove' data-del='" + i + "'>×</button></td></tr>";
        }).join("") + "</table></div><p class='leader' id='leader'></p>" +
        "<div class='row'><button class='btn alt' id='add'>Add a player</button><button class='btn ghost' id='new'>New game</button></div>" +
        "<h2>Where do you rank in each inning?</h2><div class='rk'>" + RANKS.slice().reverse().map(function (r, k, a) {
          return "<span><b>" + r[0] + (k + 1 < a.length ? "–" + (a[k + 1][0] - 1) : "+") + "</b> " + r[1] + "</span>";
        }).join("") + "</div>";
      leader();
      app.querySelectorAll(".score input").forEach(function (inp) {
        inp.oninput = function () {
          var i = +inp.closest("tr").dataset.i, k = inp.dataset.k;
          if (k === "name") s.players[i].name = inp.value;
          else { var v = inp.value.replace(/[^0-9]/g, "").slice(0, 3); inp.value = v; s.players[i].runs[k] = v; inp.closest("tr").querySelector(".tot").textContent = total(s.players[i]); }
          saveScore(s); leader();
        };
      });
      app.querySelectorAll("[data-del]").forEach(function (b) { b.onclick = function () { s.players.splice(+b.dataset.del, 1); saveScore(s); draw(); }; });
      document.getElementById("add").onclick = function () { s.players.push({ name: "", runs: {} }); saveScore(s); draw(); };
      document.getElementById("new").onclick = function () {
        if (!confirm("Start a new game? This clears all the runs but keeps the names.")) return;
        s.players.forEach(function (p) { p.runs = {}; }); saveScore(s); draw();
      };
    };
    var leader = function () {
      var best = null;
      s.players.forEach(function (p, i) { var t = total(p); if (t > 0 && (!best || t > best.t)) best = { t: t, n: p.name || "Player " + (i + 1), tie: false }; else if (best && t === best.t && t > 0) best.tie = true; });
      document.getElementById("leader").textContent = best ? (best.tie ? "Tied at " + best.t + " runs" : "Leading: " + best.n + " with " + best.t + " runs") : "";
    };
    draw();
  }

  // corrections and updates
  function updates() {
    var opts = CFG.innings.map(function (m) { return "<option>" + (m.n === "X" ? "Extra Innings" : ord(m.n)) + ": " + esc(m.title) + "</option>"; }).join("") + "<option>Stat sheets</option><option>Bucket list</option><option>Somewhere else</option>";
    app.innerHTML = "<h1>Corrections and updates</h1><p class='lead'>Every answer was checked against published sources, and figures are current to the end of the 2026 season. When we find a mistake, the fix goes here first and into the next edition.</p>" +
      "<h2>Corrections</h2>" + (CFG.corrections.length ? CFG.corrections.map(function (c) { return "<div class='upd'><b>" + esc(c.where) + "</b> · " + esc(c.date) + "<br>" + esc(c.text) + "</div>"; }).join("") : "<div class='upd'>No corrections so far for the 2027 Edition.</div>") +
      "<h2>Updates</h2>" + CFG.updates.map(function (u) { return "<div class='upd'><b>" + esc(u.date) + "</b><br>" + esc(u.text) + "</div>"; }).join("") +
      "<h2>Spot a mistake?</h2>" + (CFG.contact ?
        "<p>Tell us where it is and what you think is wrong. This opens an email to the author with your note filled in.</p>" +
        "<label for='w'>Where</label><select id='w'>" + opts + "</select><label for='qn'>Question number (for example 4-17)</label><input class='txt' id='qn'>" +
        "<label for='t'>What's wrong, and your source if you have one</label><textarea id='t'></textarea><div class='row'><button class='btn' id='send'>Write the email</button></div>" :
        "<p>The report form is coming soon.</p>");
    var b = document.getElementById("send");
    if (b) b.onclick = function () {
      var body = "Where: " + document.getElementById("w").value + "\nQuestion: " + document.getElementById("qn").value + "\n\n" + document.getElementById("t").value;
      location.href = "mailto:" + CFG.contact + "?subject=" + encodeURIComponent("Blue Jays Trivia Book correction") + "&body=" + encodeURIComponent(body);
    };
  }

  // unlock page
  function unlockPage(code) {
    if (UNLOCKED) {
      app.innerHTML = "<h1>Unlocked</h1><p class='lead'>This device has all " + CFG.total + " questions in all " + CFG.innings.length + " innings. It stays unlocked in this browser.</p><a class='btn' href='#/play'>Play now</a>";
      return;
    }
    app.innerHTML = "<h1>Unlock with your book</h1><p class='lead'>Near the back of the book, the Companion Website page has a QR code and your <b>site code</b>. Scan the QR code with your phone camera and the site unlocks by itself. On a computer, type the code here.</p>" +
      "<label for='code'>Site code</label><input class='txt code' id='code' autocomplete='off' autocapitalize='characters' spellcheck='false' placeholder='XXXXX-XXXXX' value='" + esc(code || "") + "'>" +
      "<div class='row'><button class='btn' id='go'>Unlock</button></div><p class='msg' id='msg'></p>";
    var go = function () {
      var m = document.getElementById("msg"), btn = document.getElementById("go");
      m.className = "msg"; m.textContent = "Checking…"; btn.disabled = true;
      tryCode(document.getElementById("code").value).then(function () { navUnlock(); unlockPage(); }).catch(function (e) {
        btn.disabled = false; m.className = "msg err";
        m.textContent = e === "browser" ? "This browser cannot unlock the site. Please use a recent Chrome, Safari, Edge or Firefox." :
          e === "format" ? "The site code has 10 letters and numbers, like ABCDE-23456." :
          e === "net" ? "Could not reach the site. Check your connection and try again." : "That code didn't work. Check it against the book and try again.";
      });
    };
    document.getElementById("go").onclick = go;
    document.getElementById("code").onkeydown = function (e) { if (e.key === "Enter") go(); };
    if (code) go();
  }

  // ------------------------------------------------------------ router
  function route() {
    var p = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    document.querySelectorAll("nav a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#/" + (p[0] || "")); });
    window.scrollTo(0, 0);
    switch (p[0]) {
      case "play": return play(p[1], p[2]);
      case "cards": return cards(p[1]);
      case "sheets": return sheets();
      case "score": return score();
      case "updates": return updates();
      case "unlock": return unlockPage(p[1]);
      default: return home();
    }
  }

  fetch("free.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (F) {
    CFG = F.config;
    F.innings.forEach(function (x) { INN[x.inning] = x; });
    var k = null;
    try { k = localStorage.getItem(KEY_LS); } catch (e) {}
    if (k && canUnlock()) return openFull(b64d(k)).catch(function () { try { localStorage.removeItem(KEY_LS); } catch (e) {} });
  }).then(function () {
    navUnlock();
    window.addEventListener("hashchange", route);
    route();
  }).catch(function () { app.innerHTML = "<p>Sorry, the site could not load. Please refresh the page.</p>"; });
})();
