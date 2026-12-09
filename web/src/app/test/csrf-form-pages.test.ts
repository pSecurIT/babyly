import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { mockPrisma, mockReadAdminSession, mockReadGuestSession } = vi.hoisted(() => ({
  mockPrisma: {
    participant: { count: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
    prediction: { count: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
    addressCard: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    customEmail: { findMany: vi.fn().mockResolvedValue([]) },
    siteSetting: { findUnique: vi.fn().mockResolvedValue(null) },
    birthDetails: { findUnique: vi.fn().mockResolvedValue(null) },
  },
  mockReadAdminSession: vi.fn(),
  mockReadGuestSession: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  getCsrfToken: vi.fn().mockResolvedValue("page-csrf-token"),
}));

vi.mock("@/lib/session", () => ({
  readAdminSession: mockReadAdminSession,
  readGuestSession: mockReadGuestSession,
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/app/deelnemen/actions", () => ({
  submitAddressAction: vi.fn(),
  submitPredictionAction: vi.fn(),
}));

vi.mock("@/app/admin/actions", () => ({
  clearBirthDetailsAction: vi.fn(),
  deleteParticipantAction: vi.fn(),
  purgeAllAction: vi.fn(),
  saveGiftListAction: vi.fn(),
  saveBankGiftAction: vi.fn(),
  saveBirthDetailsAction: vi.fn(),
  savePredictionDeadlineAction: vi.fn(),
  setWinnersPublicationAction: vi.fn(),
  setWinnersVisibilityAction: vi.fn(),
  resetPredictionAction: vi.fn(),
  clearPredictionsAction: vi.fn(),
  clearAddressesAction: vi.fn(),
  mailPredictionsCsvAction: vi.fn(),
  mailAddressesCsvAction: vi.fn(),
  resetAddressAction: vi.fn(),
  deleteAddressParticipantAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

import AdminAddressesPage from "@/app/admin/adressen/page";
import AdminLoginPage from "@/app/admin/login/page";
import AdminDashboardPage from "@/app/admin/page";
import AdminSettingsPage from "@/app/admin/instellingen/page";
import AdminEmailPage from "@/app/admin/email/page";
import AdminPredictionsPage from "@/app/admin/voorspellingen/page";
import Home from "@/app/page";
import AddressFormPage from "@/app/deelnemen/adres/formulier/page";
import PredictionFormPage from "@/app/deelnemen/voorspelling/formulier/page";

const guestSession = { sub: "participant-1", scope: "guest" as const, exp: 9999999999 };
const adminSession = { sub: "admin@example.com", scope: "admin" as const, exp: 9999999999 };

function csrfFormCount(html: string) {
  return (html.match(/name="csrfToken"/g) ?? []).length;
}

function findPageFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return findPageFiles(path);
    }
    return entry.name === "page.tsx" ? [path] : [];
  });
}

async function renderPages() {
  mockReadGuestSession.mockResolvedValue(null);
  const home = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));

  mockReadAdminSession.mockResolvedValue(null);
  const adminLogin = renderToStaticMarkup(await AdminLoginPage({ searchParams: Promise.resolve({}) }));

  mockReadGuestSession.mockResolvedValue(guestSession);
    mockPrisma.participant.findUnique.mockResolvedValue({ name: "Emma" });
    mockPrisma.prediction.findUnique.mockResolvedValue({ 
      predictedName: "Emma",
      gender: "girl",
      weightGrams: 3500,
      heightCm: 52,
      predictedBirthAt: new Date("2026-09-15T21:10:00Z"),
    });
  const prediction = renderToStaticMarkup(await PredictionFormPage({ searchParams: Promise.resolve({}) }));
    mockPrisma.addressCard.findUnique.mockResolvedValue(null);
    const address = renderToStaticMarkup(await AddressFormPage({ searchParams: Promise.resolve({}) }));

  mockReadAdminSession.mockResolvedValue(adminSession);
  mockPrisma.participant.count.mockResolvedValue(0);
  mockPrisma.participant.findMany.mockResolvedValue([]);
  mockPrisma.prediction.findMany.mockResolvedValue([{
    id: "prediction-1",
    participantId: "participant-1",
    predictedName: "Emma",
    gender: "girl",
    weightGrams: 3500,
    heightCm: 52,
    predictedBirthAt: new Date("2026-09-15T21:10:00Z"),
    createdAt: new Date("2026-08-01T10:00:00Z"),
    updatedAt: new Date("2026-08-01T10:00:00Z"),
    participant: { name: "Emma", email: "emma@example.com" },
  }]);
  mockPrisma.addressCard.findMany.mockResolvedValue([{
    id: "address-1",
    participantId: "participant-1",
    recipientName: "Emma",
    street: "Straat",
    houseNumber: "1",
    postalCode: "1234AB",
    city: "Stad",
    country: "Nederland",
    createdAt: new Date("2026-08-01T10:00:00Z"),
    participant: { name: "Emma", email: "emma@example.com" },
  }]);
  mockPrisma.addressCard.count.mockResolvedValue(0);
  const admin = renderToStaticMarkup(await AdminDashboardPage());
  const adminSettings = renderToStaticMarkup(await AdminSettingsPage({ searchParams: Promise.resolve({}) }));
  const adminPredictions = renderToStaticMarkup(
    await AdminPredictionsPage({ searchParams: Promise.resolve({}) }),
  );
  const adminAddresses = renderToStaticMarkup(await AdminAddressesPage({ searchParams: Promise.resolve({}) }));

  mockPrisma.participant.findMany.mockResolvedValue([]);
  const adminEmail = renderToStaticMarkup(await AdminEmailPage({ searchParams: Promise.resolve({}) }));

  return { home, adminLogin, prediction, address, admin, adminSettings, adminPredictions, adminAddresses, adminEmail };
}

describe("CSRF-dekking van paginaformulieren", () => {
  it("vindt automatisch nieuwe formulierpagina's en controleert hun token", () => {
    const appDirectory = join(__dirname, "..");
    const pageFiles = findPageFiles(appDirectory);
    const formPages = pageFiles.filter((file) => readFileSync(file, "utf8").includes("<form"));

    expect(formPages.length).toBeGreaterThan(0);

    for (const file of formPages) {
      const source = readFileSync(file, "utf8");
      const formCount = (source.match(/<form\b/g) ?? []).length;
      const tokenFieldCount = (source.match(/name="csrfToken"/g) ?? []).length;

      expect(source, relative(appDirectory, file)).toContain("getCsrfToken");
      expect(tokenFieldCount, `${relative(appDirectory, file)} token fields`).toBe(formCount);
    }
  });

  it("stuurt het CSRF-token mee in het verzendformulier van e-mails", () => {
    const source = readFileSync(join(__dirname, "../../components/admin/SendEmailForm.tsx"), "utf8");
    expect((source.match(/<form\b/g) ?? []).length).toBe((source.match(/name="csrfToken"/g) ?? []).length);
  });

  it("voegt aan elk muterend formulier een server-token toe", async () => {
    const pages = await renderPages();
    const expectedFormCounts = {
      home: 1,
      adminLogin: 1,
      prediction: 1,
      address: 1,
      admin: 0,
      adminSettings: 7,
      adminPredictions: 4,
      adminAddresses: 4,
      adminEmail: 0,
    };

    for (const [page, html] of Object.entries(pages)) {
      expect(csrfFormCount(html), `${page} CSRF-form count`).toBe(expectedFormCounts[page as keyof typeof expectedFormCounts]);
      const csrfTokenMatches = html.match(/value="page-csrf-token"/g);
      expect(csrfTokenMatches?.length ?? 0, `${page} CSRF token count`).toBe(expectedFormCounts[page as keyof typeof expectedFormCounts]);
    }
  });

  it("toont statistieken zonder formulieren op het dashboard en verplaatst de instellingen", async () => {
    const { admin, adminSettings } = await renderPages();
    expect(admin).toContain("Deelnemers");
    expect(admin).toContain('href="/admin/instellingen"');
    expect(admin).not.toContain("<form");
    for (const heading of ["Sluitingsdatum voorspellingen", "Geboortegegevens bevestigen", "Geboortelijst", "Geldcadeau", "Gevarenzone"]) {
      expect(admin).not.toContain(heading);
      expect(adminSettings).toContain(heading);
    }
    expect(adminSettings).toContain('href="/admin"');
  });

  it("toont opgeslagen waarden en meldingen op de instellingenpagina", async () => {
    mockReadAdminSession.mockResolvedValue(adminSession);
    mockPrisma.siteSetting.findUnique.mockResolvedValueOnce({
      giftListUrl: "https://example.com/lijst",
      bankAccount: "BE123",
      bankMessage: "Bedankt",
      predictionDeadline: null,
      predictionDeadlineConfigured: true,
    });
    const html = renderToStaticMarkup(await AdminSettingsPage({
      searchParams: Promise.resolve({ giftList: "saved", birthDetails: "invalid", error: "ongeldig" }),
    }));
    expect(html).toContain('value="https://example.com/lijst"');
    expect(html).toContain('value="BE123"');
    expect(html).toContain("De geboortelijst is opgeslagen.");
    expect(html).toContain("Controleer of alle geboortegegevens");
    expect(html).toContain("Ongeldig verzoek.");
  });

  it("toont de bevestigde verwijderactie alleen als geboortegegevens bestaan", async () => {
    await renderPages();
    mockPrisma.birthDetails.findUnique.mockResolvedValue({
      name: "Emma", lastName: "Jansen", gender: "girl", weightGrams: 3500, heightCm: 50, birthAt: new Date("2026-09-15T10:00:00Z"),
    });
    const html = renderToStaticMarkup(await AdminSettingsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("VERWIJDER GEBOORTEGEGEVENS");
    expect(html).toContain("Geboortegegevens verwijderen");
    expect(html).toContain("Voornaam");
    expect(html).toContain("Achternaam");
    expect(html).toContain('name="lastName"');
    expect(html).toContain('value="Jansen"');
    expect(csrfFormCount(html)).toBe(8);
    mockPrisma.birthDetails.findUnique.mockResolvedValue(null);
    const withoutBirth = renderToStaticMarkup(await AdminSettingsPage({ searchParams: Promise.resolve({}) }));
    expect(withoutBirth).not.toContain("Geboortegegevens verwijderen");
  });
});