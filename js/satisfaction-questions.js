/* =========================================================================
   Questionnaire de satisfaction : volets et affirmations (partagé par
   satisfaction.html et l'onglet ⭐ Satisfaction de la console).
   Échelle de Likert à 5 points : 1 = Pas du tout d'accord … 5 = Tout à fait d'accord
   (seules les deux extrémités sont nommées)
   ========================================================================= */
window.OLY_SATISF = {
  points: 5,
  bornes: ["Pas du tout d'accord", "Tout à fait d'accord"],
  volets: [
    { id: "orga", forme: "s-rond", titre: "Organisation et accueil", questions: [
      { id: "q1", txt: "Les informations reçues avant l'événement (inscription, date, lieu) étaient claires." },
      { id: "q2", txt: "L'accueil le jour J était bien organisé." },
      { id: "q3", txt: "Le programme de la matinée a été respecté." }
    ] },
    { id: "tech", forme: "s-tri", titre: "Plateforme et technique", questions: [
      { id: "q4", txt: "Se connecter avec le QR code a été simple." },
      { id: "q5", txt: "La plateforme a bien fonctionné sur mon téléphone." },
      { id: "q6", txt: "Les écrans de l'arène étaient lisibles et faciles à suivre." }
    ] },
    { id: "jeux", forme: "s-carre", titre: "Jeux et contenu", questions: [
      { id: "q7", txt: "Les règles de chaque jeu étaient bien expliquées." },
      { id: "q8", txt: "Les questions étaient adaptées à mon niveau." },
      { id: "q9", txt: "Les jeux étaient variés et stimulants." },
      { id: "q10", txt: "La compétition m'a permis de réviser des notions de finance." }
    ] },
    { id: "anim", forme: "s-rond", titre: "Animation et ambiance", questions: [
      { id: "q11", txt: "L'animation des présentatrices était dynamique." },
      { id: "q12", txt: "La musique et la mise en scène rendaient l'expérience immersive." },
      { id: "q13", txt: "La décoration reflétait bien le thème." }
    ] },
    { id: "logi", forme: "s-tri", titre: "Logistique et récompenses", questions: [
      { id: "q14", txt: "La pause café était satisfaisante." },
      { id: "q15", txt: "Les récompenses étaient à la hauteur de la compétition." }
    ] },
    { id: "glob", forme: "s-carre", titre: "Satisfaction globale", questions: [
      { id: "q16", txt: "Globalement, je suis satisfait(e) de ma participation." },
      { id: "q17", txt: "Je participerais volontiers à une prochaine édition." }
    ] }
  ]
};
