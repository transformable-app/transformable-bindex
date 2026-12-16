'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { Input } from '@/components/ui/input'
import type { PlantSeed } from '@/lib/trellis/plantData'

const TYPES = ['all', 'vegetable', 'herb', 'flower', 'fruit', 'shrub'] as const

export function PlantsDirectory({ plants }: { plants: PlantSeed[] }) {
  const [query, setQuery] = useState('')
  const [selectedType, setSelectedType] = useState<(typeof TYPES)[number]>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return plants.filter((plant) => {
      if (selectedType !== 'all' && plant.type !== selectedType) return false
      if (!q) return true
      return (
        plant.name.toLowerCase().includes(q) ||
        plant.botanicalName.toLowerCase().includes(q) ||
        plant.summary.toLowerCase().includes(q)
      )
    })
  }, [plants, query, selectedType])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 50+ crops, herbs, and flowers…"
          aria-label="Search plant library"
          className="max-w-md bg-[#fffef8] border-[#173f30]/20"
        />
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedType(t)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${
                selectedType === t
                  ? 'bg-[#173f30] text-[#faf7e9]'
                  : 'border border-[#173f30]/25 bg-[#fffef8] text-[#173f30]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((plant) => (
          <Link
            key={plant.slug}
            href={`/plants/${plant.slug}`}
            className="group rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-5 transition hover:border-[#173f30]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-3xl" aria-hidden="true">
                {plant.icon}
              </span>
              <span className="rounded-full bg-[#cce891] px-2.5 py-0.5 text-xs font-bold capitalize text-[#16392b]">
                {plant.type}
              </span>
            </div>
            <h2
              className="mt-3 text-xl font-semibold text-[#173f30] group-hover:underline"
              style={{ fontFamily: 'Georgia, serif' }}
            >
              {plant.name}
            </h2>
            <p className="text-xs italic text-[#466153]">{plant.botanicalName}</p>
            <p className="mt-2 text-sm text-[#173f30]/80">
              {plant.sunlight === 'full-sun' ? 'Full sun' : 'Partial sun'} · {plant.spacingIn} in
              spacing · {plant.daysToMaturityMin}–{plant.daysToMaturityMax} days
            </p>
            <p className="mt-2 line-clamp-2 text-sm text-[#466153]">{plant.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
