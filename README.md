# Mijn IJstijden

De publieke startpagina toont de vijf hoogst geplaatste rijders van deze week in Haarlem. Via **Volledig weekklassement** zie je alle deelnemers, hun positie, rondes en afstand. Gelijke scores houden de gedeelde plaats uit de API.

## Ontwikkelen

Gebruik Node.js 24 vanaf 24.15, draai `npm ci` en open de devserver op [localhost:4200](http://localhost:4200).

| Doel                                          | Opdracht                                                        |
| --------------------------------------------- | --------------------------------------------------------------- |
| Frontend met de geconfigureerde productie-API | `npm start`                                                     |
| Frontend met de lokale API op poort 3000      | `npm run start:dev`                                             |
| Frontendtests en lint                         | `npm test -- --watch=false` en `npm run lint`                   |
| Domeintests zonder Angular                    | `npx --no-install vitest run --globals src/app/domain/training` |
| Productiebuild voor de statische site         | `npm run build` (uitvoer in `dist/cadology-front/browser/`)     |

## Frontend

De routes staan in `src/app/pages/`. `features/weekly-standings/` regelt laden, opnieuw proberen en paginering. `components/standings-table/` toont de API-rangnummers en zet meters om naar kilometers. `services/leaderboard.service.ts` gebruikt `GET /standings?rinkId=2822&period=week&metric=laps&page=1`. De functie retourneert `rows`, `start`, `end`, `participants`, `updated` en `partial` op het hoogste niveau. De route `/klassement` verwijst naar `/weekklassement`.

Het Taiga UI-thema wordt via `angular.json` geladen. De ijsblauwe tokens staan in `src/styles.scss`. Taiga Charts is geïnstalleerd voor toekomstige trainingsgrafieken.

## Werken met AI-tools

`AGENTS.md` bevat de Angular-richtlijnen en de afspraken voor deze frontend. De projectconfiguraties in `.codex/config.toml` en `.vscode/mcp.json` starten de lokale Angular CLI MCP-server en de Taiga UI-documentatieserver. Draai eerst `npm ci`. De Taiga-server haalt zijn documentatie online op.

Herstel de officiële skills voor Codex vanuit de projectroot. `skills-lock.json` legt de upstreamcommits en inhoudshashes vast. Dit is een ontwikkelstap die losstaat van de productiebuild.

```sh
npx --yes skills@1.13.1 install --agent codex --frozen-lockfile
```

De skills verschijnen in `.agents/skills/`: `angular-developer` voor Angular-code, `taiga-ui` voor componentgebruik en `taiga-ui-setup` voor de inrichting. Raadpleeg bij Taiga eerst `get_overview` en daarna het voorbeeld van de betreffende component. Controleer bij wijzigingen of de geraadpleegde documentatie bij de geïnstalleerde major past.

[Angular AI-tools](https://angular.dev/ai/mcp) · [Angular-skills](https://angular.dev/ai/agent-skills) · [Taiga UI AI-tools](https://taiga-ui.dev/ai/overview/) · [Taiga UI-documentatie voor agents](https://taiga-ui.dev/llms-full.txt)

## Roadmap terug

Deze checklist beschrijft wat gebruikers vóór de frontendvervanging konden doen. Elk item kan als afzonderlijke feature terugkomen. De startpagina en de volledige ranglijst zijn als eerste teruggebracht. De historische implementatie en tests zijn terug te lezen op de [laatste versie vóór de vervanging](https://github.com/tdijkmans/cadology-front/tree/e083c7cb1ac10a67d0de29c3e800ab055e09411b/src/app/pages/home).

- [x] **Publiek weekklassement** — De startpagina toont zonder transponder de Haarlemse top vijf, de bijwerktijd en een eventuele voorlopige stand. Het volledige weekklassement heeft paginering.
- [x] **Transponder invoeren op de startpagina** — Ga van het openbare overzicht naar persoonlijke trainingen.
- [ ] **Klassement** (`/klassement`) — Kies een beschikbare baan, waaronder Haarlem en Leiden. Navigeer per dag, week, maand, seizoen of eigen periode. Rangschik op rondes, kilometers, snelste ronde, topsnelheid, trainingen, schaatsdagen of langste training. Herstel zoeken, paginering, gelijke scores en zicht op de volledigheid van de gegevens.
- [ ] **Persoonlijk klassement** — Markeer de eigen positie en toon het positieverloop en het verschil tot de volgende doelen. Herstel favorieten, vrienden en eigen groepen. Deel openbare baan- en periodefilters via een link. Persoonlijke selecties horen alleen op het apparaat van de gebruiker. Toon de bordnaam zoals aangeleverd, met de volledige transpondercode als terugval wanneer beschikbaar.
- [x] **Transponders en profiel** (`/profiel`) — Voeg meerdere transponders toe, geef ze een lokale naam en wissel van actieve transponder. Het loskoppelen van een transponder laat het bijbehorende trainingsdagboek beschikbaar voor later.
- [ ] **Overzicht en trainingslijst** (`/` en `/trainingen`) — Laad huidig en vorig seizoen afzonderlijk. Toon recente trainingen en hun afstand. Zoek op baan of datum, filter op seizoen en sorteer op datum, afstand, topsnelheid of rondes. Behoud de selectie bij terugnavigeren. Toon bruikbare deelresultaten als één seizoen faalt of alleen een samenvatting beschikbaar is.
- [ ] **Trainingsdetail** (`/trainingen/:id`) — Open een training via haar eigen ID. Toon alle rondetijden, snelheid en het gemiddelde over vijf aaneengesloten actieve rondes. Synchroniseer rondeselectie tussen tabel en grafiek. Herstel vergroten, uitzoomen bij uitschieters, snelste ronde en vergelijking met een eerdere training op dezelfde baan en baanlengte.
- [ ] **Blokken en records** — Detecteer onder meer inrijden, intervallen, pauzes en uitrijden. Laat gebruikers het type van een rondeselectie aanpassen. Herbereken inzichten en beste reeksen na een correctie. Een record verwijst naar de betreffende rondes. Maak geschatte deelrondes zichtbaar en onderbreek reeksen bij pauzes of ontbrekende detecties.
- [ ] **Trainingsdagboek** — Bewaar per transponder en training een notitie en techniekscores van één tot vijf. Toon uitleg bij de beoordelingspunten en houd eerdere losse notities en checklistwaarden leesbaar.
- [ ] **Progressie en seizoensdoel** (`/progressie`) — Vergelijk huidig en vorig seizoen, ook per baan. Toon maandafstanden, seizoensopbouw, rondetijdverdeling, langste training, beste week en persoonlijke records. Herstel het lokale afstandsdoel per seizoen en transponder, inclusief mijlpalen, resterende afstand en overschrijding.

**Wat al beschikbaar is.** In `domain/training/` staan onder meer de tijd- en afstandsrecords, blokdetectie en -correctie, trainingsvergelijking, gemiddelden, histogrammen, cumulatieve afstanden en doelvoortgang. Gebruik de domeintests als referentie voor eenheden, verschillende baanlengtes en de Amsterdamse week- en seizoensgrenzen.

**Bestaande browsergegevens.** Sluit bij herstel aan op `cad.chips`, `chipCode`, `cad.entry.<code>.<id>`, `cad.goal.<code>.<seizoen>`, `cad.boardPrefs`, `cad.favorites` en `cad.groups`. De oudere sleutels `notes` en `cad-checklist` werden ook gelezen.
