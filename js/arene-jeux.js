/* =========================================================================
   ARÈNE — affichage des 5 jeux
   Chaque vue a un « squelette » construit une fois, puis mis à jour
   (les pions, cordes et biscuits s'animent au lieu d'être redessinés).
   ========================================================================= */
(function () {
  "use strict";
  var E = OLY.echap, V = {};

  function eqNum(ctx, eid) { return OLY.num3((ctx.equipes[eid] || {}).num || 0); }
  function eqNom(ctx, eid) { return E((ctx.equipes[eid] || {}).nom || ""); }
  function q$(root, sel) { return root.querySelector(sel); }
  function chaque(root, sel, f) { Array.prototype.forEach.call(root.querySelectorAll(sel), f); }
  function ordreNum(ctx, eids) { return eids.slice().sort(function (a, b) { return ((ctx.equipes[a] || {}).num || 0) - ((ctx.equipes[b] || {}).num || 0); }); }
  function signe(n) { return n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0"; }

  /* ================================================== 1. SOLEIL */
  V.soleil = {
    regle: "Bonne réponse : <b>+2 pas</b> (+1 pour les 3 plus rapides) · Mauvaise réponse : <b>sur place</b> · Pas de réponse : <b>−1 pas</b>. Franchissez la ligne pour un bonus !",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="couloirs">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="couloir" data-e="' + eid + '"><div class="c-nom"><b>' + eqNum(ctx, eid) + '</b><span>' + eqNom(ctx, eid) + '</span></div>' +
          '<div class="c-piste"><div class="c-arrivee"></div><div class="c-pion"><span>' + eqNum(ctx, eid) + '</span><i class="c-delta"></i></div></div>' +
          '<div class="c-pas"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var dist = OLY.cfgJeu("soleil", S).distance, p = ctx.partie, res = ctx.res;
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
  var FISSURES = ["M6,38 L18,42 L24,36 L34,44", "M70,8 L66,20 L72,26 L64,36", "M94,62 L82,60 L76,66 L68,60",
                  "M30,94 L34,82 L28,76 L36,68", "M10,74 L22,70 L26,78 L36,72", "M90,24 L80,30 L84,38 L74,42"];
  V.biscuits = {
    regle: "Chaque équipe choisit sa forme. Une mauvaise réponse — ou une absence de réponse — <b>fissure le biscuit</b>. Trop de fissures, et il <b>casse</b>…",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="biscuits">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="biscuit" data-e="' + eid + '"><svg viewBox="0 0 100 100"><circle class="b-fond" cx="50" cy="50" r="46"/>' +
          '<g class="b-forme"></g><g class="b-fissures">' + FISSURES.map(function (d) { return '<path d="' + d + '"/>'; }).join("") + '</g>' +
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

  /* ================================================== 3. BILLES */
  V.billes = {
    regle: "Avant chaque question, misez <b>1 à 5 billes</b> en ne connaissant que le module. Bonne réponse : vous gagnez votre mise. Mauvaise réponse : vous la perdez.",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="billes">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="bille-eq" data-e="' + eid + '"><div class="bl-num">' + eqNum(ctx, eid) + '</div><div class="bl-nom">' + eqNom(ctx, eid) + '</div>' +
          '<div class="bl-nb"><span class="bl-ico"></span><b></b></div><div class="bl-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".bille-eq", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "bille-eq", info = "";
        q$(el, ".bl-nb b").textContent = st.billes || 0;
        if (p.phase === "action") { if (ctx.actions[eid]) { cl += " a-repondu"; info = "a misé"; } else info = "mise…"; }
        else if (p.phase === "question" || p.phase === "cloture") { info = "mise " + (st.mise || 1) + (st.secours ? " (secours)" : ""); if (ctx.repondu[eid]) cl += " a-repondu"; }
        else if (p.phase === "revelation" && r) { cl += r.points > 0 ? " juste" : r.points < 0 ? " faux" : ""; info = signe(r.points) + " billes"; }
        el.className = cl;
        q$(el, ".bl-info").textContent = info;
      });
    }
  };

  /* ================================================== 4. TIR À LA CORDE */
  V.corde = {
    regle: "Duels simultanés : si les deux équipes répondent juste, <b>la plus rapide tire</b> la corde d'un cran. La première à amener la corde dans son camp gagne.",
    cle: function (S) { return JSON.stringify(S.duels) .replace(/"pos":-?\d+|"vainqueur":"\w+"/g, ""); },
    squelette: function (S, ctx) {
      var crans = OLY.cfgJeu("corde", S).crans, marques = "";
      for (var i = -crans; i <= crans; i++) marques += '<i style="left:' + (50 + 45 * i / crans) + '%"' + (i === 0 ? ' class="centre"' : "") + '></i>';
      var exempts = Object.keys(S.equipes).filter(function (e) { return S.equipes[e].exempt; });
      return '<div class="cordes">' + Object.keys(S.duels || {}).map(function (k) {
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
        el.className = "duel" + (d.vainqueur ? " fini" : "");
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

  /* ================================================== 5. PONT DE VERRE */
  V.pont = {
    regle: "Une mauvaise réponse — ou pas de réponse — et <b>la vitre se brise</b>. Si toutes les équipes se trompent, la dalle est rejouée.",
    cle: function (S, ctx) { return Object.keys(S.equipes).join(",") + "|" + OLY.cfgJeu("pont", S).dalles; },
    squelette: function (S, ctx) {
      var n = OLY.cfgJeu("pont", S).dalles, dalles = "";
      for (var i = 1; i <= n; i++) dalles += '<div class="dalle" data-i="' + i + '"><span>' + i + '</span></div>';
      return '<div class="pont">' + Object.keys(S.equipes).map(function (eid) {
        return '<div class="pont-rang" data-e="' + eid + '"><div class="pr-nom"><b>' + eqNum(ctx, eid) + '</b><span>' + eqNom(ctx, eid) + '</span></div>' +
          '<div class="pr-depart"></div><div class="pr-dalles">' + dalles + '</div><div class="pr-arrivee">🏁</div><div class="pr-info"></div></div>';
      }).join("") + '</div>';
    },
    maj: function (S, ctx, root) {
      var p = ctx.partie, res = ctx.res;
      chaque(root, ".pont-rang", function (el) {
        var eid = el.getAttribute("data-e"), st = S.equipes[eid] || {}, r = res[eid], cl = "pont-rang";
        Array.prototype.forEach.call(el.querySelectorAll(".dalle"), function (d) {
          var i = Number(d.getAttribute("data-i")), c = "dalle";
          if (i <= (st.dalle || 0)) c += " franchie";
          if (i === (st.dalle || 0)) c += " ici";
          if (st.tombe && i === (st.dalle || 0) + 1) c += " brisee";
          d.className = c;
        });
        if (S.gagnant === eid) cl += " gagne";
        else if (st.tombe) cl += " tombe";
        else if (p.phase === "question" && ctx.repondu[eid]) cl += " a-repondu";
        else if (p.phase === "revelation" && r) cl += r.rejouee ? "" : r.correct ? " juste" : " faux";
        el.className = cl;
        q$(el, ".pr-info").textContent = S.gagnant === eid ? "🏆 CHAMPIONS" : st.tombe ? "TOMBÉE" :
          (st.arrive ? "traversé · " : "") + OLY.formatTemps(st.temps || 0);
      });
    }
  };

  OLY.VUES_ARENE = V;
})();
