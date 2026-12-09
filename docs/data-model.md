# Data Model

## Overzicht
Minimaal relationeel model met harde server-side constraints. Beheerd via Prisma (`prisma/schema.prisma`).

## Tabellen

### site_settings
De singletonrij (`id = "singleton"`) bevat `giftListUrl`, een nullable URL naar de geboortelijst. Een lege instelling verbergt de link. De migratie initialiseert de rij; `prisma db push` voert deze migratiedata niet uit.
De velden `bankAccount` en `bankMessage` bevatten optioneel het rekeningnummer en de begeleidende tekst voor een geldcadeau. Zonder rekeningnummer wordt deze optie niet getoond.
`predictionDeadline` is een optioneel sluitingstijdstip. `predictionDeadlineConfigured` onderscheidt een bewust uitgeschakelde deadline van een nog niet ingestelde deadline, waarvoor de eventuele bestaande omgevingswaarde geldt.
`winnersShowBirthDetails` en `winnersShowScoreDetails` zijn standaard `false` (opt-in voor babygegevens en puntenuitleg op de uitslagpagina). `winnersPublished` is standaard `false` en bepaalt of de uitslag openbaar is; het verwijderen van geboortegegevens zet dit terug naar `false`.

### birth_details
Een optionele singletonrij (`id = "singleton"`) bevat de bevestigde voornaam (`name`), achternaam (`lastName`), `gender`, `weightGrams`, `heightCm`, `birthAt` en `updatedAt`. `lastName` is nullable voor bestaande rijen van vóór de migratie, maar verplicht bij het opslaan van geboortegegevens. De aanwezigheid van deze rij sluit het invullen en wijzigen van voorspellingen. Alleen als de admin "Babygegevens tonen" aanvinkt, zijn alle gegevens, inclusief de achternaam, zichtbaar bij de uitslag. Een purge van deelnemers verwijdert ze niet.

### participants
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| name | String? | Optioneel |
| email | String | `@unique`, genormaliseerd (lowercase, trim) |
| emailVerifiedAt | DateTime? | Tijdstip verificatie |
| reminderSentAt | DateTime? | Laatste adres-herinnering (cooldown 7 dagen) |
| createdAt | DateTime | `@default(now())` |
| updatedAt | DateTime | `@updatedAt` |

**Relaties**: `prediction?`, `addressCard?`, `magicTokens[]`

### predictions
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| participantId | String | `@unique`, FK → participants.id (Cascade delete) |
| predictedName | String | `@default("")` (gegokte babynaam) |
| gender | Gender | Enum: `boy` \| `girl` |
| weightGrams | Int | Gewicht in gram (opslag), 500-10000 |
| heightCm | Int | Lengte in cm, 20-80 |
| predictedBirthAt | DateTime | Verwachte geboortedatum + tijdstip |
| createdAt | DateTime | `@default(now())` |
| updatedAt | DateTime | `@updatedAt` |

**Index**: `participantId`

### address_cards
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| participantId | String | `@unique`, FK → participants.id (Cascade delete) |
| recipientName | String | Naam ontvanger |
| street | String | Straat |
| houseNumber | String | Huisnummer |
| postalCode | String | Postcode |
| city | String | Woonplaats |
| country | String | Land |
| createdAt | DateTime | `@default(now())` |
| updatedAt | DateTime | `@updatedAt` |

**Index**: `participantId`

### magic_link_tokens
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| email | String | E-mailadres |
| tokenHash | String | SHA-256 hex van token |
| purpose | TokenPurpose | Enum: `guest_login` \| `admin_login` |
| expiresAt | DateTime | TTL (default 24h, configureerbaar tot 30 dagen) |
| usedAt | DateTime? | Null = nog niet gebruikt |
| createdAt | DateTime | `@default(now())` |
| participantId | String? | Optionele FK → participants.id (SetNull on delete) |

**Indexes**: `(email, purpose, expiresAt)`, `tokenHash`

### access_codes
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, single row (`id = "singleton"`) |
| codeHash | String | SHA-256 hash van toegangscode |
| createdAt | DateTime | `@default(now())` |
| updatedAt | DateTime | `@updatedAt` |

Synced met `ACCESS_CODE` env var op startup (`syncAccessCodeFromEnv`)

### admin_allowlist
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| email | String | `@unique`, exact 2 entries |

### email_templates
| Veld | Type | Constraints |
|------|------|-------------|
| key | String | PK, bv. `guest_magic_link` (zie `TEMPLATE_KEYS`) |
| subject | String | Onderwerp, mag plaatsaanduidingen bevatten |
| html | String | Gesaneerde HTML met `{{placeholders}}` |
| updatedBy | String | Admin-e-mail |
| updatedAt | DateTime | `@updatedAt` |

Geen rij = standaardtekst uit `src/lib/email-template-defs.ts`.

### custom_emails
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| name | String | Naam van het sjabloon |
| subject / html | String | Inhoud (HTML gesaneerd opgeslagen) |
| createdBy | String | Admin-e-mail |
| createdAt / updatedAt | DateTime | |

### custom_email_sends
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| customEmailId | String | FK → custom_emails.id (Cascade) |
| subject | String | Onderwerp op moment van verzenden |
| sentBy | String | Admin-e-mail |
| sentAt | DateTime | `@default(now())` |

### custom_email_recipients
| Veld | Type | Constraints |
|------|------|-------------|
| id | String | PK, `@default(cuid())` |
| sendId | String | FK → custom_email_sends.id (Cascade) |
| email | String | Ontvanger (deelnemer of extra adres) |
| name | String? | Null bij extra adres |
| status | String | `sent` \| `failed` |
| createdAt | DateTime | `@default(now())` |

**Unique**: `(sendId, email)`
| createdAt | DateTime | `@default(now())` |

## Constraints (server-side afgedwongen)
1. Unieke participant per e-mail (`@unique`)
2. Maximaal 1 prediction per participant (unique FK)
3. Maximaal 1 address card per participant (unique FK)
4. Prediction create/update: transactioneel
5. Magic link: single-use via atomische `usedAt` update
6. Geboorte bevestigen of verwijderen, deadline wijzigen en voorspellingen opslaan gebruiken dezelfde transactionele PostgreSQL advisory lock; de sluiting wordt na het verkrijgen van de lock gecontroleerd.

## Indexes
- `participants(email)`
- `predictions(participantId)`
- `address_cards(participantId)`
- `magic_link_tokens(email, purpose, expiresAt)`
- `magic_link_tokens(tokenHash)`

## Retentie
1. Magic link tokens: periodiek opruimen (verlopen/gebruikt)
2. Deelnemersdata: handmatig purgeable via admin (`purgeAllAction`)
3. Geen automatische retentie — operationele keuze, documenteer startdatum bewaartermijn

## Validatiegrenzen (Zod, `src/lib/validation.ts`)
- Gewicht: 0.5 - 10 kg (opslag als gram: 500 - 10000)
- Lengte: 20 - 80 cm
- Geslacht: `boy` \| `girl`
- Datum/tijd: geldige ISO combinatie, redelijke range
- Naam/adresvelden: redelijke max lengte
- E-mail: geldige structuur + normalisatie (lowercase, trim)