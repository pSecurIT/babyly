import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockMarkCrossPromptSeen, mockReadGuestSession, mockPrisma } = vi.hoisted(() => {
  const mockMarkCrossPromptSeen = vi.fn();
  const mockReadGuestSession = vi.fn();
  const mockPrisma = {
    $transaction: vi.fn(),
    participant: {
      update: vi.fn(),
    },
    prediction: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    addressCard: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  return { mockMarkCrossPromptSeen, mockReadGuestSession, mockPrisma };
});

vi.mock("@/lib/csrf", () => ({
  csrfTokenFromForm: vi.fn(() => "valid-csrf-token"),
  validateCsrfToken: vi.fn().mockResolvedValue(true),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
}));

vi.mock("@/lib/session", () => ({
  markCrossPromptSeen: mockMarkCrossPromptSeen,
  readGuestSession: mockReadGuestSession,
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

import { submitAddressAction, submitPredictionAction } from "@/app/deelnemen/actions";

describe("business rules en flowafhandeling", () => {
  beforeEach(() => {
    mockReadGuestSession.mockReset();
    mockMarkCrossPromptSeen.mockReset();
    mockPrisma.$transaction.mockReset();
    mockPrisma.participant.update.mockReset();
    mockPrisma.prediction.findUnique.mockReset();
    mockPrisma.prediction.create.mockReset();
    mockPrisma.prediction.update.mockReset();
    mockPrisma.addressCard.findUnique.mockReset();
    mockPrisma.addressCard.create.mockReset();
    mockPrisma.addressCard.update.mockReset();
  });

  it("maakt een eerste voorspelling aan en stuurt een cross-prompt mee", async () => {
    mockReadGuestSession.mockResolvedValue({ sub: "participant-123", scope: "guest", exp: 9999999999 });

    const tx = {
      $executeRaw: vi.fn(),
      siteSetting: { findUnique: vi.fn().mockResolvedValue(null) },
      birthDetails: { findUnique: vi.fn().mockResolvedValue(null) },
      participant: {
        update: vi.fn().mockResolvedValue(undefined),
      },
      prediction: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(undefined),
      },
    };
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(tx));

    const formData = new FormData();
    formData.set("name", "Emma");
    formData.set("gender", "girl");
    formData.set("weightKg", "3.5");
    formData.set("heightCm", "52");
    formData.set("birthDate", "2026-09-15");
    formData.set("birthTime", "21:10");

    await expect(submitPredictionAction(formData)).rejects.toThrow(
      "/deelnemen/voorspelling/bedankt",
    );
    expect(tx.prediction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          participantId: "participant-123",
          predictedName: "Emma",
          gender: "girl",
          weightGrams: 3500,
          heightCm: 52,
        }),
      }),
    );
    expect(mockMarkCrossPromptSeen).toHaveBeenCalledWith("predictionToAddress");
    expect(tx.participant.update).not.toHaveBeenCalled();
  });

  it("laat meerdere wijzigingen toe zolang de deadline niet is verstreken", async () => {
    mockReadGuestSession.mockResolvedValue({ sub: "participant-123", scope: "guest", exp: 9999999999 });

    const tx = {
      $executeRaw: vi.fn(),
      siteSetting: { findUnique: vi.fn().mockResolvedValue(null) },
      birthDetails: { findUnique: vi.fn().mockResolvedValue(null) },
      participant: {
        update: vi.fn().mockResolvedValue(undefined),
      },
      prediction: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(undefined),
        update: vi.fn().mockResolvedValue(undefined),
      },
    };
    mockPrisma.$transaction.mockImplementation(async (callback) => callback(tx));

    const formData = new FormData();
    formData.set("name", "Emma");
    formData.set("gender", "girl");
    formData.set("weightKg", "3.7");
    formData.set("heightCm", "54");
    formData.set("birthDate", "2026-09-16");
    formData.set("birthTime", "21:15");

    // First submission - creates prediction
    await expect(submitPredictionAction(formData)).rejects.toThrow(
      "/deelnemen/voorspelling/bedankt",
    );
    expect(tx.prediction.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ predictedName: "Emma" }),
    }));

    // Second submission - updates existing prediction
    tx.prediction.findUnique.mockResolvedValueOnce({ predictedName: "Emma" });
    await expect(submitPredictionAction(formData)).rejects.toThrow(
      "/deelnemen/voorspelling/bedankt",
    );
    expect(tx.prediction.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ predictedName: "Emma" }),
    }));
  });

  it("wijzigt een bestaand adres in plaats van een tweede adres aan te maken", async () => {
    mockReadGuestSession.mockResolvedValue({ sub: "participant-123", scope: "guest", exp: 9999999999 });
    mockPrisma.addressCard.findUnique.mockResolvedValue({ id: "address-1" });

    const formData = new FormData();
    formData.set("recipientName", "Jan Jansen");
    formData.set("street", "Kerkstraat");
    formData.set("houseNumber", "12A");
    formData.set("postalCode", "1234 AB");
    formData.set("city", "Utrecht");
    formData.set("country", "Nederland");

    await expect(submitAddressAction(formData)).rejects.toThrow(
      "/deelnemen/adres/bedankt",
    );
    expect(mockPrisma.addressCard.create).not.toHaveBeenCalled();
    expect(mockPrisma.addressCard.update).toHaveBeenCalledWith({
      where: { id: "address-1" },
      data: {
        recipientName: "Jan Jansen",
        street: "Kerkstraat",
        houseNumber: "12A",
        postalCode: "1234 AB",
        city: "Utrecht",
        country: "Nederland",
      },
    });
  });

  it("maakt een adres aan en stuurt naar de bedankpagina", async () => {
    mockReadGuestSession.mockResolvedValue({ sub: "participant-123", scope: "guest", exp: 9999999999 });
    mockPrisma.addressCard.findUnique.mockResolvedValue(null);
    mockPrisma.addressCard.create.mockResolvedValue(undefined);

    const formData = new FormData();
    formData.set("recipientName", "Jan Jansen");
    formData.set("street", "Kerkstraat");
    formData.set("houseNumber", "12A");
    formData.set("postalCode", "1234 AB");
    formData.set("city", "Utrecht");
    formData.set("country", "Nederland");

    await expect(submitAddressAction(formData)).rejects.toThrow(
      "/deelnemen/adres/bedankt",
    );
    expect(mockPrisma.addressCard.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ participantId: "participant-123" }),
    });
    expect(mockMarkCrossPromptSeen).toHaveBeenCalledWith("addressToPrediction");
  });
});
