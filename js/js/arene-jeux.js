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

  /* ================================================== 0. QUIZ */
  V.libre = {
    regle: "Toutes les équipes répondent en même temps sur leur téléphone. <b>Bonne réponse</b> : des points, et un <b>bonus</b> pour les plus rapides.",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="billes">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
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
  V.soleil = {
    regle: "Bonne réponse : <b>+2 pas</b> (+1 pour les 3 plus rapides) · Mauvaise réponse : <b>sur place</b> · Pas de réponse : <b>−1 pas</b>. Franchissez la ligne pour un bonus !",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      var coureur = '<svg class="coureur" viewBox="0 0 24 24"><circle cx="15" cy="4" r="2.6"/><path d="M14 7.5 L10.5 13.5 L14.5 16.5 L13 22 M10.5 13.5 L6 15.5 M13.5 9.5 L18 11.5 L20 8.5"/></svg>';
      return '<div class="couloirs piste-3d">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="couloir" data-e="' + eid + '"><div class="c-nom"><b>' + eqNum(ctx, eid) + '</b><span>' + eqNom(ctx, eid) + '</span></div>' +
          '<div class="c-piste"><div class="c-arrivee"></div><div class="c-pion">' + coureur + '<span>' + eqNum(ctx, eid) + '</span><i class="c-delta"></i></div></div>' +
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
  var TEXTURE = '<g class="b-grain">' + [[30,25],[62,22],[75,40],[22,55],[40,72],[70,70],[55,85],[18,35],[83,58],[48,15]].map(function (c) {
    return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="1.3"/>'; }).join("") + '</g>';
  var FISSURES = ["M6,38 L18,42 L24,36 L34,44", "M70,8 L66,20 L72,26 L64,36", "M94,62 L82,60 L76,66 L68,60",
                  "M30,94 L34,82 L28,76 L36,68", "M10,74 L22,70 L26,78 L36,72", "M90,24 L80,30 L84,38 L74,42"];
  V.biscuits = {
    regle: "Chaque équipe choisit sa forme. Une mauvaise réponse — ou une absence de réponse — <b>fissure le biscuit</b>. Trop de fissures, et il <b>casse</b>…",
    cle: function (S, ctx) { return ordreNum(ctx, Object.keys(S.equipes)).join(","); },
    squelette: function (S, ctx) {
      return '<div class="biscuits">' + ordreNum(ctx, Object.keys(S.equipes)).map(function (eid) {
        return '<div class="biscuit" data-e="' + eid + '"><svg viewBox="0 0 100 100"><defs><radialGradient id="bg-' + eid + '" cx="42%" cy="38%" r="65%"><stop offset="0" stop-color="#f0c271"/><stop offset=".55" stop-color="#cf9442"/><stop offset="1" stop-color="#93601f"/></radialGradient></defs>' +
          '<circle class="b-fond" cx="50" cy="50" r="46" fill="url(#bg-' + eid + ')"/>' + TEXTURE +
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

  /* ================================================== 5. PONT DE VERRE */
  V.pont = {
    regle: "Une mauvaise réponse — ou pas de réponse — et <b>la vitre se brise</b>. Si toutes les équipes se trompent, la dalle est rejouée.",
    cle: function (S, ctx) { return Object.keys(S.equipes).join(",") + "|" + OLY.cfgJeu("pont", S).dalles; },
    squelette: function (S, ctx) {
      var n = OLY.cfgJeu("pont", S).dalles, dalles = "";
      for (var i = 1; i <= n; i++) dalles += '<div class="dalle" data-i="' + i + '"><span>' + i + '</span></div>';
      return '<div class="pont pont-3d">' + Object.keys(S.equipes).map(function (eid) {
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
    regle: "Deux équipes face à face. Lisez la question, puis <b>buzzez</b> sur votre téléphone. Bonne réponse : le point. Mauvaise réponse : <b>la main passe</b> à l'adversaire.",
    cle: function (S, ctx) { var a = S.actif || {}; return (a.a || "") + "|" + (a.b || "") + "|" + JSON.stringify(((S.ronde || {}).duels || []).map(function (d) { return [d.a, d.b]; })); },
    zoneQ: function (p, S, ctx) {
      var a = S.actif, c = OLY.cfgJeu("face", S);
      var cond = c.mode === "points" ? "Premier à " + c.cible + " point" + (c.cible > 1 ? "s" : "") : c.cible + " questions";
      if (p.phase === "face_intro" && a) return '<div class="jq-depart"><h2>' + eqNum(ctx, a.a) + ' ' + eqNom(ctx, a.a) + ' <span class="vs">contre</span> ' + eqNum(ctx, a.b) + ' ' + eqNom(ctx, a.b) + '</h2><p>' + (a.libre ? "Duel libre · " : "Tournoi · ronde " + ((S.ronde || {}).num || 1) + " · ") + cond + '</p><div class="pret">Prêts ?</div></div>';
      if (p.phase === "face_fin") return '<div class="champions">Vainqueur du duel<div>' + eqNum(ctx, p.vainqueur) + ' ' + eqNom(ctx, p.vainqueur) + '</div></div>';
      if (p.phase === "face_attente") return '<div class="jq-centre">Prochain duel dans un instant…</div>';
      var q = p.question || {}, h = "";
      if (p.phase === "action" && p.action) h += '<div class="buzz-etat" id="buzz-etat">Lisez la question…</div>';
      if (p.phase === "question") h += '<div class="buzz-etat main">' + eqNum(ctx, p.repondant) + ' ' + eqNom(ctx, p.repondant) + (p.chance === 2 ? " — la main passe !" : " a buzzé !") + ' <span id="chrono-rep"></span></div>';
      if (p.phase === "revelation") h += '<div class="buzz-etat ' + (p.gagnantQ ? "main" : "") + '">' + (p.gagnantQ ? "Point pour " + eqNum(ctx, p.gagnantQ) + " " + eqNom(ctx, p.gagnantQ) : "Personne ne marque") + '</div>';
      h += '<div class="jq-texte">' + E(q.texte || "") + '</div><div class="q-options compact">' + Object.keys(q.options || {}).map(function (L) {
        var cl = p.phase === "revelation" ? (L === p.reponse ? "bonne" : "mauvaise") : "";
        return '<div class="q-option ' + cl + '" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></div>';
      }).join("") + '</div>';
      if (p.phase === "revelation" && p.explication) h += '<div class="explication compact">' + E(p.explication) + '</div>';
      return h;
    },
    squelette: function (S, ctx) {
      var a = S.actif;
      var tableau = ((S.ronde || {}).duels || []).map(function (d) {
        return '<span class="ft-duel' + (d.v ? " fini" : "") + '">' + eqNum(ctx, d.a) + (d.v ? " " + d.sa + "–" + d.sb + " " : " – ") + eqNum(ctx, d.b) + '</span>';
      }).join("");
      if (!a) return '<div class="face-tableau">' + tableau + '</div>';
      return '<div class="face"><div class="face-eq" data-e="' + a.a + '"><div class="fe-num">' + eqNum(ctx, a.a) + '</div><div class="fe-nom">' + eqNom(ctx, a.a) + '</div><div class="fe-score"></div></div>' +
        '<div class="face-vs">VS</div><div class="face-eq" data-e="' + a.b + '"><div class="fe-num">' + eqNum(ctx, a.b) + '</div><div class="fe-nom">' + eqNom(ctx, a.b) + '</div><div class="fe-score"></div></div></div>' +
        '<div class="face-tableau">' + (a.libre ? "Duel libre" : "Ronde " + ((S.ronde || {}).num || 1) + " : " + tableau) + '</div>';
    },
    maj: function (S, ctx, root) {
      var a = S.actif, p = ctx.partie;
      if (!a) return;
      chaque(root, ".face-eq", function (el) {
        var eid = el.getAttribute("data-e"), cl = "face-eq";
        q$(el, ".fe-score").textContent = eid === a.a ? a.sa : a.sb;
        if (p.phase === "action" && ctx.actions[eid] != null) cl += " buzz";
        if (p.phase === "question" && p.repondant === eid) cl += " main";
        if (p.phase === "revelation" && p.gagnantQ === eid) cl += " marque";
        if ((p.phase === "face_fin" && p.vainqueur === eid) || a.vainqueur === eid) cl += " gagne";
        el.className = cl;
      });
    }
  };

  OLY.VUES_ARENE = V;
})();
