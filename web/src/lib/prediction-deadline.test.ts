import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ PREDICTION_DEADLINE_DATE: "2026-12-20T23:59:59Z" }) }));

import { getPredictionDeadline, isPredictionAfterBirthDate } from "@/lib/prediction-deadline";

describe("prediction deadline and birth-date flag", () => {
  it("uses the legacy deadline only until an admin configures or clears it", () => {
    expect(getPredictionDeadline(null)).toEqual(new Date("2026-12-20T23:59:59Z"));
    expect(getPredictionDeadline({ predictionDeadlineConfigured: true, predictionDeadline: null })).toBeNull();
    const deadline = new Date(2027, 0, 1);
    expect(getPredictionDeadline({ predictionDeadlineConfigured: true, predictionDeadline: deadline })).toEqual(deadline);
  });

  it("flags creation or last update on or after the birth date, including before the birth time", () => {
    const birth = new Date(2026, 5, 15, 15, 0);
    const before = new Date(2026, 5, 14, 23, 59);
    const sameDay = new Date(2026, 5, 15, 0, 0);
    const later = new Date(2026, 5, 16, 0, 0);
    expect(isPredictionAfterBirthDate(before, before, birth)).toBe(false);
    expect(isPredictionAfterBirthDate(sameDay, sameDay, birth)).toBe(true);
    expect(isPredictionAfterBirthDate(before, later, birth)).toBe(true);
  });
});
