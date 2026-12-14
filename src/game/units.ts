import type {
  FactionId,
  FormationRow,
  FormationTemplate,
  TemplateSlot,
  TemplateStats,
  TerrainType,
  UnitDefinition,
  UnitTypeId,
} from './types'

export const UNIT_TYPES: Record<UnitTypeId, UnitDefinition> = {
  footmen: {
    id: 'footmen',
    name: 'Footmen',
    role: 'front',
    icon: '🛡',
    color: '#94a3b8',
    maxHp: 120,
    maxOrg: 65,
    meleeAttack: 14,
    arcaneAttack: 0,
    defense: 22,
    breakthrough: 8,
    speed: 1.0,
    siegePower: 1,
    canFly: false,
    goldCost: 35,
    manaCost: 0,
    manpowerCost: 80,
    trainTicks: 14,
  },
  knights: {
    id: 'knights',
    name: 'Knights',
    role: 'flank',
    icon: '♞',
    color: '#f59e0b',
    maxHp: 140,
    maxOrg: 55,
    meleeAttack: 26,
    arcaneAttack: 0,
    defense: 16,
    breakthrough: 28,
    speed: 1.45,
    siegePower: 2,
    canFly: false,
    goldCost: 75,
    manaCost: 0,
    manpowerCost: 60,
    trainTicks: 20,
  },
  archers: {
    id: 'archers',
    name: 'Archers',
    role: 'back',
    icon: '🏹',
    color: '#22c55e',
    maxHp: 85,
    maxOrg: 45,
    meleeAttack: 20,
    arcaneAttack: 4,
    defense: 10,
    breakthrough: 10,
    speed: 1.15,
    siegePower: 1,
    canFly: false,
    goldCost: 40,
    manaCost: 0,
    manpowerCost: 60,
    trainTicks: 14,
  },
  mages: {
    id: 'mages',
    name: 'Arcane Mages',
    role: 'back',
    icon: '✦',
    color: '#a855f7',
    maxHp: 70,
    maxOrg: 40,
    meleeAttack: 4,
    arcaneAttack: 34,
    defense: 8,
    breakthrough: 22,
    speed: 1.05,
    siegePower: 4,
    canFly: false,
    goldCost: 65,
    manaCost: 35,
    manpowerCost: 30,
    trainTicks: 22,
  },
  paladins: {
    id: 'paladins',
    name: 'Paladins',
    role: 'front',
    icon: '✚',
    color: '#38bdf8',
    maxHp: 155,
    maxOrg: 85,
    meleeAttack: 20,
    arcaneAttack: 10,
    defense: 28,
    breakthrough: 18,
    speed: 1.15,
    siegePower: 2,
    canFly: false,
    goldCost: 85,
    manaCost: 20,
    manpowerCost: 50,
    trainTicks: 24,
  },
  siege: {
    id: 'siege',
    name: 'Trebuchets',
    role: 'back',
    icon: '⚙',
    color: '#d97706',
    maxHp: 90,
    maxOrg: 30,
    meleeAttack: 18,
    arcaneAttack: 8,
    defense: 6,
    breakthrough: 24,
    speed: 0.72,
    siegePower: 12,
    canFly: false,
    goldCost: 80,
    manaCost: 10,
    manpowerCost: 40,
    trainTicks: 24,
  },
}

export const UNIT_TYPE_LIST: UnitTypeId[] = [
  'footmen',
  'knights',
  'archers',
  'mages',
  'paladins',
  'siege',
]

export const TERRAIN_MODIFIERS: Record<
  TerrainType,
  {
    label: string
    defenseBonus: number
    moveCost: number
    roadBuildCost: number
    color: string
    accentColor: string
    isFortified: boolean
    isImpassable: boolean
  }
> = {
  plains: {
    label: 'Plains',
    defenseBonus: 0,
    moveCost: 1.0,
    roadBuildCost: 1.0,
    color: '#7da852',
    accentColor: '#91bc65',
    isFortified: false,
    isImpassable: false,
  },
  forest: {
    label: 'Woodlands',
    defenseBonus: 0.2,
    moveCost: 1.35,
    roadBuildCost: 2.2,
    color: '#4f7d42',
    accentColor: '#3a6131',
    isFortified: false,
    isImpassable: false,
  },
  hills: {
    label: 'Highlands',
    defenseBonus: 0.25,
    moveCost: 1.35,
    roadBuildCost: 1.8,
    color: '#9c8f62',
    accentColor: '#b3a576',
    isFortified: false,
    isImpassable: false,
  },
  mountains: {
    label: 'Mountain Pass',
    defenseBonus: 0.45,
    moveCost: 1.75,
    roadBuildCost: 4.5,
    color: '#797d85',
    accentColor: '#cbd5e1',
    isFortified: false,
    isImpassable: false,
  },
  peaks: {
    label: 'Impassable Peaks',
    defenseBonus: 0.6,
    moveCost: 99,
    roadBuildCost: 999,
    color: '#5c636e',
    accentColor: '#f1f5f9',
    isFortified: false,
    isImpassable: true,
  },
  marsh: {
    label: 'Fenlands',
    defenseBonus: 0.15,
    moveCost: 1.55,
    roadBuildCost: 3.4,
    color: '#526b5c',
    accentColor: '#3d5447',
    isFortified: false,
    isImpassable: false,
  },
  citadel: {
    label: 'Citadel',
    defenseBonus: 0.4,
    moveCost: 1.0,
    roadBuildCost: 1.0,
    color: '#8f9868',
    accentColor: '#cbd5e1',
    isFortified: true,
    isImpassable: false,
  },
}

export const isTemplateFlying = (template: FormationTemplate | undefined): boolean => {
  if (!template) return false
  const filled = template.slots.filter((s) => s.unitType !== null)
  if (filled.length === 0) return false
  return filled.every((s) => UNIT_TYPES[s.unitType!].canFly)
}

export const FORMATION_ROWS: FormationRow[] = ['front', 'flank', 'back']
export const FORMATION_COLS = 3

export const emptyCounts = (): Record<UnitTypeId, number> => ({
  footmen: 0,
  knights: 0,
  archers: 0,
  mages: 0,
  paladins: 0,
  siege: 0,
})

export const makeSlots = (
  layout: Partial<Record<`${FormationRow}-${number}`, UnitTypeId>>,
): TemplateSlot[] => {
  const slots: TemplateSlot[] = []
  for (const row of FORMATION_ROWS) {
    for (let col = 0; col < FORMATION_COLS; col++) {
      const key = `${row}-${col}` as const
      slots.push({ row, col, unitType: layout[key] ?? null })
    }
  }
  return slots
}

export const computeTemplateStats = (template: FormationTemplate): TemplateStats => {
  const counts = emptyCounts()
  let unitCount = 0
  let maxHp = 0
  let orgSum = 0
  let meleeAttack = 0
  let arcaneAttack = 0
  let defense = 0
  let breakthrough = 0
  let minSpeed = Infinity
  let siegePower = 0
  let goldCost = 0
  let manaCost = 0
  let manpowerCost = 0
  let maxTrainTicks = 12

  for (const slot of template.slots) {
    if (!slot.unitType) continue
    const def = UNIT_TYPES[slot.unitType]
    const rowSynergy = def.role === slot.row ? 1.1 : 1.0
    counts[slot.unitType] += 1
    unitCount += 1
    maxHp += def.maxHp
    orgSum += def.maxOrg * rowSynergy
    meleeAttack += def.meleeAttack * rowSynergy
    arcaneAttack += def.arcaneAttack * rowSynergy
    defense += def.defense * rowSynergy
    breakthrough += def.breakthrough * rowSynergy
    minSpeed = Math.min(minSpeed, def.speed)
    siegePower += def.siegePower
    goldCost += def.goldCost
    manaCost += def.manaCost
    manpowerCost += def.manpowerCost
    maxTrainTicks = Math.max(maxTrainTicks, def.trainTicks)
  }

  const maxOrg = unitCount > 0 ? Math.round(orgSum / unitCount) : 0
  const speed = unitCount > 0 ? Number(minSpeed.toFixed(2)) : 1.0
  const trainTicks = unitCount > 0 ? Math.round(maxTrainTicks + unitCount * 2) : 10

  return {
    unitCount,
    maxHp: Math.round(maxHp),
    maxOrg,
    meleeAttack: Math.round(meleeAttack),
    arcaneAttack: Math.round(arcaneAttack),
    defense: Math.round(defense),
    breakthrough: Math.round(breakthrough),
    speed,
    siegePower,
    canFly: isTemplateFlying(template),
    goldCost,
    manaCost,
    manpowerCost,
    trainTicks,
    counts,
  }
}

export const createDefaultTemplates = (factionId: FactionId): FormationTemplate[] => [
  {
    id: `${factionId}-vanguard`,
    factionId,
    name: 'Royal Vanguard',
    icon: '🛡',
    slots: makeSlots({
      'front-0': 'footmen',
      'front-1': 'footmen',
      'front-2': 'footmen',
      'back-1': 'archers',
    }),
  },
  {
    id: `${factionId}-lancers`,
    factionId,
    name: 'Knightly Lance',
    icon: '♞',
    slots: makeSlots({
      'front-1': 'paladins',
      'flank-0': 'knights',
      'flank-2': 'knights',
      'back-1': 'mages',
    }),
  },
  {
    id: `${factionId}-arcanum`,
    factionId,
    name: 'Arcane Host',
    icon: '✦',
    slots: makeSlots({
      'front-0': 'footmen',
      'front-2': 'footmen',
      'back-0': 'mages',
      'back-1': 'mages',
      'back-2': 'archers',
    }),
  },
]
