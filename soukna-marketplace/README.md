# SOUKNA — Prototype marketplace

## Prérequis
- Node.js 18 ou plus récent
- npm

## Lancer le prototype
Dans le dossier du projet :
```bash
npm install
npm start
```
Puis ouvrir http://localhost:3000

La base SQLite persistante est créée automatiquement dans `data/soukna.sqlite` au premier lancement et initialisée avec 1 000 produits et 20 boutiques. Les modifications et commandes sont conservées localement.

## Fonctionnalités incluses
- Recherche textuelle avec extraction locale de catégorie, couleur, budget, dimensions, taille et matière.
- Filtres, tri et consultation du catalogue de 1 000 produits.
- Recherche vocale du navigateur (Web Speech API, selon navigateur et permissions).
- Import photo, prévisualisation, description complémentaire et recherche de démonstration par couleur dominante + mots-clés.
- Fiches produits, favoris de session, panier et commande de démonstration (paiement à la livraison).
- Espace vendeur : ajout de produits avec images, consultation des commandes.
- API REST et base SQLite.

## Limites explicites
- Aucune API d'IA externe n'est connectée. La recherche texte est une extraction de critères + recherche SQL ; la recherche photo est une heuristique de couleur dominante et de description. Ce n'est pas une compréhension visuelle par modèle multimodal ni une recherche d'embeddings.
- La reconnaissance vocale dépend de la prise en charge du navigateur et de son moteur distant. Français activé par défaut ; la prise en charge de l'arabe/derja dépend du navigateur.
- Les images catalogue proviennent d'Unsplash via URL et nécessitent Internet. Certaines photos sont illustratives de la catégorie, pas des photographies garanties du produit exact.
- Pas d'authentification, paiement réel, gestion multi-commerçants sécurisée, expédition ou conformité production.
- Le compte commerçant de démo rattache les ajouts à la première boutique. À compléter avant toute mise en production.

## Structure
- `server.js` : API Express et initialisation SQLite
- `public/` : interface responsive
- `data/seed.json` : 1 000 fiches structurées et 20 boutiques
