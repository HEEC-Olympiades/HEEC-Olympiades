# Mise à jour 35 : questionnaire de satisfaction

Cette mise à jour ajoute un questionnaire de satisfaction anonyme, dans le même univers que le formulaire d'inscription, et un onglet ⭐ Satisfaction dans la console. Elle part de la version 31 à 34 déjà en ligne.

## 1. Fichiers à envoyer sur GitHub

Sur GitHub : « Add file », puis « Upload files ». Glissez le contenu du dossier (les fichiers et les dossiers `css` et `js`), puis « Commit changes ».

Fichiers nouveaux :
- satisfaction.html
- css/satisfaction.css
- js/satisfaction.js
- js/satisfaction-questions.js
- js/console-satisfaction.js

Fichiers modifiés :
- console.html (nouvel onglet ⭐ Satisfaction)
- css/style.css (styles de l'onglet)
- js/console.js (une seule ligne ajoutée pour l'onglet)
- database.rules.json (nouvelle règle « satisfaction »)

Le fichier js/config.js n'est pas dans le zip : votre connexion Firebase ne change pas. Vos réglages, vos sons et vos données ne sont pas touchés.

## 2. Étape obligatoire : publier les règles Firebase

Sans cette étape, les étudiants ne pourront pas envoyer leurs réponses.

1. Ouvrez la console Firebase, puis « Realtime Database », onglet « Règles ».
2. Remplacez tout le contenu par celui du nouveau fichier database.rules.json.
3. Cliquez sur « Publier ».

## 3. Utilisation le jour J

1. Dans la console, ouvrez l'onglet ⭐ Satisfaction.
2. Collez le lien WeTransfer des photos dans « Lien vers les photos », puis cliquez sur « Enregistrer le lien ».
3. Cliquez sur « Ouvrir le questionnaire ».
4. Envoyez le lien aux étudiants, ou projetez le QR code avec « 🔳 QR code en grand ».
5. Suivez les résultats en direct : moyennes par affirmation et par volet, sur 5.
6. À la fin, cliquez sur « ⬇️ Excel ». Le fichier contient 4 onglets : Moyennes, Réponses, Questions et Échelle.
7. Cliquez sur « Fermer le questionnaire » quand vous avez terminé.

## Bon à savoir

- **Échelle :** 5 points, de 1 = « Pas du tout d'accord » à 5 = « Tout à fait d'accord ». Seules les deux extrémités sont nommées. Le « % d'accord » de la console compte les réponses 4 et 5.
- **Design :** la progression avance sur un pont de verre de 6 dalles. En arrière-plan, des figures au trait très discrètes (poupée, bocal de billes, escalier, corde, feu tricolore, buzzer…) rappellent les épreuves sans encombrer l'écran.

- **Anonymat :** aucun nom, aucun code d'équipe et aucun identifiant de connexion ne sont enregistrés. La console affiche le jour de chaque suggestion, jamais l'heure.
- **Une réponse par téléphone :** le téléphone retient qu'il a déjà répondu. Le même navigateur ne peut donc pas répondre deux fois.
- **Réponses en cours :** si un étudiant ferme la page en cours de route, ses réponses sont gardées sur son téléphone jusqu'à l'envoi.
- **Lien WeTransfer :** il expire en général après 7 jours. Vous pouvez le remplacer à tout moment dans la console, et le bouton de fin se met à jour tout seul.
- **Tests :** pour repartir de zéro après vos tests, utilisez « 🗑️ Effacer toutes les réponses ». Une double confirmation vous est demandée.
