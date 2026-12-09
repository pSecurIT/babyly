import { prisma } from "@/lib/db";
import { rankPredictions, type PersonalResult } from "@/lib/winner-scoring";

type PublicWinner = PersonalResult & { name: string };
export type PublicBirthDetails = {
  fullName: string;
  gender: "boy" | "girl";
  weightGrams: number;
  heightCm: number;
  birthMoment: string;
};

export async function getWinners(options: { participantId?: string; email?: string } = {}): Promise<{
  published: boolean;
  birth: PublicBirthDetails | null;
  top: PublicWinner[];
  personal: PersonalResult | null;
}> {
  return prisma.$transaction(async (tx) => {
    const setting = await tx.siteSetting.findUnique({
      where: { id: "singleton" },
      select: { winnersPublished: true, winnersShowBirthDetails: true, winnersShowScoreDetails: true },
    });
    if (!setting?.winnersPublished) {
      return { published: false, birth: null, top: [], personal: null };
    }
    const birth = await tx.birthDetails.findUnique({
      where: { id: "singleton" },
      select: { name: true, lastName: true, gender: true, weightGrams: true, heightCm: true, birthAt: true },
    });
    if (!birth) {
      return { published: false, birth: null, top: [], personal: null };
    }
    const participant = options.email
      ? await tx.participant.findUnique({ where: { email: options.email }, select: { id: true } })
      : null;
    const participantId = options.email ? participant?.id : options.participantId;
    const predictions = await tx.prediction.findMany({
      select: {
        id: true, participantId: true, predictedName: true, gender: true,
        weightGrams: true, heightCm: true, predictedBirthAt: true, updatedAt: true,
        participant: { select: { name: true } },
      },
    });
    const ranked = rankPredictions(birth, predictions);
    const formatMoment = (date: Date) => {
      const pad = (value: number) => String(value).padStart(2, "0");
      const offset = -date.getTimezoneOffset();
      const zone = `UTC${offset >= 0 ? "+" : "-"}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
      return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())} ${zone}`;
    };
    const toPersonal = (entry: typeof ranked[number]): PersonalResult => ({
      place: entry.place,
      total: entry.total,
      breakdown: entry.breakdown,
      ...(setting.winnersShowScoreDetails && { comparison: {
        actual: {
          name: birth.name, gender: birth.gender, weightGrams: birth.weightGrams,
          heightCm: birth.heightCm, birthMoment: formatMoment(birth.birthAt),
        },
        predicted: {
          name: entry.prediction.predictedName, gender: entry.prediction.gender,
          weightGrams: entry.prediction.weightGrams, heightCm: entry.prediction.heightCm,
          birthMoment: formatMoment(entry.prediction.predictedBirthAt),
        },
        fullHoursDifference: Math.floor(Math.abs(birth.birthAt.getTime() - entry.prediction.predictedBirthAt.getTime()) / 3_600_000),
      } }),
    });
    const own = participantId ? ranked.find((entry) => entry.participantId === participantId) : undefined;
    return {
      published: true,
      birth: setting.winnersShowBirthDetails ? {
        fullName: [birth.name, birth.lastName].filter(Boolean).join(" "),
        gender: birth.gender,
        weightGrams: birth.weightGrams,
        heightCm: birth.heightCm,
        birthMoment: formatMoment(birth.birthAt),
      } : null,
      top: ranked.slice(0, 3).map((entry) => ({ ...toPersonal(entry), name: entry.name })),
      personal: own ? toPersonal(own) : null,
    };
  }, { isolationLevel: "RepeatableRead" });
}
