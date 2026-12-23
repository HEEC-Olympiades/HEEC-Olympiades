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
    ["image", "Image en grand"], ["ecoles", "Écoles participantes (logos)"], ["pret", "Prêts ? (écran final)"]
  , ["demo", "Démonstration (question d'exemple)"]];

  /* ------------------------------------------------ présentation générale */
  OLY.ouvertureDefaut = function () {
    return [
      { type: "titre", titre: "{titre}", sous: "{sousTitre}", lignes: ["Bienvenue à toutes les équipes !"],
        notes: "Souhaiter la bienvenue. Présenter les organisateurs, le jury et les professeurs. Remercier la direction." },
      { type: "ecoles", titre: "Les écoles en compétition", lignes: [], notes: "Présenter les 4 écoles et leurs équipes. Saluer les professeurs accompagnateurs." },
      { type: "deroule", titre: "Déroulé de la matinée", lignes: [
        "10h00 | Accueil, connexion des équipes et présentation",
        "10h15 | Phase 1 — 4 jeux à points : 1, 2, 3 Soleil · Battle royale · Billes · Carrousel",
        "11h30 | Classement final et salle des dalles : 16 équipes qualifiées",
        "11h45 | Phase 2 — le tournoi : 16 → 8 (Tir à la corde) → 4 (Les Indices) → 2 (L'Escalier)",
        "12h30 | Repêchage au Pont de verre",
        "12h45 | La finale à 3 au buzzer",
        "13h00 | Palmarès et remise des prix"],
        notes: "Les horaires sont indicatifs. Insister : la phase 1 décide des 16 équipes qualifiées, mais les équipes éliminées auront une seconde chance au repêchage." },
      { type: "liste", titre: "Le principe", lignes: [
        "👥 {nbEquipes} équipes de {joueurs} étudiants, un seul téléphone par équipe",
        "⚡ Toutes les équipes répondent en même temps : la vitesse compte",
        "🏆 Phase 1 : 4 jeux à points ; un bonus selon l'ordre d'arrivée pour les premières équipes qui finissent un jeu",
        "⬛ À la fin de la phase 1, les dalles des 8 dernières équipes s'éteignent",
        "⚔️ Phase 2 : face-à-face à élimination directe, comme un tournoi",
        "🔁 Repêchage : toutes les équipes éliminées jouent au Pont de verre ; la meilleure rejoint la finale",
        "🔔 Finale à 3 au buzzer, une manche par étudiant",
        "🃏 Les 3 premières équipes de chaque jeu de la phase 1 gagnent chacune un joker"],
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
      { type: "jokers", titre: "Les jokers", lignes: ["Les 3 premières équipes de chaque jeu de la phase 1 reçoivent chacune un joker différent, tiré au sort", "Les jokers se cumulent", "Pas de joker pendant la finale"],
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
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) si vous répondez à toutes les questions",
      "{!compte}🎯 Ce quiz est un échauffement : il ne compte pas au classement",
      "{?compte}🏆 Ce quiz compte au classement général"] },
    { type: "pret", titre: "Prêts ?", sous: "Gardez le téléphone en main", lignes: [] }
  ];
  R.soleil = [
    { type: "titre", titre: "{titreJeu} — 1, 2, 3 Soleil", sous: "Franchissez la ligne avant les autres", lignes: [] },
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
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) pour chaque équipe qui franchit la ligne",
      "⌛ À la fin du temps, les équipes non arrivées gardent leurs pas"] },
    { type: "pret", titre: "Prêts ?", sous: "1, 2, 3… Soleil !", lignes: [] }
  ];
  R.biscuits = [
    { type: "titre", titre: "{titreJeu} — Les Biscuits", sous: "Ne cassez pas votre biscuit", lignes: [] },
    { type: "liste", titre: "Le choix de la forme", lignes: [
      "🍪 Au départ, chaque équipe choisit une forme : cercle, triangle, étoile ou parapluie",
      "⏱️ Vous avez {dureeChoix} secondes pour choisir",
      "🤫 Chaque forme résiste plus ou moins aux erreurs… à vous de deviner",
      "📱 Une fois la forme choisie, votre téléphone vous dit combien d'erreurs elle supporte"] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "📱 La question s'affiche uniquement sur votre téléphone",
      "✅ Bonne réponse : +{pointsBonne} points (+ bonus pour les plus rapides) et un morceau du biscuit est découpé",
      "❌ Mauvaise réponse ou pas de réponse : une fissure",
      "💥 Trop de fissures : le biscuit casse et l'équipe s'arrête (elle garde ses points)"] },
    { type: "liste", titre: "La fin du jeu", lignes: [
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) si votre biscuit est intact à la fin"] },
    { type: "pret", titre: "Prêts ?", sous: "Choisissez bien votre forme", lignes: [] }
  ];
  R.billes = [
    { type: "titre", titre: "{titreJeu} — Les Billes", sous: "Misez, répondez, remportez la mise", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🔮 Chaque équipe commence avec {billesDepart} billes",
      "🎲 Avant chaque question, vous ne voyez que le thème : misez de 1 à {miseMax} billes ({dureeMise} s pour miser)",
      "📱 Puis la question s'affiche : répondez sur le téléphone",
      "🏆 Votre score dans ce jeu = le nombre de billes qu'il vous reste à la fin"] },
    { type: "liste", titre: "Gagner ou perdre des billes", lignes: [
      "✅ Bonne réponse : vous récupérez votre mise ET vous gagnez autant de billes en plus",
      "⚡ Les équipes les plus rapides gagnent en plus un bonus de billes : {bonusVitesse}",
      "❌ Mauvaise réponse ou pas de réponse : vous perdez les billes misées",
      "🤔 Plus vous êtes sûrs de vous, plus vous pouvez miser gros… et plus vous risquez gros"] },
    { type: "liste", titre: "Exemples", lignes: [
      "Vous avez 10 billes et vous misez 3 : bonne réponse → 13 billes (+ bonus de vitesse éventuel)",
      "Vous avez 10 billes et vous misez 3 : mauvaise réponse → 7 billes",
      "Vous avez 10 billes et vous misez 5 : mauvaise réponse → 5 billes",
      "🆘 À 0 bille, vous n'êtes pas éliminés : vous jouez avec une mise de secours d'une bille, sans risque de perte"] },
    { type: "liste", titre: "La fin du jeu", lignes: [
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) si vous avez encore des billes à la fin",
      "⚖️ En cas d'égalité de billes : l'équipe qui a le plus de bonnes réponses, puis la plus rapide, passe devant"] },
    { type: "pret", titre: "Prêts ?", sous: "Faites vos jeux", lignes: [] }
  ];
  R.battle = [
    { type: "titre", titre: "{titreJeu} — Battle royale", sous: "Une seule équipe restera debout", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "📱 Toutes les équipes encore en vie répondent à la même question",
      "❤️ Chaque équipe a {maxErreurs} vies",
      "💔 Mauvaise réponse ou pas de réponse : une vie en moins",
      "⬛ Plus de vie : votre dalle s'éteint, vous êtes éliminés du jeu"] },
    { type: "liste", titre: "Les points", lignes: [
      "✅ Bonne réponse : +{pointsBonne} points (bonus aux plus rapides : {bonusVitesse})",
      "🏆 Bonus de survie : jusqu'à +{bonusSurvie} pour la dernière équipe debout, et d'autant plus que vous tenez longtemps",
      "😮 Si toutes les équipes encore en vie se trompent en même temps, personne n'est éliminé",
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) pour les équipes encore en vie à la fin",
      "⏱️ {tempsMaxMin} min au plus : à la fin du temps, les équipes encore en vie sont départagées par leurs vies et leurs points"] },
    { type: "pret", titre: "Prêts ?", sous: "Que la dernière équipe gagne", lignes: [] }
  ];
  R.escalier = [
    { type: "titre", titre: "{titreJeu} — L'Escalier", sous: "Demi-finales : le premier au sommet va en finale", lignes: [] },
    { type: "liste", titre: "Deux escaliers, deux duels", lignes: [
      "⚔️ Sur chaque escalier, deux équipes s'affrontent, selon le tableau du tournoi",
      "📱 Les 4 équipes répondent à la même question, de plus en plus difficile",
      "⬆️ Bonne réponse : +1 marche",
      "⬇️ Mauvaise réponse ou pas de réponse : −{recul} marche"] },
    { type: "liste", titre: "Attention à la chute", lignes: [
      "💥 À la {erreursChute}e erreur, l'équipe chute : retour au pied de l'escalier… ou à sa marche sécurisée",
      "🔄 Après une chute, le compteur d'erreurs repart à zéro",
      "🔒 Une seule fois dans le jeu, vous pouvez sécuriser votre marche (bouton sur le téléphone, pendant une question)",
      "🛡️ Une marche sécurisée est un plancher : vous ne redescendrez jamais en dessous"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🏁 La première équipe à atteindre la marche {marches} se qualifie pour la finale ; l'autre est éliminée… et ira au repêchage",
      "⚡ Si les deux équipes atteignent le sommet sur la même question, la plus rapide gagne",
      "⏱️ Au bout de {tempsMaxMin} min, l'équipe la plus haute gagne (égalité : le moins d'erreurs)"] },
    { type: "pret", titre: "Prêts ?", sous: "Montez… sans tomber", lignes: [] }
  ];
  R.carrousel = [
    { type: "titre", titre: "{titreJeu} — Le Carrousel", sous: "Trouvez une salle avant que les portes se ferment", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🎠 Le carrousel tourne… puis les questions tombent, pour toutes les équipes en même temps",
      "🚪 {sallesTxt}, de {groupesTxt} équipes chacune",
      "{!rythme}⚡ Les premières bonnes réponses entrent dans la salle 1, puis la salle 2, et ainsi de suite",
      "{!rythme}🔒 Une salle pleine se ferme : la question suivante est réservée aux équipes encore dehors",
      "{?rythme}🏃 Chaque équipe reçoit ses propres questions sur son téléphone et avance à son rythme",
      "{?rythme}✅ {justesRequises} bonne(s) réponse(s) : votre équipe quitte le carrousel et entre dans la première salle ouverte",
      "{?rythme}🔒 Une salle pleine ferme ses portes ; la suivante s'ouvre. Le carrousel s'arrête quand toutes les salles sont pleines"] },
    { type: "liste", titre: "Les points", lignes: [
      "{?rythme}✅ +{pointsBonne} points par bonne réponse",
      "🏆 Bonus selon la salle : {pointsSalles}",
      "{!rythme}❌ Mauvaise réponse : vous restez dehors et vous retentez votre chance à la question suivante",
      "{?rythme}⏳ Mauvaise réponse : {penalite} s d'attente avant la question suivante — ne répondez pas au hasard !",
      "{!rythme}⛔ Sans salle quand toutes les portes sont fermées : 0 point pour la manche",
      "{?rythme}⏱️ Fin du chrono : les équipes restantes prennent les places libres selon leur nombre de bonnes réponses, sans bonus de salle",
      "⚖️ Égalité : le plus de bonnes réponses, puis la plus rapide, passe devant"] },
    { type: "liste", titre: "Le temps", lignes: [
      "🔁 {manches} manches, avec moins de salles à chaque manche",
      "⏱️ {dureeQ} s par question · {dureeMancheMin} min au plus par manche · {tempsMaxMin} min pour tout le jeu",
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) si votre équipe trouve une salle à chaque manche"] },
    { type: "pret", titre: "Prêts ?", sous: "Le carrousel va tourner", lignes: [] }
  ];
  R.indices = [
    { type: "titre", titre: "{titreJeu} — Les Indices", sous: "Quarts de finale : devinez le mot avant votre adversaire", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "⚔️ Duels selon le tableau du tournoi, mais toutes les équipes jouent en même temps, sur les mêmes mots",
      "💡 Un mot à deviner (un métier, un concept, un outil…) : un premier indice s'affiche",
      "📱 À chaque indice, chaque équipe a UNE tentative : tapez votre réponse sur le téléphone ({dureeIndice} s par indice)"] },
    { type: "liste", titre: "Une tentative par indice", lignes: [
      "✅ Une équipe du duel trouve : elle marque les points de l'indice ({pointsIndices}) et le duel passe au mot suivant",
      "❌ Les deux équipes se trompent : un nouvel indice apparaît, et chacune retente sa chance ({nbIndices} indices au plus)",
      "🔚 Personne n'a trouvé après le dernier indice : le mot est dévoilé, 0 point pour tout le monde",
      "✍️ Les accents, majuscules et petites fautes de frappe sont tolérés ; le jury tranche en cas de doute"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🔤 {nbMots} mots au total",
      "🏆 Dans chaque duel, l'équipe qui a le plus de points se qualifie",
      "⚖️ Égalité : le plus de mots trouvés, puis le temps le plus court ; sinon, mot décisif",
      "➡️ La perdante est éliminée… mais ira au repêchage"] },
    { type: "pret", titre: "Prêts ?", sous: "Premier indice…", lignes: [] }
  ];
  R.cartes = [
    { type: "titre", titre: "{titreJeu} — Duel des cartes", sous: "Attaquez une équipe à chaque question", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "🎯 Avant chaque question, choisissez l'équipe que vous attaquez ({dureeCible} s)",
      "✅ Bonne réponse : +{pointsBonne} points",
      "⚔️ Vous avez juste et votre cible a faux : vous lui volez {vol} points",
      "🛡️ Vous avez faux et votre cible a juste : c'est elle qui vous vole {vol} points"] },
    { type: "liste", titre: "À savoir", lignes: [
      "🤝 Si vous avez tous les deux juste, ou tous les deux faux, aucun vol",
      "⏱️ {nbQuestions} questions au maximum · {tempsMaxMin} min de jeu",
      "{?bonusFin}🏁 Bonus de fin selon l'ordre ({bonusFin}) si vous répondez à toutes les questions"] },
    { type: "pret", titre: "Prêts ?", sous: "Choisissez bien vos cibles", lignes: [] }
  ];
  R.corde = [
    { type: "titre", titre: "{titreJeu} — Tir à la corde", sous: "Le premier tour du tournoi", lignes: [] },
    { type: "liste", titre: "Les face-à-face", lignes: [
      "⚔️ Les équipes s'affrontent deux par deux, selon le tableau du tournoi",
      "📱 Les deux équipes répondent à la même question",
      "💪 Une seule équipe a juste : elle tire la corde d'un cran",
      "⚡ Les deux ont juste : la plus rapide tire"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🏆 La première équipe qui amène la corde à {crans} cran(s) de son côté gagne son face-à-face",
      "⏱️ Chrono de {tempsMaxMin} min : à 0, l'équipe qui a tiré la corde le plus loin de son côté se qualifie",
      "⚖️ Corde au milieu : {prolongation} questions de prolongation en face-à-face",
      "➡️ La gagnante avance dans le tableau ; la perdante est éliminée… mais ira au repêchage"] },
    { type: "pret", titre: "Prêts ?", sous: "Tirez fort !", lignes: [] }
  ];
  R.pont = [
    { type: "titre", titre: "{titreJeu} — Le Pont de verre", sous: "Toutes les équipes éliminées ont une seconde chance", lignes: [] },
    { type: "liste", titre: "Chacun à son rythme", lignes: [
      "📱 Chaque équipe reçoit ses propres questions sur son téléphone",
      "⚡ Pas besoin d'attendre les autres : répondez, puis la question suivante arrive aussitôt",
      "✅ Bonne réponse : vous avancez d'une dalle",
      "❌ Mauvaise réponse : une nouvelle question, mais sur la même dalle"] },
    { type: "liste", titre: "Attention à la vitre", lignes: [
      "🪟 Chaque dalle se brise après un certain nombre d'erreurs : {limites}",
      "🔄 En arrivant sur une nouvelle dalle, le compteur d'erreurs repart à zéro",
      "⏱️ Pas de réponse en {dureeQ} secondes : cela compte comme une erreur",
      "💥 Dalle brisée : l'équipe tombe"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🏁 La première équipe qui traverse le pont fait tomber toutes les autres",
      "🔔 Elle rejoint les deux finalistes pour la grande finale",
      "⌛ Si personne ne traverse en {tempsMaxMin} min, l'équipe allée le plus loin est repêchée"] },
    { type: "pret", titre: "Prêts ?", sous: "Regardez bien où vous mettez les pieds", lignes: [] }
  ];
  R.sablier = [
    { type: "titre", titre: "{titreJeu} — Le Sablier", sous: "Le relais contre la montre", lignes: [] },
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
    { type: "titre", titre: "{titreJeu} — La finale au buzzer", sous: "3 équipes, {manches} manches, un étudiant par manche", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "👤 À chaque manche, un étudiant de chaque équipe tient le téléphone : n°1, puis n°2, puis n°3",
      "📖 La question s'affiche : {lecture} secondes de lecture, puis le buzzer s'active",
      "🔴 Le plus rapide à buzzer répond le premier ({dureeReponse} s)",
      "✅ Juste : il marque {points} point(s) et on passe à la question suivante"] },
    { type: "liste", titre: "Si c'est faux", lignes: [
      "❌ L'écran indique seulement que c'est faux, sans dévoiler la réponse choisie",
      "➡️ La main passe au 2e plus rapide, puis au 3e",
      "🤐 Seules les équipes qui ont buzzé peuvent répondre",
      "{?reveler}💡 Si personne ne trouve, la bonne réponse est affichée"] },
    { type: "liste", titre: "La victoire", lignes: [
      "🔢 {qParManche} questions par manche, {manches} manches",
      "➕ Les points de toutes les manches s'additionnent",
      "🏆 L'équipe qui a le plus de points remporte les Olympiades",
      "⚖️ En cas d'égalité : mort subite, la première bonne réponse gagne"] },
    { type: "pret", titre: "Prêts ?", sous: "La main sur le buzzer", lignes: [] }
  ];

  R.inseparables = [
    { type: "titre", titre: "Les Inséparables", sous: "Ensemble… ou rien", lignes: [] },
    { type: "liste", titre: "Comment jouer", lignes: [
      "👥 Vous jouez avec votre binôme, mais chacun sur SON téléphone",
      "🔀 À chaque manche, chaque étudiant reçoit une question DIFFÉRENTE : de celle de son partenaire et de celles de tous les autres",
      "🤫 Inutile de regarder l'écran du voisin : personne n'a la même question",
      "⏱️ Même chrono pour tout le monde, puis révélation commune à l'écran"] },
    { type: "liste", titre: "Les points", lignes: [
      "💞 Les deux membres répondent juste : le binôme marque {pointsPaire} points",
      "💔 Un seul se trompe (ou ne répond pas) : le lien se brise, 0 point pour le binôme",
      "{?bonusSerie}🔥 Réussites d'affilée : +{bonusSerie} point(s) de bonus par manche de série",
      "🔁 Après chaque révélation, nouvelle question pour tous, pendant {tempsMaxMin} minutes"] },
    { type: "pret", titre: "Prêts ?", sous: "Votre partenaire compte sur vous", lignes: [] }
  ];

  /* ---------- Démonstration : une question d'exemple et ce qui se passe ensuite ---------- */
  var QD = {
    tn: { texte: "La trésorerie nette est égale à :", options: { A: "FR − BFR", B: "BFR − FR", C: "FR + BFR", D: "Capitaux propres − Dettes" }, bonne: "A", module: "Diagnostic financier", niveau: 1 },
    per: { texte: "Une action cote 120 DH et son bénéfice par action est de 8 DH. Quel est son PER ?", options: { A: "960", B: "112", C: "15", D: "0,07" }, bonne: "C", module: "Évaluation d'entreprise", niveau: 2 },
    va: { texte: "10 000 DH placés 2 ans à 5 % (intérêts composés). Valeur acquise ?", options: { A: "11 000 DH", B: "11 025 DH", C: "10 500 DH", D: "11 050 DH" }, bonne: "B", module: "Mathématiques financières", niveau: 1 },
    roe: { texte: "Quel ratio mesure la rentabilité des capitaux propres ?", options: { A: "ROA", B: "BFR", C: "ROE", D: "DSO" }, bonne: "C", module: "Diagnostic financier", niveau: 1 },
    van: { texte: "Une VAN positive signifie que le projet :", options: { A: "Détruit de la valeur", B: "Crée de la valeur", C: "Est sans risque", D: "A un TRI nul" }, bonne: "B", module: "Choix d'investissement", niveau: 2 },
    audit: { texte: "Laquelle de ces affirmations sur l'audit légal est FAUSSE ?", options: { A: "Il est réalisé par un commissaire aux comptes", B: "Il aboutit à une opinion sur les comptes", C: "Il garantit l'absence totale de fraude", D: "Il s'appuie sur des sondages" }, bonne: "C", module: "Audit", niveau: 2 },
    liq: { texte: "Le ratio de liquidité générale se calcule par :", options: { A: "Résultat net / CA", B: "Dettes / Capitaux propres", C: "Capitaux propres / Total bilan", D: "Actif circulant / Dettes à court terme" }, bonne: "D", module: "Diagnostic financier", niveau: 2 },
    medaf: { texte: "Modèle reliant la rentabilité attendue d'une action à son bêta :", options: { A: "Gordon-Shapiro", B: "Le MEDAF", C: "Black-Scholes", D: "Le modèle de Baumol" }, bonne: "B", module: "Marchés financiers", niveau: 3 }
  };
  var DEMOS = {
    libre: { q: "tn", lignes: ["📱 Chaque équipe choisit sa réponse sur son téléphone", "⏱️ Le chrono s'écoule, les réponses se figent", "✅ Réponse A : les équipes justes marquent des points"] },
    soleil: { q: "tn", lignes: ["🟢 Feu vert : la poupée a le dos tourné, vous répondez sur le téléphone", "🔴 Feu rouge : la poupée se retourne, les réponses sont figées", "✅ Réponse A : les équipes justes avancent de {pasBonne} pas (bonus pour les plus rapides)", "❌ Faux : vous restez sur place · 😴 pas de réponse : vous reculez"] },
    battle: { q: "per", lignes: ["📱 Toutes les équipes encore en vie répondent à la même question", "✅ Réponse C (120 ÷ 8 = 15) : les équipes justes marquent des points", "💔 Erreur ou pas de réponse : un cœur en moins", "⬛ Plus de cœur : la dalle s'éteint, l'équipe est éliminée"] },
    billes: { q: "va", avant: "Avant la question, vous voyez seulement : « Mathématiques financières · niveau 1 »", lignes: ["🎲 Vous misez de 1 à {miseMax} billes, sans connaître la question", "📱 La question s'affiche et vous répondez", "✅ Réponse B : vous gagnez autant de billes que votre mise", "❌ Faux : vous perdez les billes misées"] },
    carrousel: { q: "roe", lignes: ["🎠 Le manège tourne : chaque équipe reçoit ses propres questions sur son téléphone", "✅ Réponse C : +1 bonne réponse… il en faut {justesRequises} pour quitter le manège", "🚪 L'équipe entre alors dans la première salle ouverte", "❌ Erreur : quelques secondes de pénalité avant la question suivante"] },
    corde: { q: "van", lignes: ["⚔️ Deux équipes face à face reçoivent la même question", "✅ Réponse B : une seule équipe a juste ? Elle tire la corde d'un cran", "⚡ Les deux ont juste ? La plus rapide tire", "🏁 À la fin du chrono, l'équipe qui a tiré le plus loin se qualifie"] },
    indices: { mot: { indices: ["Je reviens chaque année", "Je dépends du résultat de l'exercice", "L'assemblée générale décide de mon montant", "Je rémunère l'actionnaire"], mot: "DIVIDENDE" },
               lignes: ["🔎 Indice 1 : chaque équipe tente sa chance une fois", "❌ « Bénéfice » et « Impôt » : les deux ont faux… indice 2 !", "✅ À l'indice 3, l'équipe A tape « dividende » : elle marque et le duel passe au mot suivant", "🔚 Si personne ne trouve au dernier indice, le mot est dévoilé"] },
    escalier: { q: "audit", lignes: ["📱 Les 4 équipes répondent à la même question", "✅ Réponse C (l'affirmation FAUSSE) : +1 marche", "⬇️ Erreur : vous redescendez · 💥 trop d'erreurs : chute", "🔒 Une fois dans le jeu, vous pouvez sécuriser votre marche"] },
    inseparables: { q: "roe", lignes: ["📱 Sara reçoit cette question… Omar, son binôme, en reçoit une autre", "✅ Sara répond C (juste) · ✅ Omar répond juste à la sienne : 💞 +{pointsPaire} points", "❌ Si Omar s'était trompé : 💔 le lien se brise, 0 point pour le binôme", "🔀 À la question suivante, chacun reçoit une nouvelle question, toujours différente"] },
    pont: { q: "liq", lignes: ["📱 Chaque équipe avance à son rythme, avec ses propres questions", "✅ Réponse D : vous avancez d'une dalle", "❌ Erreur : nouvelle question sur la même dalle… qui se fissure", "💥 Trop d'erreurs sur une dalle : la vitre se brise"] },
    face: { q: "medaf", lignes: ["🔢 « QUESTION N° 1 » s'affiche, puis 3 secondes de compte à rebours", "📖 Lecture de la question, puis le buzzer s'active", "🔴 Le plus rapide à buzzer répond : réponse B, le point est pour lui", "➡️ S'il se trompe, la main passe au suivant"] }
  };
  Object.keys(DEMOS).forEach(function (id) {
    if (!R[id]) return;
    var D = DEMOS[id], d = { type: "demo", titre: "Démonstration", demo: id, lignes: D.lignes.slice(), notes: "Montrer l'exemple, attendre que la bonne réponse s'allume, puis commenter ce qui se passe ligne par ligne." };
    var k = R[id].length - 1; if (R[id][k].type !== "pret") k = R[id].length;
    R[id].splice(k, 0, d);
  });
  OLY.demoJeu = function (id) { var D = DEMOS[id] || {}; return { q: D.q ? QD[D.q] : null, mot: D.mot || null, avant: D.avant || "" }; };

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
  function fmt(v, k) {
    if (k === "limites") { var l = Array.isArray(v) ? v : String(v || "").split(/[,; ]+/).filter(Boolean); return l.map(function (x, i) { return "dalle " + (i + 1) + " : " + x; }).join(" · "); }
    if (Array.isArray(v)) return v.map(function (x, i) { return "+" + x; }).join(" / ");
    return v == null ? "" : String(v);
  }
  OLY.valeursJeu = function (id, cfg, extra) {
    var J = OLY.JEUX[id] || {}, v = Object.assign({}, cfg || {}, extra || {});
    v.nom = J.nom || ""; v.num = J.num || ""; v.titreJeu = OLY.titreJeu(id);
    v.pointsMode = (cfg || {}).mode !== "questions";
    v.departageTemps = (cfg || {}).departage !== "mort_subite";
    if (!Number(v.nbParticipants)) v.nbParticipants = v.nbEquipes || "toutes les";
    function lst(x) { return Array.isArray(x) ? x : String(x == null ? "" : x).split(/[,; ]+/).filter(Boolean); }
    if (id === "carrousel") {
      v.rythme = v.mode === "rythme";
      var sl = lst(v.salles), gl = lst(v.groupes), n = Number(v.manches) || 1, ts = [], tg = [];
      for (var m = 0; m < n; m++) { ts.push(sl[Math.min(m, sl.length - 1)]); tg.push(gl[Math.min(m, gl.length - 1)]); }
      v.sallesTxt = ts.every(function (x) { return x === ts[0]; }) ? ts[0] + " salles à chaque manche" : ts.join(", ") + " salles selon la manche";
      v.groupesTxt = tg.every(function (x) { return x === tg[0]; }) ? String(tg[0]) : tg.join(", ");
      v.pointsSalles = lst(v.points).map(function (x, i) { return "salle " + (i + 1) + " : +" + x; }).join(" · ");
    }
    if (id === "indices") v.pointsIndices = lst(v.points).slice(0, Number(v.nbIndices) || 5).map(function (x, i) { return "indice " + (i + 1) + " : " + x + " pts"; }).join(" · ");
    return v;
  };
  function remplir(txt, vals) {
    return String(txt == null ? "" : txt).replace(/\{(\w+)\}/g, function (m, k) { return k in vals ? fmt(vals[k], k) : m; });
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
    var vals = Object.assign({ titre: r.titre || "", sousTitre: r.sousTitre || "", nbEquipes: r.nbEquipes, joueurs: (config || {}).joueurs || 3 },
      (partie.type === "regles" && OLY.cfgJeu && OLY.JEUX && OLY.JEUX[partie.jeuP]) ? OLY.valeursJeu(partie.jeuP, OLY.cfgJeu(partie.jeuP, null)) : {}, partie.vals || {});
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
    inseparables: '<div class="sc-insep"><span>📱</span><b>💞</b><span>📱</span></div>',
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
        lignes.map(function (l) { return '<div class="dp-sous petit">' + E(l) + '</div>'; }).join("") +
        (!ctx.jeu && (ctx.ecoles || []).some(function (e) { return e.logo; }) ? '<div class="dp-bandeau-logos">' + ctx.ecoles.filter(function (e) { return e.logo; }).map(function (e) { return '<img src="' + e.logo + '" alt="">'; }).join("") + '</div>' : "") + '</div>';
    } else if (d.type === "ecoles") {
      var ec = ctx.ecoles || [];
      h = '<div class="dp">' + titre + '<div class="dp-ecoles">' + ec.map(function (e, i) {
        return '<div class="dp-ecole" style="animation-delay:' + (0.2 + i * 0.35).toFixed(2) + 's">' + (e.logo ? '<div class="dp-ecole-logo"><img src="' + e.logo + '" alt=""></div>' : "") +
          '<div class="dp-ecole-nom">' + E(e.nom) + '</div><div class="dp-ecole-eq">' + (e.n ? E(e.prefixe + "001 → " + e.prefixe + ("00" + e.n).slice(-3)) : "") + '</div></div>';
      }).join("") + '</div>' + (lignes.length ? '<div class="dp-pied-liste">' + lignes.map(E).join(" · ") + '</div>' : "") + '</div>';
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
    } else if (d.type === "demo") {
      var DM = OLY.demoJeu(d.demo || ctx.jeu), q = DM.q, cible = "";
      if (DM.mot) {
        cible = '<div class="dm-mot"><ol>' + DM.mot.indices.map(function (t, i) { return '<li style="animation-delay:' + (0.4 + i * 1.1).toFixed(1) + 's"><b>Indice ' + (i + 1) + '</b> ' + E(t) + '</li>'; }).join("") + '</ol>' +
          '<div class="dm-reponse" style="animation-delay:' + (0.6 + DM.mot.indices.length * 1.1).toFixed(1) + 's">' + E(DM.mot.mot) + '</div></div>';
      } else if (q) {
        cible = (DM.avant ? '<div class="dm-avant">' + E(DM.avant) + '</div>' : "") +
          '<div class="dm-q"><div class="dm-meta">' + E(q.module) + ' · niveau ' + q.niveau + '</div><div class="dm-texte">' + E(q.texte) + '</div><div class="dm-options">' +
          Object.keys(q.options).map(function (L, i) { return '<div class="dm-opt' + (L === q.bonne ? " bonne" : "") + '" style="animation-delay:' + (0.5 + i * 0.25).toFixed(2) + 's"><span>' + L + '</span>' + E(q.options[L]) + '</div>'; }).join("") +
          '</div></div>';
      }
      var d0 = DM.mot ? 0.8 + DM.mot.indices.length * 1.1 : 3.6;
      h = '<div class="dp dp-demo">' + titre + '<div class="dm-corps">' + cible + '<ol class="dm-etapes">' + lignes.map(function (l, i) {
        return '<li style="animation-delay:' + (d0 + i * 0.9).toFixed(1) + 's">' + E(l) + '</li>'; }).join("") + '</ol></div></div>';
    } else if (d.type === "pret") {
      h = '<div class="dp dp-pret"><div class="dp-pret-titre">' + E(d.titre || "Prêts ?") + '</div>' + (d.sous ? '<div class="dp-sous">' + E(d.sous) + '</div>' : "") +
        lignes.map(function (l) { return '<div class="dp-sous petit">' + E(l) + '</div>'; }).join("") + img + '</div>';
    } else {
      h = '<div class="dp">' + titre + (d.sous ? '<div class="dp-sous">' + E(d.sous) + '</div>' : "") + puces() + img + '</div>';
    }
    return h;
  };
})();
