import clsx from 'clsx'
import React from 'react'

import { TrellisMark } from '@/components/TrellisMark'

interface Props {
  className?: string
}

export const Logo = (props: Props) => {
  const { className } = props

  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <TrellisMark className="h-[34px] w-[34px] shrink-0 text-[#173f30]" />
      <span
        className="text-[28px] font-bold leading-none tracking-[-0.04em]"
        style={{ fontFamily: 'Georgia, serif' }}
      >
        Trellis
      </span>
    </span>
  )
}
