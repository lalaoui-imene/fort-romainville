# Intégration PostgreSQL — proposition pour la démonstration

Copie du ZIP original, aucun changement GitHub. Node 22 recommandé. Le front et la 3D d'origine sont conservés.

## Installation locale (PowerShell)
Créer une base PostgreSQL vide dédiée au prototype (par exemple `traces_demo`) avec pgAdmin ou un serveur PostgreSQL existant. Ne pas utiliser une base de production.

```powershell
npm ci
npm install --prefix server
$env:DATABASE_URL = 'postgresql://UTILISATEUR:MOT_DE_PASSE@localhost:5432/traces_demo'
node server/db/seed.js
npm run api
```
Remplacer les identifiants par les vrais, encoder les caractères spéciaux dans l'URL. Ne jamais committer les identifiants. Le seed remplace les étapes de l'enquête pilote dans la base dédiée, en transaction.

Dans un second terminal, à la racine :
```powershell
$env:VITE_API_URL = 'http://localhost:3000'
npm run dev
```
Ouvrir l'adresse affichée par Vite. Sans VITE_API_URL, le front conserve son mode JSON local d'origine (ce mode ne démontre pas PostgreSQL).

## Vérifications avant présentation
- Ouvrir http://localhost:3000/api/health : status ok, storage postgresql.
- Ouvrir http://localhost:3000/api/enquetes/1 : comparer avec src/data/enquete-pilote.json.
- Vérifier les cinq étapes, archives, questions, QR, carnet et fresque.
- Couper l'API puis recharger : message d'erreur et bouton Réessayer. Relancer l'API et réessayer.
- Tester sur mobile et avec WebGL désactivé ; vérifier le plan 2D.
- Exécuter npm run build pour vérifier TypeScript et la compilation.

## Choix techniques
Trois tables relationnelles (résistantes, enquêtes, étapes) ; contenu détaillé de chaque étape en JSONB pour conserver exactement les archives, questions, lieux et métadonnées existantes. Pas de nouvelle identité historique ni de changement des statuts. Progression et notes restent locales. Les requêtes d'enquête sont mutualisées et mises en cache pour la session (recharger pour voir une modification de la base). Chargement, erreur, relance et délai maximal de requête ajoutés. Pas de refonte 3D ni de mesure de performance.

GitHub Pages ne peut pas exécuter Express ou PostgreSQL. Pour une démonstration en ligne, héberger l'API et la base séparément, configurer HTTPS et VITE_API_URL au build, restreindre CORS et vérifier les droits de diffusion des archives. Le prototype local conserve les statuts à valider du fichier source ; ne pas considérer ces données comme validées pour publication.

Tests effectués : syntaxe Node des scripts serveur. Installation des dépendances, compilation Vue, connexion PostgreSQL et tests navigateur restent à effectuer par Junior.
