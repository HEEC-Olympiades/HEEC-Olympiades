/* =========================================================================
   PASSAGE EN PHASE 2 ET TOURNOI : outils partagés (arène, console, téléphones)
   - salle des dalles : extinction une à une des équipes éliminées
   - tableau du tournoi : tours à élimination directe, repêchage, finale à 3
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  /* jeu proposé par défaut pour chaque tour : huitièmes, quarts, demi-finales */
  OLY.JEUX_TOUR = ["corde", "indices", "escalier"];
  /* Structure complète du tableau dès le départ : tours réels + tours à venir (cases vides),
     les vainqueurs se reportent dans l'ordre du tableau. */
  OLY.tableauComplet = function (T) {
    var q = tab(T && T.qualifiees), tours = OLY.toursTournoi(T), n = q.length, out = [], prec = null;
    if (n < 4 && !tours.length) return out;
    var nbMatchs = tours.length ? tours[0].matchs.length : Math.floor(n / 2), i = 0;
    while (nbMatchs >= 2 || (i === 0 && nbMatchs >= 1)) {
      var t = tours[i];
      if (!t) {
        var g = prec ? OLY.gagnantsTour(prec) : [], m = [];
        for (var k = 0; k < nbMatchs; k++) m.push({ a: g[2 * k] || "", b: g[2 * k + 1] || "", v: "" });
        t = { jeu: OLY.JEUX_TOUR[i] || "", matchs: m, virtuel: true };
      }
      out.push(t); prec = t; i++;
      if (nbMatchs <= 2) break;
      nbMatchs = Math.floor(nbMatchs / 2);
    }
    return out;
  };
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
