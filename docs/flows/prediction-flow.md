# Feature A Flow: Voorspelling

## Doel
Geverifieerde deelnemer vult veilige babyvoorspelling in. Onbeperkt wijzigen mogelijk tot de deadline of bevestiging van de geboortegegevens.

## Stappen

1. **Landing** (`/`): toegangscode + naam + e-mail invoeren
2. **Magic link aanvragen** (POST `/api/auth/request-link`):
   - CSRF check (middleware cookie + form token)
   - Rate limit: `code:{ip}` (15/10min), `mail:{ip}` (10/10min)
   - Access code hash vergelijking
   - Participant upsert (email unique, name update)
   - Magic link token genereren (32 bytes random) → SHA-256 hash opslaan
   - E-mail versturen via Resend/console met verify URL
3. **Verificatie** (GET `/api/auth/verify?token=...&email=...&scope=guest`):
   - Token hash lookup + expiry check + `usedAt` null check
   - Atomische `usedAt` update (single-use)
   - Participant `emailVerifiedAt` zetten
   - Signed `baby_session` cookie (scope=guest, 24h)
   - Redirect naar `/` (nu met sessie)
4. **Keuzepagina** (`/` met sessie): toont "Mijn voorspelling invullen" + "Mijn adres achterhalen"
5. **Voorspelformulier** (`/deelnemen/voorspelling/formulier`):
   - Server Component: laadt bestaande prediction (indien) voor defaults
   - CSRF token in hidden input
   - Velden: gegokte naam, geslacht, gewicht (kg), lengte (cm), geboortedatum, tijdstip
6. **Submit** (Server Action `submitPredictionAction`):
   - Sessie check (`readGuestSession`)
   - CSRF validatie
   - Zod validatie (`predictionInputSchema`)
   - Transactie:
     - Neem dezelfde PostgreSQL advisory lock als bij bevestiging van de geboorte en wijzigen van de optionele sluitingsdatum; controleer de actuele deadline en of geboortegegevens bestaan.
     - Zijn de geboortegegevens bevestigd? → inzending en wijziging blokkeren.
     - Geen prediction? → `create`
     - Bestaat? → `update`
   - `markCrossPromptSeen("predictionToAddress")` in sessie
   - Redirect `/deelnemen/voorspelling/bedankt`
7. **Bedankpagina** (`/deelnemen/voorspelling/bedankt`):
   - Toont bevestiging + eventuele deadline
   - Knop "Voorspelling wijzigen" (zolang voorspellingen open zijn)
   - Knop "Mijn adres toevoegen" → cross-prompt naar Feature B

## Server-side Regels
1. Max 1 prediction per participant (unique FK constraint)
2. Onbeperkt wijzigen mogelijk tot deadline of bevestiging van geboortegegevens
3. Alle checks transactioneel (Prisma `$transaction`)
4. Optionele deadline server-side afgedwongen, tot en met de ingestelde kalenderdag in de tijdzone van de server
5. Na handmatige publicatie zijn namen en scores van de top 3 openbaar; plaats en score zijn ook opzoekbaar met een e-mailadres zonder verificatie. Babygegevens en puntenuitleg zijn alleen zichtbaar na opt-in door de admin.

### Uitslag
- Punten: juiste voornaam 100, juist geslacht 50, gewicht/lengte/geboortemoment elk maximaal 50. Per volledige 100 gram, 1 cm of uur verschil gaat er één punt af, met een minimum van nul per categorie.
- Alle opgeslagen voorspellingen tellen mee. Bij gelijke punten wint de voorspelling met de vroegste laatste wijziging; bij dezelfde tijd wordt de voorspelling-ID gebruikt voor een vaste volgorde.
- Na publicatie toont `/winnaars` de top 3 en de eigen plaats voor ingelogde deelnemers, met alleen na opt-in per categorie de daadwerkelijke en voorspelde waarden en de berekening, en alleen na opt-in de babygegevens. Geboortemomenten worden in de tijdzone van de server met UTC-offset weergegeven. Een e-mailadres kan zonder verificatie worden opgezocht; iedereen die het adres kent kan de bijbehorende plaats en punten zien (en de voorspelde waarden alleen na opt-in).

## Foutgevallen
| Fout | Response |
|------|----------|
| Ongeldige toegangscode | Generieke redirect `/?mail=1` (geen detail) |
| Rate limit | Generieke redirect `/?mail=1` |
| Verlopen/gebruikte magic link | `/?auth=failed` |
| Ongeldige CSRF | Redirect formulier `?error=ongeldig` |
| Validatiefout | Redirect formulier `?error=validatie` |
| Ongeldige datum/tijd | Redirect formulier `?error=datumtijd` |
| Deadline passed | Formulier getoond met waarschuwing, submit geblokkeerd |
| Geboortegegevens bevestigd | Formulier vervangen door melding; nieuwe en bestaande voorspellingen kunnen niet worden opgeslagen |

## Implementatiedetails
- Formulier: Server Component met `defaultValue` uit bestaande prediction
- CSRF: `getCsrfToken()` via middleware header/cookie
- Validatie: `predictionInputSchema` (Zod) + `toPredictedBirthAt` helper
- Cross-prompt: `markCrossPromptSeen` zet flag in sessie cookie
- Bedankpagina: verbergt de wijzig-knop na de deadline of bevestiging van de geboorte