# ReviewPilot — SaaS Gestion d'Avis Google

SaaS clé-en-main pour les commerces locaux en Suisse : collecte automatisée d'avis Google via SMS, avec filtrage intelligent et tableau de bord complet.

## Fonctionnalités MVP

| Fonction | Détail |
|---|---|
| Dashboard | Ajout de clients, suivi en temps réel |
| SMS automatique | Envoi 60 min après ajout du client |
| Filtrage intelligent | `< 4★` → feedback interne · `4-5★` → lien Google Reviews |
| Tracking | Clics Google suivis avec token unique par client |
| Statistiques | Avis collectés, taux de réponse, taux de clic, note moyenne, évolution |
| Abonnements Stripe | 89 / 149 / 299 CHF/mois (Basic / Pro / Business) |
| Langues | SMS en français et en allemand |

---

## Stack technique

- **Backend** : Node.js 20 + Express
- **Frontend** : React 18 + Recharts + React Router
- **Base de données** : PostgreSQL via Supabase
- **SMS** : Twilio
- **Paiements** : Stripe (CHF, webhooks)
- **Reverse proxy** : Nginx
- **Déploiement** : Docker Compose sur Hetzner Cloud

---

## Déploiement sur Hetzner

### 1. Créer un serveur

Dans [Hetzner Cloud Console](https://console.hetzner.cloud/) :
- Type : **CX21** (2 vCPU, 4 GB RAM) suffisant pour démarrer
- Image : **Ubuntu 24.04**
- Activer **IPv4 publique**
- Ajouter votre clé SSH

### 2. Configurer le serveur

```bash
# Se connecter
ssh root@<IP-SERVEUR>

# Mise à jour
apt update && apt upgrade -y

# Installer Docker
curl -fsSL https://get.docker.com | sh
systemctl enable docker

# Installer Docker Compose
apt install docker-compose-plugin -y

# Créer le répertoire de l'application
mkdir -p /opt/reviewpilot && cd /opt/reviewpilot
```

### 3. Cloner le projet

```bash
git clone https://github.com/VOTRE-USERNAME/VOTRE-REPO.git .
```

### 4. Configurer les variables d'environnement

```bash
cp .env.example .env
nano .env
```

Remplir toutes les valeurs (voir section Variables d'environnement ci-dessous).

### 5. Configurer la base de données (Supabase)

1. Créer un projet sur [supabase.com](https://supabase.com)
2. Dans l'éditeur SQL, exécuter `backend/database/schema.sql`
3. Copier l'URL de connexion dans `DATABASE_URL`

### 6. Configurer Twilio

1. Créer un compte [twilio.com](https://www.twilio.com)
2. Acheter un numéro suisse (+41) avec capacité SMS
3. Dans **Phone Numbers → Webhooks**, configurer :
   - **Incoming SMS** → `https://votre-domaine.com/api/webhooks/twilio/inbound`
   - Méthode : `HTTP POST`

### 7. Configurer Stripe

1. Créer les 3 produits/prix dans [dashboard.stripe.com](https://dashboard.stripe.com) :
   - Basic : 89 CHF/mois (récurrent)
   - Pro : 149 CHF/mois (récurrent)
   - Business : 299 CHF/mois (récurrent)
2. Copier les `price_xxx` IDs dans `.env`
3. Configurer le webhook Stripe :
   - Endpoint : `https://votre-domaine.com/api/stripe/webhook`
   - Événements : `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
4. Copier le `whsec_xxx` dans `STRIPE_WEBHOOK_SECRET`

### 8. SSL avec Let's Encrypt (optionnel mais recommandé)

```bash
apt install certbot -y
certbot certonly --standalone -d votre-domaine.com
mkdir -p /opt/reviewpilot/ssl
cp /etc/letsencrypt/live/votre-domaine.com/fullchain.pem ssl/
cp /etc/letsencrypt/live/votre-domaine.com/privkey.pem ssl/
```

Ajouter un cron pour le renouvellement automatique :
```bash
0 3 * * * certbot renew --quiet && docker compose restart frontend
```

### 9. Lancer l'application

```bash
cd /opt/reviewpilot
docker compose up -d --build
```

Vérifier que tout fonctionne :
```bash
docker compose ps
docker compose logs -f
curl http://localhost/health   # doit retourner {"status":"ok"}
```

### 10. Pointage DNS

Dans votre registraire de domaine, créer un enregistrement **A** :
```
votre-domaine.com  →  <IP-SERVEUR>
```

---

## Variables d'environnement

| Variable | Description |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Port du backend (défaut : 4000) |
| `FRONTEND_URL` | URL complète du frontend (`https://votre-domaine.com`) |
| `JWT_SECRET` | Secret JWT aléatoire (64+ caractères) |
| `DATABASE_URL` | URL PostgreSQL Supabase |
| `TWILIO_ACCOUNT_SID` | SID Twilio (commence par AC) |
| `TWILIO_AUTH_TOKEN` | Token Twilio |
| `TWILIO_PHONE_NUMBER` | Numéro Twilio (+41XXXXXXXXX) |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe (`sk_live_...`) |
| `STRIPE_WEBHOOK_SECRET` | Secret webhook Stripe (`whsec_...`) |
| `STRIPE_PRICE_BASIC` | Price ID Stripe plan Basic |
| `STRIPE_PRICE_PRO` | Price ID Stripe plan Pro |
| `STRIPE_PRICE_BUSINESS` | Price ID Stripe plan Business |
| `APP_BASE_URL` | URL de base pour les liens de tracking |
| `SMS_DELAY_MINUTES` | Délai avant envoi SMS (défaut : 60) |

---

## Architecture

```
[Client SMS]
     ↕ SMS
[Twilio]
     ↕ Webhook POST /api/webhooks/twilio/inbound
[Backend Node.js]
     ├── Scheduler (cron /2min) → envoie les SMS programmés
     ├── API REST /api/...
     └── PostgreSQL (Supabase)

[Navigateur utilisateur]
     ↕ HTTPS
[Nginx]
     ├── /api/* → proxy → Backend :4000
     ├── /r/:token → tracking clics Google → redirect
     └── /* → React SPA (dist/)
```

## Flux SMS

```
1. Commerçant ajoute un client (+numéro)
2. Scheduler (toutes les 2 min) détecte les SMS dus
3. SMS initial envoyé : "Notez votre expérience de 1 à 5"
4. Client répond avec un chiffre
5. Si rating ≥ 4 → SMS avec lien Google Review (tracké)
   Si rating < 4 → SMS avec lien feedback interne
6. Statistiques mises à jour en temps réel
```

## Développement local

```bash
# Backend
cd backend && npm install
cp ../.env.example ../.env  # remplir les valeurs
npm run dev

# Frontend (dans un autre terminal)
cd frontend && npm install
npm run dev
# → http://localhost:3000
```

---

## Mise à jour

```bash
cd /opt/reviewpilot
git pull origin main
docker compose up -d --build
```

## Monitoring rapide

```bash
docker compose logs backend -f   # logs backend
docker compose logs frontend -f  # logs nginx
docker compose ps                # état des conteneurs
```
