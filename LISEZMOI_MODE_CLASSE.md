# Mise à jour 16 — le Mode Classe

Le Mode Classe reprend les jeux des Olympiades pour vos séances de cours, avec une **note sur 20 par étudiant**.

Il se trouve dans le dossier `classe/` du même site :
- Accueil : `https://heec-olympiades.github.io/HEEC-Olympiades/classe/`
- Console : `…/classe/console.html`
- Arène : `…/classe/arene.html`

Les données de la classe sont rangées à part dans Firebase (branche `classe`). Ouvrir, réinitialiser ou fermer une séance ne touche **jamais** aux Olympiades.

## 1. Installation (une seule fois)

1. Remplacez les fichiers du site par ceux du dossier `site` de ce zip.
   - Gardez votre fichier `js/config.js` : il n'est pas dans le zip.
   - Le nouveau dossier `classe/` doit être placé à la racine du site, à côté de `console.html`.
2. **Republiez les règles Firebase.** C'est indispensable : sans cette étape, les téléphones des étudiants ne pourront pas se connecter.
   - Dans Firebase, ouvrez Realtime Database, puis l'onglet Règles.
   - Collez le contenu de `database.rules.json`, puis cliquez sur Publier.
   - Ces règles contiennent aussi celles des Olympiades : rien ne change pour le 29/12.

## 2. Avant le cours : la liste de la classe

1. Ouvrez la console du Mode Classe, onglet **🎓 Classe**, puis le bloc **Classes**.
2. Dépliez « ➕ Nouvelle classe / mettre à jour la liste ».
3. Donnez un nom à la classe, par exemple « M1 IMF — Méthodologie ».
4. Ajoutez la liste des étudiants, de l'une de ces deux façons :
   - importez un fichier Excel ou CSV avec les colonnes **Matricule**, **Nom**, **Prénom**. Un modèle est fourni : `classe/modele_liste_classe.xlsx`. Le matricule est facultatif ;
   - ou copiez les trois colonnes depuis Excel et collez-les dans la zone de texte.

Les listes restent enregistrées : une classe se crée une seule fois.

## 3. Pendant le cours : la séance

1. Ouvrez le bloc **Séance**, puis « Ouvrir une nouvelle séance ».
2. Choisissez le titre de la séance et le mode :
   - **Individuel** : chaque étudiant joue pour lui-même ;
   - **Groupes formés par les étudiants** : vous fixez la taille maximale d'un groupe (2 à 6).
3. Projetez l'**arène**. Elle affiche le QR code et la liste des connectés en direct.
4. Les étudiants scannent le QR code et **choisissent leur nom** dans la liste (une barre de recherche les aide).
5. En mode groupes, chaque étudiant :
   - soit **crée un groupe** et lui donne un nom ;
   - soit **rejoint** un groupe existant (un groupe complet ne peut plus être rejoint).
6. Cliquez sur **« ✅ Valider les groupes et passer aux jeux »**.
   - Les étudiants restés sans groupe complètent automatiquement les groupes incomplets.
   - Dans chaque groupe, un seul téléphone répond (✋) : par défaut, celui de l'étudiant qui a créé le groupe.
   - Les autres téléphones (👀) restent connectés et affichent les questions, mais ne peuvent pas répondre.
7. Changer de téléphone répondant :
   - dans la console, cliquez sur « faire répondre » à côté du nom de l'étudiant ;
   - ou l'étudiant appuie sur « Je veux répondre » : sa demande est acceptée automatiquement entre deux jeux.
8. Un étudiant arrivé en retard apparaît dans « Arrivés après la validation ». Vous pouvez l'ajouter :
   - comme joueur, en mode individuel ;
   - à un groupe existant ou à un nouveau groupe, en mode groupes.
9. Lancez les jeux comme pour les Olympiades, depuis les onglets **Jeux à points** et **Duels & finale**. Tous les jeux sont disponibles.
   - Les questions, les mots du jeu des Indices et les présentations s'importent dans les onglets **Questions** et **Présentations**, comme d'habitude.
   - Après chaque jeu, les points s'affichent normalement.

## 4. La note sur 20

Le bloc **Notes de la séance** calcule les notes en direct. Les étudiants ne les voient pas tant que vous ne les publiez pas.

**La formule :**

> Note = 20 × Σ (coefficient × points obtenus ÷ points maximum) ÷ Σ coefficients

- Pour chaque jeu, vous réglez :
  - s'il compte dans la note ;
  - son **coefficient** ;
  - ses **points maximum**.
- Si vous laissez la case « points maximum » vide, le maximum est le **meilleur score obtenu** dans la séance. Pour fixer un maximum théorique, tapez-le dans la case.
- Pour les jeux en duel (Tir à la corde, Escalier, Pont de verre), on compte 1 point par bonne réponse.
- En mode groupes, les points du groupe comptent pour **chacun de ses membres**.
- La base de la note peut aussi être **« Bonnes réponses »** : nombre de bonnes réponses sur le nombre de questions posées.
- Un étudiant de la liste qui ne s'est pas connecté est noté **ABS**.

À la fin de la séance :
- **📤 Publier les notes sur les téléphones** : chaque étudiant voit sa note et le détail par jeu. La séance est aussi enregistrée dans l'historique ;
- **⬇️ Excel de la séance** : le tableau des notes ;
- **🗂️ Historique de la classe** : une ligne par séance, et un fichier Excel qui regroupe toutes les séances de la classe (avec la moyenne de chaque étudiant).

## 5. Bon à savoir

- Ouvrir une nouvelle séance remet à zéro les jeux et les scores de la classe. Pensez à **publier ou enregistrer** les notes avant.
- Les questions, mots, présentations et réglages des jeux sont conservés d'une séance à l'autre.
- Le mode démo fonctionne aussi pour le Mode Classe : ouvrez plusieurs onglets du même navigateur, et chaque onglet `classe/equipe.html` joue le rôle d'un téléphone.
- Si vous préférez ne rien changer avant les Olympiades, vous pouvez installer cette mise à jour après le 29/12. Elle a été testée avec les Olympiades et ne modifie pas leur fonctionnement.
