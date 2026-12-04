# Implementation Plan – ChargeRadar

Stand: 04.12.2026. Grundlage sind die Befunde und Entscheidungen in [API-RESEARCH.md](API-RESEARCH.md). Erledigte Schritte werden hier abgehakt. Technische Entscheidungen stehen in Kapitel 6, offene Punkte in Kapitel 7.

## 1. Grundsätze

- **Klein halten:** eine kleine, fokussierte App, keine Plattform. Kein Layer ohne Inhalt, keine Abstraktion «für später», ausser bei den Datenquellen (siehe unten).
- **Datenquellen austauschbar:** Jede externe Quelle ist ein eigener Service mit eigener Validierung und eigenem Mapping auf das interne Modell. Fällt OICP weg, wird ein Service entfernt und die Zusammenführung angepasst. Der Rest bleibt unverändert.
- **Keine erfundenen Daten:** Fehlende Werte sind `null` und werden im UI als «nicht verfügbar» angezeigt.
- **Logik testbar:** Mapping, Tarifauswertung, Distanz, Gruppierung, Filter und Sortierung sind reine Funktionen mit Unit-Tests. Komponenten und Controller bleiben dünn.

## 2. Architektur

```text
Browser (React)
   │  /api/*
   ▼
Express
 ├─ routes/        locations, stations, health
 ├─ services/
 │   ├─ oicpService       Stammdaten + Status (data.geo.admin.ch)
 │   ├─ ocpiService       Locations, Tariffs, Status-Delta (BFE OCPI-API)
 │   ├─ geocodingService  SearchServer (api3.geo.admin.ch)
 │   └─ stationIndex      führt die Quellen zusammen, gruppiert zu Stationen, Umkreissuche
 ├─ domain/        reine Logik: mapping, tariff, geo (Haversine), status
 ├─ cache/         TTL-Cache mit «stale»-Fallback
 └─ middleware/    Rate Limit, Fehlerbehandlung, Request-Logging
```

Datenfluss:

1. Beim Start lädt der Server die OICP-Stammdaten, den OICP-Status sowie die OCPI-Locations und -Tarife.
2. Daraus baut `stationIndex` eine Liste von Stationen im Speicher (ca. 8'000).
3. Der Status wird alle 60 s aufgefrischt, die Stammdaten und Tarife alle 6 h. Das geschieht lazy beim nächsten Request nach Ablauf der TTL, ohne Hintergrund-Timer, damit es keinen Leerlauf-Traffic gibt.
4. `/api/stations` filtert per Bounding Box und Haversine. Ein linearer Scan über 8'000 Stationen reicht, ein räumlicher Index ist nicht nötig.
5. Filter und Sortierung nach Betreiber, Leistung, Stecker, AC/DC, Verfügbarkeit und Preis laufen im Client auf dem Umkreis-Resultat. Das reagiert sofort und hält die API schlank.

## 3. Abhängigkeiten (bewusst minimal)

| Paket | Wo | Wozu |
|---|---|---|
| `react`, `react-dom`, `react-router` | client | UI, Routing (`react-router-dom` ist seit v7 nur noch ein Alias) |
| `leaflet`, `react-leaflet`, `react-leaflet-cluster` | client | Karte, Marker-Clustering |
| `lucide-react` | client | Icons |
| `tailwindcss`, `@tailwindcss/vite` | client (dev) | Styling |
| `express` | server | HTTP |
| `express-rate-limit` | server | Rate Limiting |
| `helmet` | server | Security-Header inkl. CSP |
| `compression` | server | gzip für die Stations-Antworten (bis ca. 1 MB roh bei 50 km) |
| `zod` | server | Validierung von Benutzereingaben und externen Antworten |
| `vite`, `typescript`, `vitest`, `eslint`, `prettier`, `concurrently` | dev | Build, Tests, Dev-Workflow |

Bewusst nicht dabei:

- kein HTTP-Client, weil natives `fetch` mit `AbortSignal.timeout` reicht
- keine Logging-Library, ein JSON-Logger auf `console` genügt
- keine Datums-Library, `Intl.DateTimeFormat` deckt die Zeitzone `Europe/Zurich` ab
- kein State-Management, React State und Custom Hooks reichen
- keine Datenbank

`shared/` enthält nur TypeScript-Typen für das API-Modell. Sie werden mit `import type` eingebunden, deshalb braucht es keinen eigenen Build-Schritt.

## 4. Konfiguration (Environment Variables)

| Variable | Default | Zweck |
|---|---|---|
| `PORT` | `3000` | HTTP-Port |
| `TRUST_PROXY` | `false` | hinter Reverse Proxy auf `1` setzen (korrekte Client-IP fürs Rate Limit) |
| `OICP_DATA_URL`, `OICP_STATUS_URL` | BFE-URLs | Quellen |
| `OCPI_BASE_URL` | `https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi` | Quelle |
| `GEOCODING_URL` | `https://api3.geo.admin.ch/rest/services/ech/SearchServer` | Quelle |
| `MASTER_DATA_TTL_SECONDS` | `21600` (6 h) | OICP-Stammdaten |
| `STATUS_TTL_SECONDS` | `60` | OICP- und OCPI-Status |
| `TARIFF_TTL_SECONDS` | `21600` (6 h) | OCPI-Locations und -Tarife |
| `GEOCODING_TTL_SECONDS` | `86400` (24 h) | Ortssuche |
| `UPSTREAM_TIMEOUT_MS` | `30000` | Timeout externe Requests (BFE empfiehlt ≥ 30 s) |
| `RATE_LIMIT_PER_MINUTE` | `120` | pro Client-IP auf `/api` |
| `TILE_URL`, `TILE_ATTRIBUTION` | swisstopo `pixelkarte-grau` | Kartenbasis, wird dem Client über `/api/config` mitgegeben |

Secrets gibt es keine, weil keine der Quellen einen API-Key braucht.

## 5. Phasen

### Phase 1 – Research und API-Validierung ✅

- [x] Offizielle Dokumentation analysiert
- [x] Echte Requests gegen alle Quellen
- [x] Preisdaten geprüft: öffentlich, ca. 28 % Abdeckung, exkl. MwSt.
- [x] Datenmodell entworfen
- [x] Ergebnisse in `docs/API-RESEARCH.md`

### Phase 2 – Projektinitialisierung ✅

- [x] Monorepo mit npm Workspaces (`client`, `server`, `shared`). Kein `git init`: Das Repo wird später auf dem persönlichen GitHub-Account angelegt
- [x] TypeScript strict, ESLint und Prettier gemeinsam im Root
- [x] Vite + React + Tailwind im Client, Proxy `/api` auf den Server
- [x] Express im Server, ausgeführt mit Node-Type-Stripping (`node --watch src/index.ts`)
- [x] `npm run dev` startet beides, dazu `npm test`, `npm run lint` und `npm run build`
- [x] `.env.example`, `.gitignore`, `.gitattributes` (LF)

### Phase 3 – Backend ✅

- [x] `config`: Env einlesen und mit zod validieren, Fehlstart bei ungültigen Werten
- [x] `cache`: TTL-Cache, der bei einem Fehler der Quelle den letzten Wert mit `stale: true` zurückgibt; In-Flight-Deduplizierung, damit gleichzeitige Requests nur einen Upstream-Abruf auslösen
- [x] `oicpSource`: Download, Validierung (zod, tolerant gegenüber Zusatzfeldern) und Mapping von EVSE und Status
- [x] `ocpiSource`: paginierter Abruf von Locations und Tarifen (`Link`-Header), Status-Delta mit kurzem Fenster
- [x] `domain/tariff`: Auswertung nach OCPI-Regeln (Elementreihenfolge, `day_of_week`/`start_time`/`end_time` in `Europe/Zurich`, Dauer-Schwellen als Standgebühr, MwSt. nur wenn geliefert)
- [x] `domain/stations`: Gruppierung nach Betreiber + Strasse + PLZ + Koordinaten (3 Nachkommastellen), Status-Aggregation, max. Leistung, Stecker-Normalisierung, Bounding Box CH/FL, Trimmen, Platzhalter entfernen, `Restricted access` herausfiltern
- [x] `domain/geo`: Haversine, Bounding Box
- [x] `geocodingService`: Eingabe parsen (PLZ- und Textteil), `zipcode`- und `gg25`-Abfrage, zusammenführen, HTML entfernen
- [x] Endpoints: `GET /api/locations`, `GET /api/stations`, `GET /api/stations/:id`, `GET /api/health`, `GET /api/config`
- [x] Fehlerbehandlung: einheitliches JSON-Format, keine Stacktraces nach aussen; 400 bei ungültiger Eingabe, 404, 503 wenn noch nie Daten geladen wurden
- [x] Rate Limit, Helmet, Compression, Request-Logging
- [x] Unit-Tests: Haversine, OICP- und OCPI-Mapping, Tarifauswertung, Gruppierung, Status-Aggregation, Geocoding-Parser, Cache-Fallback (104 Tests, `npm test`)
- [x] Smoke-Test gegen die echten Quellen: 5'624 Stationen, davon 671 OCPI-only-Ladepunkte; 50 km um Zürich: 1'988 Stationen, 112 KB gzip, 60 ms

### Phase 4 – Frontend ✅

- [x] Designsystem: Farben (Petrol-Akzent, Statusfarben mit Kontrast ≥ 4.5:1), Typografie (selbst gehostete Schrift), Abstände, Komponenten (Button, Input, Chip, Badge, Skeleton, Sheet)
- [x] Startseite: zentrale Suche mit Autocomplete (Debounce, Tastaturbedienung, ARIA-Combobox), Radiuswahl, «Meinen Standort verwenden»
- [x] Kartenseite `/karte?lat=…&lng=…&r=…&q=…`: Karte mit swisstopo-Tiles, Clustering, Marker mit Form/Symbol pro Status (nicht nur Farbe)
- [x] Ergebnisliste synchron zur Karte: Klick in der Liste hebt den Marker hervor, Klick auf den Marker öffnet die Details
- [x] Detailansicht (Panel bzw. Sheet, `?station=id` in der URL): alle Felder, «nicht verfügbar» bei fehlenden Daten, Preis mit Hinweis «ohne Gewähr», Navigationslink
- [x] Filter: Radius, Betreiber, Leistung, Stecker, AC/DC, nur verfügbare, Preisbereich (nur Stationen mit Preis)
- [x] Sortierung: Entfernung, Leistung, Verfügbarkeit, Preis (ohne Preis ans Ende)
- [x] Mobile: Karte im Vollbild, Liste als aufklappbares Bottom Sheet, kompakte Filter
- [x] Loading-, Empty-, Error- und «Daten veraltet»-States, Skeleton-Loader
- [x] Quellenangaben sichtbar: BFE, swisstopo
- [x] Unit-Tests für Filter- und Sortierlogik, URL-Parameter und Preis-/Gebührentexte (32 Tests)
- [x] Browser-Check mit Screenshots (Desktop 1440×900, Mobile 390×844): Startseite, Autocomplete, Karte, Filter, Detail, Bottom Sheet; keine Konsolenfehler, kein horizontales Scrollen auf Mobile

### Phase 5 – Qualitätssicherung und Deployment

- [ ] Code-Review mit `/code-review`: braucht ein Git-Repo und läuft deshalb erst nach dem Anlegen auf GitHub
- [x] Performance: Kartenseite per Code-Splitting nachgeladen (Startseite 89 KB statt 149 KB gzip); 50 km um Zürich: 1'988 Stationen, 112 KB gzip; Marker-Clustering mit `chunkedLoading`
- [ ] Lighthouse-Messung
- [x] Mobile Usability und Accessibility: ARIA-Combobox, Status mit Symbol und Farbe, sichtbarer Fokus, `prefers-reduced-motion`, Fokus springt beim Öffnen auf die Detailansicht
- [ ] Accessibility-Test mit echtem Screenreader
- [x] Multi-Stage-Dockerfile (Node 22 Alpine, non-root, `HEALTHCHECK`), Express liefert den Client-Build aus. Docker ist lokal nicht installiert: Die Runtime-Stufe wurde mit derselben Installation (`npm ci --omit=dev --workspace server`) und denselben Dateien simuliert und lief; `docker build` selbst ist noch ungetestet
- [x] README: Setup, Development, Deployment, Reverse Proxy, Quellen und Lizenzen

## 6. Technische Entscheidungen

| Entscheidung | Begründung |
|---|---|
| OICP + OCPI hybrid | OICP ist vollständig, OCPI hat die Preise (API-RESEARCH Kap. 11) |
| Filterung im Client, Umkreissuche im Server | Umkreis-Resultate sind klein genug; Filter reagieren ohne Roundtrip |
| Lazy Refresh statt Timer | kein Upstream-Traffic ohne Benutzer; einfacher |
| Server-TypeScript direkt mit Node ≥ 22.18 ausführen (Type Stripping) | kein `tsx`, kein Server-Build; `tsc --noEmit` prüft die Typen; nur «erasable» Syntax (keine `enum`) |
| TypeScript 6.0 statt 7.0 | `typescript-eslint` unterstützt erst `<6.1` |
| Keine Spatial-Index-Library | 8'000 Stationen linear scannen dauert ca. 1 ms |
| swisstopo `pixelkarte-grau` | offiziell, kostenlos (Fair Use), Marker treten gut hervor; per Env austauschbar |
| Station = Betreiber + Strasse + PLZ + Koordinaten auf 3 Nachkommastellen (ca. 100 m) | gemessen: 5 Stellen trennt Ladepunkte desselben Standorts, nur die Adresse würde entfernte Standorte an langen Strassen zusammenlegen |
| Stations-ID = Hash aus diesem Gruppierungsschlüssel | über Abrufe hinweg stabil, auch ohne ID in der Quelle |
| Abgleich OICP ↔ OCPI gegen **alle** OICP-IDs | sonst kämen die als «Restricted access» ausgeblendeten Ladepunkte über OCPI wieder herein (Smoke-Test: 4'098 statt 671) |
| Handler direkt in `routes/`, keine `controllers/`-Schicht | die Handler sind 3–5 Zeilen; eine zusätzliche Schicht hätte keinen Inhalt |
| Kartenbasis auf 55 % Deckkraft | die graue Landeskarte ist in Städten sehr dicht; abgeblendet treten die Status-Marker hervor, Ortsnamen bleiben lesbar |
| Zeiten immer in `Europe/Zurich` formatiert | unabhängig von der Zeitzone des Besuchers oder des Testrechners (Test unter UTC hatte den Fehler gezeigt) |
| Tarife werden pro Request ausgewertet | Tageszeittarife ändern sich mit der Uhrzeit; Kosten < 1 ms |
| Preis «ab» = günstigster aktuell gültiger Energiepreis der Station | Stationen haben oft AC und DC mit verschiedenen Tarifen; Details in der Detailansicht |

## 7. Offene Punkte

- Antwort des BFE zu Abschaltdatum der OICP-Dateien, Preisart der Tarife und Bewilligung der Nutzung. Blockiert den öffentlichen Go-live, nicht die Entwicklung.
- Lizenz auf opendata.swiss und Fair-Use-Grenzen geo.admin.ch manuell prüfen.
- Ortsteile ohne eigene Gemeinde (z. B. «Oerlikon») nur über die PLZ auffindbar.
