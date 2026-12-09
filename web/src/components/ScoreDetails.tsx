import type { PersonalResult } from "@/lib/winner-scoring";

export function formatKg(grams: number) {
  return (grams / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
}

function calculation(deduction: number, points: number) {
  return deduction > 50
    ? `max(0, 50 − ${deduction}) = ${points}`
    : `50 − ${deduction} = ${points}`;
}

export function ScoreDetails({ result }: { result: PersonalResult }) {
  if (!result.comparison) {
    return <p className="font-bold text-[#234a37]">Plaats {result.place} · {result.total} punten</p>;
  }
  const { actual, predicted, fullHoursDifference } = result.comparison;
  const weightDifference = Math.abs(actual.weightGrams - predicted.weightGrams);
  const heightDifference = Math.abs(actual.heightCm - predicted.heightCm);

  return (
    <div>
      <p className="font-bold text-[#234a37]">Plaats {result.place} · {result.total} punten</p>
      <details className="mt-2 text-sm text-[#4f6a5d]">
        <summary className="cursor-pointer font-bold">Punten bekijken</summary>
        <ul className="mt-3 space-y-3">
          <li>
            <strong>Voornaam: {result.breakdown.name} punten</strong>
            <p>Echt: {actual.name} · Gegokt: {predicted.name}</p>
            <p>{result.breakdown.name === 100 ? "Juist geraden: 100 punten." : "Niet juist geraden: 0 punten."} Hoofdletters tellen niet mee.</p>
          </li>
          <li>
            <strong>Geslacht: {result.breakdown.gender} punten</strong>
            <p>Echt: {actual.gender === "boy" ? "Jongen" : "Meisje"} · Gegokt: {predicted.gender === "boy" ? "Jongen" : "Meisje"}</p>
            <p>{result.breakdown.gender === 50 ? "Juist geraden: 50 punten." : "Niet juist geraden: 0 punten."}</p>
          </li>
          <li>
            <strong>Gewicht: {result.breakdown.weight} punten</strong>
            <p>Echt: {formatKg(actual.weightGrams)} kg · Gegokt: {formatKg(predicted.weightGrams)} kg</p>
            <p>Verschil: {weightDifference} gram; 1 punt aftrek per volledige 100 gram.</p>
            <p>{calculation(Math.floor(weightDifference / 100), result.breakdown.weight)} punten</p>
          </li>
          <li>
            <strong>Lengte: {result.breakdown.height} punten</strong>
            <p>Echt: {actual.heightCm} cm · Gegokt: {predicted.heightCm} cm</p>
            <p>Verschil: {heightDifference} cm; 1 punt aftrek per cm.</p>
            <p>{calculation(Math.floor(heightDifference), result.breakdown.height)} punten</p>
          </li>
          <li>
            <strong>Geboortemoment: {result.breakdown.time} punten</strong>
            <p>Echt: {actual.birthMoment} · Gegokt: {predicted.birthMoment}</p>
            <p>Verschil: {fullHoursDifference} volledige uren; 1 punt aftrek per volledig uur.</p>
            <p>{calculation(fullHoursDifference, result.breakdown.time)} punten</p>
          </li>
        </ul>
        <p className="mt-3">De aftrek per onderdeel is nooit groter dan 50 punten. Geboortemomenten staan in de tijdzone van de server.</p>
      </details>
    </div>
  );
}
