import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { mockPrisma, mockAdmin, mockGuest, mockCsrf } = vi.hoisted(() => ({
  mockPrisma: {
    siteSetting: { findUnique: vi.fn(), upsert: vi.fn() },
    birthDetails: { findUnique: vi.fn() },
    participant: { findUnique: vi.fn() },
    prediction: { findUnique: vi.fn() },
    addressCard: { findUnique: vi.fn() },
  },
  mockAdmin: vi.fn(),
  mockGuest: vi.fn(),
  mockCsrf: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/session", () => ({ readAdminSession: mockAdmin, readGuestSession: mockGuest }));
vi.mock("@/lib/csrf", () => ({
  getCsrfToken: vi.fn().mockResolvedValue("token"),
  csrfTokenFromForm: vi.fn(() => "token"),
  validateCsrfToken: mockCsrf,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  redirect: (path: string) => { throw new Error(`redirect:${path}`); },
}));

import { saveBankGiftAction, saveGiftListAction } from "@/app/admin/actions";
import Home from "@/app/page";
import AddressThanksPage from "@/app/deelnemen/adres/bedankt/page";
import PredictionThanksPage from "@/app/deelnemen/voorspelling/bedankt/page";

const url = "https://example.com/lijst?id=123";

function form(value: string) {
  const data = new FormData();
  data.set("giftListUrl", value);
  return data;
}

function bankForm(account: string, message: string) {
  const data = new FormData();
  data.set("bankAccount", account);
  data.set("bankMessage", message);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mockAdmin.mockResolvedValue({ sub: "admin", scope: "admin" });
  mockGuest.mockResolvedValue({ sub: "participant", scope: "guest" });
  mockCsrf.mockResolvedValue(true);
  mockPrisma.participant.findUnique.mockResolvedValue({ name: "Emma" });
  mockPrisma.prediction.findUnique.mockResolvedValue({ id: "prediction" });
  mockPrisma.addressCard.findUnique.mockResolvedValue({ id: "address" });
});

describe("geboortelijst beheren", () => {
  it("slaat een geldige link op en kan die blijvend leegmaken", async () => {
    await expect(saveGiftListAction(form(` ${url} `))).rejects.toThrow("redirect:/admin/instellingen?giftList=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith({
      where: { id: "singleton" },
      create: { id: "singleton", giftListUrl: url },
      update: { giftListUrl: url },
    });

    await expect(saveGiftListAction(form(""))).rejects.toThrow("redirect:/admin/instellingen?giftList=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith({
      where: { id: "singleton" },
      create: { id: "singleton", giftListUrl: null },
      update: { giftListUrl: null },
    });
  });

  it.each(["javascript:alert(1)", "//example.com", "https://", "https://user:pass@example.com", `https://example.com/${"a".repeat(2048)}`, "https://example.com/<script>"])(
    "weigert ongeldige link %s zonder de instelling te wijzigen",
    async (value) => {
      await expect(saveGiftListAction(form(value))).rejects.toThrow("redirect:/admin/instellingen?giftList=invalid");
      expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
    },
  );

  it("weigert opslaan zonder adminsessie of geldig CSRF-token", async () => {
    mockAdmin.mockResolvedValueOnce(null);
    await expect(saveGiftListAction(form(url))).rejects.toThrow("redirect:/admin/login");
    mockCsrf.mockResolvedValueOnce(false);
    await expect(saveGiftListAction(form(url))).rejects.toThrow("redirect:/admin/instellingen?giftList=csrf");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
  });
});

describe("geldcadeau beheren", () => {
  it("slaat rekeningnummer en tekst op en bewaart de tekst bij leegmaken", async () => {
    await expect(saveBankGiftAction(bankForm(" BE00 0000 0000 0000 ", " Een cadeautje ")))
      .rejects.toThrow("redirect:/admin/instellingen?bankGift=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith({
      where: { id: "singleton" },
      create: { id: "singleton", bankAccount: "BE00 0000 0000 0000", bankMessage: "Een cadeautje" },
      update: { bankAccount: "BE00 0000 0000 0000", bankMessage: "Een cadeautje" },
    });
    await expect(saveBankGiftAction(bankForm("  ", "Een cadeautje")))
      .rejects.toThrow("redirect:/admin/instellingen?bankGift=saved");
    expect(mockPrisma.siteSetting.upsert).toHaveBeenLastCalledWith({
      where: { id: "singleton" },
      create: { id: "singleton", bankAccount: null, bankMessage: "Een cadeautje" },
      update: { bankAccount: null, bankMessage: "Een cadeautje" },
    });
  });

  it.each([
    ["BE00 0000", ""],
    ["<script>", "Een cadeautje"],
    ["BE00 0000", "x".repeat(301)],
    ["x".repeat(101), "Een cadeautje"],
  ])("weigert ongeldige invoer zonder iets op te slaan", async (account, message) => {
    await expect(saveBankGiftAction(bankForm(account, message))).rejects.toThrow("redirect:/admin/instellingen?bankGift=invalid");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
  });

  it("weigert opslaan zonder adminsessie of geldig CSRF-token", async () => {
    mockAdmin.mockResolvedValueOnce(null);
    await expect(saveBankGiftAction(bankForm("BE00", "Een cadeautje"))).rejects.toThrow("redirect:/admin/login");
    mockCsrf.mockResolvedValueOnce(false);
    await expect(saveBankGiftAction(bankForm("BE00", "Een cadeautje"))).rejects.toThrow("redirect:/admin/instellingen?bankGift=csrf");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
  });
});

describe("geboortelijst voor gasten", () => {
  it.each([url, null])("toont de link op alle drie pagina's alleen indien ingesteld: %s", async (configuredUrl) => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue({ giftListUrl: configuredUrl });
    const pages = [
      renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) })),
      renderToStaticMarkup(await PredictionThanksPage()),
      renderToStaticMarkup(await AddressThanksPage()),
    ];
    for (const html of pages) {
      if (configuredUrl) {
        expect(html).toContain(`href="${url}"`);
        expect(html).toContain('target="_blank" rel="noopener noreferrer"');
        expect(html).toContain("Geboortelijst bekijken");
      } else {
        expect(html).not.toContain("Geboortelijst bekijken");
        expect(html).not.toContain("Wil je ons kleintje verwennen?");
      }
    }
    expect(pages[1]).toContain("/deelnemen/adres/formulier");
    expect(pages[2]).toContain("/deelnemen/voorspelling/formulier");
    if (configuredUrl) {
      expect(pages[1]).toContain("Wil je ons kleintje verwennen?");
      expect(pages[2]).toContain("Wil je ons kleintje verwennen?");
    }
  });

  it("toont of leest de geboortelijst niet zonder gastsessie", async () => {
    mockGuest.mockResolvedValue(null);
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain("Geboortelijst bekijken");
    await expect(PredictionThanksPage()).rejects.toThrow("redirect:/?auth=1");
    await expect(AddressThanksPage()).rejects.toThrow("redirect:/?auth=1");
    expect(mockPrisma.siteSetting.findUnique).toHaveBeenCalledOnce();
    expect(mockPrisma.siteSetting.findUnique).toHaveBeenCalledWith({ where: { id: "singleton" }, select: { winnersPublished: true } });
  });

  it("verbergt de link wanneer de instelling nog niet bestaat", async () => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue(null);
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain("Geboortelijst bekijken");
  });

  it("leidt naar het formulier terug als de inzending ontbreekt", async () => {
    mockPrisma.prediction.findUnique.mockResolvedValue(null);
    mockPrisma.addressCard.findUnique.mockResolvedValue(null);
    await expect(PredictionThanksPage()).rejects.toThrow("redirect:/deelnemen/voorspelling/formulier");
    await expect(AddressThanksPage()).rejects.toThrow("redirect:/deelnemen/adres/formulier");
    expect(mockPrisma.siteSetting.findUnique).not.toHaveBeenCalled();
  });
});

describe("geldcadeau voor gasten", () => {
  it("toont de eigen tekst en het rekeningnummer onder de geboortelijstknop", async () => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue({
      giftListUrl: url,
      bankAccount: "BE00 0000 0000 0000",
      bankMessage: "Een eigen bericht:",
    });
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Een eigen bericht:");
    expect(html).toContain("BE00 0000 0000 0000");
    expect(html.indexOf("Geboortelijst bekijken")).toBeLessThan(html.indexOf("Een eigen bericht:"));
  });

  it("toont het rekeningnummer ook zonder geboortelijst en gebruikt de standaardtekst", async () => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue({
      giftListUrl: null,
      bankAccount: "BE00",
      bankMessage: null,
    });
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain("Geboortelijst bekijken");
    expect(html).toContain("Wil je liever een centje geven");
    expect(html).toContain("BE00");
  });

  it("verbergt de volledige tekst als het rekeningnummer niet is ingevuld", async () => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue({
      giftListUrl: url,
      bankAccount: null,
      bankMessage: "Een eigen bericht:",
    });
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Geboortelijst bekijken");
    expect(html).not.toContain("Een eigen bericht:");
  });

  it("toont de gegevens niet zonder gastsessie", async () => {
    mockGuest.mockResolvedValue(null);
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain("rekeningnummer");
    expect(mockPrisma.siteSetting.findUnique).toHaveBeenCalledOnce();
    expect(mockPrisma.siteSetting.findUnique).toHaveBeenCalledWith({ where: { id: "singleton" }, select: { winnersPublished: true } });
  });
});
