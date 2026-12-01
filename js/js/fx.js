/* =========================================================================
   EFFETS VISUELS DE L'ARÈNE : fond animé, confettis, éclats, flashs,
   fil d'actualité, compte à rebours
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY, FX = {};
  var COULEURS = ["#e5336f", "#17a673", "#e9b949", "#4b8fe2", "#ffffff"];

  function creerCanvas(id, z) {
    var c = document.createElement("canvas");
    c.id = id; c.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:" + z;
    document.body.appendChild(c);
    var ajuster = function () { c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; };
    addEventListener("resize", ajuster); ajuster();
    return c;
  }

  /* ---------- fond : particules lumineuses qui dérivent ---------- */
  function fond() {
    var c = creerCanvas("fond-particules", 0), g = c.getContext("2d"), P = [];
    for (var i = 0; i < 70; i++) P.push({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 2.2, v: 0.00004 + Math.random() * 0.00012,
      a: Math.random() * Math.PI * 2, c: COULEURS[i % 4], o: 0.15 + Math.random() * 0.35 });
    function boucle() {
      g.clearRect(0, 0, c.width, c.height);
      P.forEach(function (p) {
        p.y -= p.v; p.x += Math.sin(p.a += 0.002) * 0.00008;
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        var x = p.x * c.width, y = p.y * c.height, r = p.r * devicePixelRatio;
        var gr = g.createRadialGradient(x, y, 0, x, y, r * 6);
        gr.addColorStop(0, p.c); gr.addColorStop(1, "transparent");
        g.globalAlpha = p.o; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 6, 0, 7); g.fill();
      });
      g.globalAlpha = 1;
      requestAnimationFrame(boucle);
    }
    boucle();
  }

  /* ---------- particules d'effets (confettis, éclats) ---------- */
  var fxc, fxg, morceaux = [], enCours = false;
  function boucleFx() {
    fxg.clearRect(0, 0, fxc.width, fxc.height);
    var now = performance.now();
    morceaux = morceaux.filter(function (m) { if (m.fin == null) m.fin = now + m.vie * 16.7; m.vie = (m.fin - now) / 16.7; return m.vie > 0; });
    morceaux.forEach(function (m) { m.x += m.vx; m.y += m.vy; m.vy += m.g; m.vx *= 0.99; m.rot += m.vr;
      fxg.save(); fxg.globalAlpha = Math.min(1, m.vie / 30); fxg.translate(m.x, m.y); fxg.rotate(m.rot); fxg.fillStyle = m.c;
      if (m.forme === "eclat") { fxg.beginPath(); fxg.moveTo(0, -m.t); fxg.lineTo(m.t * 0.6, m.t * 0.5); fxg.lineTo(-m.t * 0.5, m.t * 0.3); fxg.closePath(); fxg.fill(); }
      else fxg.fillRect(-m.t / 2, -m.t / 4, m.t, m.t / 2);
      fxg.restore();
    });
    if (morceaux.length) requestAnimationFrame(boucleFx); else enCours = false;
  }
  function lancer() { if (!enCours) { enCours = true; requestAnimationFrame(boucleFx); } }

  FX.confettis = function (n) {
    var d = devicePixelRatio;
    for (var i = 0; i < (n || 180); i++) morceaux.push({ x: Math.random() * fxc.width, y: -20 * d - Math.random() * 300 * d, vx: (Math.random() - 0.5) * 3 * d,
      vy: (2 + Math.random() * 3) * d, g: 0.04 * d, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, t: (8 + Math.random() * 8) * d,
      c: COULEURS[i % COULEURS.length], vie: 260 + Math.random() * 120, forme: "papier" });
    lancer();
  };
  FX.eclats = function (el, couleurs, n) {
    if (!el) return;
    var b = el.getBoundingClientRect(), d = devicePixelRatio, cx = (b.left + b.width / 2) * d, cy = (b.top + b.height / 2) * d;
    couleurs = couleurs || ["#c8913c", "#8a5a1a"];
    for (var i = 0; i < (n || 40); i++) {
      var a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 6) * d;
      morceaux.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * d, g: 0.25 * d, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5,
        t: (5 + Math.random() * 9) * d, c: couleurs[i % couleurs.length], vie: 60 + Math.random() * 40, forme: "eclat" });
    }
    lancer();
  };

  /* ---------- flash plein écran ---------- */
  FX.flash = function (couleur, duree) {
    var f = document.getElementById("fx-flash");
    f.style.background = couleur || "rgba(216,66,58,.45)";
    f.classList.remove("on"); void f.offsetWidth; f.classList.add("on");
    f.style.animationDuration = (duree || 600) + "ms";
  };

  /* ---------- fil d'actualité ---------- */
  var file = [], affiche = false;
  FX.fil = function (texte) {
    if (!texte) return;
    file.push(texte); if (file.length > 12) file.shift();
    if (!affiche) suivant();
  };
  function suivant() {
    var el = document.getElementById("fil-texte"), boite = document.getElementById("fil");
    if (!file.length) { affiche = false; boite.classList.remove("on"); return; }
    affiche = true; boite.classList.add("on");
    el.textContent = file.shift();
    el.classList.remove("entre"); void el.offsetWidth; el.classList.add("entre");
    setTimeout(suivant, 4200);
  }

  /* ---------- compte à rebours 3, 2, 1 ---------- */
  var dernierCompte = null;
  FX.compte = function (n) {
    var o = document.getElementById("fx-compte");
    if (n == null) { o.classList.remove("on"); dernierCompte = null; return; }
    if (n === dernierCompte) return;
    dernierCompte = n;
    o.classList.add("on");
    o.innerHTML = '<span>' + (n > 0 ? n : "GO !") + '</span>';
    OLY.son && OLY.son.jouer(n > 0 ? "depart" : "go");
  };

  FX.init = function () {
    if (document.getElementById("fx-flash")) return;
    fond();
    var html = '<div id="fx-flash"></div><div id="fx-compte"></div><div id="fil"><span class="fil-label">EN DIRECT</span><span id="fil-texte"></span></div><div id="fx-grain"></div>';
    document.body.insertAdjacentHTML("beforeend", html);
    fxc = creerCanvas("fx-canvas", 60); fxg = fxc.getContext("2d");
  };

  OLY.FX = FX;
})();
