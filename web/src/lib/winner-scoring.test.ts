import { describe, expect, it } from "vitest";
import { rankPredictions, scorePrediction } from "./winner-scoring";

const birth = { name: "Emma", gender: "girl" as const, weightGrams: 3500, heightCm: 50, birthAt: new Date("2026-09-10T12:00:00Z") };
const prediction = {
  id: "p1", participantId: "u1", participant: { name: "Anne" }, predictedName: " emMA ",
  gender: "girl" as const, weightGrams: 3500, heightCm: 50,
  predictedBirthAt: new Date("2026-09-10T12:00:00Z"), updatedAt: new Date("2026-09-01T10:00:00Z"),
};

describe("winner scoring", () => {
  it("awards 300 points for an exact match and normalizes name case and whitespace", () => {
    expect(scorePrediction(birth, prediction)).toEqual({ name: 100, gender: 50, weight: 50, height: 50, time: 50 });
    expect(rankPredictions(birth, [prediction])[0].total).toBe(300);
  });

  it("deducts complete absolute units and clamps each category to zero", () => {
    expect(scorePrediction(birth, { ...prediction, predictedName: "Other", gender: "boy", weightGrams: 3599, heightCm: 51, predictedBirthAt: new Date("2026-09-10T11:00:01Z") }))
      .toEqual({ name: 0, gender: 0, weight: 50, height: 49, time: 50 });
    expect(scorePrediction(birth, { ...prediction, weightGrams: 3400, predictedBirthAt: new Date("2026-09-10T13:00:00Z") }))
      .toMatchObject({ weight: 49, time: 49 });
    expect(scorePrediction(birth, { ...prediction, weightGrams: 9000, heightCm: 101, predictedBirthAt: new Date("2026-09-13T00:00:00Z") }))
      .toMatchObject({ weight: 0, height: 0, time: 0 });
  });

  it("ranks equal scores by last update then id, including places beyond third", () => {
    const ranked = rankPredictions(birth, [
      { ...prediction, id: "d", participantId: "4", updatedAt: new Date("2026-09-02T00:00:00Z") },
      { ...prediction, id: "c", participantId: "3" },
      { ...prediction, id: "b", participantId: "2" },
      { ...prediction, id: "a", participantId: "1", predictedName: "Other" },
    ]);
    expect(ranked.map(({ id, place }) => [id, place])).toEqual([["b", 1], ["c", 2], ["d", 3], ["a", 4]]);
  });
});
