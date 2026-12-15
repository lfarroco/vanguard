import type { FormationTemplate, ProvinceUpgradeId, RealmStance, Squad, UnitTypeId } from '../game/types'

export type GameIconId =
  | UnitTypeId
  | ProvinceUpgradeId
  | 'battle'
  | 'castle'
  | 'gold'
  | 'mana'
  | 'manpower'
  | 'formations'
  | 'recruit'
  | 'stance_balanced'
  | 'stance_vanguard'
  | 'stance_bulwark'
  | 'stance_arcane'
  | 'truce'
  | 'war'
  | 'sun'
  | 'moon'
  | 'political'
  | 'terrain'
  | 'breakthrough'

type SpriteCoord = {
  sheet: 'units' | 'ui'
  col: number
  row: number
}

const ICON_MAP: Record<GameIconId, SpriteCoord> = {
  footmen: { sheet: 'units', col: 0, row: 0 },
  knights: { sheet: 'units', col: 1, row: 0 },
  archers: { sheet: 'units', col: 2, row: 0 },
  mages: { sheet: 'units', col: 3, row: 0 },
  paladins: { sheet: 'units', col: 0, row: 1 },
  siege: { sheet: 'units', col: 1, row: 1 },
  gryphons: { sheet: 'units', col: 2, row: 1 },
  bandits: { sheet: 'units', col: 3, row: 1 },
  ogres: { sheet: 'units', col: 0, row: 2 },
  golems: { sheet: 'units', col: 1, row: 2 },
  dragon: { sheet: 'units', col: 2, row: 2 },
  battle: { sheet: 'units', col: 3, row: 2 },
  fort: { sheet: 'units', col: 0, row: 3 },
  market: { sheet: 'units', col: 1, row: 3 },
  spire: { sheet: 'units', col: 2, row: 3 },
  castle: { sheet: 'units', col: 3, row: 3 },

  gold: { sheet: 'ui', col: 0, row: 0 },
  mana: { sheet: 'ui', col: 1, row: 0 },
  manpower: { sheet: 'ui', col: 2, row: 0 },
  formations: { sheet: 'ui', col: 3, row: 0 },
  recruit: { sheet: 'ui', col: 0, row: 1 },
  stance_balanced: { sheet: 'ui', col: 1, row: 1 },
  stance_vanguard: { sheet: 'ui', col: 2, row: 1 },
  stance_bulwark: { sheet: 'ui', col: 3, row: 1 },
  stance_arcane: { sheet: 'ui', col: 0, row: 2 },
  truce: { sheet: 'ui', col: 1, row: 2 },
  war: { sheet: 'ui', col: 2, row: 2 },
  sun: { sheet: 'ui', col: 3, row: 2 },
  moon: { sheet: 'ui', col: 0, row: 3 },
  political: { sheet: 'ui', col: 1, row: 3 },
  terrain: { sheet: 'ui', col: 2, row: 3 },
  breakthrough: { sheet: 'ui', col: 3, row: 3 },
}

export const stanceIconId = (stance: RealmStance): GameIconId => {
  switch (stance) {
    case 'vanguard':
      return 'stance_vanguard'
    case 'bulwark':
      return 'stance_bulwark'
    case 'arcane':
      return 'stance_arcane'
    default:
      return 'stance_balanced'
  }
}

export const templateIconId = (tpl: FormationTemplate | undefined): GameIconId => {
  if (!tpl) return 'footmen'
  const priority: UnitTypeId[] = [
    'dragon',
    'golems',
    'ogres',
    'bandits',
    'gryphons',
    'knights',
    'mages',
    'paladins',
    'siege',
    'archers',
    'footmen',
  ]
  const counts: Partial<Record<UnitTypeId, number>> = {}
  for (const s of tpl.slots) {
    if (!s.unitType) continue
    counts[s.unitType] = (counts[s.unitType] ?? 0) + 1
  }
  let best: UnitTypeId = 'footmen'
  let bestCount = -1
  for (const u of priority) {
    const c = counts[u] ?? 0
    if (c > bestCount) {
      bestCount = c
      best = u
    }
  }
  return best
}

export const squadIconId = (sq: Squad, tpl: FormationTemplate | undefined): GameIconId => {
  if (tpl) return templateIconId(tpl)
  const priority: UnitTypeId[] = [
    'dragon',
    'golems',
    'ogres',
    'bandits',
    'gryphons',
    'knights',
    'mages',
    'paladins',
    'siege',
    'archers',
    'footmen',
  ]
  for (const u of priority) {
    if ((sq.unitCounts[u] ?? 0) > 0) return u
  }
  return 'footmen'
}

type GameIconProps = {
  id: GameIconId
  size?: number
  rounded?: number
}

export const GameIcon = ({ id, size = 20, rounded = 3 }: GameIconProps) => {
  const coord = ICON_MAP[id]
  const base = import.meta.env.BASE_URL
  const url =
    coord.sheet === 'units'
      ? `${base}icons/units-sheet.jpg`
      : `${base}icons/ui-sheet.jpg`
  const posX = (coord.col / 3) * 100
  const posY = (coord.row / 3) * 100

  return (
    <span
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: rounded,
        backgroundImage: `url(${url})`,
        backgroundSize: '400% 400%',
        backgroundPosition: `${posX}% ${posY}%`,
        backgroundRepeat: 'no-repeat',
        flexShrink: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.65)',
      }}
    />
  )
}
