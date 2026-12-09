import { getEnv } from "@/lib/env";

type DeadlineSetting = {
  predictionDeadline: Date | null;
  predictionDeadlineConfigured: boolean;
} | null;

export function getPredictionDeadline(setting: DeadlineSetting): Date | null {
  if (setting?.predictionDeadlineConfigured) return setting.predictionDeadline;
  const legacyDeadline = getEnv().PREDICTION_DEADLINE_DATE;
  return legacyDeadline ? new Date(legacyDeadline) : null;
}

export function isPredictionAfterBirthDate(createdAt: Date, updatedAt: Date, birthAt: Date): boolean {
  const startOfBirthDay = new Date(birthAt.getFullYear(), birthAt.getMonth(), birthAt.getDate());
  return createdAt >= startOfBirthDay || updatedAt >= startOfBirthDay;
}
