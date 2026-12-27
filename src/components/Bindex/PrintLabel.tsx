'use client'

import { binLink } from '@/lib/bindex/links'

import { formatCode } from '@/lib/bindex/codes'
import { qrSvgPath } from '@/lib/bindex/qr'

export type PrintLabelProps = {
  code: string
  name: string
  room: string
  zone?: string
  codePrefix?: string
}

export function QrCodeSvg({ value, className }: { value: string; className?: string }) {
  const { viewBoxSize, path } = qrSvgPath(value, 4)
  return (
    <svg
      className={className}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
      <path d={path} fill="#17251e" />
    </svg>
  )
}

export function PrintLabel({ code, name, room, zone, codePrefix }: PrintLabelProps) {
  const labelCode = formatCode(code, codePrefix)
  const location = zone ? `${room} · ${zone}` : room
  return (
    <div className="print-label">
      <QrCodeSvg value={binLink(labelCode)} className="label-qr" />
      <div>
        <b>{labelCode}</b>
        <h3>{name}</h3>
        <p>{location}</p>
      </div>
    </div>
  )
}
