import type { Metadata } from 'next'
import Link from 'next/link'
import { PRICING_PLANS } from '@/lib/trellis/pricing'

export const metadata: Metadata = {
  title: 'Pricing | Trellis Garden Planner',
  description:
    'Start free for 5 plants in 1 garden. Upgrade anytime for $2.99/mo, $24.99/yr, or $59.99 lifetime.',
}

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-14">
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-semibold underline">
            ← Back to Trellis
          </Link>
          <Link
            href="/#planner"
            className="rounded-full bg-[#173f30] px-5 py-2 text-sm font-bold text-[#faf7e9]"
          >
            Open web planner
          </Link>
        </div>

        <header className="max-w-2xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#466153]">
            Simple garden plans
          </p>
          <h1 className="text-5xl" style={{ fontFamily: 'Georgia, serif' }}>
            Grow at your pace
          </h1>
          <p className="text-lg text-[#466153]">
            Free for one garden and up to five distinct plants. Upgrade for unlimited beds,
            succession schedules, and multi-season history.
          </p>
        </header>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
