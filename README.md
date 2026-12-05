# ChargeRadar

Webapplikation zum Finden von Ladestationen für Elektroautos in der Schweiz. Sie zeigt Live-Verfügbarkeit und, wo die Betreiber sie veröffentlichen, Ladepreise. Alle Daten stammen aus offiziellen, öffentlich zugänglichen Quellen des Bundes. Die App kommt ohne Datenbank, ohne Login und ohne API-Keys aus.

- Recherche zu den Datenquellen: [docs/API-RESEARCH.md](docs/API-RESEARCH.md)
- Plan, technische Entscheidungen und offene Punkte: [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md)

## Aufbau

```text
client/   React + Vite + Tailwind: Startseite, Karte, Liste, Filter, Detailansicht
server/   Express: Proxy und Aggregation der Datenquellen, Cache, REST-API
shared/   TypeScript-Typen des API-Vertrags (nur Typen, kein Build)
docs/     Recherche und Implementierungsplan
```

Der Server lädt die Daten des Bundesamts für Energie (BFE) und von swisstopo und hält sie im Speicher:

- **OICP-Stammdaten:** Ladepunkte aller Betreiber
- **OICP-Status:** Live-Verfügbarkeit
- **OCPI-API:** Tarife sowie Ladepunkte, die nur dort vorkommen
- **GeoAdmin SearchServer:** Ortssuche

Fällt eine Quelle aus, liefert der Server die letzten gültigen Daten weiter und kennzeichnet sie im Frontend als veraltet.

## Voraussetzungen

- Node.js **22.22 oder neuer**. Der Server läuft direkt als TypeScript über das Type Stripping von Node, ohne Build-Schritt.
- npm 10 oder neuer

## Entwicklung

```bash
npm install
npm run dev
```

`npm run dev` startet den Express-Server auf Port 3000 und Vite auf <http://localhost:5173>. Vite leitet `/api` an den Server weiter. Nach dem Start lädt der Server die Daten einmal vollständig, das dauert wenige Sekunden.

Konfiguration ist optional: `.env.example` nach `.env` kopieren und Werte anpassen. Alle Variablen haben Defaults.

| Befehl | Zweck |
|---|---|
| `npm test` | Unit-Tests (Vitest) für Server und Client |
| `npm run typecheck` | TypeScript-Prüfung aller Workspaces |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run build` | Produktions-Build des Clients nach `client/dist` |
| `npm start` | Server im Produktionsmodus, liefert `client/dist` mit aus |

## API

| Endpoint | Beschreibung |
|---|---|
| `GET /api/locations?q=Frick` | Ortssuche nach PLZ und Ortsname (Autocomplete) |
| `GET /api/stations?lat=47.5&lng=8.0&radius=10` | Stationen im Umkreis (max. 50 km), sortiert nach Distanz |
| `GET /api/stations/:id` | Detail einer Station mit allen Ladepunkten |
| `GET /api/health` | Health Check mit Zeitpunkt der geladenen Daten |
| `GET /api/config` | Kartenkonfiguration für den Client |

Fehler haben immer die Form `{ "error": { "code": "…", "message": "…" } }`.

## Deployment mit Docker

Ein einzelner Container enthält den Server und den gebauten Client. Eine Datenbank ist nicht nötig.

```bash
docker build -t chargeradar .
docker run -d --name chargeradar -p 3000:3000 --restart unless-stopped chargeradar
```

Der Container läuft als Benutzer `node`, prüft sich über `/api/health` selbst (`HEALTHCHECK`) und beendet sich bei `SIGTERM` sauber.

### Hinter einem Reverse Proxy

TLS terminiert der Reverse Proxy. Damit das Rate Limit die echte Client-IP sieht, `TRUST_PROXY` auf die Anzahl Proxy-Hops setzen, meist `1`:

```bash
docker run -d -p 127.0.0.1:3000:3000 -e TRUST_PROXY=1 chargeradar
```

Beispiel Caddy:

```text
chargeradar.example.ch {
    reverse_proxy 127.0.0.1:3000
}
```

Beispiel nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Konfiguration

Alle Werte sind optional, die Defaults stehen in [.env.example](.env.example).

| Variable | Default | Zweck |
|---|---|---|
| `PORT` | `3000` | HTTP-Port |
| `TRUST_PROXY` | `0` | Anzahl vertrauenswürdiger Proxy-Hops |
| `MASTER_DATA_TTL_SECONDS` | `21600` | Cache Stammdaten (6 h) |
| `STATUS_TTL_SECONDS` | `60` | Cache Verfügbarkeit |
| `TARIFF_TTL_SECONDS` | `21600` | Cache Tarife (6 h) |
| `GEOCODING_TTL_SECONDS` | `86400` | Cache Ortssuche (24 h) |
| `UPSTREAM_TIMEOUT_MS` | `30000` | Timeout für externe Requests |
| `RATE_LIMIT_PER_MINUTE` | `120` | Requests pro Minute und IP auf `/api` |
| `TILE_URL`, `TILE_ATTRIBUTION`, `TILE_MAX_ZOOM` | OpenStreetMap | Kartenbasis |
| `OICP_DATA_URL`, `OICP_STATUS_URL`, `OCPI_BASE_URL`, `GEOCODING_URL` | offizielle URLs | Datenquellen |

Ungültige Werte führen zu einem Abbruch beim Start, mit einer Meldung, welche Variable falsch ist.

## Datenquellen und Nutzungsbedingungen

| Quelle | Bedingungen |
|---|---|
| [Bundesamt für Energie BFE, ich-tanke-strom.ch](https://github.com/SFOE/ichtankestrom_Documentation) | Open Data. Quellenangabe Pflicht. Für kommerzielle Nutzung ist eine Bewilligung des BFE nötig (ich-tanke-strom@bfe.admin.ch). |
| [swisstopo / geo.admin.ch](https://www.geo.admin.ch/en/general-terms-of-use-fsdi) (Ortssuche) | Kostenlos im Rahmen von Fair Use. Quellenangabe «© swisstopo». |
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) (Karte) | Kostenlos bei geringem Traffic gemäss Tile Usage Policy, kein API-Key. Quellenangabe «© OpenStreetMap-Mitwirkende». |

Die Quellenangaben stehen in der App auf der Startseite, in der Ergebnisliste und in der Karte.

Die Preise stammen unverändert von den Betreibern und gelten ohne Gewähr. Sie sind nur für einen Teil der Ladepunkte verfügbar, etwa 28 % (Stand 12/2026). Fehlt ein Preis, zeigt die App das an und schätzt nie.

## Bekannte Einschränkungen

- Die OICP-Dateien des BFE erwähnt die neue Dokumentation nicht mehr. Fallen sie weg, sind nur noch die Betreiber der OCPI-API sichtbar. Siehe offene Punkte im Implementierungsplan.
- Ortsteile ohne eigene Gemeinde (z. B. «Oerlikon») findet die Suche nur über die PLZ.
- Der Status eines Ladepunkts hat in den OICP-Daten keinen eigenen Zeitstempel. Angezeigt wird der Zeitpunkt, zu dem das BFE die Statusdatei veröffentlicht hat.
