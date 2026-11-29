/* =========================================================================
   OLYMPIADES DE LA FINANCE — Configuration
   -------------------------------------------------------------------------
   1) Tant que "apiKey" vaut "A_REMPLIR", la plateforme tourne en MODE DÉMO :
      tout se passe dans votre navigateur (plusieurs onglets sur le même
      ordinateur). Idéal pour tester avant l'événement.
   2) Pour jouer avec les téléphones des équipes, collez ici la configuration
      de votre projet Firebase (voir LISEZMOI.md, étape 2).
   ========================================================================= */

window.OLY_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAQLcKP3JZ_uMB-oCXD9XTYFNlk5Z9hoZM",
  authDomain: "olympiades-finance-heec.firebaseapp.com",
  databaseURL: "https://olympiades-finance-heec-default-rtdb.europe-west1.firebasedatabase.app",          // ex. https://olympiades-finance-default-rtdb.europe-west1.firebasedatabase.app
  projectId: "olympiades-finance-heec",
  storageBucket: "olympiades-finance-heec.firebasestorage.app",
  messagingSenderId: "659625272815",
  appId: "1:659625272815:web:e915449dfb6d3037bc821a"
};

/* Réglages de l'événement (modifiables aussi depuis la console) */
window.OLY_REGLAGES = {
  titre: "Olympiades de la Finance",
  sousTitre: "Master 1 — Édition 2026",
  nbEquipes: 12,
  pointsBonneReponse: 10,     // points pour une bonne réponse (jeu « Quiz »)
  bonusVitesse: [3, 2, 1],    // bonus pour les 1re, 2e, 3e équipes justes les plus rapides
  dureeParDefaut: 30,         // secondes, si la colonne « duree » est vide
  toleranceMs: 1500           // marge réseau acceptée après la fin du chrono
};
