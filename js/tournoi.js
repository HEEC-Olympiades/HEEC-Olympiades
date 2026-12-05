/* =========================================================================
   PASSAGE EN PHASE 2 ET TOURNOI : outils partagés (arène, console, téléphones)
   - salle des dalles : extinction une à une des équipes éliminées
   - tableau du tournoi : tours à élimination directe, repêchage, finale à 3
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  OLY.nomTour = function (n) {
    return n >= 32 ? "Seizièmes de finale" : n >= 16 ? "Huitièmes de finale" : n >= 8 ? "Quarts de finale" : n >= 4 ? "Demi-finales" : "Finale";
  };

  /* Salle des dalles : quelles équipes sont déjà éteintes à l'instant « now » */
  OLY.etatElimination = function (p, now) {
    var ordre = p.ordre || [], n = Number(p.restantes) || 0, sauv = p.sauvees || {};
    var aEteindre = ordre.slice(n).filter(function (e) { return !sauv[e]; }).reverse();   /* de la dernière à la première */
    var out = { eteintes: {}, aEteindre: aEteindre, fini: false, prochaine: null };
    if (p.etape !== "extinction" || !p.debut) return out;
    var pas = (Number(p.intervalle) || 1.5) * 1000, attente = 1500, k = 0;
    aEteindre.forEach(function (e, i) { if (now >= p.debut + attente + i * pas) { out.eteintes[e] = true; k = i + 1; } });
    out.fini = k >= aEteindre.length && now >= p.debut + attente + aEteindre.length * pas + 600;
    out.prochaine = aEteindre[k] || null;
    return out;
  };

  /* Tableau du tournoi --------------------------------------------------- */
  function tab(v) { if (!v) return []; if (Array.isArray(v)) return v.filter(function (x) { return x != null; }); return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; }).filter(function (x) { return x != null; }); }
  OLY.toursTournoi = function (T) {
    return tab(T && T.tours).map(function (t) { return Object.assign({}, t, { matchs: tab(t.matchs).map(function (m) { return Object.assign({}, m); }) }); });
  };
  OLY.gagnantsTour = function (t) { return (t.matchs || []).map(function (m) { return m.v || null; }); };
  OLY.tourComplet = function (t) { return (t.matchs || []).length > 0 && (t.matchs || []).every(function (m) { return !!m.v; }); };
  /* Finalistes : vainqueurs du dernier tour (2 équipes) + l'équipe repêchée */
  OLY.finalistes = function (T) {
    var tours = OLY.toursTournoi(T), der = tours[tours.length - 1], l = [];
    if (der && OLY.tourComplet(der) && der.matchs.length <= 2) l = OLY.gagnantsTour(der);
    if (T && T.repeche && l.indexOf(T.repeche) < 0) l.push(T.repeche);
    return l;
  };
  /* Tour en cours : le premier tour dont tous les matchs n'ont pas encore de vainqueur */
  OLY.tourEnCours = function (T) {
    var tours = OLY.toursTournoi(T);
    for (var i = 0; i < tours.length; i++) if (!OLY.tourComplet(tours[i])) return { index: i, tour: tours[i] };
    return null;
  };
})();
