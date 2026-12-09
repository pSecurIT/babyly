import { NextRequest, NextResponse } from "next/server";
import { isValidCsrfToken } from "@/lib/csrf";
import { rateLimit } from "@/lib/rate-limit";
import { adminAccessRequestSchema } from "@/lib/validation";
import { getWinners } from "@/lib/winners";

const headers = { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache", "Referrer-Policy": "no-referrer" };

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = rateLimit(`winners:${ip}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Te veel zoekopdrachten. Probeer het later opnieuw." }, {
      status: 429, headers: { ...headers, "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Ongeldige aanvraag." }, { status: 400, headers });
  }
  const token = formData.get("csrfToken");
  if (!isValidCsrfToken(typeof token === "string" ? token : null, request.cookies.get("baby_csrf")?.value)) {
    return NextResponse.json({ error: "Ongeldige aanvraag. Vernieuw de pagina en probeer opnieuw." }, { status: 403, headers });
  }
  const parsed = adminAccessRequestSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return NextResponse.json({ error: "Vul een geldig e-mailadres in." }, { status: 400, headers });
  }
  const results = await getWinners({ email: parsed.data.email });
  if (!results.published) {
    return NextResponse.json({ error: "De uitslag is nog niet gepubliceerd." }, { status: 404, headers });
  }
  return NextResponse.json({ result: results.personal }, { headers });
}
