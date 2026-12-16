import React from 'react'
import Svg, { Path } from 'react-native-svg'

type Props = {
  size?: number
  color?: string
}

export function TrellisMark({ size = 36, color = '#173f30' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <Path
        fill={color}
        d="M18 34V18Q0 19 1 3Q18 3 18 18Q18 1 35 1Q35 17 21 18V34ZM16 32Q2 32 2 19Q16 19 16 32M23 32Q23 19 35 19Q35 32 23 32"
      />
    </Svg>
  )
}
