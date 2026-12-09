export type BirthResult = {
  name: string;
  gender: "boy" | "girl";
  weightGrams: number;
  heightCm: number;
  birthAt: Date;
};

export type PredictionForRanking = {
  id: string;
  participantId: string;
  predictedName: string;
  gender: "boy" | "girl";
  weightGrams: number;
  heightCm: number;
  predictedBirthAt: Date;
  updatedAt: Date;
  participant: { name: string | null };
};

export type ScoreBreakdown = {
  name: number;
  gender: number;
  weight: number;
  height: number;
  time: number;
};

export type PersonalResult = {
  place: number;
  total: number;
  breakdown: ScoreBreakdown;
  comparison?: {
    actual: { name: string; gender: "boy" | "girl"; weightGrams: number; heightCm: number; birthMoment: string };
    predicted: { name: string; gender: "boy" | "girl"; weightGrams: number; heightCm: number; birthMoment: string };
    fullHoursDifference: number;
  };
};

export function scorePrediction(birth: BirthResult, prediction: PredictionForRanking): ScoreBreakdown {
  const normalizeName = (name: string) => name.trim().normalize("NFC").toLocaleLowerCase("nl-NL");
  return {
    name: normalizeName(birth.name) === normalizeName(prediction.predictedName) ? 100 : 0,
    gender: birth.gender === prediction.gender ? 50 : 0,
    weight: Math.max(0, 50 - Math.floor(Math.abs(birth.weightGrams - prediction.weightGrams) / 100)),
    height: Math.max(0, 50 - Math.floor(Math.abs(birth.heightCm - prediction.heightCm))),
    time: Math.max(0, 50 - Math.floor(Math.abs(birth.birthAt.getTime() - prediction.predictedBirthAt.getTime()) / 3_600_000)),
  };
}

export function rankPredictions(birth: BirthResult, predictions: PredictionForRanking[]) {
  return predictions.map((prediction) => {
    const breakdown = scorePrediction(birth, prediction);
    return {
      id: prediction.id,
      participantId: prediction.participantId,
      name: prediction.participant.name?.trim() || "Deelnemer",
      updatedAt: prediction.updatedAt,
      prediction,
      breakdown,
      total: Object.values(breakdown).reduce((sum, points) => sum + points, 0),
    };
  }).sort((a, b) =>
    b.total - a.total ||
    a.updatedAt.getTime() - b.updatedAt.getTime() ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  ).map((prediction, index) => ({ ...prediction, place: index + 1 }));
}
