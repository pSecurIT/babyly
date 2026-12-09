import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readAdminSession } from "@/lib/session";
import { clearBirthDetailsAction, purgeAllAction, saveBankGiftAction, saveBirthDetailsAction, saveGiftListAction, savePredictionDeadlineAction, setWinnersPublicationAction, setWinnersVisibilityAction } from "@/app/admin/actions";
import { getCsrfToken } from "@/lib/csrf";
import { DEFAULT_BANK_MESSAGE } from "@/lib/gift-list";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { ConfirmClearForm } from "@/components/admin/ConfirmClearForm";
import { CLEAR_ALL_PHRASE, CLEAR_BIRTH_DETAILS_PHRASE } from "@/lib/admin-clear-phrases";
import { getPredictionDeadline } from "@/lib/prediction-deadline";

type AdminSettingsProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminSettingsPage({ searchParams }: AdminSettingsProps) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const params = await searchParams;
  const csrfToken = await getCsrfToken();
  const [siteSetting, birthDetails] = await Promise.all([
    prisma.siteSetting.findUnique({ where: { id: "singleton" } }),
    prisma.birthDetails.findUnique({ where: { id: "singleton" } }),
  ]);
  const birthDate = birthDetails
    ? `${birthDetails.birthAt.getFullYear()}-${String(birthDetails.birthAt.getMonth() + 1).padStart(2, "0")}-${String(birthDetails.birthAt.getDate()).padStart(2, "0")}`
    : "";
  const birthTime = birthDetails
    ? `${String(birthDetails.birthAt.getHours()).padStart(2, "0")}:${String(birthDetails.birthAt.getMinutes()).padStart(2, "0")}`
    : "";
  const deadline = getPredictionDeadline(siteSetting);
  const deadlineDate = deadline
    ? `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`
    : "";

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <div className="baby-card p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="baby-emoji text-xl" aria-hidden="true">⚙️</span>
          <p className="baby-tag text-[0.62rem]">instellingen</p>
        </div>
        <h1 className="text-3xl font-extrabold text-[#234a37]">Instellingen</h1>
        <AdminTabs active="instellingen" />

        <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Sluitingsdatum voorspellingen</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            Optioneel: voorspellingen zijn mogelijk tot en met deze datum, tenzij de geboortegegevens eerder worden bevestigd. Laat leeg om geen sluitingsdatum te gebruiken.
          </p>
          {params.predictionDeadline === "saved" && <p role="status" className="mt-3 text-sm text-[#234a37]">De sluitingsdatum is opgeslagen.</p>}
          {params.predictionDeadline === "invalid" && <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Vul een geldige datum in of laat het veld leeg.</p>}
          {params.predictionDeadline === "csrf" && <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>}
          <form action={savePredictionDeadlineAction} className="mt-4 space-y-3">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Sluitingsdatum</span>
              <input type="date" name="predictionDeadline" defaultValue={deadlineDate} className="baby-input" />
            </label>
            <button type="submit" className="baby-button-secondary px-5 py-3">Sluitingsdatum opslaan</button>
          </form>
        </section>

        <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Geboortegegevens bevestigen</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            Na het opslaan kunnen gasten geen voorspellingen meer invullen of aanpassen. Je kunt de gegevens later corrigeren.
          </p>
          {params.birthDetails === "saved" && (
            <p role="status" className="mt-3 text-sm text-[#234a37]">De geboortegegevens zijn opgeslagen. Voorspellingen zijn gesloten.</p>
          )}
          {params.birthDetails === "cleared" && (
            <p role="status" className="mt-3 text-sm text-[#234a37]">De geboortegegevens zijn verwijderd. Voorspellingen zijn weer mogelijk zolang de sluitingsdatum niet is verstreken.</p>
          )}
          {params.birthDetails === "invalid" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Controleer of alle geboortegegevens en de datum en tijd geldig zijn.</p>
          )}
          {params.birthDetails === "csrf" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>
          )}
          {params.birthDetails === "confirmation" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De bevestigingstekst kwam niet overeen; de geboortegegevens zijn niet verwijderd.</p>
          )}
          {params.birthDetails === "missing" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Er zijn geen geboortegegevens om te verwijderen.</p>
          )}
          <form action={saveBirthDetailsAction} className="mt-4 space-y-3">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Voornaam</span>
              <input required name="name" maxLength={80} defaultValue={birthDetails?.name ?? ""} className="baby-input" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Achternaam</span>
              <input required name="lastName" maxLength={80} defaultValue={birthDetails?.lastName ?? ""} className="baby-input" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Geslacht</span>
              <select required name="gender" defaultValue={birthDetails?.gender ?? ""} className="baby-input">
                <option value="">Kies...</option>
                <option value="boy">Jongen</option>
                <option value="girl">Meisje</option>
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Gewicht (kg)</span>
                <input required type="number" name="weightKg" min="0.5" max="10" step="0.001" defaultValue={birthDetails ? birthDetails.weightGrams / 1000 : ""} className="baby-input" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Lengte (cm)</span>
                <input required type="number" name="heightCm" min="20" max="80" step="1" defaultValue={birthDetails?.heightCm ?? ""} className="baby-input" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Geboortedatum</span>
                <input required type="date" name="birthDate" defaultValue={birthDate} className="baby-input" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Geboortetijd</span>
                <input required type="time" name="birthTime" defaultValue={birthTime} className="baby-input" />
              </label>
            </div>
            <button type="submit" className="baby-button-secondary px-5 py-3">Geboortegegevens opslaan</button>
          </form>
          {birthDetails && (
            <div className="mt-6 rounded-2xl border border-[#e2a4a4] bg-[#fdeeee] p-4">
              <p className="mb-3 text-sm text-[#7a2b2b]">
                Per ongeluk bevestigd? Verwijder alle geboortegegevens om voorspellingen te heropenen. Een verstreken sluitingsdatum blijft gelden; bestaande voorspellingen blijven bewaard.
              </p>
              <ConfirmClearForm
                action={clearBirthDetailsAction}
                csrfToken={csrfToken}
                phrase={CLEAR_BIRTH_DETAILS_PHRASE}
                buttonLabel="Geboortegegevens verwijderen"
              />
            </div>
          )}
        </section>

        <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Uitslag publiceren</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            {siteSetting?.winnersPublished && birthDetails
              ? "De uitslag is openbaar. Correcties aan de geboortegegevens worden direct verwerkt."
              : "De uitslag is nog niet openbaar. Bevestig eerst de geboortegegevens om de uitslag te publiceren."}
          </p>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            De namen, punten en plaatsen van de top 3 worden openbaar. Babygegevens en de uitleg van de punten zijn standaard verborgen en kun je hieronder apart vrijgeven. Iedereen die een e-mailadres kent, kan de bijbehorende plaats en punten opzoeken.
          </p>
          {params.winners === "published" && <p role="status" className="mt-3 text-sm text-[#234a37]">De uitslag is gepubliceerd.</p>}
          {params.winners === "unpublished" && <p role="status" className="mt-3 text-sm text-[#234a37]">De uitslag is verborgen.</p>}
          {params.winners === "missing" && <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Bevestig eerst de geboortegegevens.</p>}
          {(params.winners === "csrf" || params.winners === "invalid") && <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>}
          <form action={setWinnersPublicationAction} className="mt-4">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <input type="hidden" name="published" value={siteSetting?.winnersPublished ? "false" : "true"} />
            <button type="submit" disabled={!birthDetails && !siteSetting?.winnersPublished} className="baby-button-secondary px-5 py-3 disabled:opacity-40">
              {siteSetting?.winnersPublished ? "Uitslag verbergen" : "Uitslag publiceren"}
            </button>
          </form>
        </section>

        <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Extra gegevens op de uitslagpagina</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            Standaard is niets hiervan zichtbaar. Vink aan wat je openbaar wilt delen zodra de uitslag is gepubliceerd.
          </p>
          {params.visibility === "saved" && <p role="status" className="mt-3 text-sm text-[#234a37]">De keuzes zijn opgeslagen.</p>}
          {params.visibility === "csrf" && <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>}
          <form action={setWinnersVisibilityAction} className="mt-4 space-y-3">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <label className="flex items-start gap-3 text-sm text-[#2b4a3a]">
              <input type="checkbox" name="showBirthDetails" defaultChecked={siteSetting?.winnersShowBirthDetails ?? false} className="mt-1" />
              <span><strong>Babygegevens tonen</strong><br />Volledige naam (inclusief achternaam), geslacht, gewicht, lengte en geboortemoment.</span>
            </label>
            <label className="flex items-start gap-3 text-sm text-[#2b4a3a]">
              <input type="checkbox" name="showScoreDetails" defaultChecked={siteSetting?.winnersShowScoreDetails ?? false} className="mt-1" />
              <span><strong>Uitleg van de punten tonen (&quot;Punten bekijken&quot;)</strong><br />Per onderdeel de echte en gegokte waarden en de berekening, ook bij het opzoeken met een e-mailadres.</span>
            </label>
            <button type="submit" className="baby-button-secondary px-5 py-3">Keuzes opslaan</button>
          </form>
        </section>

        <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Geboortelijst</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            Voeg de link naar de geboortelijst toe. Maak het veld leeg om de link te verbergen.
          </p>
          {params.giftList === "saved" && (
            <p role="status" className="mt-3 text-sm text-[#234a37]">De geboortelijst is opgeslagen.</p>
          )}
          {params.giftList === "invalid" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Vul een geldige HTTP- of HTTPS-link in, of laat het veld leeg.</p>
          )}
          {params.giftList === "csrf" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>
          )}
          <form action={saveGiftListAction} className="mt-4 space-y-3">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Link naar de geboortelijst</span>
              <input type="url" name="giftListUrl" defaultValue={siteSetting?.giftListUrl ?? ""} maxLength={2048} className="baby-input" />
            </label>
            <button type="submit" className="baby-button-secondary px-5 py-3">Geboortelijst opslaan</button>
          </form>
        </section>

        <section className="mt-6 rounded-2xl border border-[#cfecc7] bg-white p-5">
          <h2 className="text-lg font-bold text-[#234a37]">Geldcadeau</h2>
          <p className="mt-2 text-sm text-[#4f6a5d]">
            Laat het rekeningnummer leeg om deze optie voor gasten te verbergen.
          </p>
          {params.bankGift === "saved" && (
            <p role="status" className="mt-3 text-sm text-[#234a37]">Het geldcadeau is opgeslagen.</p>
          )}
          {params.bankGift === "invalid" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">Vul een geldig rekeningnummer en een begeleidende tekst in.</p>
          )}
          {params.bankGift === "csrf" && (
            <p role="alert" className="mt-3 text-sm text-[#7a2b2b]">De aanvraag is ongeldig. Vernieuw de pagina en probeer opnieuw.</p>
          )}
          <form action={saveBankGiftAction} className="mt-4 space-y-3">
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Rekeningnummer</span>
              <input type="text" name="bankAccount" defaultValue={siteSetting?.bankAccount ?? ""} maxLength={100} className="baby-input" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Begeleidende tekst</span>
              <input type="text" name="bankMessage" defaultValue={siteSetting?.bankMessage ?? DEFAULT_BANK_MESSAGE} maxLength={300} className="baby-input" />
            </label>
            <button type="submit" className="baby-button-secondary px-5 py-3">Geldcadeau opslaan</button>
          </form>
        </section>

        {params.purged === "1" && (
          <p className="mt-4 rounded-2xl border border-[#a9dba0] bg-[#ebf9ee] p-4 text-[#234a37]">
            Alle deelnemergegevens zijn gepurged.
          </p>
        )}
        {params.error === "bevestiging" && (
          <p className="mt-4 rounded-2xl border border-[#e2a4a4] bg-[#fdeeee] p-4 text-[#7a2b2b]">
            Bevestigingstekst kwam niet overeen; er is niets gewist.
          </p>
        )}
        {params.error === "ongeldig" && (
          <p role="alert" className="mt-4 rounded-2xl border border-[#e2a4a4] bg-[#fdeeee] p-4 text-[#7a2b2b]">
            Ongeldig verzoek. Vernieuw de pagina en probeer opnieuw.
          </p>
        )}

        <div className="mt-8 rounded-2xl border border-[#e2a4a4] bg-[#fdeeee] p-5">
          <p className="mb-3 text-sm font-bold text-[#7a2b2b]">⚠️ Gevarenzone</p>
          <p className="mb-3 text-sm text-[#7a2b2b]">
            Verwijdert alle deelnemers, voorspellingen, adressen en magic links. Gebruik dit alleen om fris te starten
            vlak voor livegang.
          </p>
          <ConfirmClearForm
            action={purgeAllAction}
            csrfToken={csrfToken}
            phrase={CLEAR_ALL_PHRASE}
            buttonLabel="Alles purgen"
          />
        </div>
      </div>
    </main>
  );
}
