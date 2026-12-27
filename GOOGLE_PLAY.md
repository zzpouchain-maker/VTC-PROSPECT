# Guide de publication Google Play — VTC-PROSPECT

Ce guide regroupe tout ce qui est prêt dans le projet et les étapes exactes pour publier **VTC-PROSPECT** sur le **Google Play Store** au format Android **AAB** via **TWA (Trusted Web Activity)** (`PWABuilder` ou `Bubblewrap`).

---

## 1. Ce qui est déjà prêt dans l’application

- **Manifeste PWA enrichi** (`manifest.webmanifest`) : nom, `short_name` (`VTC-Prospect`), description FR, `display: standalone`, `categories: [business, productivity]`, icônes `192×192` (`any`), `512×512` (`any`), `512×512` (`maskable` avec zone de sécurité), et **3 raccourcis Android** (appui long sur l’icône : *Nouveau prospect*, *Autour de moi*, *Messages*).
- **Service Worker & mode hors-ligne** (`sw.js`) : fonctionne sans connexion pour consulter et gérer les prospects locaux (`localStorage`). Les routes `/api/*`, `/.well-known/*`, `/privacy` et `/confidentialite` ne sont pas interceptées.
- **Digital Asset Links** : route serveur `GET /.well-known/assetlinks.json` (et modèle `public/.well-known/assetlinks.json`) pilotable par variables d’environnement `ANDROID_PACKAGE_NAME` et `ANDROID_SHA256_FINGERPRINTS`.
- **Politique de confidentialité publique (HTML sans JS requis)** : accessible à `/privacy` et `/confidentialite`, incluant la section `#suppression` exigée par Google Play et l’email de contact `vtcpilotlive@gmail.com`.
- **Visuels prêts pour Google Play Console** :
  - Icône haute résolution (`512×512` PNG 8-bit sans transparence) : `public/store/play-icon-512x512.png`
  - Image de présentation / Feature Graphic (`1024×500` PNG 8-bit sans transparence) : `public/store/feature-graphic-1024x500.png`
- **Affichage bord à bord Android** : `viewport-fit=cover` activé dans `index.html`.

---

## 2. Textes prêts à copier dans Google Play Console

- **Nom de l’application** (≤ 30 caractères) :
  `VTC-PROSPECT : Clients B2B`
- **Nom du paquet Android recommandé** :
  `fr.vtcprospect.app`
- **Catégorie** : `Affaires` (ou `Productivité`)
- **Email de contact développeur** : `vtcpilotlive@gmail.com`
- **URL de la politique de confidentialité** :
  `https://<VOTRE_DOMAINE_PUBLIC>/privacy`
- **URL de suppression des données** :
  `https://<VOTRE_DOMAINE_PUBLIC>/privacy#suppression`

### Brève description (≤ 80 caractères)
`Prospection B2B pour chauffeurs VTC : carte locale, annuaire et messages.`

### Description complète
```
VTC-PROSPECT est l’outil de prospection commerciale B2B conçu pour les chauffeurs VTC indépendants qui veulent trouver des clients professionnels sans abonnement mensuel ni outil complexe.

TROUVEZ DES CLIENTS AUTOUR DE VOUS
• Carte interactive gratuite (OpenStreetMap) pour repérer hôtels, entreprises, agences événementielles, conciergeries, restaurants haut de gamme, agences de voyages et séminaires.
• Annuaire officiel français Sirene (api.gouv.fr) intégré avec Radar « Nouvelles ouvertures » pour contacter en premier les établissements récemment créés.
• Recherche d’adresses email publiques sur les sites officiels des établissements.

GÉREZ VOS PROSPECTS SIMPLEMENT
• Fiches prospects structurées avec détection automatique des doublons et collage intelligent de signature email.
• Historique clair des échanges (emails, appels, WhatsApp, visites) et fils de messages complets.
• Suivi des relances prioritaires, statuts commerciaux (incluant Client signé / Client perdu avec motif) et respect du RGPD (case Opposition au démarchage).

ENVOYEZ DES MESSAGES PROFESSIONNELS
• Générateur de messages hors-ligne prêt à l’emploi selon le secteur, le ton et l’étape (premier contact, relance, partenariat).
• En-tête professionnel avec logo chauffeur, QR code et lien cliquable vers votre site VTC.

AUTONOME & RESPECTUEUX DE VOS DONNÉES
• Stockage 100 % local sur votre appareil, utilisable même hors-ligne.
• Export et import CSV, sauvegarde/restauration complète JSON (logo et QR code inclus).
• Aucune publicité, aucun traceur, aucun compte requis.
```

---

## 3. Réponses pour le questionnaire Play Console

- **Accès à l’application** : *Toutes les fonctionnalités sont disponibles sans accès restreint* (aucun login requis).
- **Publicités** : *Non, mon application ne contient pas d’annonces*.
- **Public cible** : *18 ans et plus* (professionnels / chauffeurs VTC).
- **Classification du contenu (IARC)** : Catégorie *Utilitaires, productivité ou autre* — aucune violence, contenu sexuel, jeu d’argent ni contenu utilisateur public.
- **Sécurité des données (Data Safety)** :
  - *Collectez-vous ou partagez-vous des types de données utilisateur ?* : **Non** (aucune donnée n’est collectée ni stockée sur les serveurs de l’éditeur ; les fiches prospects restent en `localStorage` sur l’appareil, et la géolocalisation optionnelle sert uniquement localement à centrer la carte).
  - *Suppression des données* : l’utilisateur peut tout supprimer en 1 clic dans `Profil → Sauvegarde → Tout effacer` ou en désinstallant l’application.

---

## 4. Générer le fichier `.aab` pour Google Play

### Prérequis
Déployez d’abord l’application sur une URL publique HTTPS définitive (par exemple votre domaine personnalisé ou l’URL de production Cloud Run publiée).

### Option A — La plus simple : PWABuilder (sans ligne de commande)
1. Rendez-vous sur [https://www.pwabuilder.com](https://www.pwabuilder.com).
2. Entrez votre URL publique HTTPS (`https://<VOTRE_DOMAINE_PUBLIC>`).
3. Vérifiez que le manifeste et le Service Worker sont validés au vert.
4. Cliquez sur **Package For Stores → Android → Generate Package**.
5. Renseignez :
   - Package ID : `fr.vtcprospect.app`
   - App name : `VTC-PROSPECT`
   - Signing key : *Create new* (conservez précieusement le fichier `.keystore` et ses mots de passe !)
6. Téléchargez le ZIP contenant le fichier **`.aab`** à importer dans Google Play Console.

### Option B — Bubblewrap CLI (contrôle total)
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://<VOTRE_DOMAINE_PUBLIC>/manifest.webmanifest
bubblewrap build
```
Cela génère `app-release-bundle.aab` prêt à téléverser dans Google Play Console.

---

## 5. Supprimer la barre d’adresse Chrome (Digital Asset Links)

Une fois le `.aab` téléversé sur Google Play Console (même en *Test interne*) :
1. Allez dans **Configuration → Intégrité de l’application → Signature d’applications Google Play**.
2. Copiez l’empreinte **Certificat de clé de signature d’application (SHA-256)** (format `AA:BB:CC:...`).
3. Définissez ces deux variables d’environnement sur votre serveur de production (ou éditez `public/.well-known/assetlinks.json`) :
   ```
   ANDROID_PACKAGE_NAME=fr.vtcprospect.app
   ANDROID_SHA256_FINGERPRINTS=AA:BB:CC:...
   ```
4. Vérifiez que `https://<VOTRE_DOMAINE_PUBLIC>/.well-known/assetlinks.json` renvoie bien HTTP 200 en JSON avec votre empreinte exacte.
   - Si vous utilisez **PWABuilder**, ajoutez également l’empreinte SHA-256 de la clé de signature Google Play (séparée par une virgule si vous gardez celle de test).

---

## 6. Dernière liste de vérification avant soumission

- [ ] URL HTTPS publique définitive active (non bloquée par mot de passe ni redirection)
- [ ] `https://<DOMAINE>/privacy` accessible publiquement
- [ ] `https://<DOMAINE>/.well-known/assetlinks.json` contient la vraie empreinte SHA-256 Play App Signing
- [ ] Icône importée : `public/store/play-icon-512x512.png` (`512×512`)
- [ ] Image de présentation importée : `public/store/feature-graphic-1024x500.png` (`1024×500`)
- [ ] Ajouter **2 à 4 captures d’écran téléphone** (format 9:16, ex. `1080×1920`) : Accueil, Prospects, Carte Autour de moi / Annuaire Sirene, Générateur de messages
- [ ] Test rapide sur un téléphone Android via le canal *Test interne* avant passage en *Production*
