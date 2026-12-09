"use client";

import { useState } from "react";
import { ScoreDetails } from "@/components/ScoreDetails";
import type { PersonalResult } from "@/lib/winner-scoring";

export function WinnerLookupForm({ csrfToken }: { csrfToken: string }) {
  const [result, setResult] = useState<PersonalResult | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setResult(null);
    setMessage("");
    try {
      const response = await fetch("/api/winnaars/opzoeken", {
        method: "POST",
        body: new FormData(event.currentTarget),
        cache: "no-store",
      });
      const data: { result?: PersonalResult | null; error?: string } = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Opzoeken is mislukt. Probeer het opnieuw.");
      } else if (data.result) {
        setResult(data.result);
      } else {
        setMessage("Geen voorspelling gevonden voor dit e-mailadres.");
      }
    } catch {
      setMessage("Opzoeken is mislukt. Controleer je verbinding en probeer opnieuw.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
      <h2 className="text-lg font-bold text-[#234a37]">Zoek je plaats</h2>
      <p className="mt-2 text-sm text-[#4f6a5d]">
        Je e-mailadres wordt niet geverifieerd. Iedereen die een e-mailadres kent, kan de bijbehorende plaats, punten en voorspelling opzoeken.
      </p>
      <form action="/api/winnaars/opzoeken" method="post" onSubmit={submit} className="mt-4 space-y-3">
        <input type="hidden" name="csrfToken" value={csrfToken} />
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-[#2b4a3a]">E-mailadres</span>
          <input required type="email" name="email" maxLength={320} className="baby-input" />
        </label>
        <button type="submit" disabled={pending} className="baby-button-secondary px-5 py-3 disabled:opacity-40">
          {pending ? "Bezig met zoeken..." : "Zoek mijn plaats"}
        </button>
      </form>
      {message && <p role="status" className="mt-4 text-sm text-[#4f6a5d]">{message}</p>}
      {result && <div className="mt-4"><ScoreDetails result={result} /></div>}
    </section>
  );
}
