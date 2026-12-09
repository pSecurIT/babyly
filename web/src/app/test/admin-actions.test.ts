import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockReadAdminSession, mockValidateCsrfToken, mockPrisma } = vi.hoisted(() => {
  const mockReadAdminSession = vi.fn();
  const mockValidateCsrfToken = vi.fn();
  const mockPrisma = {
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
    birthDetails: { upsert: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() },
    siteSetting: { upsert: vi.fn(), updateMany: vi.fn() },
    participant: {
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    prediction: {
      deleteMany: vi.fn(),
    },
    addressCard: {
      deleteMany: vi.fn(),
    },
    magicLinkToken: {
      deleteMany: vi.fn(),
    },
  };

  return { mockReadAdminSession, mockValidateCsrfToken, mockPrisma };
});

vi.mock("@/lib/csrf", () => ({
  csrfTokenFromForm: vi.fn(() => "valid-csrf-token"),
  validateCsrfToken: mockValidateCsrfToken,
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
}));

vi.mock("@/lib/session", () => ({
  readAdminSession: mockReadAdminSession,
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

import {
  clearBirthDetailsAction,
  deleteAddressParticipantAction,
  deleteParticipantAction,
  purgeAllAction,
  resetAddressAction,
  resetPredictionAction,
  saveBirthDetailsAction,
  savePredictionDeadlineAction,
  setWinnersPublicationAction,
  setWinnersVisibilityAction,
} from "@/app/admin/actions";
import { CLEAR_ALL_PHRASE, CLEAR_BIRTH_DETAILS_PHRASE } from "@/lib/admin-clear-phrases";

describe("admin acties", () => {
  beforeEach(() => {
    mockReadAdminSession.mockReset();
    mockValidateCsrfToken.mockReset().mockResolvedValue(true);
    mockPrisma.$transaction.mockReset();
    mockPrisma.$executeRaw.mockReset();
    mockPrisma.birthDetails.upsert.mockReset();
    mockPrisma.birthDetails.deleteMany.mockReset();
    mockPrisma.birthDetails.findUnique.mockReset();
    mockPrisma.siteSetting.upsert.mockReset();
    mockPrisma.siteSetting.updateMany.mockReset();
    mockPrisma.participant.delete.mockReset();
    mockPrisma.participant.deleteMany.mockReset();
    mockPrisma.prediction.deleteMany.mockReset();
    mockPrisma.addressCard.deleteMany.mockReset();
    mockPrisma.magicLinkToken.deleteMany.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("beveiligt en valideert geboortegegevens voordat ze worden opgeslagen", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ name: "Emma", lastName: "  Jansen  ", gender: "girl", weightKg: "3.456", heightCm: "50", birthDate: "2026-02-28", birthTime: "12:30" })) form.set(key, value);
    mockReadAdminSession.mockResolvedValue(null);
    await expect(saveBirthDetailsAction(form)).rejects.toThrow("/admin/login");
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockValidateCsrfToken.mockResolvedValueOnce(false);
    await expect(saveBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=csrf");
    form.set("birthDate", "2026-02-30");
    await expect(saveBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=invalid");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    form.set("birthDate", "2026-02-28");
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(mockPrisma));
    await expect(saveBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=saved");
    expect(mockPrisma.birthDetails.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ name: "Emma", lastName: "Jansen", weightGrams: 3456 }),
      update: expect.objectContaining({ name: "Emma", lastName: "Jansen", weightGrams: 3456 }),
    }));
    expect(mockPrisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(mockPrisma.birthDetails.upsert.mock.invocationCallOrder[0]);
  });

  it("weigert ontbrekende of onveilige achternamen bij geboortegegevens", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    const form = new FormData();
    for (const [key, value] of Object.entries({ name: "Emma", gender: "girl", weightKg: "3.5", heightCm: "50", birthDate: "2026-02-28", birthTime: "12:30" })) form.set(key, value);

    for (const lastName of [null, " ", "<script>", "a".repeat(81)]) {
      if (lastName === null) form.delete("lastName");
      else form.set("lastName", lastName);
      await expect(saveBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=invalid");
    }
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("verwijdert geboortegegevens alleen met adminsessie, CSRF en bevestigingszin", async () => {
    const form = new FormData();
    form.set("confirm", CLEAR_BIRTH_DETAILS_PHRASE);
    mockReadAdminSession.mockResolvedValue(null);
    await expect(clearBirthDetailsAction(form)).rejects.toThrow("/admin/login");
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockValidateCsrfToken.mockResolvedValueOnce(false);
    await expect(clearBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=csrf");
    form.set("confirm", "verkeerd");
    await expect(clearBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=confirmation");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();

    form.set("confirm", CLEAR_BIRTH_DETAILS_PHRASE);
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(mockPrisma));
    mockPrisma.birthDetails.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(clearBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=cleared");
    expect(mockPrisma.birthDetails.deleteMany).toHaveBeenCalledWith({ where: { id: "singleton" } });
    expect(mockPrisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(mockPrisma.birthDetails.deleteMany.mock.invocationCallOrder[0]);
    expect(mockPrisma.prediction.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
    expect(mockPrisma.siteSetting.updateMany).toHaveBeenCalledWith({ where: { id: "singleton" }, data: { winnersPublished: false } });
    await expect(clearBirthDetailsAction(form)).rejects.toThrow("/admin/instellingen?birthDetails=missing");
  });

  it("publiceert alleen met adminsessie, CSRF-token en bevestigde geboortegegevens", async () => {
    const form = new FormData();
    form.set("published", "true");
    mockReadAdminSession.mockResolvedValue(null);
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("/admin/login");
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockValidateCsrfToken.mockResolvedValueOnce(false);
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("winners=csrf");
    form.set("published", "wrong");
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("winners=invalid");
    form.set("published", "true");
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(mockPrisma));
    mockPrisma.birthDetails.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "singleton" });
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("winners=missing");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("winners=published");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { winnersPublished: true } }));
    form.set("published", "false");
    await expect(setWinnersPublicationAction(form)).rejects.toThrow("winners=unpublished");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith(expect.objectContaining({ update: { winnersPublished: false } }));
  });

  it("slaat de zichtbaarheidskeuzes op met adminsessie en CSRF, standaard uit", async () => {
    const form = new FormData();
    mockReadAdminSession.mockResolvedValue(null);
    await expect(setWinnersVisibilityAction(form)).rejects.toThrow("/admin/login");
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockValidateCsrfToken.mockResolvedValueOnce(false);
    await expect(setWinnersVisibilityAction(form)).rejects.toThrow("visibility=csrf");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
    await expect(setWinnersVisibilityAction(form)).rejects.toThrow("visibility=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      update: { winnersShowBirthDetails: false, winnersShowScoreDetails: false },
    }));
    form.set("showBirthDetails", "on");
    await expect(setWinnersVisibilityAction(form)).rejects.toThrow("visibility=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      update: { winnersShowBirthDetails: true, winnersShowScoreDetails: false },
    }));
  });

  it("slaat een optionele sluitingsdatum op tot en met het einde van de dag", async () => {
    const form = new FormData();
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(mockPrisma));
    form.set("predictionDeadline", "2026-02-30");
    await expect(savePredictionDeadlineAction(form)).rejects.toThrow("/admin/instellingen?predictionDeadline=invalid");
    form.set("predictionDeadline", "2026-02-28");
    await expect(savePredictionDeadlineAction(form)).rejects.toThrow("/admin/instellingen?predictionDeadline=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      update: { predictionDeadline: new Date(2026, 1, 28, 23, 59, 59, 999), predictionDeadlineConfigured: true },
    }));
    form.set("predictionDeadline", "");
    await expect(savePredictionDeadlineAction(form)).rejects.toThrow("/admin/instellingen?predictionDeadline=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      update: { predictionDeadline: null, predictionDeadlineConfigured: true },
    }));
  });

  it("weigert een sluitingsdatum zonder adminsessie of CSRF-token", async () => {
    const form = new FormData();
    form.set("predictionDeadline", "2026-12-01");
    mockReadAdminSession.mockResolvedValue(null);
    await expect(savePredictionDeadlineAction(form)).rejects.toThrow("/admin/login");
    mockReadAdminSession.mockResolvedValue({ sub: "admin", scope: "admin" });
    mockValidateCsrfToken.mockResolvedValue(false);
    await expect(savePredictionDeadlineAction(form)).rejects.toThrow("/admin/instellingen?predictionDeadline=csrf");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("weigert acties zonder adminsessie", async () => {
    mockReadAdminSession.mockResolvedValue(null);

    const formData = new FormData();
    formData.set("participantId", "participant-1");

    await expect(deleteParticipantAction(formData)).rejects.toThrow("/admin/login");
    expect(mockPrisma.participant.delete).not.toHaveBeenCalled();
  });

  it("verwijdert een deelnemer inclusief gekoppelde data", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockPrisma.participant.delete.mockResolvedValue(undefined);
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const formData = new FormData();
    formData.set("participantId", "participant-1");

    await expect(deleteParticipantAction(formData)).rejects.toThrow("/admin/voorspellingen?deleted=1");
    expect(mockPrisma.participant.delete).toHaveBeenCalledWith({ where: { id: "participant-1" } });
    expect(infoSpy).toHaveBeenCalledWith("[admin-audit] participant_deleted");
    expect(infoSpy.mock.calls.flat().join(" ")).not.toContain("admin@example.com");
    expect(infoSpy.mock.calls.flat().join(" ")).not.toContain("participant-1");
  });

  it("reset een voorspelling zodat opnieuw indienen mogelijk is", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockPrisma.prediction.deleteMany.mockResolvedValue({ count: 1 });

    const formData = new FormData();
    formData.set("participantId", "participant-1");

    await expect(resetPredictionAction(formData)).rejects.toThrow("/admin/voorspellingen?reset=1");
    expect(mockPrisma.prediction.deleteMany).toHaveBeenCalledWith({ where: { participantId: "participant-1" } });
  });

  it("reset een adres zodat opnieuw invullen mogelijk is", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockPrisma.addressCard.deleteMany.mockResolvedValue({ count: 1 });

    const formData = new FormData();
    formData.set("participantId", "participant-1");

    await expect(resetAddressAction(formData)).rejects.toThrow("/admin/adressen?reset=1");
    expect(mockPrisma.addressCard.deleteMany).toHaveBeenCalledWith({ where: { participantId: "participant-1" } });
  });

  it("verwijdert een deelnemer vanuit het adressenoverzicht", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockPrisma.participant.delete.mockResolvedValue(undefined);

    const formData = new FormData();
    formData.set("participantId", "participant-1");

    await expect(deleteAddressParticipantAction(formData)).rejects.toThrow("/admin/adressen?deleted=1");
    expect(mockPrisma.participant.delete).toHaveBeenCalledWith({ where: { id: "participant-1" } });
  });

  it("weigert adresacties zonder adminsessie of participantId", async () => {
    mockReadAdminSession.mockResolvedValue(null);
    const formData = new FormData();
    formData.set("participantId", "participant-1");
    await expect(resetAddressAction(formData)).rejects.toThrow("/admin/login");
    await expect(deleteAddressParticipantAction(formData)).rejects.toThrow("/admin/login");

    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    await expect(resetAddressAction(new FormData())).rejects.toThrow("/admin/adressen?error=ongeldig");
    expect(mockPrisma.addressCard.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.participant.delete).not.toHaveBeenCalled();
  });

  it("purget alle deelnemergegevens in een transactie na juiste bevestiging", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockPrisma.$transaction.mockResolvedValue(undefined);
    const formData = new FormData();
    formData.set("confirm", CLEAR_ALL_PHRASE);

    await expect(purgeAllAction(formData)).rejects.toThrow("/admin/instellingen?purged=1");
    expect(mockPrisma.$transaction).toHaveBeenCalled();
  });

  it("weigert het purgen van alle gegevens zonder juiste bevestigingszin", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    const formData = new FormData();
    formData.set("confirm", "verkeerde tekst");

    await expect(purgeAllAction(formData)).rejects.toThrow("/admin/instellingen?error=bevestiging");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("meldt een ongeldig CSRF-token voor purgen op de instellingenpagina", async () => {
    mockReadAdminSession.mockResolvedValue({ sub: "admin@example.com", scope: "admin", exp: 9999999999 });
    mockValidateCsrfToken.mockResolvedValue(false);

    await expect(purgeAllAction(new FormData())).rejects.toThrow("/admin/instellingen?error=ongeldig");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});
