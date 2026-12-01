/* =========================================================================
   PRÉSENTATIONS : présentation générale (ouverture) et règles de chaque jeu.
   Les diapositives sont modifiables dans la console ; les mots entre accolades
   ({dureeQ}, {bonusFin}…) sont remplacés par les réglages du jeu.
   Une ligne qui commence par {?champ} n'est affichée que si le champ est non nul,
   {!champ} seulement s'il est nul.
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY, E = OLY.echap;

  OLY.TYPES_DIAPO = [
    ["titre", "Titre (grand titre et logos)"], ["liste", "Liste à puces"], ["faire", "À faire ✅"], ["eviter", "À éviter ⛔"],
    ["deroule", "Déroulé (horaire | étape)"], ["connexion", "Connexion (QR code)"], ["jokers", "Jokers (cartes)"],
    ["image", "Image en grand"], ["pret", "Prêts ? (écran final)"]
  ];

  /* ------------------------------------------------ présentation générale */
  OLY.ouvertureDefaut = function () {
    return [
      { type: "titre", titre: "{titre}", sous: "{sousTitre}", lignes: ["Bienvenue à toutes les équipes !"],
        notes: "Souhaiter la bienvenue. Présenter les organisateurs, le jury et les professeurs. Remercier la direction." },
      { type: "deroule", titre: "Déroulé de la matinée", lignes: [
        "10h00 | Accueil, connexion des équipes et présentation",
        "10h15 | Phase 1 — les jeux à points",
        "11h45 | Pause — classement et annonce des qualifiés",
        "12h00 | Phase 2 — les épreuves éliminatoires",
        "12h45 | La finale",
        "13h00 | Palmarès et remise des prix"],
        notes: "Insister : la phase 1 qualifie pour la phase 2. Chaque jeu de la phase 1 compte sur 100 points." },
      { type: "liste", titre: "Le principe", lignes: [
        "📱 Chaque équipe joue avec un seul téléphone",
        "⚡ Toutes les équipes répondent en même temps : la vitesse compte",
        "🏆 Phase 1 : chaque jeu est noté sur 100, avec un bonus pour les équipes qui finissent le jeu",
        "⚔️ Phase 2 : les équipes sont éliminées jusqu'à la dernière",
        "🃏 La 1re équipe de chaque jeu de la phase 1 pioche un joker"],
        notes: "Les règles de chaque jeu seront expliquées juste avant le jeu." },
      { type: "connexion", titre: "Connectez-vous maintenant", lignes: [
        "Scannez le QR code ou tapez l'adresse",
        "Choisissez le numéro de votre équipe",
        "Tapez le code à 4 chiffres de votre carte",
        "Gardez cette page ouverte jusqu'à la fin"],
        notes: "Laisser le temps à toutes les équipes de se connecter. Le compteur en bas indique combien d'équipes sont connectées." },
      { type: "faire", titre: "À faire", lignes: [
        "Un seul téléphone par équipe, bien chargé",
        "Rester sur la page du jeu pendant toute la matinée",
        "Désactiver la mise en veille et l'économie d'énergie",
        "Choisir sa réponse, puis valider : impossible de changer ensuite",
        "Regarder l'écran : règles, résultats et classements s'y affichent",
        "En cas de problème, lever la main : le jury vous aide"],
        notes: "" },
      { type: "eviter", titre: "À éviter", lignes: [
        "Quitter la page du jeu (autre application, Internet, messagerie) : chaque sortie est enregistrée et signalée au jury",
        "Se connecter sur un deuxième téléphone : le premier serait déconnecté",
        "Communiquer avec les autres équipes pendant une question",
        "Recharger la page ou fermer le navigateur",
        "Donner votre code d'équipe à quelqu'un d'autre"],
        notes: "Rappeler que le jury voit en direct si une équipe quitte le jeu." },
      { type: "jokers", titre: "Les jokers", lignes: ["La 1re équipe de chaque jeu de la phase 1 en pioche un au hasard", "Pas de joker pendant la finale"],
        notes: "Les jokers « à utiliser » se trouvent derrière le bouton doré 🃏 du téléphone, pendant une question." },
      { type: "pret", titre: "Bonne chance à toutes les équipes !", sous: "Que les Olympiades commencent", lignes: [], notes: "" }
    ];
  };

  /* ------------------------------------------------------ règles des jeux */
  var R = {};
  R.libre = [
    { type: "titre", titre: "Le Quiz", sous: "Questions rapides pour toutes les équipes", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "📺 La question s'affiche sur l'écran et sur votre téléphone",
      "👆 Choisissez A, B, C ou D, puis validez",
      "⏱️ {dureeQ} secondes par question, {nbQuestions} questions",
      "🔒 Une seule réponse : impossible de la changer après validation"] },
    { type: "liste", titre: "Les points", lignes: [
      "✅ Bonne réponse : +{pointsBonne} points",
      "⚡ Les plus rapides gagnent un bonus : {bonusVitesse}",
      "{?bonusFin}🏁 Bonus de fin : +{bonusFin} si vous répondez à toutes les questions",
      "{!compte}🎯 Ce quiz est un échauffement : il ne compte pas au classement",
      "{?compte}🏆 Ce quiz compte sur 100 au classement général"] },
    { type: "pret", titre: "Prêts ?", sous: "Gardez le téléphone en main", lignes: [] }
  ];
  R.soleil = [
    { type: "titre", titre: "Jeu {num} — 1, 2, 3 Soleil", sous: "Franchissez la ligne avant les autres", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🟢 Feu vert : la question s'affiche, répondez sur le téléphone",
      "🔴 Feu rouge : les réponses sont fermées et les coureurs bougent",
      "🏁 La ligne d'arrivée est à {distance} pas",
      "⏱️ {dureeQ} s par question · {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu"] },
    { type: "liste", titre: "Avancer ou reculer", lignes: [
      "✅ Bonne réponse : vous avancez de {pasBonne} pas (+ bonus pour les plus rapides)",
      "❌ Mauvaise réponse : vous restez sur place",
      "😴 Pas de réponse : vous reculez de {pasSansReponse} pas"] },
    { type: "liste", titre: "L'arrivée", lignes: [
      "🥇 Bonus d'arrivée selon l'ordre : {bonusArrivee}",
      "{?bonusFin}🏁 Bonus de fin : +{bonusFin} pour chaque équipe qui franchit la ligne",
      "⌛ À la fin du temps, les équipes non arrivées gardent leurs pas"] },
    { type: "pret", titre: "Prêts ?", sous: "1, 2, 3… Soleil !", lignes: [] }
  ];
  R.biscuits = [
    { type: "titre", titre: "Jeu {num} — Les Biscuits", sous: "Ne cassez pas votre biscuit", lignes: [] },
    { type: "liste", titre: "Le choix de la forme", lignes: [
      "🍪 Au départ, chaque équipe choisit une forme : cercle, triangle, étoile ou parapluie",
      "⏱️ Vous avez {dureeChoix} secondes pour choisir",
      "🤫 Chaque forme résiste plus ou moins… à vous de deviner laquelle"] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "📱 La question s'affiche uniquement sur votre téléphone",
      "✅ Bonne réponse : +{pointsBonne} points (+ bonus pour les plus rapides)",
      "❌ Mauvaise réponse ou pas de réponse : une fissure",
      "💥 Trop de fissures : le biscuit casse et l'équipe s'arrête (elle garde ses points)"] },
    { type: "liste", titre: "La fin du jeu", lignes: [
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin : +{bonusFin} si votre biscuit est intact à la fin"] },
    { type: "pret", titre: "Prêts ?", sous: "Choisissez bien votre forme", lignes: [] }
  ];
  R.billes = [
    { type: "titre", titre: "Jeu {num} — Les Billes", sous: "Misez, répondez, remportez la mise", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🔮 Chaque équipe commence avec {billesDepart} billes",
      "🎲 Avant chaque question, misez de 1 à {miseMax} billes ({dureeMise} s pour miser)",
      "✅ Bonne réponse : vous gagnez votre mise (+ bonus pour les plus rapides)",
      "❌ Mauvaise réponse ou pas de réponse : vous perdez votre mise"] },
    { type: "liste", titre: "À savoir", lignes: [
      "🆘 À 0 bille, vous continuez avec une mise de secours d'une bille, sans risque",
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin : +{bonusFin} si vous avez encore des billes à la fin"] },
    { type: "pret", titre: "Prêts ?", sous: "Faites vos jeux", lignes: [] }
  ];
  R.cartes = [
    { type: "titre", titre: "Jeu {num} — Duel des cartes", sous: "Attaquez une équipe à chaque question", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🎯 Avant chaque question, choisissez l'équipe que vous attaquez ({dureeCible} s)",
      "✅ Bonne réponse : +{pointsBonne} points",
      "⚔️ Vous avez juste et votre cible a faux : vous lui volez {vol} points",
      "🛡️ Vous avez faux et votre cible a juste : c'est elle qui vous vole {vol} points"] },
    { type: "liste", titre: "À savoir", lignes: [
      "🤝 Si vous avez tous les deux juste, ou tous les deux faux, aucun vol",
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin : +{bonusFin} si vous répondez à toutes les questions"] },
    { type: "pret", titre: "Prêts ?", sous: "Choisissez bien vos cibles", lignes: [] }
  ];
  R.corde = [
    { type: "titre", titre: "Jeu {num} — Tir à la corde", sous: "Duel éliminatoire", lignes: [] },
    { type: "liste", titre: "Les duels", lignes: [
      "⚔️ Les équipes s'affrontent deux par deux : la 1re contre la dernière, la 2e contre l'avant-dernière…",
      "📱 Les deux équipes répondent à la même question",
      "💪 Une seule équipe a juste : elle tire la corde d'un cran",
      "⚡ Les deux ont juste : la plus rapide tire"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🏆 La première équipe qui amène la corde à {crans} crans de son côté gagne le duel",
      "⌛ Après {maxQuestions} questions, l'équipe qui a la corde de son côté l'emporte (égalité : mort subite)",
      "❌ L'équipe perdante est éliminée"] },
    { type: "pret", titre: "Prêts ?", sous: "Tirez fort !", lignes: [] }
  ];
  R.pont = [
    { type: "titre", titre: "Jeu {num} — Le Pont de verre", sous: "Traversez sans tomber", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🌉 Le pont compte {dalles} dalles de verre",
      "✅ Chaque bonne réponse vous fait avancer d'une dalle",
      "💥 Mauvaise réponse ou pas de réponse : la vitre se brise, l'équipe tombe",
      "🔁 Si toutes les équipes se trompent, la dalle est rejouée"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🏆 La dernière équipe sur le pont, ou la première à le traverser, gagne",
      "{?departageTemps}⏱️ Si plusieurs équipes traversent, la plus rapide l'emporte (temps de réponse cumulé)",
      "{!departageTemps}⚔️ Si plusieurs équipes traversent, elles continuent à répondre jusqu'à ce qu'il n'en reste qu'une"] },
    { type: "pret", titre: "Prêts ?", sous: "Regardez bien où vous mettez les pieds", lignes: [] }
  ];
  R.sablier = [
    { type: "titre", titre: "Jeu {num} — Le Sablier", sous: "Le relais contre la montre", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🧍 Une équipe joue à la fois, sur son téléphone",
      "🔁 Les {membres} membres se relaient : {dureeMembre} secondes chacun",
      "📱 Les questions s'enchaînent : répondez ou passez",
      "👀 Les autres équipes suivent sur l'écran"] },
    { type: "liste", titre: "Les points", lignes: [
      "✅ Bonne réponse : +1 point",
      "🔥 {serie} bonnes réponses d'affilée : +{bonusSerie} point de bonus",
      "❌ Mauvaise réponse : −{penalite} point",
      "⏭️ Passer : 0 point (mais la série repart à zéro)",
      "🏆 Les {nbQualifies} meilleures équipes sont qualifiées"] },
    { type: "pret", titre: "Prêts ?", sous: "Préparez l'ordre de passage de vos membres", lignes: [] }
  ];
  R.face = [
    { type: "titre", titre: "Jeu {num} — Le Face-à-face", sous: "Le duel au buzzer", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "⚔️ Deux équipes s'affrontent en duel",
      "📖 La question s'affiche : {lecture} secondes de lecture, puis le buzzer s'active",
      "🔴 La première équipe qui buzze répond ({dureeReponse} s)",
      "🔁 Mauvaise réponse : la main passe à l'autre équipe"] },
    { type: "liste", titre: "La victoire", lignes: [
      "{?pointsMode}🏆 La première équipe à {cible} points gagne le duel",
      "{!pointsMode}🏆 Le duel se joue en {cible} questions (mort subite en cas d'égalité)",
      "❌ L'équipe perdante est éliminée",
      "🎯 Le tournoi continue jusqu'à ce qu'il reste {objectif} équipe(s)"] },
    { type: "pret", titre: "Prêts ?", sous: "La main sur le buzzer", lignes: [] }
  ];
  var NOTES = {
    titre: "Annoncer le jeu et son objectif en une phrase. Préciser si c'est un jeu à points (phase 1) ou éliminatoire (phase 2).",
    liste: "Lire chaque point en le montrant à l'écran. Donner un exemple concret pour la règle la plus importante.",
    pret: "Demander s'il y a des questions. Rappeler : un seul téléphone par équipe, rester sur la page du jeu. Puis cliquer sur « Préparer le jeu »."
  };
  OLY.reglesDefaut = function (id) {
    return JSON.parse(JSON.stringify(R[id] || [{ type: "titre", titre: "{nom}", sous: "", lignes: [] }])).map(function (d) {
      if (!d.notes) d.notes = NOTES[d.type] || "";
      return d;
    });
  };


  /* -------------------------------------------- valeurs des accolades */
  function fmt(v) {
    if (Array.isArray(v)) return v.map(function (x, i) { return "+" + x; }).join(" / ");
    return v == null ? "" : String(v);
  }
  OLY.valeursJeu = function (id, cfg, extra) {
    var J = OLY.JEUX[id] || {}, v = Object.assign({}, cfg || {}, extra || {});
    v.nom = J.nom || ""; v.num = J.num || "";
    v.pointsMode = (cfg || {}).mode !== "questions";
    v.departageTemps = (cfg || {}).departage !== "mort_subite";
    if (!Number(v.nbParticipants)) v.nbParticipants = v.nbEquipes || "toutes les";
    return v;
  };
  function remplir(txt, vals) {
    return String(txt == null ? "" : txt).replace(/\{(\w+)\}/g, function (m, k) { return k in vals ? fmt(vals[k]) : m; });
  }
  function ligneVisible(l, vals) {
    var m = String(l).match(/^\{([?!])(\w+)\}/);
    if (!m) return { ok: true, txt: l };
    var val = vals[m[2]], vrai = !!(Array.isArray(val) ? val.length : Number(val) || (val === true) || (typeof val === "string" && val && val !== "0" && val !== "false"));
    return { ok: m[1] === "?" ? vrai : !vrai, txt: String(l).slice(m[0].length) };
  }
  /* Diapositive prête à afficher (accolades remplacées, lignes conditionnelles filtrées) */
  OLY.preparerDiapo = function (d, vals) {
    var o = Object.assign({}, d);
    o.titre = remplir(d.titre, vals); o.sous = remplir(d.sous, vals);
    o.lignes = (d.lignes || []).map(function (l) { return ligneVisible(l, vals); }).filter(function (x) { return x.ok && String(x.txt).trim(); })
      .map(function (x) { return remplir(x.txt, vals); });
    o.notes = remplir(d.notes, vals);
    return o;
  };
  function enTableau(v) { if (!v) return null; if (Array.isArray(v)) return v.filter(Boolean); return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; }).filter(Boolean); }
  OLY.listeDiapos = function (pres, cle) {
    var brut = cle === "ouverture" ? enTableau(pres && pres.ouverture) : enTableau(pres && pres.regles && pres.regles[cle]);
    var l = brut && brut.length ? brut : (cle === "ouverture" ? OLY.ouvertureDefaut() : OLY.reglesDefaut(cle));
    return l.map(function (d) { return Object.assign({ lignes: [] }, d, { lignes: enTableau(d.lignes) || [] }); });
  };
  /* Diapositives visibles de la présentation en cours */
  OLY.diaposEnCours = function (partie, pres, config) {
    if (!partie || partie.phase !== "presentation") return [];
    var cle = partie.type === "regles" ? partie.jeuP : "ouverture", r = OLY.reglages(config);
    var vals = Object.assign({ titre: r.titre || "", sousTitre: r.sousTitre || "", nbEquipes: r.nbEquipes }, partie.vals || {});
    return OLY.listeDiapos(pres, cle).filter(function (d) { return !d.masque; }).map(function (d) { return OLY.preparerDiapo(d, vals); });
  };

  /* ---------------------------------------------------- rendu sur l'arène */
  var SCHEMAS = {
    libre: '<div class="sc-quiz"><i>A</i><i>B</i><i>C</i><i>D</i></div>',
    soleil: '<div class="sc-soleil"><span class="sc-feu"><b></b><b></b></span><div class="sc-piste"><span class="sc-coureur">🏃</span><span class="sc-arrivee">🏁</span></div></div>',
    biscuits: '<div class="sc-biscuits"><span>⚪</span><span>🔺</span><span>⭐</span><span>☂️</span></div>',
    billes: '<div class="sc-billes"><span class="sc-bocal">🫙</span><i></i><i></i><i></i><i></i><i></i></div>',
    cartes: '<div class="sc-cartes"><span class="sc-carte">🂠</span><span class="sc-epee">⚔️</span><span class="sc-carte b">🂠</span></div>',
    corde: '<div class="sc-corde"><span class="sc-eq">A</span><div class="sc-fil"><b></b></div><span class="sc-eq">B</span></div>',
    pont: '<div class="sc-pont"><i></i><i></i><i class="casse"></i><i></i><i></i></div>',
    sablier: '<div class="sc-sablier">⏳</div>',
    face: '<div class="sc-face"><span>BUZZ</span><span class="b">BUZZ</span></div>'
  };
  OLY.htmlDiapo = function (d, ctx) {
    ctx = ctx || {};
    var lignes = d.lignes || [], h = "";
    var img = d.image ? '<img class="dp-image" src="' + d.image + '" alt="">' : "";
    var titre = d.titre ? '<h1 class="dp-titre">' + E(d.titre) + '</h1>' : "";
    function puces(cls) {
      return '<ul class="dp-liste ' + (cls || "") + '">' + lignes.map(function (l, i) {
        return '<li style="animation-delay:' + (0.25 + i * 0.35).toFixed(2) + 's">' + E(l) + '</li>';
      }).join("") + '</ul>';
    }
    if (d.type === "titre") {
      var logos = (ctx.logos || []).map(function (s) { return '<img src="' + s + '" alt="">'; }).join("");
      h = '<div class="dp dp-couverture">' + (logos && !ctx.jeu ? '<div class="dp-logos">' + logos + '</div>' : "") +
        (ctx.jeu && SCHEMAS[ctx.jeu] ? '<div class="dp-schema">' + SCHEMAS[ctx.jeu] + '</div>' : "") + img +
        '<h1 class="dp-grand">' + E(d.titre) + '</h1>' + (d.sous ? '<div class="dp-sous">' + E(d.sous) + '</div>' : "") +
        lignes.map(function (l) { return '<div class="dp-sous petit">' + E(l) + '</div>'; }).join("") + '</div>';
    } else if (d.type === "deroule") {
      h = '<div class="dp">' + titre + '<div class="dp-frise">' + lignes.map(function (l, i) {
        var p = String(l).split(/\s*\|\s*/);
        return '<div class="dp-etape" style="animation-delay:' + (0.2 + i * 0.3).toFixed(2) + 's"><span class="dp-heure">' + E(p.length > 1 ? p[0] : "") + '</span><span class="dp-point"></span><span class="dp-quoi">' + E(p.length > 1 ? p.slice(1).join(" | ") : p[0]) + '</span></div>';
      }).join("") + '</div>' + img + '</div>';
    } else if (d.type === "connexion") {
      h = '<div class="dp">' + titre + '<div class="dp-connexion"><ol class="dp-etapes-cx">' + lignes.map(function (l, i) {
        return '<li style="animation-delay:' + (0.2 + i * 0.3).toFixed(2) + 's"><b>' + (i + 1) + '</b><span>' + E(l) + '</span></li>';
      }).join("") + '</ol><div class="dp-qr"><div id="qr"></div><div class="dp-url">' + E(ctx.url || "") + '</div></div></div>' +
        '<div class="dp-compteur"><b id="dp-connectees">' + (ctx.connectees || 0) + '</b> / ' + (ctx.nbEquipes || 0) + ' équipes connectées</div></div>';
    } else if (d.type === "faire" || d.type === "eviter") {
      h = '<div class="dp dp-' + d.type + '"><h1 class="dp-titre">' + (d.type === "faire" ? "✅ " : "⛔ ") + E(d.titre) + '</h1>' + puces(d.type) + img + '</div>';
    } else if (d.type === "jokers") {
      var JK = OLY.JOKERS || {};
      h = '<div class="dp">' + titre + '<div class="dp-jokers">' + Object.keys(JK).map(function (k, i) {
        return '<div class="dp-jk ' + (JK[k].famille || "") + '" style="animation-delay:' + (0.1 + i * 0.12).toFixed(2) + 's"><span>' + JK[k].icone + '</span><b>' + E(JK[k].nom) + '</b><small>' + E(JK[k].desc) + '</small></div>';
      }).join("") + '</div>' + (lignes.length ? '<div class="dp-pied-liste">' + lignes.map(E).join(" · ") + '</div>' : "") + '</div>';
    } else if (d.type === "image") {
      h = '<div class="dp dp-img">' + titre + (img || '<p class="note">Ajoutez une image dans la console.</p>') + lignes.map(function (l) { return '<div class="dp-sous petit">' + E(l) + '</div>'; }).join("") + '</div>';
    } else if (d.type === "pret") {
      h = '<div class="dp dp-pret"><div class="dp-pret-titre">' + E(d.titre || "Prêts ?") + '</div>' + (d.sous ? '<div class="dp-sous">' + E(d.sous) + '</div>' : "") +
        lignes.map(function (l) { return '<div class="dp-sous petit">' + E(l) + '</div>'; }).join("") + img + '</div>';
    } else {
      h = '<div class="dp">' + titre + (d.sous ? '<div class="dp-sous">' + E(d.sous) + '</div>' : "") + puces() + img + '</div>';
    }
    return h;
  };
})();
