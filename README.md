# SHNOPIA // TS303 Bass Line

Synthé de basse acid et séquenceur 16 pas, jouable directement dans le navigateur, sur téléphone ou ordinateur.

**▶ Jouer : https://ucinegrip.com/musique/ts303/** (portail UCineGrip, avec compte ; sans compte, démo de 10 minutes)

## Aussi dans ce dépôt : Shnopia Voice Tune Pro

Rack de traitement de voix dans le navigateur (correction de hauteur, EQ, compresseur, de-esser, réverb, delay, doubleur, mastering).

**▶ Ouvrir : https://ucinegrip.com/musique/voice-tune-pro/**

Tout tient dans `voice-tune-pro/index.html`.

Depuis la V0.99.34, c'est aussi un outil vocal temps réel : « 🎤 Micro live » corrige la voix du micro en direct (latence « Faible » ou « Qualité », retour casque, « ● REC » pour enregistrer la voix traitée ; l'enregistrement est réservé aux comptes).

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

- **VOLUME**, sur la plaque en métal, règle toute la sortie (synthé, boîte à rythme, clic). Il reste hors des presets et de l'export WAV, et garde son réglage d'une fois sur l'autre.
- **OUTPUT** est un vrai volume : il agit après le compresseur. La sortie ne dépasse jamais le maximum, même avec résonance, drive et accent à fond, donc plus d'écrêtage.
- Le **LFO vers le filtre** balaie en intervalles (jusqu'à 2 octaves de part et d'autre du CUTOFF).
- Le séquenceur garde le tempo quand l'onglet passe en arrière-plan sur ordinateur. Sur téléphone, le système peut couper le son d'une page cachée : il reprend au retour sur la page.

## Transport

Le panneau **TRANSPORT**, en haut, regroupe les gros boutons lumineux : **PLAY** (repart du début s'il joue déjà), **STOP**, **LOOP** (éteint : la séquence s'arrête à la fin des mesures), **REC**, **MESURES**, **DEL** et les exports **WAV** et **MIDI**.

**PRÉFS** ouvre les préférences : choix de la sortie audio (carte son) et de l'entrée MIDI. Le choix de la sortie demande Chrome ou Edge.

## Boucle, mouvements de potards et export

- **MESURES** (de 1 à 128) fixe la longueur de la boucle, pour la lecture, les mouvements enregistrés et l'export.
- **● REC** et **OVERDUB** (potards), comme sur une MPC : pendant la lecture, REC efface ce qui était enregistré au passage et le remplace, puis passe tout seul en OVERDUB après un tour de boucle ; OVERDUB ajoute par-dessus. Un potard enregistré est cerclé de rouge. **DEL** efface tout.
- **REC** et **DEL** par section : dès qu'un potard d'une section est cerclé de rouge, les deux boutons apparaissent dans le titre de la section. Un appui sur un potard cerclé de rouge le sélectionne (un ou plusieurs) ; DEL efface et REC réenregistre seulement ceux-là, ou tous ceux de la section sans sélection.
- **CLICK** : métronome, un clic par temps. Il n'est pas dans l'export.
- **EXPORT WAV** : la boucle en audio, à la longueur et au tempo choisis, mouvements compris. Elle boucle sans trou (la queue du delay est déjà dedans).
- **EXPORT MIDI** : les notes de la ligne en fichier `.mid` (accent = vélocité forte, slide = notes liées). Si un clavier MIDI est réglé, le fichier contient aussi ses boutons : chaque potard relié part en CC, sur le canal de son bouton, avec sa position de départ et ses mouvements enregistrés.

Les mouvements de potards ne sont pas gardés par SAVE : ils disparaissent quand on recharge la page.

## Clavier MIDI (Arturia ou autre)

Les claviers et contrôleurs MIDI sont branchés automatiquement : le navigateur demande l'accès une seule fois, au premier geste (plaque d'intro ou PLAY) ; ensuite tout est détecté à l'ouverture et au branchement. Le bouton **MIDI** ouvre le panneau des correspondances.
Il faut Chrome, Edge ou Firefox : Safari ne gère pas le MIDI.

- Le clavier joue la basse : notes liées = slide, frappe forte = accent, pitch bend = ± 2 demi-tons.
- Le modèle est reconnu à son nom (MiniLab 3, MiniLab mkII, KeyLab Essential, KeyLab) et ses potards et faders sont reliés à ceux du synthé avec leurs réglages d'usine. Le sélecteur **MODÈLE** permet de changer.
- **CLAVIER** ouvre un bandeau qui dessine le clavier choisi, avec ce que commande chaque potard, fader et pad ; un bouton que tu bouges s'y allume.
- Chaque bouton garde son canal MIDI (affiché « c.1 », « c.5 »...) : deux boutons au même numéro de CC sur deux canaux commandent deux potards différents.
- Modèles reconnus : Arturia MiniLab 3, MiniLab mkII, KeyLab Essential, KeyLab ; Akai MPK mini mk3 ; Novation Launchkey et Launch Control XL. Tout autre appareil utilise les numéros standard du MIDI (CC 74 cutoff, 71 résonance, 7 volume, 5 portamento, 1 molette).
- **Mappage automatique** : un bouton inconnu que l'on tourne prend le premier réglage essentiel encore libre (cutoff, résonance, enveloppe, decay, accent...). Il se coupe dans le panneau MIDI.
- Les messages Start et Stop d'un séquenceur externe ou d'un DAW pilotent PLAY et STOP.
- **APPRENDRE** relie n'importe quel bouton, fader ou pad : aux potards du synthé, ou à PLAY/STOP, REC et PAT 1 à 4.

Avec Ableton : glisse le `.wav` exporté sur une piste audio (boucle calée au tempo du nom de fichier), ou le `.mid` sur une piste MIDI.

## Sur téléphone

Toucher un potard ouvre un panneau de grands curseurs verticaux, sur toute la hauteur de l'écran : un par potard de la même rangée, tous réglables au doigt. Le panneau reste 2 secondes après le dernier geste, puis se replie. En haut, un bandeau reprend REC, OVERDUB et CLICK, affiche la mesure en cours sur le total, et propose un DEL qui n'efface que les mouvements des curseurs sélectionnés (ceux qu'on a touchés, entourés de jaune).
Une bande de LED, sur toute la largeur, avance avec la lecture et montre où l'on en est dans la boucle. L'écran affiche le pas, la note et la mesure en grand, le tempo en petit, et une LED de réception MIDI avec le canal du dernier message.

## Arpégiateur

Le bouton **ARP** transforme le séquenceur en arpégiateur : il garde son rythme (gate, accent, slide de chaque pas) et joue, en montant, les notes tenues au clavier MIDI ou allumées sur le clavier de l'écran. Sans note, il se tait. Les exports suivent l'arpège quand des touches sont allumées à l'écran ou tenues.

## Notice et demandes

Dans **PRÉFS** : le choix de la langue (français, anglais, espagnol, italien, allemand), le bouton **Notice** (mode d'emploi et dédicace) et le bouton **Yenkov would love to add**, qui ouvre un message à écrire. **Demander** ouvre l'appli mail avec le message prêt à envoyer.

## Intro et plein écran

À l'ouverture, la plaque gravée « Welcome to Shnopia TS 303 » accueille. Un appui ouvre le synthé en plein écran (sur iPhone, où le navigateur ne le permet pas, le synthé s'ouvre normalement). Ensuite, chaque appui sur la plaque du synthé entre ou sort du plein écran. L'adresse suivie de `?nointro` ouvre le synthé sans l'intro.

## Partager une loop

**PARTAGER CETTE LOOP (LIEN)** crée un lien court qui rouvre le synthé avec les mêmes pas, les mêmes réglages, le même tempo, les mêmes mesures et les mêmes mouvements de potards. Tout est contenu dans le lien : rien n'est envoyé ni stocké ailleurs. Sur téléphone, il ouvre la feuille de partage ; sur ordinateur, le lien est copié. Ouvert par ce lien, le synthé lance la loop dès qu'on touche la plaque d'intro.

## Distorsions, delays et presets animés

- **DISTORSION** : 10 types (SOFT, TUBE, DIODE, CUBIC, HARD CLIP, FUZZ, SQUARE, FOLD, SINE FOLD, CRUSH).
- **DELAY** : 10 types (TAPE, DIGITAL, DARK, BRIGHT, DUB, WOW, LO-FI, TRIPLET, SLAPBACK, DOUBLER).
- **PAT 5 à 24** : 20 presets animés, marqués « ~ », avec des mouvements de cutoff, de résonance et d'enveloppe déjà enregistrés sur 2 ou 4 mesures. SAVE n'écrit que dans PAT 1 à 4.
- **PAT 25 à 1000** : 976 presets animés d'usine, rangés par style dans le menu (TRANCE, PSY, TECHNO, ACID, DUB, HARD, MINIMAL). Ils reprennent des schémas courants de ces musiques : basse à contretemps, basse roulante, galop, arpèges, 3-3-2, lignes hypnotiques, longues ouvertures de filtre sur 4 à 32 mesures.

## Enregistrer et charger un preset

**ENREGISTRER** écrit dans un fichier `.json` tout le preset tel qu'il est à cet instant : pas, son, tempo, swing, mesures, types de distorsion et de delay, mouvements de potards. **CHARGER** le remet tel quel depuis ce fichier. C'est le moyen de garder ses réglages ou de les passer à quelqu'un.

## Presets

Le panneau **PRESETS** est sous la bande de LED : un grand sélecteur, les flèches ◀ ▶ pour passer au preset précédent ou suivant, le numéro sur 1000, et un bouton par style qui saute au premier preset de ce style.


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
| `js/motion-presets.js` | Les 20 presets animés (fichier généré) |
| `js/preset-factory.js` | Les 976 presets d'usine, construits à partir de recettes |
| `js/presets.js` | Les 4 presets par défaut |
| `js/help.js` | Notice en 5 langues et demande par e-mail |
| `js/studio.js` | Mesures, mouvements de potards, export, clavier MIDI |
| `js/app.js` | Moteur audio (Web Audio), séquenceur et interface |

## Boîte à rythme (module 06)

- Quatre pistes synthétisées, sans échantillon : **kick**, **snare**, **charley**, **charley long**. Elles suivent le tempo, le swing et le nombre de mesures du séquenceur.
- **BREAK** : un break automatique (roulement de snare, vide, roulement de kick, à tour de rôle). Chaque appui sur le bouton alterne : toutes les 4, 8 ou 16 mesures, ou coupé. Après chaque break la rythmique change : le charley, puis le snare, puis les deux, puis retour au rythme de base.
- **10 banques de 4 rythmes** (A, B, C, D), soit 40 rythmes : techno, trance, acid, hard, minimal, electro, breakbeat, house, psy, dub. La grille se modifie : un appui allume le pas, un deuxième l'accentue, un troisième l'éteint.
- Par piste : **tonalité**, **decay**, **couleur**, **volume**, **MUET**. Pour toute la boîte : **reverb**, **taille**, **TRASH** en DRIVE ou en FUZZ.
- Entre le synthé et la boîte à rythme, un **mixer** : une voie par source (égaliseur 3 bandes de -12 à +12, MUTE, SOLO, fader vertical, vumètre), une voie MASTER (compresseur réglable et débrayable, réduction en dB, vumètre de sortie) et un crossfader. Quand les deux voies jouent ensemble, chacune baisse un peu toute seule pour éviter la saturation.
- La boîte à rythme part dans l'export WAV, le lien de partage et le fichier enregistré. Elle n'est pas dans l'export MIDI.

## Démo et comptes

`access.js`, à la racine, dit qui est connecté : `window.TS303_ACCESS = { mode: 'demo' | 'full', skin: 'ts303' | 'yenkov', loginUrl }`. Il est chargé avant les scripts du dossier `js/` ; `js/gate.js` l'applique.

- Dans ce dépôt, `access.js` donne la démo (sauf en `localhost`, où tout est ouvert ; `?demo` force la démo, `?skin=yenkov` la plaque Yenkov). Sans ce fichier : démo, plaque TS303.
- Le portail sert sa propre version de `access.js` selon la session.
- **Démo** : 10 minutes puis il faut rafraîchir, rien n'est sauvegardé, ni export ni import (SAVE, fichier, création de lien, WAV, MIDI), pas de MIDI ni de clavier branché ; un lien de partage reçu s'ouvre et se joue dans la démo. Le badge DÉMO et l'écran de fin proposent de devenir bêta-testeur (`betaUrl` dans `access.js`, sinon un e-mail).
- **Voice Tune Pro** suit la même règle avec `voice-tune-pro/access.js` (`window.VTP_ACCESS`) et `voice-tune-pro/gate.js`.
- La plaque Yenkov et sa dédicace sont réservées au compte Yenkov (`skin: 'yenkov'`).
- Ce blocage est fait dans le navigateur : la vraie protection est côté portail, qui ne donne `mode: 'full'` qu'aux personnes connectées.

## Adresse (règle du 18 décembre 2026)

Plus aucune appli n'utilise l'adresse lightmyscreen.com, sauf Light My Screen elle-même. Ce synthé et Voice Tune Pro passent uniquement par le portail **ucinegrip.com**. Le développement continue dans ce dépôt ; la mise en ligne se fait par le portail, qui recopie `main`. L'ancienne adresse (GitHub Pages) renvoie vers le portail : c'est `access.js` qui s'en charge, et le portail sert son propre `access.js`.
