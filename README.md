# Zolo Boutik

Application web mobile (PWA) de saisie des ventes en 1 clic et de **contrôle du soir automatique** en Gourdes (HTG), conçue pour les boutiques locales.

## Fonctionnalités
- **Vendre (1-Clic)** : recherche rapide, filtres par catégorie avec icônes, ajout en 1 tap avec bouton Annuler, quantité multiple (`+N`), produit hors catalogue et journal chronologique.
- **Contrôle du soir** : regroupement et tri automatique par produit, pointage visuel, contrôle de caisse avec **compteur de billets HTG** (`1000, 500, 250, 100, 50, 25, 10, 5 G`), sorties/dépenses, export WhatsApp et impression/PDF.
- **Stock** : catalogue produits, prix, stock du matin → vendu → restant, alertes stock bas et réapprovisionnement rapide.
- **Multi-boutiques & Hors-ligne** : synchronisation temps réel via Supabase (chaque boutique a son propre **Code Boutique** ex. `ZOLO-4829` pour connecter les vendeuses et le patron) + cache local hors-ligne.

## Configuration Supabase
1. Dans Supabase → **SQL Editor**, exécute tout le contenu de `supabase/schema.sql`.
2. *(Recommandé)* Dans **Authentication → Providers → Email**, désactive **Confirm email** pour une inscription immédiate.
3. Crée un fichier `.env` à la racine (voir `.env.example`) :
   ```env
   VITE_SUPABASE_URL=https://ton-projet.supabase.co
   VITE_SUPABASE_ANON_KEY=ta-cle-publique
   ```

## Déploiement (Vercel / Netlify)
- Build command : `npm run build`
- Output directory : `dist`
- Variables d'environnement : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`
