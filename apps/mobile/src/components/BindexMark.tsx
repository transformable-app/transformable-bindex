import React from 'react'
import { Boxes } from 'lucide-react-native'

type Props = {
  size?: number
  color?: string
}

export function BindexMark({ size = 36, color = '#173f30' }: Props) {
  return <Boxes size={size} color={color} strokeWidth={2} />
}
