# Mijn IJstijden

Bekijk zonder transponder het Haarlemse weekklassement. Vul je MYLAPS-code in voor je trainingsgeschiedenis, rondeanalyse en seizoensprogressie. Je transponders, notities, techniekbeoordelingen en doelen blijven in deze browser.

## Ontwikkelen

Gebruik Node.js 24 vanaf 24.15, draai `npm ci` en open de devserver op [localhost:4200](http://localhost:4200).

| Doel | Opdracht |
| --- | --- |
| Frontend met de geconfigureerde productie-API | `npm start` |
| Frontend met de lokale API op poort 3000 | `npm run start:dev` |
| Frontendtests en lint | `npm test -- --watch=false` en `npm run lint` |
| Domeintests zonder Angular | `npx --no-install vitest run --globals src/app/domain/training` |
| Productiebuild voor de statische site | `npm run build` (uitvoer in `dist/cadology-front/browser/`) |

## Frontend

| Route | Gebruik |
| --- | --- |
| `/` | Openbare top vijf en transponderinvoer, of de laatste training met een actieve transponder. |
| `/weekklassement` | Volledige openbare ranglijst van Haarlem voor de huidige week. |
| `/klassement` | Beschikbare banen, periodes, prestaties, zoeken, favorieten en groepen. Een deellink bevat de openbare filters. |
| `/trainingen`, `/trainingen/:id` | Doorzoek twee seizoenen en open een training voor rondes, vergelijking, blokken, records en dagboek. |
| `/progressie` | Vergelijk seizoenen, banen en records, en volg een persoonlijk afstandsdoel. |
| `/profiel` | Beheer de transponders op dit apparaat. |

De route-ingangen staan in `pages/`. De schermonderdelen en hun toestand staan in `features/`, de herbruikbare Taiga-lijngrafiek in `components/series-chart/` en de sportberekeningen in `domain/training/`. De compacte openbare weekstand gebruikt de bestaande GET-API. Voor een gefilterde of persoonlijke stand gebruikt de frontend de bestaande POST-API.

Het lichte ijsthema gebruikt de Taiga-kleurtokens in `src/styles.scss`. De lijn- en staafgrafieken gebruiken Taiga Charts. De maandgrafiek vergelijkt juli tot en met juni. De verdeling toont het percentage van alle gemeten rondes in tijdvakken van één seconde tussen 24 en 60 seconden.

## Werken met AI-tools

`AGENTS.md` bevat de Angular-richtlijnen en de afspraken voor deze frontend. De projectconfiguraties in `.codex/config.toml` en `.vscode/mcp.json` starten de lokale Angular CLI MCP-server en de Taiga UI-documentatieserver. Draai eerst `npm ci`. De Taiga-server haalt zijn documentatie online op.

Herstel de officiële skills voor Codex vanuit de projectroot. `skills-lock.json` legt de upstreamcommits en inhoudshashes vast. Dit is een ontwikkelstap die losstaat van de productiebuild.

```sh
npx --yes skills@1.13.1 install --agent codex --frozen-lockfile
```

De skills verschijnen in `.agents/skills/`: `angular-developer` voor Angular-code, `taiga-ui` voor componentgebruik en `taiga-ui-setup` voor de inrichting. Raadpleeg bij Taiga eerst `get_overview` en daarna het voorbeeld van de betreffende component. Controleer bij wijzigingen of de geraadpleegde documentatie bij de geïnstalleerde major past.

[Angular AI-tools](https://angular.dev/ai/mcp) · [Angular-skills](https://angular.dev/ai/agent-skills) · [Taiga UI AI-tools](https://taiga-ui.dev/ai/overview/) · [Taiga UI-documentatie voor agents](https://taiga-ui.dev/llms-full.txt)

## Roadmap terug

Deze checklist beschrijft wat gebruikers vóór de frontendvervanging konden doen. De vinkjes geven aan welke functies weer beschikbaar zijn in de Taiga-interface. De historische implementatie en tests zijn terug te lezen op de [laatste versie vóór de vervanging](https://github.com/tdijkmans/cadology-front/tree/e083c7cb1ac10a67d0de29c3e800ab055e09411b/src/app/pages/home).

- [x] **Publiek weekklassement** — De startpagina toont zonder transponder de Haarlemse top vijf, de bijwerktijd en een eventuele voorlopige stand. Het volledige weekklassement heeft paginering.
- [x] **Transponder invoeren op de startpagina** — Ga van het openbare overzicht naar persoonlijke trainingen.
- [x] **Klassement** (`/klassement`) — Kies een beschikbare baan, waaronder Haarlem en Leiden. Navigeer per dag, week, maand, seizoen of eigen periode. Rangschik op rondes, kilometers, snelste ronde, topsnelheid, trainingen, schaatsdagen of langste training. Herstel zoeken, paginering, gelijke scores en zicht op de volledigheid van de gegevens.
- [x] **Persoonlijk klassement** — Markeer de eigen positie en toon het positieverloop en het verschil tot de volgende doelen. Herstel favorieten, vrienden en eigen groepen. Deel openbare baan- en periodefilters via een link. Persoonlijke selecties horen alleen op het apparaat van de gebruiker. Toon de bordnaam zoals aangeleverd, met de volledige transpondercode als terugval wanneer beschikbaar.
- [x] **Transponders en profiel** (`/profiel`) — Voeg meerdere transponders toe, geef ze een lokale naam en wissel van actieve transponder. Het loskoppelen van een transponder laat het bijbehorende trainingsdagboek beschikbaar voor later.
- [x] **Overzicht en trainingslijst** (`/` en `/trainingen`) — Laad huidig en vorig seizoen afzonderlijk. Toon recente trainingen en hun afstand. Zoek op baan of datum, filter op seizoen en sorteer op datum, afstand, topsnelheid of rondes. Behoud de selectie bij terugnavigeren. Toon bruikbare deelresultaten als één seizoen faalt of alleen een samenvatting beschikbaar is.
- [x] **Trainingsdetail** (`/trainingen/:id`) — Open een training via haar eigen ID. Toon alle rondetijden, snelheid en het gemiddelde over vijf aaneengesloten actieve rondes. Synchroniseer rondeselectie tussen tabel en grafiek. Herstel vergroten, uitzoomen bij uitschieters, snelste ronde en vergelijking met een eerdere training op dezelfde baan en baanlengte.
- [x] **Blokken en records** — Detecteer onder meer inrijden, intervallen, pauzes en uitrijden. Laat gebruikers het type van een rondeselectie aanpassen. Herbereken inzichten en beste reeksen na een correctie. Een record verwijst naar de betreffende rondes. Maak geschatte deelrondes zichtbaar en onderbreek reeksen bij pauzes of ontbrekende detecties.
- [x] **Trainingsdagboek** — Bewaar per transponder en training een notitie en techniekscores van één tot vijf. Toon uitleg bij de beoordelingspunten en houd eerdere losse notities en checklistwaarden leesbaar.
- [x] **Progressie en seizoensdoel** (`/progressie`) — Vergelijk huidig en vorig seizoen, ook per baan. Toon maandafstanden, seizoensopbouw, rondetijdverdeling, langste training, beste week en persoonlijke records. Herstel het lokale afstandsdoel per seizoen en transponder, inclusief mijlpalen, resterende afstand en overschrijding.

**Berekeningen.** In `domain/training/` staan onder meer de tijd- en afstandsrecords, blokdetectie en -correctie, trainingsvergelijking, gemiddelden, histogrammen, cumulatieve afstanden en doelvoortgang. Gebruik de domeintests als referentie voor eenheden, verschillende baanlengtes en de Amsterdamse week- en seizoensgrenzen.

**Bestaande browsergegevens.** De frontend gebruikt `cad.chips`, `chipCode`, `cad.entry.<code>.<id>`, `cad.goal.<code>.<seizoen>`, `cad.boardPrefs`, `cad.favorites` en `cad.groups`. De oudere sleutels `notes` en `cad-checklist` worden ook gelezen.
