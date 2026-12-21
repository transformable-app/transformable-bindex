import React from 'react'
import { Boxes } from 'lucide-react'

type BindexMarkProps = {
  className?: string
  color?: string
}

/** Bindex stacked-box mark, matching the inventory header and mobile artwork. */
export function BindexMark({ className, color = 'currentColor' }: BindexMarkProps) {
  return (
    <Boxes color={color} aria-hidden="true" className={className} />
  )
}

export default BindexMark
