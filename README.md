# SHNOPIA // TS303 Bass Line — To Yenkov Edition

Synthé de basse acid et séquenceur 16 pas, jouable directement dans le navigateur, sur téléphone ou ordinateur.

**▶ Jouer : https://haarsk.github.io/shnopia-ts303/**

## Aussi dans ce dépôt : Shnopia Voice Tune Pro

Rack de traitement de voix dans le navigateur (correction de hauteur, EQ, compresseur, de-esser, réverb, delay, doubleur, mastering), To Yenkov, From Pantin.

**▶ Ouvrir : https://haarsk.github.io/shnopia-ts303/voice-tune-pro/**

Tout tient dans `voice-tune-pro/index.html`.

## Ce qu'il y a dedans

- **Séquenceur 16 pas** : note, octave, gate, accent et slide par pas, tempo de 60 à 200 BPM, swing
- **4 presets prêts à jouer** (pas, son, tempo, swing) et un générateur aléatoire **ACID GEN**
- **VCO + sub-oscillateur** : dent de scie ou carré, sub à -1 ou -2 octaves
- **Filtre résonant 24 dB** avec enveloppe, accent et slide
- **LFO** vers le filtre ou la hauteur
- **Overdrive** et **delay** calé sur le tempo
- **Oscilloscope** en temps réel

## Jouer

1. Appuie sur **PLAY** : le navigateur n'active le son qu'après un premier geste.
2. Tourne les potards en glissant vers le haut ou le bas, à la molette, ou au clavier : touche Tab pour passer de l'un à l'autre, flèches pour régler finement, Page haut / Page bas pour les grands pas.
3. Pour écrire une ligne, clique sur un pas puis sur une touche du clavier. La sélection avance toute seule.
4. Le bouton **MODE** bascule entre le format téléphone et le rack large.
5. Sur un interrupteur à plusieurs positions (SYNC TIME, LFO SHAPE), clique directement sur la position voulue.

## Le son

- **OUTPUT** est un vrai volume : il agit après le compresseur. La sortie ne dépasse jamais le maximum, même avec résonance, drive et accent à fond, donc plus d'écrêtage.
- Le **LFO vers le filtre** balaie en intervalles (jusqu'à 2 octaves de part et d'autre du CUTOFF).
- Le séquenceur garde le tempo quand l'onglet passe en arrière-plan sur ordinateur. Sur téléphone, le système peut couper le son d'une page cachée : il reprend au retour sur la page.

## Presets

**SAVE** mémorise les 16 pas, tous les réglages du son, le tempo et le swing dans le PAT affiché, en remplaçant ce qu'il contenait.
Les presets restent dans le navigateur de l'appareil utilisé. Ce qui n'est pas enregistré disparaît quand on change de PAT ou qu'on recharge la page.
Quand les 4 PAT sont enregistrés, **COPIER LES 4** les met dans le presse-papiers.

## Lancer en local

Ouvre `index.html` dans un navigateur, ou lance `npm start` puis va sur http://localhost:8303.

Après avoir ajouté des classes Tailwind dans `index.html` ou `js/app.js` :

```
npm install
npm run build:css
```

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | La façade du synthé |
| `css/style.css` | Le look : style Yenkov (alu brossé, plaque gravée, jaune acide) |
| `css/tailwind.css` | Mise en page, fichier généré |
| `js/presets.js` | Les 4 presets par défaut |
| `js/app.js` | Moteur audio (Web Audio), séquenceur et interface |
