import type { Metadata } from 'next'
import Link from 'next/link'
import { PRICING_PLANS } from '@/lib/bindex/pricing'

export const metadata: Metadata = {
  title: 'Pricing | Bindex',
  description:
    'Start free for 6 containers in 1 home. Get lifetime access for a one-time introductory price of $19.99.',
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; ref?: string }>
}) {
  const { checkout, ref } = await searchParams
  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-14">
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-semibold underline">
            ← Back to Bindex
          </Link>
          <Link
            href="/"
            className="rounded-full bg-[#173f30] px-5 py-2 text-sm font-bold text-[#faf7e9]"
          >
            Open inventory
          </Link>
        </div>

        <header className="max-w-2xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#466153]">
            Bindex plans
          </p>
          <h1 className="text-5xl" style={{ fontFamily: 'Georgia, serif' }}>
            Choose your plan
          </h1>
          <p className="text-lg text-[#466153]">
            Start with one home, six containers, and one checklist for free.
          </p>
        </header>
        <div className="grid gap-5 sm:grid-cols-2">
          {PRICING_PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border p-6 bg-[#fffef8] ${
                plan.highlight ? 'border-2 border-[#173f30]' : 'border-[#173f30]/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{plan.name}</h2>
                {plan.badge && (
                  <span className="rounded-full bg-[#cce891] px-2.5 py-0.5 text-xs font-bold text-[#16392b]">
                    {plan.badge}
                  </span>
                )}
              </div>
              <div className="mt-3 text-3xl font-bold" style={{ fontFamily: 'Georgia, serif' }}>
                {plan.priceLabel}
              </div>
              <div className="text-xs text-[#466153]">{plan.cadenceLabel}</div>
              <p className="mt-3 text-sm text-[#466153]">{plan.summary}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {plan.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              {plan.id === 'free' ? (
                <Link className="mt-5 inline-block font-bold underline" href="/?signup=free">
                  Start free
                </Link>
              ) : checkout === 'owned' ? (
                <p role="status" className="mt-5 font-bold">
                  You already have lifetime access.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {checkout === 'unavailable' && (
                    <p
                      role="alert"
                      className="rounded-lg border-2 border-[#8b2d20] bg-[#fff0e8] p-3 text-sm font-semibold text-[#712317]"
                    >
                      Checkout is temporarily unavailable. Your plan hasn’t changed.
                      {ref && /^RC0[1-4]$/.test(ref) && (
                        <span className="block">Support reference {ref}</span>
                      )}
                    </p>
                  )}
                  <a
                    className="inline-block rounded-full bg-[#173f30] px-5 py-3 font-bold text-[#faf7e9]"
                    href="/api/bindex/checkout"
                  >
                    Get lifetime access
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
        <section className="space-y-2 text-sm">
          <h2 className="font-bold">Keep a copy of your photos</h2>
          <p>
            On both plans, we delete each media file one year after upload. Your inventory stays.
            Download a ZIP from Settings before files expire to keep your own archive.
          </p>
        </section>
      </div>
    </main>
  )
}
