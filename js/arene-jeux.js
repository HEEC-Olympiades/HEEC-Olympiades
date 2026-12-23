/* =========================================================================
   ARÈNE — affichage des 5 jeux
   Chaque vue a un « squelette » construit une fois, puis mis à jour
   (les pions, cordes et biscuits s'animent au lieu d'être redessinés).
   ========================================================================= */
(function () {
  "use strict";
  var E = OLY.echap, V = {};

  /* nom choisi en avant (sinon le code), puis le code en petit */
  function eqNum(ctx, eid) { return E(OLY.titreEq(ctx.equipes[eid] || {})); }
  function eqNom(ctx, eid) { return E(OLY.affEq(ctx.equipes[eid] || {})); }
  function q$(root, sel) { return root.querySelector(sel); }
  function chaque(root, sel, f) { Array.prototype.forEach.call(root.querySelectorAll(sel), f); }
  function ordreNum(ctx, eids) { return eids.slice().sort(function (a, b) { return ((ctx.equipes[a] || {}).num || 0) - ((ctx.equipes[b] || {}).num || 0); }); }
  function signe(n) { return n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0"; }

  /* ================================================== 0. QUIZ */
  V.libre = {
    regle: "Toutes les équipes répondent en même temps sur leur téléphone. <b>Bonne réponse</b> : des points, et un <b>bonus</b> pour les plus rapides.",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      var n = Object.keys(S.equipes).length;
      return '<div class="billes' + (n > 12 ? " dense" : "") + (n > 18 ? " tres-dense" : "") + '">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="bille-eq quiz" data-e="' + eid + '"><div class="bl-num">' + eqNum(ctx, eid) + '</div><div class="bl-nom">' + eqNom(ctx, eid) + '</div>' +
          '<div class="bl-nb"><b></b></div><div class="bl-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".quiz", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "bille-eq quiz", info = "";
        q$(el, ".bl-nb b").textContent = (st.points || 0) + " pts";
        if ((p.phase === "question" || p.phase === "cloture") && ctx.repondu[eid]) { cl += " a-repondu"; info = "a répondu"; }
        else if (p.phase === "revelation") {
          if (r && r.correct) { cl += " juste"; info = "+" + r.points + " · " + OLY.formatTemps(r.tempsMs); }
          else { cl += " faux"; info = r && !r.sansReponse ? "faux" : "pas de réponse"; }
        }
        el.className = cl;
        q$(el, ".bl-info").textContent = info;
      });
    }
  };

  /* ================================================== 1. SOLEIL */
  /* Poupée ORIGINALE aux couleurs HEEC (bleu #155EA6 / jaune #F7B512, arc du logo) */
  var POUPEE = (function () {
    var corps =
      '<path class="pp-robe" d="M38 70 Q50 64 62 70 L74 150 Q50 158 26 150 Z"/>' +
      '<path class="pp-arc" d="M24 128 Q50 112 76 128 Q50 120 24 128 Z"/>' +
      '<rect class="pp-bras" x="27" y="74" width="7" height="44" rx="3.5" transform="rotate(10 30 74)"/>' +
      '<rect class="pp-bras" x="66" y="74" width="7" height="44" rx="3.5" transform="rotate(-10 70 74)"/>' +
      '<rect class="pp-jambe" x="40" y="150" width="7" height="22" rx="3"/><rect class="pp-jambe" x="53" y="150" width="7" height="22" rx="3"/>' +
      '<ellipse class="pp-chaussure" cx="43" cy="173" rx="6" ry="3"/><ellipse class="pp-chaussure" cx="57" cy="173" rx="6" ry="3"/>' +
      '<rect class="pp-cou" x="46" y="58" width="8" height="10" rx="2"/>';
    var dos = '<svg class="pp-dos" viewBox="0 0 100 180">' + corps +
      '<circle class="pp-cheveux" cx="50" cy="38" r="22"/>' +
      '<circle class="pp-cheveux" cx="29" cy="24" r="9"/><circle class="pp-cheveux" cx="71" cy="24" r="9"/>' +
      '<path class="pp-ruban" d="M28 30 Q50 16 72 30 Q50 22 28 30 Z"/>' +
      '<text class="pp-sigle" x="50" y="100" text-anchor="middle">HEEC</text></svg>';
    var face = '<svg class="pp-face" viewBox="0 0 100 180">' + corps +
      '<path class="pp-col" d="M38 70 Q50 80 62 70 Q50 74 38 70 Z"/>' +
      '<circle class="pp-cheveux" cx="29" cy="24" r="9"/><circle class="pp-cheveux" cx="71" cy="24" r="9"/>' +
      '<circle class="pp-peau" cx="50" cy="38" r="21"/>' +
      '<path class="pp-cheveux" d="M29 34 Q32 15 50 16 Q68 15 71 34 Q62 26 50 27 Q38 26 29 34 Z"/>' +
      '<path class="pp-ruban" d="M28 26 Q50 12 72 26 Q50 18 28 26 Z"/>' +
      '<circle class="pp-joue" cx="38" cy="46" r="3.2"/><circle class="pp-joue" cx="62" cy="46" r="3.2"/>' +
      '<g class="pp-yeux"><circle cx="42" cy="38" r="3.6"/><circle cx="58" cy="38" r="3.6"/></g>' +
      '<path class="pp-bouche" d="M45 50 Q50 53 55 50"/></svg>';
    return '<div class="poupee-zone"><div class="poupee"><div class="pp-pivot">' + dos + face + '</div><div class="pp-socle"></div><div class="pp-balayage"></div></div></div>';
  })();

  V.soleil = {
    regle: "Bonne réponse : <b>+2 pas</b> (+1 pour les 3 plus rapides) · Mauvaise réponse : <b>sur place</b> · Pas de réponse : <b>−1 pas</b>. Franchissez la ligne pour un bonus !",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      var coureur = '<svg class="coureur" viewBox="0 0 24 24"><circle cx="15" cy="4" r="2.6"/><path d="M14 7.5 L10.5 13.5 L14.5 16.5 L13 22 M10.5 13.5 L6 15.5 M13.5 9.5 L18 11.5 L20 8.5"/></svg>';
      return '<div class="soleil-scene"><div class="couloirs piste-3d">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="couloir" data-e="' + eid + '"><div class="c-nom"><b>' + eqNum(ctx, eid) + '</b><span>' + eqNom(ctx, eid) + '</span></div>' +
          '<div class="c-piste"><div class="c-arrivee"></div><div class="c-pion">' + coureur + '<span>' + eqNum(ctx, eid) + '</span><i class="c-delta"></i></div></div>' +
          '<div class="c-pas"></div></div>';
      }).join("") + '</div>' + POUPEE + '</div>';
    },
    maj: function (S, ctx, root) {
      var dist = OLY.cfgJeu("soleil", S).distance, p = ctx.partie, res = ctx.res;
      var pp = root.querySelector(".poupee");
      if (pp) {   /* feu vert : elle chante, dos tourné · fin du compte à rebours : elle se retourne */
        var dos = p.phase === "question" || p.phase === "compte";
        pp.classList.toggle("regarde", !dos);
        pp.classList.toggle("scrute", p.phase === "cloture" || p.phase === "revelation");
      }
      chaque(root, ".couloir", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, pct = Math.min(100, 100 * (st.pas || 0) / dist);
        var pion = q$(el, ".c-pion");
        pion.style.left = pct + "%"; pion.style.transform = "translateX(-" + pct + "%)";
        var r = res[eid], cl = "couloir";
        if (st.arrive) cl += " arrive";
        else if (p.phase === "question" && ctx.repondu[eid]) cl += " a-repondu";
        else if (p.phase === "revelation" && r) cl += r.points > 0 ? " avance" : r.points < 0 ? " recule" : " immobile";
        el.className = cl;
        q$(el, ".c-delta").textContent = p.phase === "revelation" && r && r.points && !st.arrive ? signe(r.points) : "";
        q$(el, ".c-pas").textContent = st.arrive ? "🏁 " + st.arrive + (st.arrive === 1 ? "er" : "e") : (st.pas || 0) + " / " + dist;
      });
    }
  };

  /* ================================================== 2. BISCUITS */
  var FORMES_SVG = {
    cercle: '<circle cx="50" cy="50" r="21"/>',
    triangle: '<polygon points="50,27 73,68 27,68"/>',
    etoile: '<polygon points="50,25 56,42 74,42 60,53 65,71 50,60 35,71 40,53 26,42 44,42"/>',
    parapluie: '<path d="M25,54 A25,23 0 0,1 75,54 Q69,49 63,54 Q56,49 50,54 Q44,49 37,54 Q31,49 25,54 Z M50,54 L50,72 Q50,78 44,76"/>'
  };
  var TEXTURE = '<g class="b-grain">' + [[30,25],[62,22],[75,40],[22,55],[40,72],[70,70],[55,85],[18,35],[83,58],[48,15]].map(function (c) {
    return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="1.3"/>'; }).join("") + '</g>';
  var FISSURES = ["M6,38 L18,42 L24,36 L34,44", "M70,8 L66,20 L72,26 L64,36", "M94,62 L82,60 L76,66 L68,60",
                  "M30,94 L34,82 L28,76 L36,68", "M10,74 L22,70 L26,78 L36,72", "M90,24 L80,30 L84,38 L74,42"];
  /* Morceaux du pourtour : un morceau disparaît à chaque bonne réponse */
  var NB_MORCEAUX = 10, ORDRE_MORCEAUX = [0, 5, 2, 7, 4, 9, 1, 6, 3, 8];
  function arc(r, a) { var t = (a - 90) * Math.PI / 180; return (50 + r * Math.cos(t)).toFixed(2) + "," + (50 + r * Math.sin(t)).toFixed(2); }
  var MORCEAUX = (function () {
    var l = [];
    for (var k = 0; k < NB_MORCEAUX; k++) {
      var a0 = k * 360 / NB_MORCEAUX + 1.2, a1 = (k + 1) * 360 / NB_MORCEAUX - 1.2, am = (a0 + a1) / 2, t = (am - 90) * Math.PI / 180;
      l.push({ d: "M" + arc(46, a0) + " A46,46 0 0,1 " + arc(46, a1) + " L" + arc(30, a1) + " A30,30 0 0,0 " + arc(30, a0) + " Z", dx: (14 * Math.cos(t)).toFixed(1), dy: (14 * Math.sin(t)).toFixed(1) });
    }
    return l;
  })();
  V.biscuits = {
    regle: "Chaque bonne réponse <b>découpe un morceau</b> du biscuit. Une mauvaise réponse — ou une absence de réponse — <b>le fissure</b>. Trop de fissures, et il <b>casse</b>…",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      var nbB = Object.keys(S.equipes).length;
      return '<div class="biscuits' + (nbB > 18 ? " b8" : nbB > 12 ? " b7" : "") + '">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="biscuit" data-e="' + eid + '"><svg viewBox="0 0 100 100"><defs><radialGradient id="bg-' + eid + '" cx="42%" cy="38%" r="65%"><stop offset="0" stop-color="#f0c271"/><stop offset=".55" stop-color="#cf9442"/><stop offset="1" stop-color="#93601f"/></radialGradient></defs>' +
          '<circle class="b-contour" cx="50" cy="50" r="46"/>' +
          '<g class="b-morceaux">' + MORCEAUX.map(function (m, k) { return '<path data-k="' + k + '" data-dx="' + m.dx + '" data-dy="' + m.dy + '" d="' + m.d + '" fill="url(#bg-' + eid + ')"/>'; }).join("") + '</g>' +
          '<circle class="b-fond" cx="50" cy="50" r="31" fill="url(#bg-' + eid + ')"/>' + TEXTURE +
          '<g class="b-forme"></g><g class="b-fissures" transform="translate(16,16) scale(.68)">' + FISSURES.map(function (d) { return '<path d="' + d + '"/>'; }).join("") + '</g>' +
          '<text class="b-choix" x="50" y="60">?</text></svg>' +
          '<div class="b-nom"><b>' + eqNum(ctx, eid) + '</b> ' + eqNom(ctx, eid) + '</div><div class="b-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".biscuit", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid];
        var g = q$(el, ".b-forme");
        if (g.getAttribute("data-f") !== (st.forme || "")) { g.setAttribute("data-f", st.forme || ""); g.innerHTML = st.forme ? FORMES_SVG[st.forme] : ""; }
        var choix = q$(el, ".b-choix");
        choix.textContent = st.forme ? "" : (p.phase === "action" && ctx.actions[eid] ? "✓" : "?");
        var partis = Math.min(Number(st.justes) || 0, NB_MORCEAUX), visibles = {};
        ORDRE_MORCEAUX.slice(0, partis).forEach(function (k) { visibles[k] = true; });
        Array.prototype.forEach.call(el.querySelectorAll(".b-morceaux path"), function (m) {
          var k = Number(m.getAttribute("data-k"));
          if (visibles[k]) { m.style.transform = "translate(" + m.getAttribute("data-dx") + "px," + m.getAttribute("data-dy") + "px) rotate(18deg)"; m.style.opacity = 0; }
          else { m.style.transform = ""; m.style.opacity = 1; }
        });
        var n = Math.min(st.fissures || 0, FISSURES.length);
        Array.prototype.forEach.call(el.querySelectorAll(".b-fissures path"), function (f, i) { f.style.opacity = i < n ? 1 : 0; });
        var cl = "biscuit";
        if (st.casse) cl += " casse";
        else if (p.phase === "question" && ctx.repondu[eid]) cl += " a-repondu";
        else if (p.phase === "revelation" && r) cl += r.correct ? " juste" : " fissure";
        if (p.phase === "action" && ctx.actions[eid]) cl += " a-repondu";
        el.className = cl;
        q$(el, ".b-info").textContent = st.casse ? "CASSÉ · " + (st.points || 0) + " pts" :
          (p.phase === "revelation" && r && r.correct ? "+" + r.points + " · " : "") + (st.points || 0) + " pts";
      });
    }
  };



  /* ================================================== 2. BATTLE ROYALE */
  V.battle = {
    regle: "Toutes les équipes répondent à la même question. <b>Mauvaise réponse ou pas de réponse : une vie en moins.</b> Plus de vie : votre dalle s'éteint. Dernière équipe debout = survivante !",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      var l = ordreNum(ctx, Object.keys(S.equipes)), cols = l.length > 20 ? 6 : l.length > 12 ? 5 : l.length > 6 ? 4 : 3;
      return '<div class="br-dalles" style="grid-template-columns:repeat(' + cols + ',1fr)">' + l.map(function (eid) {
        return '<div class="br-dalle" data-e="' + eid + '"><span class="br-num">' + eqNum(ctx, eid) + '</span><span class="br-nom">' + eqNom(ctx, eid) + '</span>' +
          '<span class="br-vies"></span><span class="br-pts"></span></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var J = OLY.JEUX.battle, p = ctx.partie, res = ctx.res, max = Number(OLY.cfgJeu("battle", S).maxErreurs) || 2;
      chaque(root, ".br-dalle", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "br-dalle", v = J.vies(S, eid), h = "";
        for (var i = 0; i < max; i++) h += '<i class="' + (i < v ? "plein" : "vide") + '">♥</i>';
        if (st.elimine) cl += r && r.elimine ? " tombe eteinte" : " eteinte";
        else if (S.survivante === eid) cl += " survivante";
        else if ((p.phase === "question" || p.phase === "cloture") && ctx.repondu[eid]) cl += " a-repondu";
        else if (p.phase === "revelation" && r) cl += r.correct ? " juste" : r.neutre || r.sauve ? "" : " touche";
        if (el.className !== cl) el.className = cl;
        var vi = q$(el, ".br-vies"); if (vi.innerHTML !== h) vi.innerHTML = h;
        q$(el, ".br-pts").textContent = st.elimine ? "éliminée · " + (Object.keys(S.equipes).length - st.ordreElim + 1) + "e" : (st.points || 0) + " pts";
      });
    }
  };

  /* ================================================== 7. L'ESCALIER */
  V.escalier = {
    regle: "Deux équipes par escalier. <b>Bonne réponse : +1 marche</b> · mauvaise réponse : −1 marche · à la 3e erreur, retour au palier sécurisé. Chaque équipe peut <b>sécuriser sa marche une seule fois</b>. Le premier au sommet se qualifie !",
    cle: function (S, ctx) { return Object.keys(S.duels || {}).map(function (k) { return S.duels[k].a + "-" + S.duels[k].b; }).join(",") + "|" + OLY.cfgJeu("escalier", S).marches; },
    squelette: function (S, ctx) {
      var N = Math.max(2, Number(OLY.cfgJeu("escalier", S).marches) || 8), ks = Object.keys(S.duels || {});
      function dalle(eid, cote) {
        return '<div class="esc-dalle ' + cote + '" data-e="' + eid + '"><span class="ed-pion"></span><span class="ed-num">' + eqNum(ctx, eid) + '</span><span class="ed-nom">' + eqNom(ctx, eid) + '</span>' +
          '<span class="ed-marche"></span><span class="ed-err"></span><span class="ed-secu"></span></div>';
      }
      return '<div class="esc-arene" style="--duels:' + ks.length + '">' + ks.map(function (k) {
        var d = S.duels[k], m = "";
        for (var i = 1; i <= N; i++) m += '<div class="esc-m' + (i === N ? " sommet" : "") + '" style="left:' + ((i - 1) * 100 / N).toFixed(2) + '%;width:' + (100 / N).toFixed(2) + '%;height:' + (i * 100 / N).toFixed(2) + '%"><span>' + (i === N ? "🏁" : i) + '</span></div>';
        return '<div class="esc-cote" data-d="' + k + '"><div class="esc-titre">Escalier ' + (Number(k) + 1) + '</div><div class="esc-escalier">' + m +
          '<div class="esc-lock a" data-l="' + d.a + '">🔒</div><div class="esc-lock b" data-l="' + d.b + '">🔒</div>' +
          '<div class="esc-pion a" data-p="' + d.a + '">' + eqNum(ctx, d.a) + '</div><div class="esc-pion b" data-p="' + d.b + '">' + eqNum(ctx, d.b) + '</div>' +
          '<div class="esc-gagne"></div></div><div class="esc-dalles">' + dalle(d.a, "a") + '<span class="esc-vs">VS</span>' + dalle(d.b, "b") + '</div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var c = OLY.cfgJeu("escalier", S), N = Math.max(2, Number(c.marches) || 8), p = ctx.partie, res = ctx.res;
      function pos(m) { return { x: m <= 0 ? 0 : ((m - 0.5) * 100 / N), y: m * 100 / N }; }
      chaque(root, ".esc-pion", function (el) {
        var eid = el.getAttribute("data-p"), st = S.equipes[eid] || {}, o = pos(st.marche || 0), dx = el.classList.contains("a") ? -1.6 : 1.6;
        el.style.left = "calc(" + o.x.toFixed(2) + "% + " + dx + "vw)"; el.style.bottom = o.y.toFixed(2) + "%";
        var r = res[eid], cl = "esc-pion " + (el.classList.contains("a") ? "a" : "b");
        if (st.statut === "elimine") cl += " perdu"; if (st.statut === "qualifie") cl += " gagne";
        if (p.phase === "revelation" && r) cl += r.chute ? " chute" : r.correct ? " monte" : " descend";
        if (el.className !== cl) el.className = cl;
      });
      chaque(root, ".esc-lock", function (el) {
        var st = S.equipes[el.getAttribute("data-l")] || {};
        if (st.secu == null) { el.style.display = "none"; return; }
        var o = pos(st.secu); el.style.display = "";
        el.style.left = "calc(" + o.x.toFixed(2) + "% + " + (el.classList.contains("a") ? -1.6 : 1.6) + "vw)"; el.style.bottom = "calc(" + o.y.toFixed(2) + "% - 3.4vh)";
      });
      chaque(root, ".esc-dalle", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, cote = el.classList.contains("a") ? "a" : "b", cl = "esc-dalle " + cote, r = res[eid];
        if (st.statut === "elimine") cl += r ? " tombe eteinte" : " eteinte";
        else if (st.statut === "qualifie") cl += " qualifiee";
        else if ((p.phase === "question" || p.phase === "cloture") && ctx.repondu[eid]) cl += " a-repondu";
        else if (p.phase === "revelation" && r) cl += r.correct ? " juste" : " faux";
        if (el.className !== cl) el.className = cl;
        var err = "", ne = Number(c.erreursChute) || 3;
        for (var i = 0; i < ne; i++) err += '<i class="' + (i < (st.erreurs || 0) ? "on" : "") + '"></i>';
        q$(el, ".ed-marche").textContent = "Marche " + (st.marche || 0) + " / " + N;
        var ee = q$(el, ".ed-err"); if (ee.innerHTML !== err) ee.innerHTML = err;
        q$(el, ".ed-secu").textContent = st.secu != null ? "🔒 " + st.secu : "";
      });
      chaque(root, ".esc-cote", function (el) {
        var d = (S.duels || {})[el.getAttribute("data-d")] || {}, g = q$(el, ".esc-gagne"), t = d.vainqueur ? "🏆 " + eqNum(ctx, d.vainqueur) + " qualifiée" : "";
        if (g.textContent !== t) g.textContent = t;
        el.classList.toggle("termine", !!d.vainqueur);
      });
    }
  };

  /* ================================================== 4. LE CARROUSEL */
  V.carrousel = {
    regle: "Le carrousel tourne et chaque équipe reçoit <b>ses propres questions</b> sur son téléphone. Dès qu'une équipe a cumulé assez de bonnes réponses, elle <b>quitte le carrousel</b> et entre dans la première salle ouverte. Une salle pleine se <b>ferme</b>. Erreur : quelques secondes d'attente.",
    pleinEcran: true,
    cle: function (S, ctx) { var J = OLY.JEUX.carrousel, m = J.mancheNum(S); return m + "|" + J.nbSalles(S, m) + "|" + J.parSalle(S, m) + "|" + Object.keys(S.equipes).length; },
    zoneQ: function (p, S, ctx) {
      var J = OLY.JEUX.carrousel, m = J.mancheNum(S), c = OLY.cfgJeu("carrousel", S), N = Number(c.justesRequises) || 1;
      var libres = J.capacite(S, m) - J.assis(S, m).length;
      if (p.phase === "carrousel_tour") {
        return '<div class="cr-intro"><div class="cri-boite"><div class="cri-manche">🎠 Manche ' + m + ' <small>/ ' + (p.manches || 1) + '</small></div>' +
          '<div class="cri-details"><div><b>' + J.nbSalles(S, m) + '</b><span>salle' + (J.nbSalles(S, m) > 1 ? "s" : "") + '</span></div>' +
          '<div><b>' + J.parSalle(S, m) + '</b><span>équipe' + (J.parSalle(S, m) > 1 ? "s" : "") + ' par salle</span></div>' +
          '<div><b>' + N + '</b><span>bonne' + (N > 1 ? "s" : "") + ' réponse' + (N > 1 ? "s" : "") + ' pour entrer</span></div>' +
          '<div><b>' + J.capacite(S, m) + '</b><span>places pour ' + J.actifs(S).length + ' équipes</span></div></div>' +
          '<div class="cri-cd" id="cr-cd"></div><div class="cri-go">Préparez vos téléphones !</div></div></div>';
      }
      if (p.phase === "carrousel_bilan") {
        var assis = J.assis(S, m).length, dehorsL = J.actifs(S), dehors = dehorsL.length, salL = J.salles(S, m);
        return '<div class="cr-bilan"><div class="crb-stamp">' + (p.raison === "temps" ? "⏱️ Fin du chrono de la manche" : "🔒 Toutes les salles sont pleines") + '</div>' +
          '<div class="crb-boite"><h2>Fin de la manche ' + m + ' <small>/ ' + (p.manches || 1) + '</small></h2><div class="crb-salles">' +
          salL.map(function (l, k) { return '<div class="crb-salle"><b>Salle ' + (k + 1) + '</b><small>+' + J.pointsSalle(S, k) + ' pts</small><div>' +
            (l.length ? l.map(function (e) { var plc = ((S.equipes[e] || {}).places || {})[m] || {}; return '<i class="' + (plc.auto ? "auto" : "") + '">' + eqNum(ctx, e) + '</i>'; }).join("") : "<em>vide</em>") + '</div></div>'; }).join("") +
          '</div><div class="crb-dehors">' + (dehors ? "🎠 Restées sur le carrousel (" + dehors + ") : " + dehorsL.map(function (e) { return eqNum(ctx, e); }).join(" · ") : "Aucune équipe n'est restée sur le carrousel") + '</div>' +
          '<div class="crb-suite" id="cr-suite"></div></div></div>';
      }
      if (p.phase === "carrousel_rythme") return '<div class="cr-barre"><span>🎠 Manche <b>' + m + '</b></span><span>⏱ <b id="cr-chrono">—</b></span><span><b>' + libres + '</b> place' + (libres > 1 ? "s" : "") + ' libre' + (libres > 1 ? "s" : "") + '</span><span>✔ <b>' + N + '</b> bonne' + (N > 1 ? "s" : "") + ' réponse' + (N > 1 ? "s" : "") + ' pour sortir</span></div>';
      return null;
    },
    squelette: function (S, ctx) {
      var J = OLY.JEUX.carrousel, m = J.mancheNum(S), n = J.nbSalles(S, m), y = J.parSalle(S, m), g = "", d = "";
      for (var k = 0; k < n; k++) {
        var pl = ""; for (var j = 0; j < y; j++) pl += '<i class="cr-place"></i>';
        var porte = '<div class="cr-salle2" data-s="' + k + '"><div class="cr-lampe"></div><div class="cr-plaque">SALLE ' + (k + 1) + ' <small>+' + J.pointsSalle(S, k) + '</small></div>' +
          '<div class="cr-cadre"><div class="cr-interieur">' + pl + '</div><div class="cr-battant g"></div><div class="cr-battant d"></div><div class="cr-ferme">FERMÉE</div></div></div>';
        if (k % 2 === 0) g += porte; else d += porte;
      }
      return '<div class="cr-scene2"><div class="cr-portes">' + g + '</div>' +
        '<div class="cr-centre"><div class="cr-manege2"><div class="cr-toit2"></div><div class="cr-mat2"></div><div class="cr-sol2"></div>' +
        '<div class="cr-orbite2"><div class="cr-roue2" id="cr-roue"></div></div></div><div class="cr-legende" id="cr-legende"></div></div>' +
        '<div class="cr-portes">' + d + '</div></div>';
    },
    maj: function (S, ctx, root) {
      var J = OLY.JEUX.carrousel, m = J.mancheNum(S), sal = J.salles(S, m), y = J.parSalle(S, m), p = ctx.partie, c = OLY.cfgJeu("carrousel", S), N = Number(c.justesRequises) || 1;
      var enJeu = p.phase === "carrousel_rythme", now = OLY.db.now(), fermee = !!(S.manche && S.manche.fermee);
      chaque(root, ".cr-salle2", function (el) {
        var k = Number(el.getAttribute("data-s")), l = sal[k] || [], pleine = l.length >= y;
        el.classList.toggle("pleine", pleine || (fermee && !pleine && false));
        el.classList.toggle("ouverte", !pleine && enJeu);
        Array.prototype.forEach.call(el.querySelectorAll(".cr-place"), function (pl, j) {
          var eid = l[j], txt = eid ? eqNum(ctx, eid) : "", plc = eid ? ((S.equipes[eid] || {}).places || {})[m] : null;
          if (pl.textContent !== txt) pl.textContent = txt;
          var recent = eid && plc && S.manche && S.manche.debut && now - (S.manche.debut + (plc.t || 0)) < 2600;
          pl.className = "cr-place" + (eid ? " occupee" : "") + (plc && plc.auto ? " auto" : "") + (recent ? " nouvelle" : "");
        });
      });
      /* équipes encore sur le carrousel */
      var riders = ordreNum(ctx, J.actifs(S)), roue = q$(root, "#cr-roue"), nR = riders.length || 1;
      var hR = riders.map(function (eid, i) {
        var Q = (S.q || {})[eid], jm = J.justesManche(S, eid), dots = "";
        for (var t = 0; t < N; t++) dots += t < jm ? "●" : "○";
        var cl = "cr-cheval2" + (Q && Q.attenteFin && !Q.question ? " penalite" : "") + (nR > 12 && i % 2 ? " int" : "");
        return '<span class="' + cl + '" style="--a:' + (i * 360 / nR).toFixed(1) + 'deg"><b>' + eqNum(ctx, eid) + '<em>' + dots + '</em></b></span>';
      }).join("");
      if (roue && roue.getAttribute("data-h") !== hR) {
        roue.setAttribute("data-h", hR); roue.innerHTML = hR;
        /* les étiquettes restent droites : leur contre-rotation est calée exactement sur la rotation de la roue */
        var ra = roue.getAnimations ? roue.getAnimations()[0] : null;
        if (ra) Array.prototype.forEach.call(roue.querySelectorAll(".cr-cheval2 b"), function (b) {
          var ba = b.getAnimations()[0]; if (!ba) return;
          ba.currentTime = ra.currentTime; ba.playbackRate = ra.playbackRate; if (ra.playState === "paused") ba.pause();
        });
      }
      var sc = q$(root, ".cr-scene2");
      if (sc) {
        /* le manège tourne pendant le compte à rebours et le jeu, puis ralentit doucement jusqu'à l'arrêt */
        var tourne = (enJeu || p.phase === "carrousel_tour") && riders.length, anims = sc.getAnimations ? sc.getAnimations({ subtree: true }) : [];
        sc.classList.remove("arret");
        if (tourne) {
          if (sc.getAttribute("data-ralenti")) { sc.removeAttribute("data-ralenti"); if (sc._ral) clearInterval(sc._ral); }
          anims.forEach(function (a) { if (a.playState === "paused") a.play(); a.playbackRate = p.phase === "carrousel_tour" ? 0.5 : 1; });
        } else if (!sc.getAttribute("data-ralenti")) {
          sc.setAttribute("data-ralenti", "1");
          if (!anims.length) sc.classList.add("arret");
          else {
            var t0r = Date.now(), r0 = anims[0].playbackRate || 1;
            sc._ral = setInterval(function () {
              var k = Math.max(0, 1 - (Date.now() - t0r) / 2600), all = sc.getAnimations({ subtree: true });
              all.forEach(function (a) { a.playbackRate = r0 * k * k; });
              if (k <= 0) { clearInterval(sc._ral); all.forEach(function (a) { a.pause(); }); sc.setAttribute("data-ralenti", "2"); }
            }, 80);
          }
        } else if (sc.getAttribute("data-ralenti") === "2") anims.forEach(function (a) { if (a.playState !== "paused") a.pause(); });
      }
      var lg = q$(root, "#cr-legende");
      if (lg) lg.textContent = riders.length ? riders.length + " équipe" + (riders.length > 1 ? "s" : "") + " sur le carrousel" : "Toutes les équipes sont dans les salles";
    }
  };

  /* ================================================== 6. LES INDICES */
  V.indices = {
    regle: "Un mot à deviner, des indices dévoilés un à un. À chaque indice, chaque équipe a <b>une tentative</b>. Si une équipe du duel trouve, elle marque (plus c'est tôt, plus ça rapporte) et le duel passe au mot suivant ; si les deux se trompent, <b>nouvel indice</b>. Après le dernier indice, le mot est dévoilé.",
    cle: function (S, ctx) { return Object.keys(S.duels || {}).map(function (k) { return S.duels[k].a + "-" + S.duels[k].b; }).join(","); },
    zoneQ: function (p, S, ctx) {
      if (p.phase !== "indices" && p.phase !== "indices_rev") return null;
      var J = OLY.JEUX.indices, C = S.courant || {}, nb = Object.keys(C.indices || {}).length, rev = p.phase === "indices_rev", h = '<div class="ind-arene">';
      h += '<div class="ind-tete"><span>' + (p.prolong ? "⚖️ Mot décisif" : "Mot " + (p.numero || 1) + (p.total ? " / " + p.total : "")) + (C.module ? " · " + E(C.module) : "") + '</span>' +
        (rev ? "" : '<span>Indice <b>' + ((Number(C.n) || 0) + 1) + '</b> · une tentative par équipe · <b id="ind-chrono">—</b></span>' + (nb >= C.nbIndices ? '<span class="ko">Dernier indice !</span>' : "")) + '</div>';
      if (rev) h += '<div class="ind-mot">' + E(C.mot || "") + '</div>';
      h += '<div class="ind-cartes" style="--n:' + (C.nbIndices || 1) + '">';
      for (var i = 0; i < (C.nbIndices || 0); i++) {
        var vu = i < nb;
        h += '<div class="ind-carte' + (vu ? " vue" : "") + (vu && i === nb - 1 && !rev ? " derniere" : "") + '"><span class="ic-n">' + (i + 1) + '</span>' +
          (vu ? '<span class="ic-t">' + E(C.indices[i]) + '</span>' : '<span class="ic-t ic-dos">?</span>') + '<span class="ic-p">' + J.pointsIndice(S, i + 1) + ' pts</span></div>';
      }
      h += '</div>';
      if (C.motif && !rev) h += '<div class="ind-motif">' + OLY.motifMot(C) + '<span>' + C.lettres + ' lettres</span></div>';
      if (!rev) {
        var n0 = Number(C.n) || 0, enCourse = J.actifs(S).filter(function (e) { var d = S.equipes[e].duel; return d == null || !(C.dres || {})[d]; });
        var nv = enCourse.filter(function (e) { return ((C.tentes || {})[e] || {})[n0]; }).length, nd = Object.keys(C.dres || {}).length, ndt = Object.keys(S.duels || {}).length;
        h += '<div class="ind-valides">' + nv + ' / ' + enCourse.length + ' équipes ont tenté l\'indice ' + (n0 + 1) + (nd ? ' · <b>' + nd + ' / ' + ndt + '</b> duel' + (ndt > 1 ? "s" : "") + ' ont trouvé le mot' : "") + '</div>';
      }
      return h + '</div>';
    },
    squelette: function (S, ctx) {
      var ks = Object.keys(S.duels || {});
      function eq(eid, cote) { return '<div class="ie ' + cote + '" data-e="' + eid + '"><b>' + eqNum(ctx, eid) + '</b><span class="ie-nom">' + eqNom(ctx, eid) + '</span><i class="ie-etat"></i><em class="ie-pts">0</em></div>'; }
      return '<div class="ind-duels' + (ks.length > 4 ? " deux" : "") + '">' + ks.map(function (k) {
        var d = S.duels[k]; return '<div class="ind-d" data-d="' + k + '">' + eq(d.a, "a") + '<span class="ind-vs">VS</span>' + eq(d.b, "b") + '</div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, C = S.courant || {}, rev = p.phase === "indices_rev", fin = S.etat === "termine";
      chaque(root, ".ie", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = ((st.mots || {})[C.k]) || null, cl = "ie " + (el.classList.contains("a") ? "a" : "b"), etat = "";
        if (fin) { cl += st.statut === "qualifie" ? " qualifiee" : st.statut === "elimine" ? " eliminee" : ""; etat = st.statut === "qualifie" ? "✅ qualifiée" : st.statut === "elimine" ? "éliminée" : ""; }
        else if (rev && r) { if (r.sansReponse || !r.texte) { cl += " vide"; etat = "pas de réponse"; } else { cl += r.ok ? " juste" : " faux"; etat = (r.ok ? "✔ " : "✘ ") + "« " + r.texte + " »" + (r.ok ? " +" + r.pts : ""); } }
        else if (p.phase === "indices") {
          var n1 = Number(C.n) || 0, tr = (C.trouve || {})[eid], dr = st.duel != null && (C.dres || {})[st.duel], ess = (C.essais || {})[eid] || {};
          var der = Object.keys(ess).map(Number).sort(function (a, b) { return b - a; })[0];
          if (tr) { cl += " juste"; etat = "✔ trouvé à l'indice " + tr + " (+" + OLY.JEUX.indices.pointsIndice(S, tr) + ")"; }
          else if (dr) { cl += " faux"; etat = "l'adversaire a trouvé"; }
          else if (((C.tentes || {})[eid] || {})[n1]) { cl += " valide"; etat = "a tenté sa chance…"; }
          else if (der != null) etat = "✘ « " + ess[der] + " »";
        }
        el.className = cl;
        var ie = q$(el, ".ie-etat"); if (ie.textContent !== etat) ie.textContent = etat;
        q$(el, ".ie-pts").textContent = (st.points || 0) + " pts";
      });
    }
  };

  /* ================================================== 3. BILLES */
  V.billes = {
    regle: "Avant chaque question, misez <b>1 à 5 billes</b> en ne connaissant que le module. Bonne réponse : vous gagnez votre mise. Mauvaise réponse : vous la perdez.",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    /* pendant la mise : classement en direct à gauche et à droite, chrono de la mise au centre */
    zoneQ: function (p, S, ctx) {
      if (!(p.phase === "action" && p.action && p.action.type === "mise")) return null;
      var cl = Object.keys(S.equipes).sort(function (a, b) { return ((S.equipes[b] || {}).billes || 0) - ((S.equipes[a] || {}).billes || 0) || ((ctx.equipes[a] || {}).num || 0) - ((ctx.equipes[b] || {}).num || 0); });
      var moitie = Math.ceil(cl.length / 2), nMis = Object.keys(ctx.actions || {}).length;
      function col(l, d) {
        return '<ol class="bl-live" start="' + (d + 1) + '">' + l.map(function (eid, i) {
          var st = S.equipes[eid] || {};
          return '<li class="' + (ctx.actions && ctx.actions[eid] ? "a-mise" : "") + '"><span class="bl-rang">' + (d + i + 1) + '</span><b>' + eqNum(ctx, eid) + '</b><span class="bl-n">' + (st.billes || 0) + ' <i class="bl-ico"></i></span></li>';
        }).join("") + '</ol>';
      }
      return '<div class="bl-mise">' + col(cl.slice(0, moitie), 0) +
        '<div class="bl-mise-centre"><h2>Misez vos billes !</h2><p>Prochaine question : <b>' + E(p.action.module || "Finance") + '</b>' + (p.action.niveau ? ' · niveau ' + E(p.action.niveau) : "") + '</p>' +
        '<div class="gros-chrono-arene" id="chrono-action"></div><p>' + nMis + ' / ' + cl.length + ' équipes ont misé</p></div>' + col(cl.slice(moitie), moitie) + '</div>';
    },
    squelette: function (S, ctx) {
      var n = Object.keys(S.equipes).length;
      return '<div class="billes' + (n > 12 ? " dense" : "") + (n > 18 ? " tres-dense" : "") + '">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="bille-eq" data-e="' + eid + '"><div class="bl-num">' + eqNum(ctx, eid) + '</div><div class="bl-nom">' + eqNom(ctx, eid) + '</div>' +
          '<svg class="bocal" viewBox="0 0 60 70"><path class="bc-verre" d="M12 6 H48 V12 Q54 16 54 26 V60 Q54 66 48 66 H12 Q6 66 6 60 V26 Q6 16 12 12 Z"/><g class="bc-billes"></g></svg>' +
          '<div class="bl-nb"><b></b></div><div class="bl-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".bille-eq", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "bille-eq", info = "";
        q$(el, ".bl-nb b").textContent = (st.billes || 0) + " billes";
        remplirBocal(q$(el, ".bc-billes"), st.billes || 0);
        if (p.phase === "action") { if (ctx.actions[eid]) { cl += " a-repondu"; info = "a misé"; } else info = "mise…"; }
        else if (p.phase === "question" || p.phase === "cloture") { info = "mise " + (st.mise || 1) + (st.secours ? " (secours)" : ""); if (ctx.repondu[eid]) cl += " a-repondu"; }
        else if (p.phase === "revelation" && r) { cl += r.points > 0 ? " juste" : r.points < 0 ? " faux" : ""; info = signe(r.points) + " billes"; }
        el.className = cl;
        q$(el, ".bl-info").textContent = info;
      });
    }
  };

  var TEINTES = ["#7fb3ff", "#e5336f", "#17a673", "#e9b949", "#b07fff"];
  function remplirBocal(g, n) {
    if (!g) return;
    var max = 36, cible = Math.min(n, max), actuel = g.childNodes.length;
    for (var i = actuel; i < cible; i++) {
      var col = i % 6, rang = Math.floor(i / 6), x = 12 + col * 7.2 + (rang % 2 ? 3.6 : 0), y = 60 - rang * 6.4;
      var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", Math.min(x, 48)); c.setAttribute("cy", y); c.setAttribute("r", 3.2);
      c.setAttribute("fill", TEINTES[i % TEINTES.length]); c.setAttribute("class", actuel ? "tombe" : "");
      c.style.animationDelay = ((i - actuel) * 0.06) + "s";
      g.appendChild(c);
    }
    while (g.childNodes.length > cible) g.removeChild(g.lastChild);
  }

  /* ================================================== 4. TIR À LA CORDE */
  V.corde = {
    regle: "Duels simultanés : si les deux équipes répondent juste, <b>la plus rapide tire</b> la corde d'un cran. La première à amener la corde dans son camp gagne.",
    cle: function (S) { return JSON.stringify(S.duels) .replace(/"pos":-?\d+|"vainqueur":"\w+"/g, ""); },
    squelette: function (S, ctx) {
      var crans = OLY.cfgJeu("corde", S).crans, marques = "";
      for (var i = -crans; i <= crans; i++) marques += '<i style="left:' + (50 + 45 * i / crans) + '%"' + (i === 0 ? ' class="centre"' : "") + '></i>';
      var exempts = Object.keys(S.equipes).filter(function (e) { return S.equipes[e].exempt; });
      return '<div class="cordes' + (Object.keys(S.duels || {}).length > 5 ? " nombreux" : "") + '">' + Object.keys(S.duels || {}).map(function (k) {
        var d = S.duels[k];
        return '<div class="duel" data-d="' + k + '"><div class="d-eq d-a" data-e="' + d.a + '"><b>' + eqNum(ctx, d.a) + '</b><span>' + eqNom(ctx, d.a) + '</span></div>' +
          '<div class="d-corde"><div class="d-marques">' + marques + '</div><div class="d-ligne"></div><div class="d-noeud"></div></div>' +
          '<div class="d-eq d-b" data-e="' + d.b + '"><b>' + eqNum(ctx, d.b) + '</b><span>' + eqNom(ctx, d.b) + '</span></div></div>';
      }).join("") + (exempts.length ? '<div class="note-arene">Exemptée de duel : ' + exempts.map(function (e) { return eqNum(ctx, e) + " " + eqNom(ctx, e); }).join(", ") + '</div>' : "") + '</div>';
    },
    maj: function (S, ctx, root) {
      var crans = OLY.cfgJeu("corde", S).crans, p = ctx.partie, res = ctx.res;
      chaque(root, ".duel", function (el) {
        var d = S.duels[el.getAttribute("data-d")];
        if (!d) return;
        var pos = Math.max(-crans, Math.min(crans, d.pos || 0));
        q$(el, ".d-noeud").style.left = (50 + 45 * pos / crans) + "%";
        var ancienne = el.getAttribute("data-pos");
        el.setAttribute("data-pos", pos);
        el.className = "duel" + (d.vainqueur ? " fini" : "") + (ancienne != null && Number(ancienne) !== pos ? " secousse" : "");
        [["a", d.a], ["b", d.b]].forEach(function (x) {
          var t = q$(el, ".d-" + x[0]), eid = x[1], r = res[eid], cl = "d-eq d-" + x[0];
          if (d.vainqueur) cl += d.vainqueur === eid ? " gagne" : " perd";
          else if (p.phase === "question" && ctx.repondu[eid]) cl += " a-repondu";
          else if (p.phase === "revelation" && r) cl += r.tire ? " tire" : r.correct ? " juste" : " faux";
          t.className = cl;
        });
      });
    }
  };

  /* ================================================== 5. PONT DE VERRE (repêchage à son rythme) */
  var chutesVues = {};
  V.pont = {
    regle: "Chaque équipe avance <b>à son rythme</b> : une bonne réponse = une dalle de plus. Trop de mauvaises réponses sur une dalle, et <b>la vitre se brise</b>. La première équipe qui traverse fait tomber toutes les autres.",
    zoneQ: function (p, S) {
      var J = OLY.JEUX.pont, act = J.actifs(S).length, n = Object.keys(S.equipes).length, c = OLY.cfgJeu("pont", S);
      return '<div class="pont-tete"><span>🌉 <b>Repêchage</b> — chaque équipe répond sur son téléphone, sans attendre les autres</span>' +
        '<span><b>' + act + '</b> / ' + n + ' équipes encore sur le pont</span>' + (Number(c.tempsMaxMin) ? '<span>⏱️ <b id="pont-temps">—</b></span>' : "") + '</div>';
    },
    cle: function (S, ctx) { return Object.keys(S.equipes).join(",") + "|" + OLY.JEUX.pont.limites(S).join(","); },
    squelette: function (S, ctx) {
      var l = OLY.JEUX.pont.limites(S), eqs = ordreNum(ctx, Object.keys(S.equipes)), petit = eqs.length > 14 ? " serre" : "";
      var tete = '<div class="pv-rang pv-entete"><div class="pv-nom"></div><div class="pv-dalles">' + l.map(function (x, i) {
        return '<div class="pd-tete">Dalle ' + (i + 1) + '<small>' + x + ' erreur' + (x > 1 ? "s" : "") + ' = casse</small></div>';
      }).join("") + '</div><div class="pv-fin">🏁</div><div class="pv-info"></div></div>';
      return '<div class="pont2' + petit + '">' + tete + eqs.map(function (eid) {
        return '<div class="pv-rang" data-e="' + eid + '"><div class="pv-nom"><b>' + eqNum(ctx, eid) + '</b> <span>' + eqNom(ctx, eid) + '</span></div>' +
          '<div class="pv-dalles">' + l.map(function (x, i) { return '<div class="pd" data-i="' + i + '"><i class="pd-fis"></i><span class="pd-pion">🧍</span></div>'; }).join("") + '</div>' +
          '<div class="pv-fin"></div><div class="pv-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var l = OLY.JEUX.pont.limites(S);
      chaque(root, ".pv-rang[data-e]", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, d = st.dalle || 0, cl = "pv-rang";
        Array.prototype.forEach.call(el.querySelectorAll(".pd"), function (t) {
          var i = Number(t.getAttribute("data-i")), c = "pd";
          if (i < d) c += " franchie";
          if (i === d && st.statut !== "gagnant") {
            c += " ici";
            var taux = Math.min(1, (st.erreurs || 0) / Math.max(1, l[i]));
            t.querySelector(".pd-fis").style.opacity = st.statut === "tombe" ? 0 : taux;
            if (st.statut === "tombe" && !st.tombePar) c += " brisee";
          }
          t.className = c;
        });
        if (st.statut === "gagnant") cl += " gagne";
        else if (st.statut === "tombe") cl += " tombe";
        if (st.dernier && Date.now() - (st.dernier.vu || 0) < 0) cl += "";
        el.className = cl;
        q$(el, ".pv-fin").textContent = st.statut === "gagnant" ? "🏆" : "";
        q$(el, ".pv-info").textContent = st.statut === "gagnant" ? (d >= l.length ? "TRAVERSÉ" : "REPÊCHÉE") : st.statut === "tombe" ? "TOMBÉE" :
          (st.erreurs ? st.erreurs + "/" + l[d] + " ✘" : "");
        var cleCh = eid + "|" + (st.casseA || "");
        if (st.statut === "tombe" && st.casseA && !chutesVues[cleCh]) {
          chutesVues[cleCh] = 1;
          if (!st.tombePar) { OLY.son && OLY.son.jouer("verre"); if (OLY.FX) OLY.FX.eclats(el.querySelector(".pd.ici") || el, ["#bfe3ff", "#7fc4ff", "#ffffff"], 40); }
        }
      });
    }
  };

  /* ================================================== 6. DUEL DES CARTES */
  V.cartes = {
    regle: "Avant chaque question, choisissez une équipe à <b>attaquer</b>. Vous avez juste et elle faux : vous lui <b>volez</b> des points. Vous avez faux et elle juste : c'est elle qui vous en prend.",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="billes">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="carte3d" data-e="' + eid + '"><div class="c3-int"><div class="bille-eq carte c3-avant"><div class="bl-num">' + eqNum(ctx, eid) + '</div><div class="bl-nom">' + eqNom(ctx, eid) + '</div>' +
          '<div class="bl-nb"><b></b></div><div class="bl-info"></div></div><div class="c3-arriere"><div class="c3-ico">⚔️</div><div class="c3-cible"></div></div></div></div>';
      }).join("") + '<svg class="fleches"></svg></div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".carte3d", function (boite) {
        var eid = boite.getAttribute("data-e"), st0 = S.equipes[eid] || {};
        boite.classList.toggle("retournee", (p.phase === "question" || p.phase === "cloture") && !!st0.cible);
        q$(boite, ".c3-cible").textContent = st0.cible ? "→ " + eqNum(ctx, st0.cible) : "";
      });
      dessinerFleches(root, S, ctx);
      chaque(root, ".carte", function (el) {
        var eid = el.parentNode.parentNode.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "bille-eq carte c3-avant", info = "";
        q$(el, ".bl-nb b").textContent = (st.points || 0) + " pts";
        if (p.phase === "action") { if (ctx.actions[eid]) { cl += " a-repondu"; info = "cible choisie"; } else info = "choisit…"; }
        else if (p.phase === "question" || p.phase === "cloture") { info = st.cible ? "⚔ → " + eqNum(ctx, st.cible) : "pas d'attaque"; if (ctx.repondu[eid]) cl += " a-repondu"; }
        else if (p.phase === "revelation" && r) {
          cl += r.points > 0 ? " juste" : r.points < 0 ? " faux" : "";
          var a = r.attaque;
          info = signe(r.points) + (a ? (a.issue === "reussie" ? " · ⚔ vol réussi" : a.issue === "ratee" ? " · ⚔ attaque ratée" : "") : "") +
            ((r.subies || []).some(function (x) { return x.issue === "reussie"; }) ? " · volée" : "");
        }
        el.className = cl;
        q$(el, ".bl-info").textContent = info;
      });
    }
  };

  function dessinerFleches(root, S, ctx) {
    var svg = q$(root, ".fleches"), p = ctx.partie;
    if (!svg) return;
    if (p.phase !== "revelation") { svg.innerHTML = ""; return; }
    var cont = svg.parentNode.getBoundingClientRect(), h = '<defs><marker id="pointe" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>';
    Object.keys(ctx.res).forEach(function (eid) {
      var a = ctx.res[eid].attaque; if (!a) return;
      var x = q$(root, '[data-e="' + eid + '"]'), y = q$(root, '[data-e="' + a.cible + '"]'); if (!x || !y) return;
      var bx = x.getBoundingClientRect(), by = y.getBoundingClientRect();
      var x1 = bx.left + bx.width / 2 - cont.left, y1 = bx.top + bx.height / 2 - cont.top, x2 = by.left + by.width / 2 - cont.left, y2 = by.top + by.height / 2 - cont.top;
      var mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 60;
      h += '<path class="fleche ' + a.issue + '" d="M' + x1 + ' ' + y1 + ' Q' + mx + ' ' + my + ' ' + x2 + ' ' + y2 + '" marker-end="url(#pointe)"/>';
    });
    if (svg.getAttribute("data-h") !== h) { svg.setAttribute("data-h", h); svg.innerHTML = h; }
  }

  /* ================================================== 7. LE SABLIER */
  V.sablier = {
    regle: "Une équipe à la fois, chaque membre à son tour : un maximum de bonnes réponses avant la fin du sablier. <b>+1</b> par bonne réponse, <b>bonus de série</b>, <b>−1</b> par erreur, ou passez la question.",
    cle: function (S) { return (S.ordre || []).join(","); },
    zoneQ: function (p, S, ctx) {
      var c = OLY.cfgJeu("sablier", S), sb = p.sablier || {}, eid = sb.eid;
      if (p.phase === "action" && p.action && p.action.type === "pret") {
        var b = sb.bilan, h = "";
        if (b) h += '<div class="jq-centre sab-bilan">' + eqNum(ctx, b.eid) + ' · membre ' + b.membre + ' : <b>' + signe(b.points) + ' pts</b> (total ' + b.total + ')</div>';
        return h + '<div class="jq-depart"><h2>' + eqNum(ctx, eid) + ' ' + eqNom(ctx, eid) + '</h2><p>Membre <b>' + sb.membre + ' / ' + c.membres + '</b> : prenez le téléphone de l\'équipe.<br>' +
          'Le sablier démarre quand vous appuyez sur « Je suis prêt ».</p><div class="pret">Prêt ?</div></div>';
      }
      if (p.phase === "question") {
        var st = S.equipes[eid] || {}, q = p.question || {}, d = sb.dernier;
        var h2 = '<div class="sab-haut"><div class="sab-equipe"><b>' + eqNum(ctx, eid) + '</b> ' + eqNom(ctx, eid) + '<span>membre ' + sb.membre + ' / ' + c.membres + '</span></div>' +
          '<div class="sab-centre"><svg class="sablier-svg" viewBox="0 0 60 100"><path class="sb-cadre" d="M8 4 H52 M8 96 H52 M12 4 Q12 38 30 50 Q12 62 12 96 M48 4 Q48 38 30 50 Q48 62 48 96"/>' +
          '<clipPath id="sb-haut"><path d="M12 4 Q12 38 30 50 Q48 38 48 4 Z"/></clipPath><clipPath id="sb-bas"><path d="M12 96 Q12 62 30 50 Q48 62 48 96 Z"/></clipPath>' +
          '<rect id="sb-sable-haut" class="sb-sable" x="0" y="4" width="60" height="46" clip-path="url(#sb-haut)"/>' +
          '<rect id="sb-sable-bas" class="sb-sable" x="0" y="96" width="60" height="0" clip-path="url(#sb-bas)"/><line class="sb-filet" x1="30" y1="50" x2="30" y2="94"/></svg>' +
          '<div class="sab-sablier" id="sab-chrono">—</div></div><div class="sab-score">' + (st.points || 0) + ' pts<span class="' + ((sb.serie || 0) >= 3 ? "en-feu" : "") + '">' + ((sb.serie || 0) >= 3 ? "🔥 " : "") + 'série ' + (sb.serie || 0) + '</span></div></div>';
        if (d) h2 += '<div class="sab-dernier ' + d.res + '">' + (d.res === "juste" ? "✓ Juste +" + d.gain + (d.bonus ? " (bonus de série !)" : "") : d.res === "faux" ? "✗ Faux " + signe(d.gain) + " · la bonne réponse était " + E(d.bonne) : "Question passée") + '</div>';
        h2 += '<div class="jq-texte">' + E(q.texte || "") + '</div><div class="q-options compact">' + Object.keys(q.options || {}).map(function (L) {
          return '<div class="q-option" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></div>';
        }).join("") + '</div>';
        return h2;
      }
      return null;
    },
    squelette: function (S, ctx) {
      return '<div class="sab-tableau">' + (S.ordre || []).map(function (eid) {
        return '<div class="sab-ligne" data-e="' + eid + '"><span class="sl-n">' + eqNum(ctx, eid) + '</span><span class="sl-nom">' + eqNom(ctx, eid) + '</span>' +
          '<span class="sl-membres"></span><span class="sl-pts"></span></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var cur = OLY.JEUX.sablier.equipeEnCours(S);
      chaque(root, ".sab-ligne", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, m = st.membres || {};
        el.className = "sab-ligne" + (eid === cur && S.etat === "en_cours" ? " en-cours" : "") + (st.statut === "qualifie" ? " qualifie" : st.statut === "elimine" ? " elimine" : "");
        q$(el, ".sl-membres").textContent = Object.keys(m).sort().map(function (k) { return "M" + k + " " + signe(m[k].points || 0); }).join("   ");
        q$(el, ".sl-pts").textContent = (st.points || 0) + " pts";
      });
    }
  };

  /* ================================================== 8. LE FACE-À-FACE */
  V.face = {
    regle: "Finale à 3. Un étudiant de chaque équipe par manche. Lisez la question puis <b>buzzez</b> : le plus rapide répond. Faux ? <b>La main passe</b> au suivant dans l'ordre du buzzer.",
    cle: function (S, ctx) { return Object.keys(S.equipes).join(","); },
    zoneQ: function (p, S, ctx) {
      var c = OLY.cfgJeu("face", S), q = p.question || {}, h = "", ms = p.mortSubite ? (Array.isArray(p.mortSubite) ? p.mortSubite : Object.values(p.mortSubite)) : null;
      var nomC = function (e) { return eqNum(ctx, e) + " " + eqNom(ctx, e); };
      if (p.phase === "face_intro") return '<div class="jq-depart"><h2>' + (ms ? "⚖️ Mort subite" : "Manche " + (p.manche || 1) + " / " + c.manches) + '</h2><p>' +
        (ms ? "Égalité entre " + ms.map(nomC).join(" et ") + " : la première bonne réponse gagne la finale." : "L'étudiant n°" + (p.manche || 1) + " de chaque équipe prend le téléphone. " + c.qParManche + " questions.") + '</p><div class="pret">Prêts ?</div></div>';
      if (p.phase === "face_manche") {
        return '<div class="jq-depart"><h2>' + (ms ? "Égalité !" : "Fin de la manche " + (p.manche || 1)) + '</h2>' +
          (ms ? '<p>Mort subite entre ' + ms.map(nomC).join(" et ") + '</p>' : '<p>Prochaine manche : les étudiants n°' + ((p.manche || 1) + 1) + '</p>') + '</div>';
      }
      if (p.phase === "face_annonce") return '<div class="fa-annonce"><div class="fa-sur">' + (ms ? "Mort subite" : "Manche " + (p.manche || 1)) + '</div><div class="fa-titre">QUESTION N°' + (p.numero || 1) + '</div>' +
        '<div class="fa-compte" id="fa-compte">3</div></div>';
      var faux = p.faux ? (Array.isArray(p.faux) ? p.faux : Object.values(p.faux)) : [];
      if (p.phase === "action") h += '<div class="buzz-etat" id="buzz-etat">Lisez la question…</div>';
      if (p.phase === "question") h += '<div class="buzz-etat main">' + (faux.length ? '<span class="ko">✘ ' + faux.map(function (e) { return eqNum(ctx, e); }).join(", ") + ' : faux</span> · ' : "") + '🔔 ' + nomC(p.repondant) + ' a la main <span id="chrono-rep"></span></div>';
      if (p.phase === "revelation") h += '<div class="buzz-etat ' + (p.gagnantQ ? "main" : "") + '">' + (p.gagnantQ ? "✔ Point pour " + nomC(p.gagnantQ) : "Personne ne marque") + '</div>';
      h += '<div class="jq-info-face">' + (p.mortSubite ? "Mort subite" : "Manche " + (p.manche || 1) + " · question " + (p.numero || 1) + " / " + (p.total || c.qParManche)) + '</div>';
      h += '<div class="jq-texte">' + E(q.texte || "") + '</div><div class="q-options compact">' + Object.keys(q.options || {}).map(function (L) {
        var cl = p.phase === "revelation" && p.reponse ? (L === p.reponse ? "bonne" : "mauvaise") : "";
        return '<div class="q-option ' + cl + '" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></div>';
      }).join("") + '</div>';
      if (p.phase === "revelation" && p.explication) h += '<div class="explication compact">' + E(p.explication) + '</div>';
      return h;
    },
    squelette: function (S, ctx) {
      return '<div class="face3">' + Object.keys(S.equipes).sort(function (a, b) { return S.equipes[a].seed - S.equipes[b].seed; }).map(function (e) {
        return '<div class="f3-eq" data-e="' + e + '"><div class="f3-ordre"></div><div class="fe-num">' + eqNum(ctx, e) + '</div><div class="fe-nom">' + eqNom(ctx, e) + '</div>' +
          '<div class="f3-joueur"></div><div class="f3-score"></div><div class="f3-manches"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, ordre = p.ordre ? (Array.isArray(p.ordre) ? p.ordre : Object.values(p.ordre)) : [], faux = p.faux ? (Array.isArray(p.faux) ? p.faux : Object.values(p.faux)) : [];
      var ms = S.mortSubite ? (Array.isArray(S.mortSubite) ? S.mortSubite : Object.values(S.mortSubite)) : null;
      chaque(root, ".f3-eq", function (el) {
        var e = el.getAttribute("data-e"), st = S.equipes[e] || {}, cl = "f3-eq", m = st.manches || {};
        q$(el, ".f3-score").textContent = (st.points || 0) + " pt" + ((st.points || 0) > 1 ? "s" : "");
        var mb = OLY.membres(ctx.equipes[e] || {}), jr = mb.length ? mb[((p.manche || S.manche || 1) - 1) % mb.length] : "";
        var fj = q$(el, ".f3-joueur"); if (fj.textContent !== (jr ? "🎤 " + jr : "")) fj.textContent = jr ? "🎤 " + jr : "";
        q$(el, ".f3-manches").textContent = Object.keys(m).sort().map(function (k) { return "M" + k + " : " + m[k]; }).join(" · ");
        var k = ordre.indexOf(e);
        q$(el, ".f3-ordre").textContent = (p.phase === "question" || p.phase === "revelation") && k >= 0 ? ["1er", "2e", "3e"][k] + " au buzzer" : "";
        if (p.phase === "action" && ctx.actions[e] != null) cl += " buzz";
        if (p.phase === "question" && p.repondant === e) cl += " main";
        if (faux.indexOf(e) >= 0) cl += " faux";
        if (p.phase === "revelation" && p.gagnantQ === e) cl += " marque";
        if (ms && ms.indexOf(e) < 0 && S.etat === "en_cours") cl += " hors";
        if (st.statut === "champion") cl += " gagne";
        el.className = cl;
      });
    }
  };

  /* ================================================== LES INSÉPARABLES */
  var insepVus = {};
  V.inseparables = {
    regle: "En binôme, mais <b>chacun sa question</b> : chaque étudiant reçoit sur son téléphone une question différente de celle de son partenaire et de tous les autres. " +
      "Le binôme ne marque que si <b>tous ses membres répondent juste</b>. Une seule erreur… et le lien se brise : <b>0 point</b>.",
    zoneQ: function (p, S) {
      var M = S.manche || {}, eq = M.eq || {}, n = 0, faits = 0, rep = S.repondus || {};
      Object.keys(eq).forEach(function (e) { (eq[e] || []).forEach(function (m) { n++; if (rep[m.u] === M.lid) faits++; }); });
      if (p.phase === "insep_q") return '<div class="ins-zone"><div class="ins-titre">💞 Question <b>' + (p.numero || 1) + '</b>' + (p.total ? ' / ' + p.total : "") +
        ' — chacun répond à <b>sa</b> question, sur <b>son</b> téléphone</div>' +
        '<div class="ins-sous">' + n + ' questions différentes en jeu · <b>' + faits + '</b> / ' + n + ' étudiants ont répondu</div>' +
        '<div class="chrono"><div class="chrono-barre"><div id="ins-barre"></div></div><div class="chrono-valeur" id="ins-chrono">—</div></div></div>';
      if (p.phase === "insep_rev") {
        var u = Number(p.unis) || 0, nb = Number(p.nbEq) || 0;
        return '<div class="ins-zone rev"><div class="ins-bilan ' + (u ? "ok" : "ko") + '">' + (u ? "💞 <b>" + u + "</b> binôme" + (u > 1 ? "s" : "") + " sur " + nb + (u > 1 ? " restent" : " reste") + " inséparable" + (u > 1 ? "s" : "") + " !" : "💔 Aucun binôme n'a résisté à cette question…") + '</div>' +
          '<div class="ins-sous">Un seul faux pas dans le binôme… et c\'est 0 point.</div></div>';
      }
      return null;
    },
    cle: function (S, ctx) {
      var M = S.manche || {}, eq = M.eq || {};
      return ordreNum(ctx, Object.keys(S.equipes)).map(function (e) { return e + ":" + (eq[e] || []).map(function (m) { return m.u; }).join("+"); }).join(",") + "|" + (M.num || 0);
    },
    squelette: function (S, ctx) {
      var M = S.manche || {}, eq = M.eq || {}, eids = ordreNum(ctx, Object.keys(S.equipes)), n = eids.length;
      return '<div class="ins-grille' + (n > 12 ? " dense" : "") + (n > 18 ? " tres-dense" : "") + '">' + eids.map(function (eid, i) {
        var mb = eq[eid] || [], e = ctx.equipes[eid] || {};
        var noms = mb.length ? mb : OLY.membres(e).map(function (x) { return { u: "", n: String(x).split(" ")[0] }; });
        return '<div class="ins-carte" data-e="' + eid + '" style="--i:' + i + '">' +
          '<div class="ins-tete"><b class="ins-nom">' + eqNum(ctx, eid) + '</b><small>' + eqNom(ctx, eid) + '</small><span class="ins-rang"></span></div>' +
          '<div class="ins-duo">' + noms.map(function (m, k) {
            return (k ? '<span class="ins-chaine"><i class="mail g"></i><i class="ins-c">💞</i><i class="mail d"></i></span>' : "") +
              '<span class="ins-m" data-u="' + E(m.u || "") + '"><i class="ins-ic"></i><b>' + E(m.n) + '</b></span>';
          }).join("") + '</div>' +
          '<div class="ins-bas"><span class="ins-pts">0 pts</span><span class="ins-serie"></span><span class="ins-nq"></span><span class="ins-gain"></span></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res || {}, M = S.manche || {}, eq = M.eq || {}, rep = S.repondus || {}, rev = p.phase === "insep_rev", jeu = p.phase === "insep_q";
      var ordre = OLY.JEUX.inseparables.classement(S), rangs = {}, totaux = [];
      ordre.forEach(function (e) { var v = S.equipes[e].points || 0; if (v > 0 && totaux.indexOf(v) < 0) totaux.push(v); });
      ordre.forEach(function (e) { var k = totaux.indexOf(S.equipes[e].points || 0); if (k >= 0 && k < 3) rangs[e] = ["🥇", "🥈", "🥉"][k]; });
      var nouveau = rev && p.lid && !insepVus[p.lid], unis = [], brises = [];
      chaque(root, ".ins-carte", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], joue = !!eq[eid], cl = "ins-carte";
        q$(el, ".ins-pts").textContent = (st.points || 0) + " pts";
        q$(el, ".ins-rang").textContent = rangs[eid] || "";
        q$(el, ".ins-serie").textContent = (st.serie || 0) > 1 ? "🔥 ×" + st.serie : "";
        q$(el, ".ins-nq").textContent = st.manches ? (st.reussites || 0) + "/" + st.manches : "";
        if (!joue && (jeu || rev)) cl += " absent";
        else if (jeu) cl += " joue";
        else if (rev && r) { cl += r.correct ? " uni" : " brise"; (r.correct ? unis : brises).push(el); }
        chaque(el, ".ins-m", function (m) {
          var u = m.getAttribute("data-u"), ic = "", c = "ins-m";
          if (jeu) { if (u && rep[u] === M.lid) { ic = "✔"; c += " fait"; } else ic = "⏳"; }
          if (rev && r && r.membres && r.membres[u]) { var x = r.membres[u]; ic = x.correct ? "✅" : x.sansReponse ? "⏱️" : "❌"; c += x.correct ? " ok" : " ko"; }
          m.className = c; var i = q$(m, ".ins-ic"); if (i.textContent !== ic) i.textContent = ic;
        });
        var g = q$(el, ".ins-gain"), tg = rev && r ? (r.correct ? "+" + (r.points || 0) : "0") : "";
        if (g.textContent !== tg) g.textContent = tg;
        if (el.className !== cl) el.className = cl;
      });
      if (nouveau) {
        insepVus[p.lid] = 1;
        setTimeout(function () {
          if (unis.length) { OLY.son && OLY.son.jouer("juste"); if (OLY.FX) unis.slice(0, 14).forEach(function (el) { OLY.FX.eclats(el, ["#ffd166", "#ff5fa2", "#ffffff"], 18); }); }
          if (brises.length) setTimeout(function () { OLY.son && OLY.son.jouer(unis.length ? "craque" : "casse"); }, unis.length ? 500 : 0);
          if (unis.length && !brises.length && OLY.FX) { OLY.son.jouer("victoire"); OLY.FX.confettis(160); }
        }, 900);
      }
    }
  };

  OLY.VUES_ARENE = V;
})();
