# Carte scolaire — PWA (Bénin)

Application web installable pour créer une carte d'identité scolaire (recto + verso), 100 % côté navigateur.

## Mise en ligne
Déposez ce dossier tel quel sur Netlify (glisser-déposer), GitHub Pages ou tout hébergement **HTTPS**.
HTTPS est obligatoire pour la caméra, l'installation (PWA) et le mode hors ligne.

## À personnaliser
- `assets/emblem.svg` : emblème de remplacement. Remplacez-le par l'emblème officiel du Bénin
  (ou déposez `assets/emblem.png`, qui est chargé en priorité). Format carré, fond transparent.
- `js/card.js` : `FORMATS` (formats et champs de chaque format), `MINISTRIES` (textes de tutelle).
- `js/app.js` : `FIELDS` / `SCHOOL` (libellés des champs), `ACCENTS` (couleurs proposées).

## Numéro de carte
`BJ-26-CGC-529523-S` = pays, année scolaire, code établissement (3 lettres), série aléatoire de 6 chiffres, caractère de contrôle.
Le contrôle est vérifiable avec `CardKit.verifyNumber(numero)`. Le même numéro est encodé en code-barres Code 39 au verso.

## Photo guidée
Détection du visage avec MediaPipe (chargé depuis jsDelivr au premier usage, puis mis en cache). Si elle est indisponible,
le bouton « Capturer maintenant » reste disponible. Aucune image n'est envoyée sur un serveur.

## Fichiers
index.html, styles.css, js/{card,camera,app}.js, sw.js (hors ligne), manifest.webmanifest, icons/, assets/, _headers (Netlify)
