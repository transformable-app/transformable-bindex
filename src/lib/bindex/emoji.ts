/** Emoji sequences including flags, skin tones, keycaps and joined families. */
export function isBinEmoji(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 32 &&
    /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\uFE0F\u200D\u20E3]|[\u{E0020}-\u{E007F}])*$/u.test(
      value,
    )
  )
}
