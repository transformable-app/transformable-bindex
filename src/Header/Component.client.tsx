'use client'
import Link from 'next/link'
import React from 'react'
import { SearchIcon } from 'lucide-react'

import type { Header } from '@/payload-types'

import { Logo } from '@/components/Logo/Logo'
import { Media } from '@/components/Media'
import { ThemeSelector } from '@/providers/Theme/ThemeSelector'
import { HeaderNav } from './Nav'

interface HeaderClientProps {
  data: Header
}

export const HeaderClient: React.FC<HeaderClientProps> = ({ data }) => {
  return (
    <header className="w-full relative z-20">
      <div className="w-full bg-[hsl(var(--header-background))] text-[hsl(var(--header-foreground))]">
        <div className="container py-8 flex flex-col md:flex-row md:justify-between items-center gap-4 [&_.text-foreground]:text-[hsl(var(--header-foreground))]">
          <Link href="/" className="flex justify-center md:justify-start">
            {data?.logo && typeof data.logo === 'object' ? (
              <Media
                resource={data.logo}
                imgClassName="max-w-[9.375rem] w-full h-[34px]"
                placeholder="empty"
                priority
                loading="eager"
              />
            ) : (
              <Logo />
            )}
          </Link>
          <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
            <HeaderNav data={data} />
            <div className="flex items-center gap-4 flex-shrink-0">
              <Link href="/search" title="Search">
                <span className="sr-only">Search</span>
                <SearchIcon className="w-5 h-5 text-[hsl(var(--header-foreground))]" />
              </Link>
              <ThemeSelector />
            </div>
          </div>
        </div>
      </div>
      <div className="w-full h-2.5 bg-[hsl(var(--header-accent)/0.8)]" aria-hidden />
    </header>
  )
}
