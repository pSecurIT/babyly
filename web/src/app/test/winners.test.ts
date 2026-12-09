import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getWinners: vi.fn(), readGuestSession: vi.fn(), isValidCsrfToken: vi.fn(), rateLimit: vi.fn(),
}));
vi.mock("@/lib/winners", () => ({ getWinners: mocks.getWinners }));
vi.mock("@/lib/session", () => ({ readGuestSession: mocks.readGuestSession }));
vi.mock("@/lib/csrf", () => ({
  getCsrfToken: vi.fn().mockResolvedValue("csrf-token"),
  isValidCsrfToken: mocks.isValidCsrfToken,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));

import WinnersPage from "@/app/winnaars/page";
import { POST } from "@/app/api/winnaars/opzoeken/route";
import styles from "@/app/winnaars/winners.module.css";

const personal = {
  place: 4,
  total: 250,
  breakdown: { name: 100, gender: 50, weight: 40, height: 30, time: 30 },
  comparison: {
    actual: { name: "Emma", gender: "girl" as const, weightGrams: 3006, heightCm: 50, birthMoment: "10-09-2026 12:00 UTC+00:00" },
    predicted: { name: "Emma", gender: "girl" as const, weightGrams: 4006, heightCm: 70, birthMoment: "11-09-2026 08:00 UTC+00:00" },
    fullHoursDifference: 20,
  },
};
const top = [{ ...personal, place: 1, name: "Winner" }];

function request(email: string, csrfToken = "valid") {
  const form = new FormData();
  form.set("email", email);
  form.set("csrfToken", csrfToken);
  return new NextRequest("http://localhost:3000/api/winnaars/opzoeken", {
    method: "POST", body: form, headers: { cookie: "baby_csrf=valid", "x-forwarded-for": "127.0.0.1" },
  });
}

describe("winners page and lookup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getWinners.mockResolvedValue({ published: true, top, personal });
    mocks.readGuestSession.mockResolvedValue(null);
    mocks.isValidCsrfToken.mockReturnValue(true);
    mocks.rateLimit.mockReturnValue({ allowed: true, retryAfterSeconds: 30 });
  });

  it("shows a public top three, closed breakdown and no private data", async () => {
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain("Winner");
    expect(html).toContain("250 punten");
    expect(html).toContain("<details");
    expect(html).not.toContain("<details open");
    expect(html).not.toContain("Jouw resultaat");
    expect(html).not.toContain("participant-");
    expect(html).toContain('method="post"');
  });

  it("explains actual and guessed values, whole-unit deductions and zero-point floors", async () => {
    const example = {
      ...personal,
      place: 1,
      breakdown: { name: 0, gender: 0, weight: 46, height: 0, time: 0 },
      comparison: {
        ...personal.comparison,
        predicted: { ...personal.comparison.predicted, name: "Noor", gender: "boy", weightGrams: 3500, heightCm: 110 },
        fullHoursDifference: 52,
      },
    };
    mocks.getWinners.mockResolvedValue({ published: true, top: [{ ...example, name: "Winner" }], personal: example });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain("Echt: Emma");
    expect(html).toContain("Gegokt: Noor");
    expect(html).toContain("Echt: Meisje");
    expect(html).toContain("Gegokt: Jongen");
    expect(html).toContain("Echt: 3,006 kg");
    expect(html).toContain("Gegokt: 3,5 kg");
    expect(html).toContain("Verschil: 494 gram");
    expect(html).toContain("50 − 4 = 46 punten");
    expect(html).toContain("max(0, 50 − 60) = 0 punten");
    expect(html).toContain("max(0, 50 − 52) = 0 punten");
    expect(html).toContain("10-09-2026 12:00 UTC+00:00");
    expect(html).toContain("volledige uren");
    expect(html).toContain("baby-button-secondary");
  });

  it("shows the full baby details when published and hides them otherwise", async () => {
    mocks.getWinners.mockResolvedValue({
      published: true,
      birth: { fullName: "Emma Peeters", gender: "girl", weightGrams: 3006, heightCm: 50, birthMoment: "10-09-2026 12:00 UTC+00:00" },
      top, personal: null,
    });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain("Emma Peeters");
    expect(html).toContain("Meisje");
    expect(html).toContain("3,006 kg");
    expect(html).toContain("50 cm");
    expect(html).toContain("10-09-2026 12:00 UTC+00:00");

    mocks.getWinners.mockResolvedValue({ published: false, birth: null, top: [], personal: null });
    expect(renderToStaticMarkup(await WinnersPage())).not.toContain("Emma Peeters");
  });

  it("shows only place and points without score explanation when no comparison is provided", async () => {
    const bare = { place: 1, total: 250, breakdown: personal.breakdown };
    mocks.getWinners.mockResolvedValue({ published: true, birth: null, top: [{ ...bare, name: "Winner" }], personal: null });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain("250 punten");
    expect(html).not.toContain("<details");
    expect(html).not.toContain("Punten bekijken");
  });

  it("shows the appropriate medals for the available winners", async () => {
    mocks.getWinners.mockResolvedValue({
      published: true,
      top: [
        { ...personal, place: 1, name: "Eerste" },
        { ...personal, place: 2, name: "Tweede" },
        { ...personal, place: 3, name: "Derde" },
      ],
      personal: null,
    });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain('aria-label="Gouden medaille"');
    expect(html).toContain('aria-label="Zilveren medaille"');
    expect(html).toContain('aria-label="Bronzen medaille"');
    expect(html).toContain(`class="${styles.confetti}" aria-hidden="true"`);

    mocks.getWinners.mockResolvedValue({ published: true, top: top.slice(0, 1), personal: null });
    const partial = renderToStaticMarkup(await WinnersPage());
    expect(partial).toContain('aria-label="Gouden medaille"');
    expect(partial).not.toContain('aria-label="Zilveren medaille"');
    expect(partial).not.toContain('aria-label="Bronzen medaille"');
  });

  it("does not show festive decoration for empty or unpublished results", async () => {
    for (const published of [true, false]) {
      mocks.getWinners.mockResolvedValue({ published, top: [], personal: null });
      const html = renderToStaticMarkup(await WinnersPage());
      expect(html).not.toContain(`class="${styles.confetti}"`);
      expect(html).not.toContain('aria-label="Gouden medaille"');
    }
  });

  it("shows personal results only for the logged-in participant", async () => {
    mocks.readGuestSession.mockResolvedValue({ sub: "participant-4" });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(mocks.getWinners).toHaveBeenCalledWith({ participantId: "participant-4" });
    expect(html).toContain("Jouw resultaat");
    expect(html).toContain("Plaats 4");
    mocks.getWinners.mockResolvedValueOnce({ published: true, top: [], personal: null });
    const empty = renderToStaticMarkup(await WinnersPage());
    expect(empty).toContain("Er zijn nog geen voorspellingen");
    expect(empty).toContain("Je hebt geen voorspelling ingevuld");
  });

  it("hides results and lookup when unpublished", async () => {
    mocks.getWinners.mockResolvedValue({ published: false, top: [], personal: null });
    const html = renderToStaticMarkup(await WinnersPage());
    expect(html).toContain("nog niet gepubliceerd");
    expect(html).not.toContain("Zoek je plaats");
  });

  it("validates and normalizes email, and returns only the personal score without caching", async () => {
    const response = await POST(request("  USER@example.com "));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ result: personal });
    expect(mocks.getWinners).toHaveBeenCalledWith({ email: "user@example.com" });
    mocks.getWinners.mockResolvedValueOnce({ published: true, top, personal: null });
    expect(await (await POST(request("nobody@example.com"))).json()).toEqual({ result: null });
  });

  it("rejects invalid input, CSRF, rate-limited and unpublished requests", async () => {
    expect((await POST(request("not-an-email"))).status).toBe(400);
    expect(mocks.getWinners).not.toHaveBeenCalled();
    mocks.isValidCsrfToken.mockReturnValueOnce(false);
    expect((await POST(request("a@example.com"))).status).toBe(403);
    mocks.rateLimit.mockReturnValueOnce({ allowed: false, retryAfterSeconds: 30 });
    const limited = await POST(request("a@example.com"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("30");
    mocks.getWinners.mockResolvedValueOnce({ published: false, top: [], personal: null });
    expect((await POST(request("a@example.com"))).status).toBe(404);
  });
});
