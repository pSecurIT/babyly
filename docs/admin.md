# Admin

## Authenticatie
1. **Magic link apart van gasten**: `scope=admin`, eigen token tabel (`purpose=admin_login`)
2. **Allowlist**: exact 2 e-mailadressen in `ADMIN_EMAILS` env var + `AdminAllowlist` tabel
3. **Aparte sessie**: `scope=admin` cookie, 24h TTL, SameSite=lax
4. **Strengere rate limiting**: op admin auth endpoints (niet geïmplementeerd als apart limit — TODO)
5. **Geen client claims**: `isAdmin` o.i.d. nooit gebruikt; check altijd server-side via allowlist

## Dashboard (`/admin`, `src/app/admin/page.tsx`)
Overzichtspagina met statistieken (geen ruwe tabellen meer); ruwe data staat in de tabbladen `/admin/voorspellingen` en `/admin/adressen`.

### Metrics & visualisaties
- Aantal deelnemers, voorspellingen en adressen (tegels)
- Geslachtsverdeling (donut, `computeGenderSplit`)
- Voorspelde geboortedata per dag (bar chart, `computeDateBuckets`)
- Gewicht/lengte gemiddelde + min/max (`computeRangeStats`)
- Populairste voorspelde namen (tag cloud, `computeNameFrequency`)
- Aanmeldingen per dag, laatste 14 dagen (bar chart, `computeLastNDayBuckets`)
- Adressen-invulgraad (progress bar, `computeFillRate`)

Stat-berekeningen zijn pure functies in `src/lib/admin-stats.ts` (los van Prisma, eenvoudig te testen).

## Tabblad Instellingen (`/admin/instellingen`, `src/app/admin/instellingen/page.tsx`)

### Geboortegegevens
- Bevestig voornaam, achternaam, geslacht, gewicht, lengte, geboortedatum en tijd bij Instellingen. Alle velden zijn verplicht; voornaam en achternaam worden apart opgeslagen en gebruiken dezelfde tekstvalidatie als de voorspelde naam.
- Opslaan sluit voorspellingen direct voor nieuwe inzendingen en wijzigingen, ook als het formulier al openstond. Een admin kan de gegevens corrigeren zonder te heropenen.
- Bij een onterechte bevestiging kan een admin alle geboortegegevens verwijderen met de bevestigingszin `VERWIJDER GEBOORTEGEGEVENS`. Bestaande voorspellingen blijven bewaard en gasten kunnen weer voorspellingen invullen of aanpassen, tenzij de sluitingsdatum is verstreken. De gegevens kunnen later opnieuw worden bevestigd.
- De geboortegegevens blijven bewaard bij een purge van deelnemergegevens. Alleen na opt-in zijn ze (inclusief achternaam) zichtbaar in de uitslag; de adresflow blijft beschikbaar.
- Het voorspellingenoverzicht markeert inzendingen die op of na de geboortedatum zijn aangemaakt of voor het laatst gewijzigd, ook als dat vóór het geboortetijdstip op die dag gebeurde. De vergelijking gebruikt de lokale tijdzone van de server; correcties van de geboortedatum werken de markering automatisch bij.

### Uitslag publiceren
- Publiceer of verberg de uitslag handmatig bij Instellingen. Publiceren kan alleen met bevestigde geboortegegevens; de namen, plaatsen en punten van de top 3 worden dan openbaar. Babygegevens (volledige naam, geslacht, gewicht, lengte, geboortemoment) en de uitleg van de punten (echte en gegokte waarden) zijn standaard verborgen en kunnen apart worden aangevinkt bij "Extra gegevens op de uitslagpagina" (`winnersShowBirthDetails`, `winnersShowScoreDetails`). Zonder opt-in worden ze server-side niet meegestuurd, ook niet bij het opzoeken via e-mailadres.
- Correcties van de geboortegegevens werken direct door in de gepubliceerde uitslag. Verwijderen van de geboortegegevens verbergt de uitslag; na opnieuw bevestigen moet een admin opnieuw publiceren.
- Iedereen kan met een e-mailadres zonder verificatie de plaats en punten van die deelnemer opzoeken (met de voorspelling alleen na opt-in voor de puntenuitleg). De rate limiter is in-memory en werkt per proces; hij voorkomt geen verspreide of vervalste aanvragen.

### Sluitingsdatum voorspellingen
- Bij Instellingen kan een admin optioneel een datum instellen of wissen. Inzenden en wijzigen kan tot en met die dag in de lokale tijdzone van de server, tenzij de geboorte eerder is bevestigd.
- Tot een admin deze instelling opslaat, blijft een expliciet ingestelde `PREDICTION_DEADLINE_DATE` geldig. Zonder omgevingswaarde en zonder admininstelling is er geen deadline. De instelling blijft bewaard bij een purge.
- De deadline wijzigen en voorspellingen opslaan gebruiken dezelfde transactionele lock, zodat een open formulier geen verouderde sluitingsdatum kan omzeilen.

### Geboortelijst
- Beheer de link bij Instellingen. Een lege link verbergt de knop en de uitnodigingen voor gasten.
- Alleen absolute HTTP(S)-links zijn toegestaan; wijzigingen vereisen een adminsessie en een geldig CSRF-token.
- De link staat op de ingelogde homepage en op beide bedankpagina's en opent in een nieuw tabblad. Een purge van deelnemergegevens verwijdert deze instelling niet.
- De migratie initialiseert de link met de opgegeven geboortelijst. Bij een lokale database die alleen met `prisma db push` is gemaakt, vult een admin de link zelf in.

### Geldcadeau
- Beheer het rekeningnummer en de begeleidende tekst bij Instellingen. Laat het rekeningnummer leeg om de optie te verbergen; de tekst blijft bewaard.
- Een ingevuld rekeningnummer vereist een begeleidende tekst. De gegevens verschijnen alleen voor ingelogde gasten op de homepage, onder de geboortelijstknop, en blijven beschikbaar als de geboortelijstlink leeg is.
- Deze instelling is onafhankelijk van de geboortelijst en wordt niet verwijderd bij een purge van deelnemergegevens.

### Gevarenzone
- **Alles Purgen**: `purgeAllAction` → transaction: `magicLinkToken.deleteMany()` + `participant.deleteMany()` (cascade); vereist getypte bevestigingszin `VERWIJDER ALLES` (client én server gevalideerd)

## Tabblad Voorspellingen (`/admin/voorspellingen`, `src/app/admin/voorspellingen/page.tsx`)
### Tabel: Voorspellingen Overzicht
Kolommen: Deelnemer naam, E-mail, Gegokte naam, Geslacht, Gewicht (kg), Lengte (cm), Geboortemoment, Acties

### Acties per rij
- **Reset**: `resetPredictionAction` → verwijdert prediction; opnieuw invullen kan alleen zolang voorspellingen open zijn
- **Verwijder**: `deleteParticipantAction` → cascade delete participant + prediction + address + tokens

### Bulk acties
- **CSV Export**: `GET /api/admin/export/predictions` → `text/csv`, `no-store`, `no-referrer`, `nosniff`, formule-neutralisatie
- **Mail CSV naar admins**: `mailPredictionsCsvAction` → verstuurt CSV als bijlage naar alle adressen in `ADMIN_EMAILS` via Resend
- **Voorspellingen wissen**: `clearPredictionsAction` → `prisma.prediction.deleteMany({})`; vereist getypte bevestigingszin `VERWIJDER VOORSPELLINGEN` (client én server gevalideerd). Deelnemers en adressen blijven bestaan.

## Tabblad Adressen (`/admin/adressen`, `src/app/admin/adressen/page.tsx`)
### Tabel: Adressen Overzicht
Kolommen: Naam ontvanger, Adres, Postcode, Woonplaats, Land, Deelnemer, Ingevuld op, Acties

### Acties per rij
- **Reset**: `resetAddressAction` → verwijdert alleen het adres → deelnemer kan opnieuw invullen
- **Verwijder**: `deleteAddressParticipantAction` → cascade delete participant + prediction + address + tokens

### Bulk acties
- **CSV Export**: `GET /api/admin/export/addresses` → zelfde beveiligingsheaders als hierboven
- **Mail CSV naar admins**: `mailAddressesCsvAction` → verstuurt CSV als bijlage naar alle adressen in `ADMIN_EMAILS`
- **Adressen wissen**: `clearAddressesAction` → `prisma.addressCard.deleteMany({})`; vereist getypte bevestigingszin `VERWIJDER ADRESSEN`. Deelnemers en voorspellingen blijven bestaan.

## Tabblad E-mail (`/admin/email`)
Twee subtabs: **Versturen** (`/admin/email`) en **Sjablonen** (`/admin/email/sjablonen`, `nieuw`, `bericht/[id]`, `sjablonen/[key]`).

### Versturen (`src/app/admin/email/page.tsx`, `SendEmailForm`)
- Dropdown met eigen sjablonen en de verstuurbare systeemmails (adres-herinnering, inloglink deelnemer); de keuze staat in `?sjabloon=`.
- Daaronder: voorbeeld, deelnemerslijst met filters/zoeken/selecteer alles, bevestigingsvakje en Versturen (`sendEmailAction`).
- Eigen sjablonen: ook extra e-mailadressen mogelijk; elke verzending wordt gelogd in `CustomEmailSend` + `CustomEmailRecipient`. Max. 200 ontvangers.
- **Adres-herinnering**: per ontvanger `sendReminderTo` (persoonlijke link, 7 dagen geldig, eenmalig, naar `/deelnemen/adres/formulier`). Alleen deelnemers met voorspelling en zonder adres, met max. 1 herinnering per 7 dagen (`Participant.reminderSentAt`), worden aangeschreven; anderen worden overgeslagen (cooldown en adres worden vlak voor verzending opnieuw gecontroleerd). De lijst start gefilterd op "voorspelling, zonder adres".
- **Inloglink deelnemer**: per ontvanger een nieuwe inloglink (`sendGuestLinkTo`).
- Andere systeemmails (adminlink, CSV-exports, testmail) kunnen niet naar deelnemers worden verstuurd.
- Rate limiting per admin; auditlog zonder PII.

### Sjablonen en eigen e-mails (`src/app/admin/email/`)
- `/admin/email/sjablonen`: dropdown om een nieuw sjabloon te maken (leeg of als kopie van een eigen sjabloon of systeemmail) en lijsten met eigen sjablonen en systeemmails.
- Systeemmails (`/admin/email/sjablonen/[key]`): alle 6 verstuurde mails (gast-/adminlink, adres-herinnering, 2 CSV-exports, testmail) zijn als HTML te bewerken met live voorbeeld (sandboxed iframe), testmail naar jezelf en "standaardtekst herstellen" (met bevestiging).
- Opslag in `EmailTemplate`; standaardteksten staan in `src/lib/email-template-defs.ts`. Een ontbrekende of ongeldige override valt terug op de standaardtekst (admin-inloglink kan dus niet breken).
- Plaatsaanduidingen: `{{link}}`, `{{name}}`, `{{email}}`, `{{greeting}}` (waarden worden HTML-geëscapet); `{{link}}` is verplicht bij link-mails en niet beschikbaar in eigen sjablonen.
- HTML wordt gesaneerd (`sanitize-html`); de tekstversie wordt automatisch uit de HTML gegenereerd (`html-to-text`).
- Eigen sjablonen (`CustomEmail`, `/admin/email/nieuw?van=...` en `/admin/email/bericht/[id]`) zijn herbruikbaar: opslaan, "opslaan als nieuw sjabloon" en testmail; versturen gaat via de subtab Versturen.
- Verwijderen van een eigen sjabloon vraagt om bevestiging en verwijdert ook de verzendgeschiedenis.

## Beheeracties (Server Actions, `src/app/admin/actions.ts`)

| Actie | Functie | Validatie |
|-------|---------|-----------|
| `deleteParticipantAction` | `prisma.participant.delete({ where: { id } })` | Admin sessie + CSRF + participantId |
| `resetPredictionAction` | `prisma.prediction.deleteMany({ where: { participantId } })` | Admin sessie + CSRF + participantId |
| `resetAddressAction` | `prisma.addressCard.deleteMany({ where: { participantId } })` | Admin sessie + CSRF + participantId |
| `deleteAddressParticipantAction` | `prisma.participant.delete({ where: { id } })`, redirect naar `/admin/adressen` | Admin sessie + CSRF + participantId |
| `purgeAllAction` | Transaction: delete all magicLinkTokens + participants | Admin sessie + CSRF + bevestigingszin |
| `clearPredictionsAction` | `prisma.prediction.deleteMany({})` | Admin sessie + CSRF + bevestigingszin |
| `clearAddressesAction` | `prisma.addressCard.deleteMany({})` | Admin sessie + CSRF + bevestigingszin |
| `mailPredictionsCsvAction` | Bouwt CSV + `sendCsvEmail` naar `adminEmailSet()` | Admin sessie + CSRF |
| `mailAddressesCsvAction` | Bouwt CSV + `sendCsvEmail` naar `adminEmailSet()` | Admin sessie + CSRF |

## Veiligheidsregels
1. **Alle admin routes**: `readAdminSession()` check vóór elke actie
2. **CSRF**: elke mutatie valideert `validateCsrfToken(csrfTokenFromForm(formData))`
3. **Audit logging**: `console.info("[admin-audit] <event>")` — geen PII
4. **Export beveiliging**:
   - Alleen admin sessie
   - `Cache-Control: no-store, max-age=0`
   - `Pragma: no-cache`
   - `Referrer-Policy: no-referrer`
   - `X-Content-Type-Options: nosniff`
   - Formule neutralisatie: waarden beginnend met `=`, `+`, `-`, `@` → prefix `'`
   - Alleen noodzakelijke velden (geen interne IDs, timestamps, tokens)
5. **Destructieve bulk-acties**: vereisen een getypte bevestigingszin (client- én server-side gevalideerd) om accidentele dataverwijdering te voorkomen

## Implementatie Bestanden
| Bestand | Doel |
|---------|------|
| `src/app/admin/page.tsx` | Statistieken-dashboard (Server Component) |
| `src/app/admin/instellingen/page.tsx` | Instellingen en gevarenzone |
| `src/app/admin/voorspellingen/page.tsx` | Tabblad met ruwe voorspellingendata |
| `src/app/admin/adressen/page.tsx` | Tabblad met ruwe adresdata |
| `src/app/admin/actions.ts` | Server Actions (delete, reset, purge, clear, mail-csv) |
| `src/lib/admin-stats.ts` | Pure statistiekberekeningen voor het dashboard |
| `src/lib/csv.ts` | Gedeelde CSV-bouwfuncties (predictions/addresses) |
| `src/components/admin/charts.tsx` | Donut/bar chart/tag cloud/progress bar componenten |
| `src/components/admin/AdminTabs.tsx` | Tabnavigatie tussen adminpagina's |
| `src/components/admin/ConfirmClearForm.tsx` | Client component voor getypte bevestiging bij wissen |
| `src/app/api/admin/export/predictions/route.ts` | CSV export endpoint (voorspellingen) |
| `src/app/api/admin/export/addresses/route.ts` | CSV export endpoint (adressen) |
| `src/app/api/admin/export/route.ts` | Legacy gecombineerde CSV export endpoint |
| `src/lib/session.ts` | `readAdminSession`, `createSessionValue` |
| `src/lib/csrf.ts` | CSRF validatie |
| `prisma/schema.prisma` | `AdminAllowlist` model |