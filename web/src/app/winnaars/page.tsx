import Link from "next/link";
import { getCsrfToken } from "@/lib/csrf";
import { readGuestSession } from "@/lib/session";
import { getWinners } from "@/lib/winners";
import { ScoreDetails, formatKg } from "@/components/ScoreDetails";
import { WinnerLookupForm } from "@/components/WinnerLookupForm";
import styles from "./winners.module.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function WinnersPage() {
  const session = await readGuestSession();
  const results = await getWinners({ participantId: session?.sub });

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <div className="baby-card p-6 sm:p-8">
        <Link href="/" className="baby-button-secondary px-4 py-2 text-sm">← Terug naar home</Link>
        <h1 className="mt-5 text-3xl font-extrabold text-[#234a37]">🏆 De uitslag</h1>
        {!results.published ? (
          <p className="mt-5 text-[#4f6a5d]">De uitslag is nog niet gepubliceerd.</p>
        ) : (
          <>
            {results.birth && (
              <section aria-labelledby="baby-details" className="mt-6 rounded-2xl border border-[#cfecc7] bg-white p-5">
                <h2 id="baby-details" className="text-xl font-bold text-[#234a37]">{results.birth.fullName}</h2>
                <dl className="mt-3 grid gap-3 text-[#3c594b] sm:grid-cols-2">
                  <div><dt className="text-sm font-bold text-[#2b4a3a]">Geslacht</dt><dd>{results.birth.gender === "boy" ? "Jongen" : "Meisje"}</dd></div>
                  <div><dt className="text-sm font-bold text-[#2b4a3a]">Geboortemoment</dt><dd>{results.birth.birthMoment}</dd></div>
                  <div><dt className="text-sm font-bold text-[#2b4a3a]">Gewicht</dt><dd>{formatKg(results.birth.weightGrams)} kg</dd></div>
                  <div><dt className="text-sm font-bold text-[#2b4a3a]">Lengte</dt><dd>{results.birth.heightCm} cm</dd></div>
                </dl>
              </section>
            )}
            {results.top.length === 0 ? (
              <section aria-labelledby="top-three">
                <h2 id="top-three" className="mt-8 text-xl font-bold text-[#234a37]">Top 3</h2>
                <p className="mt-4 text-[#4f6a5d]">Er zijn nog geen voorspellingen.</p>
              </section>
            ) : (
              <section className={styles.celebration} aria-labelledby="top-three">
                <div className={styles.confetti} aria-hidden="true">
                  {Array.from({ length: 24 }, (_, index) => <span key={index} className={styles.confettiPiece} />)}
                </div>
                <div className={styles.content}>
                  <h2 id="top-three" className="text-xl font-bold text-[#234a37]">Top 3 🎉</h2>
                  <p className="mt-2 text-sm text-[#4f6a5d]">Hoera voor onze voorspellers!</p>
                  <ol className="mt-4 space-y-3">
                    {results.top.map((entry) => {
                      const medal = entry.place === 1
                        ? { symbol: "🥇", label: "Gouden medaille", className: styles.gold }
                        : entry.place === 2
                          ? { symbol: "🥈", label: "Zilveren medaille", className: styles.silver }
                          : { symbol: "🥉", label: "Bronzen medaille", className: styles.bronze };
                      return (
                        <li key={entry.place} className={`${styles.winner} ${medal.className} rounded-2xl border p-5`}>
                          <span role="img" aria-label={medal.label} className={styles.medal}>{medal.symbol}</span>
                          <div>
                            <p className="mb-2 text-lg font-bold text-[#234a37]">{entry.name}</p>
                            <ScoreDetails result={entry} />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </section>
            )}
            {session && (
              <section className="mt-8 rounded-2xl border border-[#cfecc7] bg-white p-5">
                <h2 className="mb-3 text-lg font-bold text-[#234a37]">Jouw resultaat</h2>
                {results.personal ? <ScoreDetails result={results.personal} /> : <p className="text-[#4f6a5d]">Je hebt geen voorspelling ingevuld.</p>}
              </section>
            )}
            <WinnerLookupForm csrfToken={await getCsrfToken()} />
          </>
        )}
      </div>
    </main>
  );
}
