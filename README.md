# Pulse HealthTracker

Pulse is een persoonlijke, afgeschermde **hardloopcoach**. Strava-runs vormen de trainingsgeschiedenis; dagelijkse Apple Health-metingen geven herstelcontext. Apple Health wordt via **Apple Opdrachten** op de iPhone aangeleverd en het bestaande Health Auto Export-formaat blijft compatibel. De coach vertaalt die bronnen naar een besluit voor vandaag en een onderbouwde evaluatie na elke run.

## Live omgeving

- Publieke productie-URL: [health-tracker-mu-six.vercel.app](https://health-tracker-mu-six.vercel.app)
- `main`-alias: [health-tracker-git-main-bevertje.vercel.app](https://health-tracker-git-main-bevertje.vercel.app)
- Repository: [github.com/BevertjeNL/HealthTracker](https://github.com/BevertjeNL/HealthTracker)

Beide app-URL's horen naar dezelfde actuele productie-deployment te wijzen. De applicatie zelf vereist een wachtwoord; sommige Vercel-aliases kunnen daarnaast door Vercel SSO zijn afgeschermd.

## Wat de app doet

- **Vandaag (`/`)** is bewust kort: de volgende run (wanneer, wat en waarop dat steunt, bij intervallen met de stappen voor je Apple Watch), een waarschuwing alleen als meerdere lichaamssignalen tegelijk afwijken, een weekstrook, drie adviezen (herstel, gewicht, je runs), de eerstvolgende wedstrijd en de les van je laatste run. Rust is een volwaardig advies.
- **Vorm (`/vorm`)**, een verdiepingspagina achter Lichaam, koppelt je runs aan Apple Health: kilometers per week naast je HRV of rusthartslag, de acuut/chronische belasting (Banister-TRIMP uit hartslag en duur), een fitnesstrend (zuinigheidsindex: meter per hartslagslag binnen hetzelfde runtype), je persoonlijke herstelprofiel (HRV en rusthartslag op de dag na lichte, gemiddelde en zware runs) en drie verbanden: HRV en rusthartslag van de dag vóór een run, en gewicht tegenover zuinig lopen. Een verband wordt alleen gemeld met minstens 8 gekoppelde runs en |r| ≥ 0,25.
- **Lichaam (`/lichaam`)** toont elke Health-waarde tegenover je eigen basislijn (laatste 7 dagen tegenover de 28 dagen ervoor). Een afwijking wordt beoordeeld tegen je eigen dagelijkse schommeling (standaarddeviatie van de basisperiode): onder 0,5 SD is het ruis ("Normaal voor jou"), tussen 0,5 en 1 SD een lichte afwijking, vanaf 1 SD duidelijk. Je kiest de periode van de grafieken (30 dagen tot 2 jaar), wijst punten aan voor de waarde van een dag en opent per meting een uitlegpaneel met grote grafiek, conclusie in gewone taal en achtergrond. Metingen: HRV, rusthartslag, ademhaling, zuurstof, VO₂max, gewicht, stappen, trainingsminuten en de loopvorm van je Watch. Waarden die langer dan twee weken oud zijn, staan als verouderd; een tabel laat zien welke metingen daadwerkelijk binnenkomen.
- **Laatste run op het startscherm** toont de les: wat goed ging en wat je de volgende keer verbetert. De analyse per kilometer of per interval staat één klik verder.
- **Gewicht op de pagina Lichaam** toont Apple Health-metingen in een grafiek waarvan je beide assen met schuifhandvatten rekt, krimpt of verschuift (periode en kilogrammen). Snelkeuzes en exacte invoer staan klaar, en je keuze blijft in je browser bewaard; bij minder dan drie metingen verschijnt geen trendclaim.
- **Vloeiende gewichtslijn** kun je onder de periodeknoppen inschakelen. De lijn gebruikt een gewogen gemiddelde over vijftien kalenderdagen rond elke echte weging, zodat dagschommelingen minder nadruk krijgen. De statistieken blijven op de oorspronkelijke metingen gebaseerd. De keuze blijft in je browser bewaard.
- **Gewichtsmeting corrigeren**: kies onder de grafiek een meetdatum binnen de zichtbare periode. Je kunt de opgeslagen waarde aanpassen of een foutieve meting verwijderen. Dit verandert alleen het gewicht van die dag in Pulse; andere Health-waarden blijven bewaard. Verwijderde metingen in Apple Health worden niet automatisch uit Pulse gehaald, omdat de dagelijkse opdracht geen verwijderingen doorgeeft.
- **Trainingsdagboek (`/runs`)** toont een samenvatting (km, belasting, fitness, lichaam) en per run één compacte regel: datum, wedstrijdlabel, afstand, tijd, tempo, hartslag, belasting en de eindtijd op exact de halve marathon (21,0975 km) voor elke run vanaf 18 km, ook na iedere nieuwe synchronisatie. Liep je minstens 21,0975 km en zijn je kilometertijden bekend, dan is het een echte tijd (goud gemarkeerd); anders is hij geschat (Riegel, paars). Een kleurstreep links toont het type run; bevestigde wedstrijden zijn groen, rustige runs blauw. Het filter **Wedstrijd** toont alleen bevestigde wedstrijden (Strava-markering of jouw keuze); runs die alleen op de naam lijken op een wedstrijd staan onder **Te bevestigen**, met knoppen om te bevestigen of af te wijzen. Het label *Vorige dag: afwijkend signaal* vergelijkt je HRV en rusthartslag van de dag vóór de run met je eigen normale schommeling; het dagcijfer van de rundag zelf wordt niet gebruikt omdat dat metingen na de run bevat. Oordeel, uitleg en "Doe dit" staan op de runpagina.
- **Cijfers (`/stats`)** is een kleurrijk overzicht van al je kilometers: totaal en vergelijkingen met een reisafstand, kilometers per jaar en per maand, deze periode tegenover eerdere periodes, de weektrend, loopdagen per weekdag en dagdeel, een jaarkalender, series, records en wetenswaardigheden. Percentages verschijnen pas als de eerdere periode minstens drie runs bevat. Het blok "Gek maar waar" toont speelse cijfers (bananen, stroopwafels, stappen, hartslagen, luiaard); de meeste zijn schattingen. Bovenaan kies je tussen "Alle jaren" en de wrap-up van één jaar (het lopende jaar staat vooraan).
- **Runanalyse (`/runs/[id]`)** opent met een gekleurde kop per type training (afstand, kerncijfers, halve-marathontijd, badges), daaronder gekleurde staven per kilometer en de tijd per hartslagzone. De pagina haalt ontbrekende Strava-details bij het openen op en beschrijft start, middenstuk, slot en totale belasting. Waar beschikbaar gebruikt de analyse kilometersplits, rondes, hartslag, hoogtecorrectie, vermogen, cadans, beweegtijd versus verstreken tijd, inspanningsscore en beste stukken. Een kaart "Lichaam rond deze run" zet de dag ervoor (HRV, rusthartslag), de trainingsbelasting en de dag erna naast elkaar, plus de loopvorm van je Watch. De grafiek laat je meetwaarde en het bereik van zowel X- als Y-as instellen; de X-as is afstand in km en tempo op de Y-as voer je in seconden per km in.
- **Praktische les na elke run** staat direct op het overzicht en bovenaan de runpagina: wat het tempoverloop betekent, wat je moet behouden, wat je concreet verbetert en hoe de volgende loop eruitziet. Als Strava geen splits levert, geeft de coach nog steeds een uitvoerbare instructie uit afstand en type training.
- **Historische Strava-details** kun je in het trainingsdagboek per 20 runs aanvullen. Strava levert niet elke meting voor elke run; de runpagina noemt welke gegevens beschikbaar zijn. Bij minder dan drie volle kilometersplits trekt de coach geen conclusies over het tempoverloop.
- **Kalender (`/goal`)** toont deze maand en de twee erna, met gelopen runs, geplande sessies en wedstrijden als duidelijk rode dagen (ook met naam onder de maand). Met de knop bovenaan voeg je een wedstrijd toe; je vult de totale doeltijd in en ziet direct een referentie uit je eigen runs en een oordeel of het doel haalbaar is.
- **Wedstrijdagenda (`/goal`)**: bewaar tot 20 komende wedstrijden met 5 km, 10 km of halve marathon, datum en totale doeltijd. De eerstvolgende wedstrijd staat bovenaan de lijst en bepaalt het schema; na die datum schuift de volgende vanzelf naar voren. Bij een verre wedstrijd toont Pulse eerst wanneer de gerichte voorbereiding begint: 6–16 weken voor de start, afhankelijk van afstand en recente loopbasis. Tot dan kiest de dagelijkse coach je volgende passende run zonder een wedstrijdschema te forceren. In de voorbereiding berekent Pulse een schema tot de wedstrijddag met drie vaste momenten: dinsdag snelheid (interval, drempel of wedstrijdtempo), donderdag rustig met versnellingen en zondag lang, met in de laatste vier weken blokken op wedstrijdtempo; de laatste week is licht. De tempo's (rustig, wedstrijd, drempel, interval) volgen uit je doeltijd. Op de Kalender staat het schema per week uitgeschreven met afstand, herhalingen, tempo en doel. Vandaag toont dezelfde eerstvolgende training. Op de runpagina staat bovenaan per cijfer groen, oranje of rood met de conclusie, en in de kilometergrafiek je streeftempo als stippellijn. Bij elke training staat onder "Zet dit op je Apple Watch" precies wat je per onderdeel invoert in de Work-out-app (onderdeel, doel, tempomelding). Na elke run krijg je advies ten opzichte van je doeltijd, en het schema past zich aan op wat je echt liep: gemiste of al gedane sessies, rust na een zware loop, herstelsignalen en het tempo van je laatste snelle training. Na elke import wordt het schema opnieuw afgewogen tegen wat je werkelijk liep: een al gelopen lange duur of snelle training vervalt, een zware sessie schuift een dag op als je benen geen rust hadden en een rustige loop direct na een andere run vervalt (de raceweek blijft staan). Na een run haal je die met de verversknop op. Nieuwe Strava-runs worden als gelogd in het schema getoond; recente loopomvang, beschikbare Apple Health-herstelmetingen en duidelijk tempoverlies of hartslagdrift in de laatste run kunnen een zware training vandaag vervangen door herstel. De doeltijd is jouw ambitie; de schatting ernaast (Riegel op je sterkste prestatie van het laatste halfjaar, minimaal drie runs) is een aparte referentie. De maanden staan in één doorlopende strook: veeg er met twee vingers (Mac) of één vinger (iPhone, iPad) doorheen, sleep met de muis of gebruik de pijlen. Op de Mac ververs je door bovenaan de pagina met twee vingers omlaag te trekken.
- **Schema op basis van werkelijk gelopen afstand**: een recent voltooide wedstrijdafstand telt als bewijs van duurvermogen, ook bij een lage trainingsfrequentie. Het schema plant een wekelijkse gecontroleerde tempotraining, een rustige lange loop en herstel ertussen; bij een laag recent ritme is de extra rustige loop optioneel. Na een recente inspanning rond de wedstrijdafstand is de eerstvolgende lange loop korter. In de raceweek neemt de omvang af en blijft een korte tempoprikkel staan.

| Strava-gegevens | Wat de coach ermee doet |
| --- | --- |
| Afstand, beweegtijd, verstreken tijd, gemiddeld/maximaal tempo en stijging | Duidt tempo, klimwerk en eventuele onderbrekingen. |
| Kilometersplits met tempo, hartslag, stijging en hoogtegecorrigeerd tempo | Beschrijft de start, het midden en het slot; maakt tempoverval en hartslagdrift zichtbaar. |
| Rondes met hartslag, cadans en vermogen | Laat de afzonderlijke rondes en, bij voldoende punten, vermogensverloop zien. |
| Gemiddelde/maximale hartslag, vermogen, cadans, inspanningsscore en ervaren inspanning | Geeft context bij de totale belasting en de volgende rustige of intensieve training. |
| Beste stukken en energie, voor zover aanwezig in het activity-detail | Toont gemeten tussentijden en energie als context, zonder automatisch een persoonlijk record te claimen. |

De meeste Strava-runs bevatten aanvankelijk alleen de samenvatting. Het detail wordt na de eerstvolgende opening opgehaald; de oudste runs kun je in het dagboek in kleine batches aanvullen. De coach verzint ontbrekende waarden niet en doet bij te weinig meetpunten geen trenduitspraak.
- **Persoonlijke basislijnen en onzekerheid**: HRV en rusthartslag na een run worden alleen vergeleken met minimaal vijf geldige eerdere metingen. Een hersteloordeel vraagt beide signalen op dezelfde kalenderdag. De meettijd van een Health-dagwaarde ten opzichte van de run is onbekend; de app noemt die waarde daarom niet automatisch een meting vóór of na de run.
- **iPhone en iPad**: de app is opgezet als iOS-webapp. Onder 900 px (iPhone, iPad staand) staat er een zwevende, doorschijnende tabbalk onderin en een vaste topbalk; vanaf 900 px (iPad liggend, desktop) de bovenbalk. Safe areas (notch, home-indicator, liggend) en `100dvh` zijn verwerkt. Op touch zijn alle knoppen minimaal 44 px, krijgen ze een ingedrukt-effect en zijn invoervelden 16 px zodat iOS niet inzoomt. Verder: trek-om-te-verversen, opnieuw op de actieve tab tikken scrolt naar boven, filters scrollen zijwaarts, segmentknoppen over de volle breedte en een skeleton bij elke tabwissel. Voeg de app toe aan het beginscherm (Deel, Zet op beginscherm) voor schermvullend gebruik. Donkere modus volgt de instelling van je toestel (ook de kleur van de statusbalk), en bij het starten vanaf het beginscherm zie je een eigen opstartscherm in licht of donker. De donkere kleuren worden afgeleid van de lichte stijl met `npm run theme:generate`.
- **Gegevens verversen**: de knop blijft in de app en toont een animatie in drie stappen (Strava ophalen, Apple Health lezen, advies herberekenen). Apple Health zelf komt via automatiseringen op de iPhone binnen (zie `docs/apple-shortcuts.md`, stap 6); een webapp kan Health of Opdrachten niet op de achtergrond starten. Verouderde Health-data worden zichtbaar gemaakt.
- **Gewichtsanalyse**: gemiddelde van de laatste 4, 8, 12 of 26 weken naast de periode ervoor (minimaal 3 metingen per periode), met verschil in kg en gemiddeldelijnen in de grafiek, zoals in Apple Gezondheid.
- **Duidelijke oordelen**: het overzicht, wedstrijddoel en de runanalyse tonen per belangrijk signaal een tekstueel oordeel met reden en opdracht. Groen betekent goed onderbouwd, oranje vraagt beheersing, rood vraagt ingrijpen en grijs betekent dat gegevens ontbreken. De kleur staat nooit alleen. De pagina vraagt nieuwe servergegevens op wanneer je het tabblad weer opent en elke minuut zolang het zichtbaar is; een nieuwe Strava- of Health-import wordt daardoor in het advies verwerkt zonder handmatig herladen.
- **Strava-koppeling en toegang**: OAuth met `state`-controle, dagelijkse synchronisatie en wachtwoordlogin met ondertekende HttpOnly-sessie en een persistente limiet van 10 pogingen per IP per 15 minuten. Het IP-adres wordt alleen als HMAC opgeslagen.
- **Strava-ID’s**: activiteit- en atleet-ID’s komen uit `id_str` en blijven tekst in de database. Alleen oudere, veilig representabele numerieke ID’s worden nog geaccepteerd; een onveilig ID zonder `id_str` breekt de sync af voordat runs worden bijgewerkt. De sync verwijdert geen lokaal opgeslagen runs als Strava ze niet teruggeeft.

De adviezen zijn observaties uit persoonlijke data. Ze zijn geen medische diagnose.

### Kleuren bij je runs

| Waar | Kleur | Betekenis |
|---|---|---|
| Streep in de lijst en kop van de runpagina | groen | bevestigde wedstrijd |
| | koraalrood | op naam herkend als wedstrijd, nog niet bevestigd |
| | blauw / paars / oranje | rustig / lange duur / interval |
| Halve-marathontijd | goud | echt gelopen, uit je kilometertijden |
| | paars | schatting (vanaf 18 km) |
| Staven per kilometer | groen / blauw / oranje | sneller dan, rond of trager dan je gemiddelde |

Onder 18 km toont Pulse geen halve-marathontijd: dat zou gissen zijn.

## Aanstaande wijziging: nieuw Strava API-adres (begin 2027)

Strava verhuist de data-API naar `https://v3.api.strava.com`. De datum is nog niet bekend; Strava meldt die zelf. Het eerder aangekondigde adres `https://api-v3.strava.com` (vanaf 4 januari 2027) is ingetrokken en mag niet gebruikt worden.

- **Nu:** niets veranderen. Pulse gebruikt `https://www.strava.com/api/v3`.
- **Zodra Strava de datum bevestigt:** pas `STRAVA_API_BASE_URL` in `src/lib/strava-api.ts` (en de bijbehorende test) aan, deploy, synchroniseer handmatig en open een run waarvan de details nog niet geladen zijn. Inloggen en tokens (`https://www.strava.com/oauth/*`) veranderen niet, tenzij Strava dat meldt.

**Aandachtspunten uit Strava's API Policy** (geldig vanaf 1 juni 2026):

- een standaard-app vereist een actief Strava-abonnement;
- sectie 6.2 staat maximaal 7 dagen cache toe en noemt geen uitzondering voor eigen gegevens, terwijl Pulse de hele geschiedenis bewaart;
- Strava-gegevens gebruiken in AI-toepassingen is niet toegestaan.

Mislukte synchronisaties staan in de Vercel-logs met alleen de HTTP-status, zonder gegevens. Maak regelmatig een back-up (zie hieronder).

## Apple Health: wat wordt geïmporteerd

Apple Opdrachten stuurt dagelijks een POST-verzoek naar `/api/health/ingest`. De import accepteert ook nog bestaande Health Auto Export-verzoeken en deze metriek-namen:

| API-naam | Opslag/gebruik | Aggregatie per dag |
|---|---|---|
| `heart_rate_variability` | HRV in ms, herstel t.o.v. eigen basislijn | Gemiddelde |
| `resting_heart_rate` | Rusthartslag, herstel t.o.v. eigen basislijn | Gemiddelde |
| `cardio_recovery` / `heart_rate_recovery_one_minute` | Hartslagherstel één minuut na inspanning | Gemiddelde |
| `walking_heart_rate_average` | Gemiddelde wandelhartslag | Gemiddelde |
| `vo2_max` | VO2max-trend | Laatste meting |
| `step_count` | Dagelijkse activiteit en datadekking | Som |
| `active_energy` | Actieve energie in kcal | Som |
| `weight_&_body_mass` / `weight_body_mass` | Gewicht in kg en gewichtstrend | Laatste meting |
| `sleep_hours` / `asleep_minutes` | Werkelijk geslapen uren; vergelijking met eigen slaapbasis en context voor het volgende loopadvies | Laatste dagtotaal |
| `oxygen_saturation` / `respiratory_rate` | Persoonlijke ademhalings- en zuurstoftrend | Gemiddelde |
| `exercise_minutes` / `daylight_minutes` | Dagelijkse beweeg- en herstelcontext | Som |
| `walking_speed` / `walking_steadiness` | Functionele mobiliteit | Gemiddelde |
| `six_minute_walk_distance` | Zesminutenwandeltest | Laatste meting |
| `running_power` | Loopvermogen | Gemiddelde |
| `running_stride_length` | Paslengte | Gemiddelde |
| `running_vertical_oscillation` | Verticale beweging tijdens lopen | Gemiddelde |
| `running_ground_contact_time` | Grondcontacttijd tijdens lopen | Gemiddelde |

Eenheden worden waar nodig genormaliseerd: kJ naar kcal en lb/lbs naar kg. Het endpoint retourneert alleen de namen van ontvangen, geïmporteerde en genegeerde metrics; er worden geen gezondheidswaarden gelogd.

### Bewust niet geïmporteerd

De app gebruikt alleen daadwerkelijk geslapen tijd (`asleep_minutes` of `sleep_hours`). `In bed`-registraties worden niet als slaap geïmporteerd. `sleep_score` blijft ongebruikt; er wordt geen kunstmatige score berekend. Bloeddruk wordt niet automatisch geïnterpreteerd omdat de historie daarvoor te schaars is.

### Volledige Apple Health-export terugvullen

Een handmatige Apple Health-export kan rechtstreeks worden teruggevuld zonder een betaalde tussenapp:

```bash
node --env-file=.env.local scripts/import-apple-health-export.mjs /pad/naar/export.zip
```

Het script leest alle 19 gekoppelde metingen (kernmetingen en uitgebreide signalen), maakt dagsamenvattingen en vult **alleen lege velden** aan: een bestaande waarde wordt nooit overschreven (`COALESCE`). Waarden gaan door dezelfde plausibiliteitscontrole en eenheidsomrekening als de ingest-route. Stappen en actieve energie nemen per dag de bron met het hoogste totaal, zodat iPhone en Apple Watch niet dubbel tellen. Met `--dry-run` zie je eerst hoeveel velden gevuld zouden worden, zonder iets te schrijven. Het script print alleen aantallen, geen waarden. Verwijder de export daarna: hij bevat al je Health-data.

### Aanbevolen Apple Health-selectie

Selecteer bij voorkeur:

1. Heart Rate Variability
2. Resting Heart Rate
3. Cardio Recovery
4. Walking Heart Rate Average
5. VO2 Max
6. Step Count
7. Active Energy
8. Weight & Body Mass
9. Slaapduur (werkelijk geslapen tijd)

Ontbrekende metrics blokkeren de import niet. De app toont de werkelijke dekking en maakt alleen een conclusie wanneer voldoende metingen beschikbaar zijn.

## Back-up van appgegevens

Open na het inloggen **Back-up** in de bovenbalk. Met je app-wachtwoord en een **aparte wachtzin van minimaal 16 tekens** download je een versleuteld `.pulsebackup`-bestand. Het bevat alle lokaal opgeslagen runs met details en handmatige classificaties, Health-dagen met correcties en het wedstrijddoel. Strava-tokens, app-/databasewachtwoorden en tijdelijke inlogtellers zitten er niet in. Bewaar bestand en wachtzin apart op een tweede veilige plek; de app bewaart de download niet en maakt deze kopie niet automatisch.

Op dezelfde pagina kun je een bestand eerst laten **controleren**. De app toont daarna de datum en aantallen, laat eerst een nieuwe versleutelde veiligheidkopie van de huidige stand downloaden en vraagt een afzonderlijke bevestiging. Het herstel vervangt de drie genoemde gegevenstabellen in één database-transactie; bij een databasefout wordt de wijziging teruggedraaid. Een bestaande Strava-koppeling op dezelfde database blijft staan. Op een nieuwe database moet je Strava opnieuw verbinden. Test een herstel bij voorkeur eerst op een geïsoleerde database.

Deze handmatige, draagbare kopie staat los van Neons eigen herstelgeschiedenis of snapshots. Controleer in het Neon-project de ingestelde **History window** en een eventueel snapshot-schema; beide zijn vanuit de app niet te zien. Het bestandsformaat heeft een versie en een groottebegrenzing, zodat een later gewijzigd datamodel expliciete migratie van oude kopieën kan vereisen.

## Techniek

| Onderdeel | Keuze |
|---|---|
| Framework | Next.js 16.4.6, App Router, React 19.2, TypeScript, Tailwind CSS v4 |
| Hosting | Vercel, automatisch vanaf GitHub |
| Database | Neon serverless Postgres |
| ORM | Drizzle ORM met Neon HTTP-driver |
| Grafieken | Recharts |
| Databronnen | Strava API en Apple Opdrachten (Health Auto Export blijft compatibel) |
| Sessies | `jose` (ondertekende HttpOnly-cookie, 7 dagen) |
| CI | GitHub Actions (Node 24): audit, lint, typecheck, tests en productiebuild |

```text
Strava ──OAuth/REST──► Next.js API ──► Neon Postgres
                           ▲                 │
Apple Opdrachten ──POST──┘                  ▼
                                      Pulse-dashboard
```

## Projectstructuur in het kort

| Pad | Inhoud |
|---|---|
| `src/app/page.tsx` | Advies voor vandaag, lichaamssignalen, doel, laatste run met lichaamscontext |
| `src/app/vorm/`, `src/app/lichaam/` | Koppeling training × Apple Health en de Health-trends met datakwaliteit |
| `src/app/runs/` | Trainingsdagboek, post-run coachanalyse en handmatige sync-actie |
| `src/app/stats/`, `src/app/goal/`, `src/app/backup/` | Cijfers, wedstrijdkalender en back-up |
| `src/app/api/` | Strava OAuth/sync/activity-detail, Health-ingest en beveiligde back-upacties |
| `src/lib/` | Pure logica: coach, runanalyse, training-health (belasting, fitness, herstelprofiel, verbanden), import, herstel, halve-marathonplan, sessies en security |
| `src/components/` | UI-componenten; `src/app/pulse.css` is het ontwerpsysteem (p-* klassen) |
| `scripts/` | Eenmalige backfill uit een Apple Health-export |
| `tests/` | `node --test`-regressietests op `src/lib` |

De volledige, actuele bestandslijst met verantwoordelijkheden staat in [CLAUDE.md](CLAUDE.md).

## Setup

### 1. Omgevingsvariabelen

Maak `.env.local` op basis van `.env.local.example`:

| Variabele | Doel |
|---|---|
| `DATABASE_URL` | Neon Postgres-verbinding |
| `STRAVA_CLIENT_ID` | Strava OAuth-client |
| `STRAVA_CLIENT_SECRET` | Strava OAuth-secret |
| `CRON_SECRET` | Beveiliging van `/api/strava/sync` |
| `HEALTH_INGEST_SECRET` | Beveiliging van `/api/health/ingest` |
| `APP_PASSWORD` | Uniek app-wachtwoord van minimaal 16 tekens |
| `SESSION_SECRET` | Sessiesigning, minimaal 32 tekens |

Sterke waarden genereren:

```bash
openssl rand -base64 24 # APP_PASSWORD
openssl rand -base64 32 # SESSION_SECRET
```

### 2. Installeren en lokaal draaien

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 3. Database koppelen

Koppel het project aan Vercel en haal de ontwikkelvariabelen op:

```bash
npx vercel link
npx vercel env pull .env.local
npm run db:push
```

Schemawijzigingen worden momenteel rechtstreeks met `db:push` uitgevoerd; beoordeel vooraf altijd of een wijziging bestaande productiegegevens kan verwijderen of herinterpreteren.

### 4. Strava configureren

1. Registreer een app via [Strava API Settings](https://www.strava.com/settings/api).
2. Zet het callback-domein op het gebruikte Vercel-domein.
3. Configureer `STRAVA_CLIENT_ID` en `STRAVA_CLIENT_SECRET` lokaal en in Vercel.
4. Log in op Pulse en open `/api/strava/auth` om de koppeling te voltooien. Laat op het Strava-scherm de toegang tot al je activiteiten aangevinkt; zonder `activity:read_all` wordt de koppeling geweigerd.
5. De cronjob synchroniseert dagelijks om 05:00 UTC; handmatig kan ook via de beveiligde sync-route.

### 5. Apple Opdrachten configureren

Maak een dagelijkse Apple-opdracht die een eenvoudige JSON-body verstuurt naar:

```text
POST https://health-tracker-mu-six.vercel.app/api/health/ingest
x-ingest-secret: <HEALTH_INGEST_SECRET>
```

De volledige Nederlandstalige configuratie staat in [docs/apple-shortcuts.md](docs/apple-shortcuts.md). Een `GET` op hetzelfde endpoint geeft de actuele veldnamen, verwachte eenheden en ondersteunde formaten terug, zonder privédata te tonen.

## Scripts

```bash
npm run dev          # ontwikkelserver
npm run build        # productiebuild
npm run start        # gebouwde app starten
npm run lint         # ESLint
npm run typecheck    # Next.js route-types + TypeScript
npm test             # regressietests
npm run icons:generate # app-iconen opnieuw tekenen
npm run theme:generate # donkere stijl afleiden
npm run db:push      # schema rechtstreeks naar Neon pushen
npm run db:generate  # SQL-migratiebestanden genereren
npm run db:studio    # Drizzle Studio
```

## Publicatie en definitie van klaar

Voor dit project betekent een implementatie-opdracht standaard: bouwen, lokaal controleren, via een feature branch en pull request publiceren, CI groen krijgen, naar `main` mergen en de productie-URL daadwerkelijk controleren. Alleen wanneer de gebruiker expliciet om een lokaal concept of analyse zonder publicatie vraagt, stopt het werk vóór productie.

Minimale controles:

```bash
npm audit --omit=dev --audit-level=high
npm run lint
npm run typecheck
npm test
npm run build
```

Controleer daarna GitHub Actions, de Vercel-deployment, de publieke URL, de `main`-alias en alle gewijzigde live routes/assets. Een groene lokale build alleen is niet voldoende.

## Bekende beperkingen en vervolgwerk

- De persoonlijke Apple-automatisering moet dagelijks blijven draaien; de opdracht stuurt telkens de afgelopen 7 dagen mee, het dashboard verwacht iedere ochtend gegevens van gisteren en toont anders een knop om de synchronisatie opnieuw te starten.
- De Health-import heeft synthetische regressietests voor zowel Apple Opdrachten als het compatibele Health Auto Export-formaat; echte gezondheidswaarden worden niet als fixtures bewaard.
- Databasewijzigingen gebruiken nog directe `db:push`; versieerbare migraties en een geteste provider-herstelprocedure ontbreken. De handmatige versleutelde export en het herstel zijn getest met een geïsoleerde PostgreSQL-database; een automatisch extern back-upschema is er niet.
- Cardio Recovery en Walking Heart Rate Average leveren pas conclusies nadat voldoende nieuwe metingen zijn verzameld.
- De aanbevelingen zijn regelgebaseerd en herberekenen bij nieuwe Strava- en Health-data. Er is geen LLM-gegenereerde coachinglaag.
- De elf uitgebreide Health-metrics blijven opgeslagen; de coach gebruikt voor herstel alleen signalen waarvoor voldoende betrouwbare dagmetingen bestaan.

## Versiegeschiedenis (samengevat)

| Huidige versie | Vijf tabbladen (Vandaag, Lichaam, Runs, Kalender, Cijfers) plus Back-up; Vorm is een verdieping achter Lichaam |

| PR | Wijziging |
|---|---|
| #69 | Bevestigde wedstrijden in groen, rustige runs in blauw |
| #68 | Halve-marathonschatting pas vanaf 18 km, echte tijd in goud |
| #67 | Halve-marathontijd ook voor nieuwe runs; runanalyse met gekleurde kop, kilometerstaven, hartslagzones en badges |
| #61 | Eenvoudiger dashboard, advies over herstel, gewicht en runs, maandkalender, wedstrijdnamen en nieuw icoon |
| #60 | Intervaltrainingen herkend uit Watch-rondes en per herhaling beoordeeld |
| #58–59 | Persoonlijke records per afstand met grafiek op Cijfers |
| #57 | Wedstrijdagenda en aftelling |
| #56 | Versleutelde back-up en herstel |
| #19 | Dashboard teruggebracht tot persoonlijke data; algemene uitlegsecties verwijderd, grotere tekst voor iPad |
| #18 | Persoonlijk coachdashboard, halve-marathonpad, trainingsanalyse (`/runs`) en kilometersplits |
| #17 | Mini-trends op het dashboard tonen alleen recente, betekenisvolle data |
| #16 | Trendgrafieken schalen mee met het gekozen bereik |
| #15 | Lange Apple Health-historie importeren en analyseren (uitgebreide metrics + backfill-script) |
| #14 | Grafieken kunnen de volledige historie tonen |

Oudere wijzigingen: zie `git log` en de gesloten pull requests op GitHub.

## Privacy en beveiliging

De volledige controle van 18 november 2026 staat in [docs/audit-2026-11-18.md](docs/audit-2026-11-18.md).

- Gezondheidswaarden, Strava-tokens en ruwe payloads mogen nooit in logs, issues, commits, CI-output of documentatie verschijnen.
- Dashboardroutes en handmatige acties vereisen een geldige sessie.
- Inloggen is begrensd op tien pogingen per bron per vijftien minuten. De database bewaart alleen een HMAC van het clientadres; ruwe IP-adressen en ingevoerde wachtwoorden worden niet opgeslagen.
- De Health-ingest accepteert maximaal 4 MiB JSON per verzoek (onder de 4,5 MB Function-limiet van Vercel). Grote historische exports lopen via het lokale backfill-script.
- Pagina's gebruiken een Content Security Policy met een verse scriptnonce per verzoek; privéreacties krijgen `Cache-Control: private, no-store`.
- Cron- en ingest-routes hebben afzonderlijke secrets en weigeren toegang wanneer configuratie ontbreekt.
- OAuth-callbacks vereisen een passende, kortlevende `state`-cookie.
- De app is ingesteld op `noindex, nofollow`.

Voor de operationele afspraken voor coding agents: zie [CLAUDE.md](CLAUDE.md).

## Werkafspraak met de coderende agent

De eigenaar heeft vastgelegd dat de agent alles in de hele stack zelf aanpast en elke opdracht altijd tot het einde uitvoert met alle wijzigingen: code, tests, documentatie, gegenereerde bestanden (iconen, opstartschermen, `dark.css`), het live Neon-schema (additieve wijzigingen past de agent zelf toe), pull request, merge naar `main`, Vercel-deploy, controle van beide aliassen en een live rooktest. De agent geeft geen stappen terug aan de eigenaar en stopt niet bij een gepushte branch. Vernietigende schemawijzigingen (verwijderen, hernoemen, van type veranderen) vragen eerst om expliciete toestemming. Zie `CLAUDE.md` voor de details.
