/* =========================================================================
   JOKERS — catalogue et règles communes
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  OLY.JOKERS = {
    vol:         { nom: "Vol", icone: "🗡️", mode: "immediat", cible: true, poids: 12, famille: "agressif",
                   desc: "Prenez 15 points à l'équipe de votre choix (sur le classement général)." },
    echange:     { nom: "Échange de place", icone: "🔄", mode: "immediat", poids: 6, famille: "agressif",
                   desc: "Échangez votre total avec celui de l'équipe juste devant vous au classement général." },
    seisme:      { nom: "Séisme", icone: "🌋", mode: "immediat", poids: 6, famille: "chaos",
                   desc: "Toutes les autres équipes perdent 5 points au classement général." },
    bonus:       { nom: "Bonus", icone: "💰", mode: "immediat", poids: 12, famille: "bonus",
                   desc: "+10 points immédiatement au classement général." },
    immunite:    { nom: "Immunité", icone: "🛡️", mode: "auto", poids: 9, famille: "protection",
                   desc: "Vous sauve une fois d'une élimination (salle des dalles, Sablier). Ne s'applique pas aux duels du tournoi. Se déclenche toute seule." },
    bouclier:    { nom: "Bouclier", icone: "🪞", mode: "auto", poids: 9, famille: "protection",
                   desc: "Bloque le prochain joker agressif lancé contre vous. Se déclenche tout seul." },
    passe:       { nom: "Passe ×2", icone: "⏭️", mode: "demande", usages: 2, poids: 10, famille: "bonus",
                   desc: "Deux fois : une question sans aucune pénalité (pas de recul, de fissure, de perte…)." },
    cinquante:   { nom: "50/50", icone: "✂️", mode: "demande", poids: 9, famille: "bonus",
                   desc: "Deux mauvaises réponses disparaissent de votre téléphone (une fois)." },
    double:      { nom: "Double", icone: "✖️2", mode: "demande", poids: 9, famille: "bonus",
                   desc: "Si votre réponse est juste, elle rapporte double (une fois)." },
    gel:         { nom: "Gel", icone: "❄️", mode: "demande", cible: true, poids: 6, famille: "agressif",
                   desc: "L'équipe ciblée ne pourra pas répondre à la question suivante." },
    brouillard:  { nom: "Brouillard", icone: "🌫️", mode: "demande", cible: true, poids: 6, famille: "agressif",
                   desc: "À la question suivante, la question n'apparaît qu'après 5 secondes chez l'équipe ciblée." },
    malediction: { nom: "Malédiction", icone: "☠️", mode: "demande", cible: true, poids: 6, famille: "agressif",
                   desc: "La prochaine erreur de l'équipe ciblée comptera double." }
  };
  OLY.JOKERS_VALEURS = { vol: 15, seisme: 5, bonus: 10 };

  /* Jeux où les jokers « à la demande » s'utilisent (toutes les équipes répondent en même temps) */
  OLY.JEUX_JOKER_DEMANDE = ["libre", "soleil", "battle", "biscuits", "billes", "carrousel", "cartes", "corde", "escalier"];

  OLY.jeuFinal = function (config) { return (config && config.finale) || "face"; };
  /* Explication « quand / comment » affichée lors du tirage */
  OLY.modeJoker = function (type) {
    var d = OLY.JOKERS[type] || {};
    if (d.mode === "immediat") return { famille: "Effet immédiat", quand: d.cible ? "L'équipe choisit sa cible sur son téléphone, puis l'effet s'applique tout de suite au classement général." : "L'effet s'applique tout de suite au classement général." };
    if (d.mode === "auto") return { famille: "Protection automatique", quand: "Rien à faire : il se déclenche tout seul au bon moment" + (type === "immunite" ? " (lors d'une élimination)." : " (quand une équipe vous attaque avec un joker).") };
    return { famille: "À utiliser plus tard", quand: "Pendant une question, avant de répondre : bouton doré 🃏 en haut du téléphone" + (d.cible ? ", puis choix de l'équipe visée" : "") + "." + (d.usages > 1 ? " Utilisable " + d.usages + " fois." : " Utilisable une fois.") + " Valable en phase 1 et en phase 2, sauf en finale." };
  };

  /* Tirage pondéré, sans remettre un joker déjà sorti (tant qu'il en reste) */
  OLY.tirerJoker = function (dejaTires, poids) {
    var types = Object.keys(OLY.JOKERS), restants = types.filter(function (t) { return (dejaTires || []).indexOf(t) < 0; });
    if (!restants.length) restants = types;
    var p = function (t) { var v = poids && poids[t] != null ? Number(poids[t]) : OLY.JOKERS[t].poids; return Math.max(0, v || 0); };
    var total = restants.reduce(function (s, t) { return s + p(t); }, 0);
    if (total <= 0) return restants[Math.floor(Math.random() * restants.length)];
    var x = Math.random() * total;
    for (var i = 0; i < restants.length; i++) { x -= p(restants[i]); if (x <= 0) return restants[i]; }
    return restants[restants.length - 1];
  };

  /* Jokers disponibles d'une équipe */
  OLY.jokersDe = function (jokers, eid, type) {
    return Object.keys(jokers || {}).map(function (k) { return Object.assign({ id: k }, jokers[k]); })
      .filter(function (j) { return j.eid === eid && j.etat === "dispo" && (!type || j.type === type); });
  };
})();
