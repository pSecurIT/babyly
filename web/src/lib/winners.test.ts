import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  siteSetting: { findUnique: vi.fn() },
  birthDetails: { findUnique: vi.fn() },
  participant: { findUnique: vi.fn() },
  prediction: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
import { getWinners } from "./winners";

const birth = { name: "Emma", lastName: "Peeters", gender: "girl", weightGrams: 3500, heightCm: 50, birthAt: new Date("2026-09-10T12:00:00Z") };
const predictions = Array.from({ length: 4 }, (_, i) => ({
  id: `prediction-${i}`, participantId: `participant-${i}`, participant: { name: `Name ${i}` },
  predictedName: "Emma", gender: "girl", weightGrams: 3500, heightCm: 50,
  predictedBirthAt: birth.birthAt, updatedAt: new Date(2026, 8, i + 1),
}));

describe("published winners", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation(async (callback) => callback(db));
    db.siteSetting.findUnique.mockResolvedValue({ winnersPublished: true, winnersShowBirthDetails: true, winnersShowScoreDetails: true });
    db.birthDetails.findUnique.mockResolvedValue(birth);
    db.prediction.findMany.mockResolvedValue(predictions);
    db.participant.findUnique.mockResolvedValue(null);
  });

  it("does not read predictions or lookup participants before publication or without birth details", async () => {
    db.siteSetting.findUnique.mockResolvedValueOnce({ winnersPublished: false });
    expect(await getWinners({ email: "someone@example.com" }))    .toEqual({ published: false, birth: null, top: [], personal: null });
    db.birthDetails.findUnique.mockResolvedValueOnce(null);
        expect(await getWinners()).toEqual({ published: false, birth: null, top: [], personal: null });
    expect(db.prediction.findMany).not.toHaveBeenCalled();
    expect(db.participant.findUnique).not.toHaveBeenCalled();
  });

  it("returns only top three and the requested personal result from a consistent snapshot", async () => {
    const result = await getWinners({ participantId: "participant-3" });
    expect(result.birth).toMatchObject({ fullName: "Emma Peeters", gender: "girl", weightGrams: 3500, heightCm: 50 });
    expect(result.birth?.birthMoment).toMatch(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2} UTC[+-]\d{2}:\d{2}$/);
    expect(result.top.map((entry) => entry.name)).toEqual(["Name 0", "Name 1", "Name 2"]);
    expect(result.personal).toMatchObject({ place: 4, total: 300 });
    expect(result.top[0].comparison).toMatchObject({
      actual: { name: "Emma", gender: "girl", weightGrams: 3500, heightCm: 50 },
      predicted: { name: "Emma", gender: "girl", weightGrams: 3500, heightCm: 50 },
      fullHoursDifference: 0,
    });
    expect(result.top[0].comparison?.actual.birthMoment).toMatch(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2} UTC[+-]\d{2}:\d{2}$/);
    expect(JSON.stringify(result)).not.toContain("participant-");
    expect(JSON.stringify(result)).not.toContain("prediction-");
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  });

  it("omits baby details and score explanations unless the admin opted in", async () => {
    db.siteSetting.findUnique.mockResolvedValueOnce({ winnersPublished: true, winnersShowBirthDetails: false, winnersShowScoreDetails: false });
    const result = await getWinners({ participantId: "participant-3" });
    expect(result.birth).toBeNull();
    expect(result.top[0]).toMatchObject({ place: 1, total: 300 });
    expect(result.top[0].comparison).toBeUndefined();
    expect(result.personal?.comparison).toBeUndefined();
    const json = JSON.stringify(result);
    expect(json).not.toContain("Peeters");
    expect(json).not.toContain("weightGrams");
  });

  it("uses the email's participant and returns no personal result for unknown emails", async () => {
    db.participant.findUnique.mockResolvedValueOnce({ id: "participant-3" });
    expect((await getWinners({ email: "person@example.com" })).personal?.place).toBe(4);
    expect(db.participant.findUnique).toHaveBeenCalledWith({ where: { email: "person@example.com" }, select: { id: true } });
    expect((await getWinners({ email: "unknown@example.com" })).personal).toBeNull();
  });

  it("recalculates after birth details are corrected and handles an empty ranking", async () => {
    expect((await getWinners()).top[0].total).toBe(300);
    db.birthDetails.findUnique.mockResolvedValueOnce({ ...birth, name: "Noor" });
    expect((await getWinners()).top[0].total).toBe(200);
    db.prediction.findMany.mockResolvedValueOnce([]);
    expect(await getWinners({ participantId: "participant-3" })).toEqual({ published: true, birth: expect.any(Object), top: [], personal: null });
  });
});
