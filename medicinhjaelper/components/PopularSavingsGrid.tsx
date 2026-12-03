import Link from "next/link";
import { ArrowRight, PiggyBank } from "lucide-react";
import { POPULAR_MEDICINES, fetchTopSavingGroup } from "@/lib/popular";
import { formatKr, formatPercent } from "@/lib/utils";

export async function PopularSavingsGrid() {
  const items = await Promise.all(
    POPULAR_MEDICINES.map(async (m) => ({
      ...m,
      group: await fetchTopSavingGroup(m.search),
    })),
  );

  const withSavings = items.filter(
    (i): i is typeof i & { group: NonNullable<typeof i.group> } =>
      i.group !== null,
  );

  if (withSavings.length === 0) return null;

  return (
    <section className="container-page pb-16">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-ink sm:text-3xl">
          Hvor du kan spare mest
        </h2>
        <p className="mt-1 text-ink-muted">
          Ofte købt medicin hvor der er stor prisforskel mellem
          originalpræparat og generiske alternativer. Priserne opdateres hver
          14. dag.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {withSavings.map((item) => (
          <li key={item.key}>
            <Link
              href={`/soeg?q=${encodeURIComponent(item.search)}`}
              className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-lift focus:outline-none focus:ring-4 focus:ring-brand-200"
            >
              <h3 className="text-xl font-semibold text-ink group-hover:text-brand-700">
                {item.titel}
              </h3>
              <p className="mt-1 text-ink-muted">{item.indikation}</p>
              <div className="mt-4 self-start">
                <span className="inline-flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-brand-800">
                  <PiggyBank className="size-4" aria-hidden />
                  <span className="text-sm font-semibold">
                    Spar op til{" "}
                    {formatKr(item.group.maxBesparelseKr, { whole: true })}
                    {item.group.besparelseProcent
                      ? ` (${formatPercent(item.group.besparelseProcent)})`
                      : ""}
                  </span>
                </span>
              </div>
              <div className="mt-auto flex items-center gap-1 pt-4 text-sm font-medium text-brand-700">
                Se alternativer
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PopularSavingsSkeleton() {
  return (
    <section className="container-page pb-16" aria-hidden>
      <div className="mb-6">
        <div className="h-8 w-64 animate-pulse rounded bg-line" />
        <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-line" />
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i}>
            <div className="h-40 animate-pulse rounded-2xl bg-line" />
          </li>
        ))}
      </ul>
    </section>
  );
}
