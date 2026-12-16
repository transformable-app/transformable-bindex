export const FREE_MAX_HOMES = 1
export const FREE_MAX_CONTAINERS = 15
export const FREE_MAX_CHECKLISTS = 1

export type UserEntitlements = { active?: string[]; all?: string[] } | null | undefined

export function isPaidEntitlement(value: UserEntitlements): boolean {
  return Boolean(value && [...(value.active ?? []), ...(value.all ?? [])].some((item) => /pro|lifetime/i.test(item)))
}
