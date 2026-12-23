/* =========================================================================
   MODE CLASSE — règles communes de formation des groupes
   - les groupes (Groupe A, B, C…) sont créés par la console d'après le nombre
     d'étudiants connectés à ce moment (les autres sont absents)
   - un groupe est FIGÉ quand il est complet et que tous ses membres ont validé
   - tant qu'il reste des places libres, on ne rejoint qu'un groupe incomplet ;
     quand il n'en reste plus, un étudiant seul (ou sans groupe) rejoint le groupe
     de son choix, même complet ou figé : personne ne reste seul
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY = window.OLY || {};
  OLY.clLettre = function (i) { var L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; return i < 26 ? L[i] : L[Math.floor(i / 26) - 1] + L[i % 26]; };
  OLY.clGroupes = function (groupes, presences, taille) {
    taille = Number(taille) || 2;
    var g = {}, ordre = Object.keys(groupes || {}).filter(function (k) { return groupes[k]; })
      .sort(function (a, b) { return String(groupes[a].nom || "").localeCompare(String(groupes[b].nom || ""), "fr", { numeric: true }); });
    ordre.forEach(function (k) { g[k] = { id: k, nom: groupes[k].nom || k, membres: [], ok: 0 }; });
    Object.keys(presences || {}).forEach(function (u) {
      var p = presences[u]; if (p && p.groupe && g[p.groupe]) { g[p.groupe].membres.push(u); if (p.ok) g[p.groupe].ok++; }
    });
    ordre.forEach(function (k) { var x = g[k]; x.plein = x.membres.length >= taille; });
    var maintenant = OLY.db && OLY.db.now ? OLY.db.now() : Date.now();
    var sansGroupe = Object.keys(presences || {}).filter(function (u) { var p = presences[u]; return p && !(p.groupe && g[p.groupe]) && p.vu && maintenant - p.vu < 15000; }).length;
    var info = { ordre: ordre, g: g, taille: taille, sansGroupe: sansGroupe, libre: ordre.some(function (k) { return !g[k].plein; }) };
    ordre.forEach(function (k) {
      var x = g[k];
      /* deux étudiants ont rejoint au même instant : groupe trop nombreux alors qu'il reste de la place ailleurs */
      x.trop = x.membres.length > taille && OLY.clLibreAilleurs(info, k);
      x.dernier = x.trop ? x.membres.slice().sort(function (a, b) { return ((presences[b].j || 0) - (presences[a].j || 0)) || (a < b ? 1 : -1); })[0] : null;
      x.fige = x.plein && !x.trop && x.ok === x.membres.length;
    });
    return info;
  };
  /* reste-t-il une place dans un groupe autre que « cur » ? */
  OLY.clLibreAilleurs = function (info, cur) { return info.ordre.some(function (k) { return k !== cur && !info.g[k].plein; }); };
  /* pour un étudiant seul : reste-t-il une place dans un AUTRE groupe déjà commencé ? (un groupe vide le laisserait seul) */
  OLY.clPartenaireAilleurs = function (info, cur) { return info.ordre.some(function (k) { return k !== cur && !info.g[k].plein && info.g[k].membres.length > 0; }); };
  /* l'étudiant seul dans « cur » ne peut plus être rejoint : aucun groupe commencé n'a de place ailleurs
     et aucun étudiant connecté n'est encore sans groupe */
  OLY.clSeul = function (info, cur) {
    var c = info.g[cur]; if (!c || c.membres.length > 1 || c.fige) return false;
    return !OLY.clPartenaireAilleurs(info, cur) && !info.sansGroupe;
  };
  /* l'étudiant u (groupe actuel « cur ») peut-il rejoindre le groupe « cible » ? */
  OLY.clPeutRejoindre = function (info, cur, cible) {
    var t = info.g[cible]; if (!t || cur === cible) return false;
    var c = cur && info.g[cur];
    if (c && c.fige) return false;                       /* son groupe est figé : il ne bouge plus */
    if (!t.plein) return true;                           /* place libre */
    var seul = !c || c.membres.length <= 1;
    if (!c) return !OLY.clLibreAilleurs(info, cur);       /* sans groupe : tout est complet → il choisit */
    return seul && OLY.clSeul(info, cur);                 /* seul dans son groupe et personne pour le rejoindre → il choisit */      /* plus aucune place ailleurs : le seul rejoint qui il veut */
  };
})();
