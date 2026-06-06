# ⚡ LogiTrack Hub (TS Engine)

LogiTrack Hub est une vitrine d'ingénierie logicielle et un benchmark d'architecture multi-protocole ultra-performant propulsé par **Bun** et **Fastify**. L'application centralise et distribue les flux logistiques (positions des chauffeurs, statuts des livraisons) à travers 8 canaux de communication distincts.

---

## 🗺️ Cartographie des Protocoles

Le Hub expose le même état de données à travers différents paradigmes réseau, du système legacy des années 2000 au streaming P2P temps réel :

| Protocole | Point d'entrée (URI / Port) | Format | Cas d'usage |
| :--- | :--- | :--- | :--- |
| **REST API** | `http://localhost:3000/api/v1` | JSON | CRUD standard & Intégration mobile |
| **GraphQL** | `http://localhost:3000/graphql` | JSON | Tableaux de bord & requêtes sur-mesure |
| **WebSockets** | `ws://localhost:3000` | JSON / Bin | Push temps réel des positions GPS |
| **Webhooks** | Sortant (`X-LogiTrack-Signature`) | JSON | Notifications d'événements partenaires (HMAC) |
| **gRPC** | `127.0.0.1:50051` | Protobuf | Communication inter-microservices ultra-rapide |
| **Message Queue** | Redis (BullMQ) | Jobs | Écrêtage de charge & traitement asynchrone |
| **SOAP (WSDL)** | `http://localhost:3000/soap?wsdl` | XML | Interfaçage avec les ERP de fret (Legacy) |
| **WebRTC** | Événements `webrtc-*` via WS | SDP / ICE | Signalement pour flux voix/vidéo direct |

---

## 🚀 Démarrage Rapide

### Prérequis
* [Bun](https://bun.sh) installé (v1.x+)
* Un serveur **Redis** local (pour la Message Queue BullMQ) sur le port `6379`

### Installation & Lancement
```bash
# 1. Installer les dépendances
bun install

# 2. Lancer le serveur en mode développement (avec auto-reload)
bun run --watch src/server.ts
```
## Exécution de la Suite de Tests Integration

La suite de tests valide l'intégralité des 8 protocoles en isolation complète (incluant le serveur gRPC binaire et le serveur SOAP sur port éphémère).

```bash
bun test
```

## 🛠️ Exemples de Requêtes Rapides
### 👵 SOAP (XML)
```bash
curl --request POST --url http://localhost:3000/soap \
  --header 'content-type: application/xml' \
  --data '<soapenv:Envelope xmlns:soapenv="[http://schemas.xmlsoap.org/soap/envelope/](http://schemas.xmlsoap.org/soap/envelope/)" xmlns:web="[http://www.examples.com/wsdl/TrackingService.wsdl](http://www.examples.com/wsdl/TrackingService.wsdl)"><soapenv:Header/><soapenv:Body><web:GetDriverStatus><driverId>driver-1</driverId></web:GetDriverStatus></soapenv:Body></soapenv:Envelope>'
```

### 📡 gRPC (Client CLI via evans)
```bash
evans --host 127.0.0.1 --port 50051 -r repl
```

## 📐 Spécification OpenAPI (Swagger)

La documentation interactive de l'API REST est disponible directement sur http://localhost:3000/docs via Swagger UI lorsqu'elle est activée.

---
# 🗺️ Roadmap LogiTrack TS — Objectif V1 Production
## 🏗️ Étape 1 : Persistance & Rapprochement des Données
Le stockage en mémoire (la fameuse Map drivers) doit être remplacé par une vraie infrastructure de données capable de tenir la charge.
- Base Principale (PostgreSQL) : Intégration d’un ORM comme Prisma ou Drizzle ORM (très performant avec Bun) pour gérer les relations complexes entre chauffeurs, tournées et livraisons.
- Cache Spatial (Redis / PostGIS) : Pour le tracking géolocalisé, utilise l'extension PostGIS de PostgreSQL ou les structures de données géospatiales de Redis (GEOADD, GEORADIUS) pour calculer instantanément quel chauffeur est le plus proche d’un point de livraison.

## 🔐 Étape 2 : Sécurisation Globale des Canaux
Chaque protocole doit intégrer son mécanisme d'authentification sans pour autant effondrer les temps de réponse.
- REST & GraphQL : Implémentation d'une authentification par JWT (JSON Web Tokens) avec une stratégie de rotation des Refresh Tokens.
- gRPC & SOAP : Passage d'Insecure à mTLS (Mutual TLS). Les microservices doivent s'échanger des certificats X.509 pour s'authentifier mutuellement au niveau de la couche transport.
- WebSockets : Validation du token JWT dès la phase de Handshake (connexion initiale) pour éviter de consommer des sockets pour des utilisateurs anonymes.

## 📈 Étape 3 : Observabilité & Télémétrie (La clé du futur Benchmark)
Pour pouvoir comparer proprement TypeScript et Go plus tard, il te faut des métriques scientifiques.
- OpenTelemetry : Intègre des agents pour collecter les traces distribuées. Tu pourras voir exactement combien de microsecondes une requête passe dans le routeur Fastify vs dans la base de données.
- Prometheus & Grafana : Expose un endpoint /metrics sur un port isolé pour suivre en temps réel la consommation CPU, la mémoire RSS de Bun, le nombre de connexions WebSocket actives et le débit de la Message Queue.

## 🌬️ Étape 4 : Gestion de la Haute Disponibilité (Scalabilité)
Ton serveur unique doit pouvoir être dupliqué (scalé horizontalement) derrière un Load Balancer (Nginx / Envoy) sans casser les protocoles d'état.
- L'adaptateur Redis pour WebSockets : Si tu as 3 instances de ton serveur, un chauffeur connecté sur l'instance A doit pouvoir envoyer sa position à un dispatcher connecté sur l'instance C. L'intégration de @socket.io/redis-adapter est indispensable pour synchroniser les salons WebSockets.
- Idempotence des Webhooks & MQ : Implémenter un système de dédoublonnement des messages pour s'assurer qu'une coupure réseau temporaire ne force pas le Worker à traiter deux fois le même déplacement.