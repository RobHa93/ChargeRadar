# API-Research – ChargeRadar

Stand: 04.12.2026. Alle Zahlen stammen aus echten Requests vom selben Tag. Die Analyse-Skripte lagen nur im Scratchpad und sind nicht Teil des Repos.

## 1. Kurzfazit

- **Es gibt zwei offizielle BFE-Schnittstellen, und sie befinden sich im Übergang.** Die alten OICP-JSON-Dateien auf data.geo.admin.ch sind vollständig (19'711 Ladepunkte, 39 Betreiber), haben aber **keine Preise**. Die neue OCPI-API (dokumentiert ab Dezember 2026) liefert **Tarife**, deckt aber erst rund 8'000 Ladepunkte von 10 Betreibern ab.
- **Preise sind öffentlich verfügbar, aber nur für rund 28 % der Ladepunkte.** Shell, AVIA, IWB, ewz, swisscharge und Energie 360 sind gut abgedeckt. Für eCarUp, Move, M-Charge, Tesla, IONITY und rund 25 weitere Betreiber gibt es keine Preise.
- **Preise sind exkl. MwSt.** und teilweise tageszeitabhängig. Dazu kommen Standgebühren pro Stunde ab einer Mindestdauer und Sitzungsgebühren. Ein einzelner Wert «CHF/kWh» ist nur mit Regeln korrekt ableitbar (siehe Kapitel 5).
- **Die im Briefing genannte Stammdaten-URL (`…_de.json`) eignet sich nicht.** Sie ist ein GeoJSON für die Kartenanzeige, und die Details stecken als HTML im Feld `description`. Diese Daten auszuwerten wäre faktisch Scraping. Die strukturierten Stammdaten liegen in der OICP-Datei `data/ch.bfe.ladestellen-elektromobilitaet.json`.
- Alle Quellen sind ohne API-Key nutzbar. Die BFE-Daten sind für nicht-kommerzielle Nutzung frei, mit Quellenangabe. Kommerzielle Nutzung braucht eine Bewilligung.

**Empfehlung:** OICP-Dateien als Basis für Stammdaten und Status, OCPI-API ergänzend für Tarife und für Ladepunkte, die nur dort vorkommen. Jede Quelle als eigener Service, damit die OICP-Dateien später ohne Umbau des Rests wegfallen können.

## 2. Geprüfte Quellen

| Quelle | URL | Format | Grösse (gzip / roh) | Aktualisierung (gemessen) |
|---|---|---|---|---|
| OICP EVSEData (Stammdaten) | `https://data.geo.admin.ch/ch.bfe.ladestellen-elektromobilitaet/data/ch.bfe.ladestellen-elektromobilitaet.json` | OICP 2.3 JSON | 1.05 MB / 27 MB | ca. alle 30 s |
| OICP EVSEStatus | `https://data.geo.admin.ch/ch.bfe.ladestellen-elektromobilitaet/status/oicp/ch.bfe.ladestellen-elektromobilitaet.json` (identisch mit `…/status/ch.bfe…json`) | OICP 2.3 JSON | 175 KB / 1.25 MB | ca. alle 30 s |
| GeoJSON (Karte) | `https://data.geo.admin.ch/ch.bfe.ladestellen-elektromobilitaet/data/ch.bfe.ladestellen-elektromobilitaet_de.json` | GeoJSON + HTML | 0.8 MB / 25.7 MB | ca. alle 30 s |
| OCPI Locations | `https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi/locations` | OCPI 2.3, paginiert | 4 Seiten, total ca. 6.4 MB roh | «mehrmals täglich» (Doku) |
| OCPI Tariffs | `https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi/tariffs` | OCPI 2.3, paginiert | 4 Seiten, total ca. 2 MB roh | «mehrmals täglich» (Doku) |
| OCPI Status | `https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi/status?date_from=…` | OCPI, Delta | 65 KB für 10 Minuten | Echtzeit |
| GeoAdmin SearchServer | `https://api3.geo.admin.ch/rest/services/ech/SearchServer` | JSON | klein | – |
| swisstopo WMTS | `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg` | Raster-Tiles | – | – |

Offizielle Dokumentation: <https://github.com/SFOE/ichtankestrom_Documentation>. Das im GeoJSON-Kommentar verlinkte Repo `SFOE/DIEMO-Documentation` verweist nur noch dorthin. Die alten OICP-Dateien sind im Ordner `ich-tanke-strom-old` beschrieben. Die neue Seite «How to access the data» (gültig ab November 2026) nennt nur noch GeoJSON und OCPI-API.

Alle Endpunkte antworteten mit HTTP 200, ohne Authentifizierung. data.geo.admin.ch liefert immer gzip (`Content-Encoding: gzip`, `Cache-Control: max-age=2`). Die OCPI-API und der SearchServer senden `Access-Control-Allow-Origin: *`.

## 3. Datenquellen im Detail

### 3.1 OICP EVSEData (Stammdaten)

Struktur: `{ EVSEData: [{ OperatorID, OperatorName, EVSEDataRecord: [...] }] }`, 39 Betreiber, **19'711 Ladepunkte (EVSE)**. Ein Record entspricht einem Ladepunkt und nicht einer Station.

Relevante Felder:

| Feld | Inhalt | Qualität |
|---|---|---|
| `EvseID` | z. B. `CH*CCI*E22078`, Schlüssel zum Status | immer vorhanden |
| `OperatorName` / `OperatorID` | Betreiber, z. B. `Move` / `CH*CCC` | immer vorhanden |
| `ChargingStationNames[]` | `{lang, value}`, nicht immer alle Sprachen | immer vorhanden |
| `Address` | `Street`, `PostalCode`, `City`, `Country` | immer vorhanden |
| `GeoCoordinates.Google` | String `"lat lng"`, z. B. `"46.23432 6.055602"` | 19'711 von 19'711 im Format `"lat lng"` |
| `Plugs[]` | `Type 2 Outlet` (14'663), `CCS Combo 2 Plug (Cable Attached)` (4'400), `CHAdeMO` (643), `Tesla Connector` (444), `Type 1 Connector (Cable Attached)` (305), `Type 2 Connector (Cable Attached)` (126), `Type J Swiss Standard` (9), `CCS Combo 1 Plug (Cable Attached)` (5) | gut |
| `ChargingFacilities[]` | `power` (kW), `powertype` (`AC_1_PHASE`, `AC_3_PHASE`, `DC`), teilweise `Voltage`/`Amperage` | `power` mal als String (`"22.0"`), mal als Zahl; 489 fehlen, 665 sind 0, 525 ohne `powertype` |
| `Accessibility` | `Free publicly accessible` (11'863), `Paying publicly accessible` (3'325), `Restricted access` (4'523) | gut |
| `AuthenticationModes[]`, `PaymentOptions[]` | z. B. `NFC RFID Classic`, `Direct Payment`, `REMOTE` | teilweise leer |
| `IsOpen24Hours`, `OpeningTimes` | Öffnungszeiten | `OpeningTimes` meist `null` |
| `HotlinePhoneNumber` | Hotline | teilweise Platzhalter wie `+00000` |
| `lastUpdate` | Zeitpunkt der letzten Änderung | nur 509 Records haben ihn |
| `ChargingStationId` | Stations-ID | 13'139 verschiedene Werte, bei manchen Betreibern gleich der `EvseID`, also für die Gruppierung ungeeignet |

**Preisfelder gibt es keine.** Das GeoJSON zeigt bei allen 9'113 Standorten denselben Text: «Bitte konsultieren Sie für eine Preisauskunft Ihren Anbieter».

### 3.2 OICP EVSEStatus

Struktur: `{ EVSEStatuses: [{ OperatorID, OperatorName, EVSEStatusRecord: [{ EvseID, EVSEStatus }] }] }`. Er enthält 19'711 Records und deckt die Stammdaten zu 100 % ab. Einen Zeitstempel pro Record gibt es nicht. Der einzige Hinweis auf die Aktualität ist der HTTP-Header `Last-Modified` der Datei.

| Wert | Anzahl |
|---|---|
| `Available` | 13'371 |
| `Occupied` | 3'328 |
| `Unknown` | 1'885 |
| `OutOfService` | 1'118 |
| `Reserved` | 5 |
| `EvseNotFound` | 4 |

### 3.3 GeoJSON (`…_de.json`)

9'113 Features. Pro Feature gibt es nur `location_id`, `Availability`, `symbology` und `description`. `description` ist ein HTML-Block mit Stecker, Leistung, Betreiber, Adresse und Zugang. **Für die App ungeeignet**, weil die strukturierten Daten nur als HTML vorliegen und das Auswerten davon Scraping gleichkommt. Die Gruppierung der Ladepunkte zu Standorten ist aber ein nützlicher Vergleichswert: 19'711 Ladepunkte ergeben 9'113 Standorte.

### 3.4 OCPI-API (neu)

Basis-URL `https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi/`, öffentlich, ohne Key. Jede Antwort ist so verpackt: `{ data, status_code, status_message, timestamp }`. Die Pagination läuft über `limit` (max. 1000) und `offset`, die Antwort enthält die Header `Link` und `X-Total-Count`.

**Gemessener Umfang:**

| Objekt | Anzahl |
|---|---|
| Locations | 3'236 |
| EVSEs | 8'189 (davon 400 `REMOVED`) |
| Connectors | 8'631 |
| Tariffs | 3'206 |

Weitere Befunde:

- 730 Locations haben keine EVSEs.
- Betreiber (`party_id`): SUI, SIN, SHE, 360, GFS, IWB, AVI, FR/073 (EKZ), EWZ, PLN.
- Connector-Felder: `standard` (`IEC_62196_T2`, `IEC_62196_T2_COMBO`, `CHADEMO`, `IEC_62196_T1`), `format` (`SOCKET`/`CABLE`), `power_type`, `max_electric_power` in **Watt** (219 fehlen, 24 sind 0) und `tariff_ids[]`.
- Location-Felder: `name`, `address`, `city`, `postal_code`, `coordinates` (Strings), `operator.name`, `opening_times`, `facilities` und `last_updated`.
- Status-Delta: `date_from` ist Pflicht. **Achtung:** Bei 24 h Zeitfenster kamen genau 5'000 Records zurück (= `limit`), ohne `Link`-Header. Die API schneidet also stillschweigend ab, das Polling-Fenster muss deshalb kurz bleiben.
- Fehlerfälle geprüft: `limit=5000` auf Locations ergibt 400 mit `status_code 2001`, eine unbekannte Location 404 mit `2003`.
- Rate Limit laut Doku: 2'000 Requests pro 5 Minuten und IP. Bei Überschreitung antwortet die WAF mit 403, ohne Body und ohne `Retry-After`. Empfohlenes Client-Timeout: mindestens 30 s.

**Abdeckung im Vergleich zu OICP:**

- 7'120 der 19'711 OICP-Ladepunkte finden sich auch in OCPI. Abgeglichen wurde über die `evse_id` ohne `*` und in Grossbuchstaben.
- Rund 680 aktive OCPI-Ladepunkte fehlen in OICP: EKZ (FR/073) 233, GFS 218, Sintio 144 und Einzelne bei weiteren Betreibern.
- Bei 75 % der gemeinsamen Ladepunkte stimmt der Status im OCPI-Locations-Snapshot mit dem OICP-Status überein. Der Status im Snapshot ist also nicht aktuell genug und taugt nicht für die Verfügbarkeitsanzeige.

### 3.5 GeoAdmin SearchServer

`GET …/SearchServer?searchText=…&type=locations&origins=zipcode,gg25&limit=…&sr=4326`

Antwort pro Treffer: `attrs.label` (enthält HTML wie `<b>5070 - Frick</b>`), `attrs.detail`, `attrs.lat`, `attrs.lon`, `attrs.origin` und `weight`. Header: `Cache-Control: public, max-age=600`, CORS offen.

Gemessenes Verhalten:

| Eingabe | Ergebnis |
|---|---|
| `5070` (origin `zipcode`) | `5070 - Frick`, korrekt |
| `40` (origin `zipcode`) | 4001, 4031, 4051 … Basel, als Autocomplete brauchbar |
| `Frick` (origin `zipcode`) | **kein Treffer**: `zipcode` sucht nur nach Ziffern |
| `Frick` (origin `gg25`) | `Frick (AG)`, korrekt |
| `5070 Frick` (origin `zipcode`) | kein Treffer |
| `5070 Frick` (origins `zipcode,gg25`) | `Frick (AG)` und `Gipf-Oberfrick (AG)` |
| `4000 Basel` | Die PLZ 4000 existiert nicht. Mit `gg25` gibt es zuerst `Basel (BS)`, danach unscharfe Treffer (Busswil, Biezwil …) |
| `Zürich`, `Lausanne`, `St. Gallen` | korrekt |
| `Oerlikon` (origin `gg25`) | falsch (Erlach, Airolo): `gg25` enthält nur Gemeinden |
| `Oerlikon` (origin `gazetteer`) | `Quartier Oerlikon`, aber auch Gebäude und Haltestellen (viel Rauschen) |
| `<script>` | unscharfe Treffer (Zug …): die Eingabe muss serverseitig validiert werden |

**Abgeleitete Strategie für `/api/locations`:**

1. Eingabe validieren: 2–60 Zeichen, nur Buchstaben inkl. Akzente, Ziffern, Leerzeichen, `-`, `.` und `'`.
2. Eine 1–4-stellige Zahl in der Eingabe mit `origins=zipcode` suchen, den Textteil mit `origins=gg25`.
3. Die Ergebnisse zusammenführen, PLZ-Treffer zuerst, Duplikate über die Koordinaten entfernen.
4. HTML aus `label` entfernen. Der Text wird nie als HTML gerendert.
5. Ortsteile wie «Oerlikon» decken die PLZ-Treffer teilweise ab (`8050 - Zürich`). `gazetteer` lasse ich vorerst weg (siehe Kapitel 10).

## 4. Verknüpfung der Daten

- **Stammdaten ↔ Status (OICP):** über `EvseID`, 1:1. Abdeckung 100 %.
- **OICP ↔ OCPI:** über die normalisierte EVSE-ID (`evse_id` ohne `*`, in Grossbuchstaben). Die OCPI-ID ist pro Betreiber eindeutig: `country_code` + `party_id` + `id`.
- **OCPI Connector ↔ Tarif:** `connector.tariff_ids[]` zusammen mit `country_code` und `party_id` der Location ergibt den Schlüssel des Tarifs. Nur 2 Connectors haben mehr als eine Tarif-ID.
- **Ladepunkte ↔ Station:** Die App zeigt Stationen (Standorte), die Quellen liefern Ladepunkte. `ChargingStationId` eignet sich nicht zum Gruppieren (siehe 3.1). Vorschlag: gruppieren nach Betreiber + Koordinaten auf 5 Nachkommastellen (ca. 1 m). Bei den öffentlichen Ladepunkten ergibt das rund 7'600 Standorte, plausibel gegenüber den 9'113 Standorten im GeoJSON (dort inkl. «Restricted access»). Die Regel wird mit Tests abgesichert.
- **Stations-ID für `/api/stations/:id`:** stabiler Hash aus Betreiber und gerundeten Koordinaten, URL-sicher.

## 5. Preisdaten – Ergebnis der Prüfung

**Ja, aktuelle Ladepreise sind öffentlich verfügbar,** über die OCPI-Tariffs-API des BFE. Sie stammen direkt von den Betreibern, und das BFE reicht sie unverändert weiter. Die Doku sagt dazu: «The NAP passes on the tariff objects delivered by the CPO. It does not calculate final charging costs and does not guarantee that a tariff applies to every possible charging situation.»

### 5.1 Abdeckung

5'450 von 19'711 Ladepunkten (27.6 %) haben einen auflösbaren Tarif. Dazu kommen die OCPI-only-Ladepunkte.

| Betreiber | Ladepunkte mit Preis |
|---|---|
| Shell Recharge | 1'156 / 1'156 |
| AVIA VOLT | 589 / 591 |
| IWB | 429 / 499 |
| ewz | 360 / 424 |
| swisscharge.ch | 1'713 / 2'456 |
| Energie 360° | 1'157 / 2'493 |
| Plenitude | 42 / 201 |
| eCarUp, Move, M-Charge, Tesla, IONITY, Lidl, Electra, Fastned u. a. | 0 |

737 verschiedene Tarife werden tatsächlich von Connectors referenziert, alle in CHF. Die 43 Tarife in EUR, SEK, AED, GBP und AUD (Roaming-Defaults von FR/073) werden von keinem Schweizer Connector verwendet. Trotzdem werden nur CHF-Tarife berücksichtigt.

### 5.2 Semantik (gemäss OCPI 2.3, an echten Daten geprüft)

- **`price` ist exkl. MwSt.** Das Feld `vat` (Prozent, fast immer 8.1) ist meist gesetzt, `tax_included` ist `NO` oder `N/A`. Plausibilitätscheck mit Shell: 0.8141 × 1.081 = **0.88 CHF/kWh**. Das entspricht dem öffentlich kommunizierten Shell-Recharge-Preis.
- Bei 416 Preiskomponenten fehlt `vat`, z. B. AVIA (`0.4163`) und Plenitude. Eine MwSt. darf hier nicht angenommen werden, der Preis wird als «exkl. MwSt.» ausgewiesen.
- Komponententypen und Einheiten:

| Typ | Einheit | Bedeutung |
|---|---|---|
| `ENERGY` | CHF pro kWh | Energiepreis |
| `TIME` | CHF pro **Stunde** Ladezeit | in der Praxis meist Standgebühr ab einer Mindestdauer |
| `PARKING_TIME` | CHF pro Stunde | Parkgebühr |
| `FLAT` | CHF pro Sitzung | Sitzungsgebühr |

- `restrictions` an den Elementen:
  - `day_of_week`, `start_time` und `end_time` (7'000+ Vorkommen): Tageszeittarife, z. B. swisscharge 0.37 nachts und 0.42 tagsüber. Ausgewertet in der Zeitzone der Location (`Europe/Zurich`).
  - `min_duration` und `max_duration` (ca. 650): Standgebühr erst ab z. B. 1, 4 oder 6 Stunden.
  - Selten: `start_date`, `end_date`, `min_kwh`, `min_power`.
- OCPI-Regel: Die Elemente werden der Reihe nach geprüft. Für jeden Komponententyp gilt das erste Element, dessen Einschränkungen passen.

### 5.3 Typische Tarifformen

| Form | Anzahl referenzierter Tarife | Beispiel |
|---|---|---|
| ENERGY + FLAT (0) + TIME, mit Einschränkungen | 333 | swisscharge, Tageszeit |
| ENERGY + FLAT | 213 | swisscharge 0.51 + 0.00 |
| ENERGY + TIME (Standgebühr ab x h) | 49 + 60 | ewz: 0.46 /kWh, ab 4 h 2.78 /h; GoFast: 0.68 /kWh, ab 1 h 13.88 /h (alles exkl. MwSt.) |
| nur ENERGY | 51 | Shell 0.8141, AVIA 0.4163 |

Verteilung des aktuellen Energiepreises (ohne Einschränkungen, inkl. MwSt., CHF): Minimum 0.24, Median 0.50, 75 % 0.60, Maximum 0.88.

### 5.4 Folgerung für die App

- Anzeige pro Station:
  - **«ab CHF x.xx/kWh»**, der günstigste aktuell gültige Energiepreis der Station, inkl. MwSt. falls `vat` vorhanden, sonst mit dem Vermerk «exkl. MwSt.».
  - Zusatzgebühren als Text, z. B. «Standgebühr CHF 3.00/h ab 4 h» oder «Sitzungsgebühr CHF 0.50».
  - Hinweis «Preisangabe des Betreibers, ohne Gewähr. Für die Preise mit Abo bzw. Ladekarte den Anbieter konsultieren».
- Fehlt ein Tarif: «Preis nicht verfügbar» und kein Schätzwert.
- Preisfilter und Preissortierung funktionieren nur für Stationen mit Preis. Stationen ohne Preis kommen beim Sortieren ans Ende, und der Preisfilter blendet sie aus.
- Ob die Tarife die Ad-hoc-Preise sind oder Roaming- bzw. Vertragspreise, ist nicht eindeutig: `type` fehlt bei 96 % der Tarife. Der Shell-Abgleich spricht für die öffentlichen Preise. Siehe offene Punkte.

## 6. Status-Mapping

| App-Status | OICP | OCPI | Marker |
|---|---|---|---|
| `available` | `Available` | `AVAILABLE` | grün + Symbol ✓ |
| `occupied` | `Occupied`, `Reserved` | `CHARGING`, `BLOCKED`, `RESERVED` | rot + Symbol |
| `outOfService` | `OutOfService` | `OUTOFORDER`, `INOPERATIVE` | rot + Symbol ⚠ |
| `unknown` | `Unknown`, `EvseNotFound`, fehlt | `UNKNOWN` | grau + Symbol ? |
| (ausblenden) | – | `REMOVED` | – |

Der Status einer Station ist `available`, sobald mindestens ein Ladepunkt verfügbar ist. Dazu kommt die Anzeige «x von y verfügbar».

## 7. Aktualisierung und Caching

| Daten | Quelle aktualisiert | Vorschlag Briefing | Empfehlung (per Env konfigurierbar) |
|---|---|---|---|
| Stammdaten OICP | Datei ca. alle 30 s, Inhalt ändert selten | 24 h | **6 h** (1 MB gzip, günstig; neue oder entfernte Stationen erscheinen schneller) |
| Status OICP | ca. alle 30 s | 60 s | **60 s** |
| OCPI Locations + Tariffs | mehrmals täglich | – | **6 h** (8 Requests, weit unter dem Rate Limit) |
| OCPI Status (nur für OCPI-only-Ladepunkte) | Echtzeit | – | **60 s**, Delta mit `date_from` = letzter Abruf − 2 min |
| Geocoding | stabil | 24 h | **24 h**, mit begrenzter Eintragszahl (LRU) |

Wenn eine Quelle ausfällt, liefert der Server die letzten gültigen Daten weiter, mit `stale: true` und dem Zeitpunkt des letzten Abrufs. Das Frontend zeigt einen Hinweis. Der Zeitpunkt der letzten Aktualisierung pro Station: OICP hat keinen Zeitstempel pro Ladepunkt, deshalb wird der Abrufzeitpunkt bzw. `Last-Modified` der Statusdatei angezeigt.

## 8. Nutzungsbedingungen und Attribution

| Anbieter | Bedingungen | Attribution |
|---|---|---|
| BFE / ich-tanke-strom.ch | «Open use. Must provide the source. Use for commercial purposes requires permission of the data owner.» Die Datenhoheit liegt bei den Betreibern. Kontakt für Bewilligungen: ich-tanke-strom@bfe.admin.ch | Autor, Titel, Link, z. B. «Daten: Bundesamt für Energie BFE, ich-tanke-strom.ch – Ladestationen für Elektroautos (opendata.swiss)» |
| geo.admin.ch (SearchServer, WMTS) | kostenlos, ohne Registrierung, Fair Use. Wörtlich: «The integration of geoservices in web applications with an average of 20,000 users per day … corresponds to fair use.» Bei Übernutzung wird gesperrt; Bots mit hoher Abfragelast sind zu vermeiden | «© Daten: swisstopo» |
| OpenStreetMap-Tiles (`tile.openstreetmap.org`) | erlaubt, aber ohne SLA («access may be withdrawn at any point»). Ein gültiger Referer ist Pflicht, eigene Caching-Proxys werden nicht empfohlen, Offline-Nutzung bzw. Prefetch ist verboten | «© OpenStreetMap contributors», sichtbar und nicht versteckt |

**Tile-Provider-Empfehlung:** swisstopo WMTS `ch.swisstopo.pixelkarte-grau` in EPSG:3857, getestet mit HTTP 200. Die Karte ist offiziell, kostenlos und für Fair Use in Webapps vorgesehen. Die graue Karte lässt die farbigen Status-Marker gut hervortreten. Ausserhalb der Schweiz und Liechtensteins ist die Karte leer, was hier keine Rolle spielt. URL und Attribution kommen aus Env-Variablen, damit ein Wechsel ohne Codeänderung möglich ist.

## 9. Datenqualität – Fallstricke für die Normalisierung

- `power` in OICP kommt als String oder Zahl, fehlt oder ist 0. Werte ≤ 0 und fehlende Werte gelten als «nicht verfügbar».
- OCPI `max_electric_power` ist in Watt angegeben und muss durch 1000 geteilt werden.
- Koordinaten: OICP `"lat lng"` als String, OCPI als Strings. Ausreisser ausserhalb der Schweiz (OCPI: 4, z. B. `1.0/1.0`, Hamburg, Malta) werden über eine Bounding Box CH/FL verworfen.
- Tabs und Leerzeichen am Ende von Adresse, PLZ und Ort (EKZ) müssen getrimmt werden.
- Platzhalter wie `HotlinePhoneNumber "+00000"` werden nicht angezeigt.
- `Restricted access`: 4'523 Ladepunkte sind nicht öffentlich (z. B. Firmen- oder Hotelparkplätze) und werden serverseitig herausgefiltert.
- OCPI-Status-Delta schneidet bei 5'000 Records ohne Hinweis ab. Das Fenster muss klein bleiben.
- OCPI-Locations ohne EVSEs (730) und EVSEs mit `REMOVED` werden ignoriert.

## 10. Entwurf Datenmodell (API-Antwort)

```ts
type StationStatus = 'available' | 'occupied' | 'outOfService' | 'unknown';
type PowerType = 'AC' | 'DC';

interface Station {
  id: string;                    // stabiler Hash aus Betreiber + Koordinaten
  name: string;
  operator: string;
  address: { street: string; postalCode: string; city: string };
  coordinates: { lat: number; lng: number };
  distanceKm?: number;           // nur bei Umkreissuche
  status: StationStatus;
  evseCount: number;
  availableCount: number;
  maxPowerKw: number | null;
  powerTypes: PowerType[];
  connectorTypes: ConnectorType[]; // normalisiert: 'TYPE_2' | 'CCS' | 'CHADEMO' | 'TYPE_1' | 'TESLA' | 'DOMESTIC'
  price: StationPrice | null;    // null = nicht verfügbar
  statusUpdatedAt: string | null;
  evses: Evse[];                 // nur in /api/stations/:id
}

interface StationPrice {
  currency: 'CHF';
  energyPerKwh: number | null;   // aktuell gültig, günstigster Ladepunkt
  vatIncluded: boolean;          // false, wenn die Quelle keinen MwSt-Satz liefert
  sessionFee: number | null;
  timeFees: { perHour: number; afterMinutes: number }[];
  source: 'BFE-OCPI';
  tariffUpdatedAt: string;
}

interface DataMeta { stale: boolean; masterDataAt: string; statusAt: string }
```

## 11. Entscheidungen (04.12.2026)

1. **Quellen-Strategie: hybrid.** OICP-Dateien liefern Stammdaten und Status, die OCPI-API Tarife und die Ladepunkte, die nur dort vorkommen. Jede Quelle bekommt einen eigenen Service, damit OICP später ohne Umbau wegfallen kann.
2. **Preisanzeige:** «ab CHF x.xx/kWh» zum aktuell gültigen Preis, inkl. MwSt. wenn `vat` geliefert wird, sonst mit dem Vermerk «exkl. MwSt.». Eine MwSt. wird nie angenommen. Zusatzgebühren erscheinen als Text. Jeder Preis trägt den Hinweis «Preisangabe des Betreibers, ohne Gewähr».
3. **«Restricted access»:** Diese Ladepunkte filtert der Server immer heraus. Es gibt keinen Schalter dafür.
4. **Nutzungsart:** Hobbyprojekt auf eigener Domain. Ob das als kommerziell gilt, klärt eine Anfrage beim BFE. Die Entwicklung läuft weiter, der öffentliche Go-live wartet auf die Antwort.

## 12. Offene Punkte

1. **Anfrage beim BFE** (ich-tanke-strom@bfe.admin.ch) zu drei Themen:
   - Abschaltdatum der OICP-Dateien
   - Bedeutung der OCPI-Tarife (Ad-hoc- oder Roaming-Preis)
   - Bewilligung bzw. Einstufung der Nutzung
2. **Manuell im Browser prüfen:**
   - Lizenzseite auf opendata.swiss: Sie antwortete auf automatisierte Requests mit 403.
   - Fair-Use-Tabelle von geo.admin.ch (Requests pro Zeiteinheit): Sie liess sich nicht auslesen.
3. **Ortsteile ohne eigene Gemeinde** (z. B. «Oerlikon») findet die Suche nur über die PLZ. `gazetteer` liefert viel Rauschen und wäre nur mit Filter auf «Quartier»/«Ort» brauchbar. Vorerst weggelassen.
