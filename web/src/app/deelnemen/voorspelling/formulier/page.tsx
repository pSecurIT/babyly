import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readGuestSession } from "@/lib/session";
import { submitPredictionAction } from "@/app/deelnemen/actions";
import { getCsrfToken } from "@/lib/csrf";
import { BackButton } from "@/components/BackButton";
import { getPredictionDeadline } from "@/lib/prediction-deadline";

export default async function PredictionFormPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const error = searchParams.error as string | undefined;

  const session = await readGuestSession();
  if (!session) {
    redirect("/?auth=1");
  }

  const setting = await prisma.siteSetting.findUnique({
    where: { id: "singleton" },
    select: { predictionDeadline: true, predictionDeadlineConfigured: true },
  });
  const deadlineDate = getPredictionDeadline(setting);
  const isDeadlinePassed = deadlineDate !== null && new Date() > deadlineDate;

  const birthDetails = await prisma.birthDetails.findUnique({
    where: { id: "singleton" },
    select: { id: true },
  });
  const prediction = await prisma.prediction.findUnique({
    where: { participantId: session.sub },
    select: {
      predictedName: true,
      gender: true,
      weightGrams: true,
      heightCm: true,
      predictedBirthAt: true,
    },
  });
  const defaultPredictedName = prediction?.predictedName?.trim() || "";
  const defaultBirthDate = prediction
    ? `${prediction.predictedBirthAt.getFullYear()}-${String(prediction.predictedBirthAt.getMonth() + 1).padStart(2, "0")}-${String(prediction.predictedBirthAt.getDate()).padStart(2, "0")}`
    : "";
  const defaultBirthTime = prediction
    ? `${String(prediction.predictedBirthAt.getHours()).padStart(2, "0")}:${String(prediction.predictedBirthAt.getMinutes()).padStart(2, "0")}`
    : "";
  const csrfToken = await getCsrfToken();

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <div className="baby-card p-6 sm:p-8">
        <BackButton />
        <div className="mb-6 flex items-center gap-3">
          <span className="baby-emoji text-xl" aria-hidden="true">🎈</span>
          <div>
            <p className="baby-tag text-[0.62rem]">voorspelling</p>
          </div>
        </div>

        <h1 className="text-3xl font-extrabold text-[#234a37]">Wat denk jij?</h1>
        {!birthDetails && deadlineDate && <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-[#cfecc7] bg-[#ebf9ee] px-4 py-2.5 text-sm font-medium text-[#244a37]">
          <span className="text-base" aria-hidden="true">⏳</span>
          <span>
            Je kunt je voorspelling aanpassen tot{" "}
            <strong className="font-extrabold text-[#1d3d2c]">
              {deadlineDate.toLocaleDateString("nl-NL")}
            </strong>
            .
          </span>
        </div>}

        {error === "ongeldig" && (
          <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
            Er is een beveiligingsprobleem opgetreden. Probeer het opnieuw.
          </div>
        )}
        {error === "validatie" && (
          <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
            Controleer of alle velden juist zijn ingevuld.
          </div>
        )}
        {error === "datumtijd" && (
          <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
            De datum en tijd zijn ongeldig. Controleer alstublieft.
          </div>
        )}
        {error === "verlopen" && (
          <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
            Helaas is de deadline voor voorspellingen verstreken{deadlineDate ? ` (${deadlineDate.toLocaleDateString("nl-NL")})` : ""}.
          </div>
        )}

        {birthDetails ? (
          <div className="mt-8 rounded-lg bg-yellow-100 p-4 text-yellow-800">
            <p className="font-bold">Voorspellingen zijn gesloten</p>
            <p className="mt-1">De geboortegegevens zijn bevestigd. Je kunt geen voorspelling meer invullen of aanpassen.</p>
            <a href="/deelnemen/adres/formulier" className="mt-3 inline-block font-bold underline">Mijn adres achterlaten</a>
          </div>
        ) : isDeadlinePassed ? (
          <div className="mt-8 rounded-lg bg-yellow-100 p-4 text-yellow-800">
            <p className="font-bold">Voorspellingen zijn gesloten</p>
            <p className="mt-1">De deadline voor voorspellingen is verstreken op {deadlineDate?.toLocaleDateString("nl-NL")}.</p>
          </div>
        ) : (
          <form action={submitPredictionAction} className="mt-8 space-y-4">
          <input type="hidden" name="csrfToken" value={csrfToken} />
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Gegokte naam</span>
            <input required name="name" defaultValue={defaultPredictedName} className="baby-input" />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Gegokt geslacht</span>
            <select required name="gender" defaultValue={prediction?.gender ?? ""} className="baby-input">
              <option value="">Kies...</option>
              <option value="boy">Jongen ♂</option>
              <option value="girl">Meisje ♀</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Gegokt gewicht (kg)</span>
            <input required step="0.01" min="0.5" max="10" type="number" name="weightKg" defaultValue={prediction ? prediction.weightGrams / 1000 : ""} className="baby-input" />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Gegokte lengte (cm)</span>
            <input required min="20" max="80" type="number" name="heightCm" defaultValue={prediction?.heightCm ?? ""} className="baby-input" />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Verwachte geboortedatum</span>
              <input required type="date" name="birthDate" defaultValue={defaultBirthDate} className="baby-input" />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">Verwacht tijdstip</span>
              <input required type="time" name="birthTime" defaultValue={defaultBirthTime} className="baby-input" />
            </label>
          </div>

          <button type="submit" className="baby-button-primary w-full px-4 py-3 text-base">
            💚 Mijn voorspelling opslaan
          </button>
        </form>
        )}

      </div>
    </main>
  );
}
