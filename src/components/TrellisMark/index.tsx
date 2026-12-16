import React from 'react'

type TrellisMarkProps = {
  className?: string
  color?: string
}

/**
 * Trellis brand mark from workshop/trellis/01-morning.html:
 * symmetrical sprouting vine/leaf stem in deep forest green (#173f30).
 */
export function TrellisMark({ className, color = 'currentColor' }: TrellisMarkProps) {
  return (
    <svg viewBox="0 0 36 36" fill={color} aria-hidden="true" className={className}>
      <path d="M18 34V18Q0 19 1 3Q18 3 18 18Q18 1 35 1Q35 17 21 18V34ZM16 32Q2 32 2 19Q16 19 16 32M23 32Q23 19 35 19Q35 32 23 32" />
    </svg>
  )
}

export default TrellisMark
