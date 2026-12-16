import type {
  CampReward,
  CampTier,
  FactionId,
  ProvinceUpgradeId,
  RealmStance,
  SquadStats,
  TerrainType,
  UnitDefinition,
  UnitMember,
  UnitTypeId,
} from './types'

export const UNIT_TYPES: Record<UnitTypeId, UnitDefinition> = {
  footmen: {
    id: 'footmen',
    name: 'Footmen',
    role: 'front',
    icon: '🛡',
    color: '#94a3b8',
    maxHp: 125,
    maxOrg: 70,
    meleeAttack: 14,
    arcaneAttack: 0,
    defense: 22,
    breakthrough: 12,
    speed: 1.0,
    siegePower: 1,
    canFly: false,
    goldCost: 45,
    manaCost: 0,
    manpowerCost: 85,
    trainTicks: 14,
  },
  knights: {
    id: 'knights',
    name: 'Knights',
    role: 'flank',
    icon: '♞',
    color: '#f59e0b',
    maxHp: 140,
    maxOrg: 58,
    meleeAttack: 24,
    arcaneAttack: 0,
    defense: 18,
    breakthrough: 24,
    speed: 1.45,
    siegePower: 2,
    canFly: false,
    goldCost: 95,
    manaCost: 0,
    manpowerCost: 70,
    trainTicks: 20,
  },
  archers: {
    id: 'archers',
    name: 'Archers',
    role: 'back',
    icon: '🏹',
    color: '#22c55e',
    maxHp: 85,
    maxOrg: 48,
    meleeAttack: 16,
    arcaneAttack: 3,
    defense: 11,
    breakthrough: 10,
    speed: 1.15,
    siegePower: 1,
    canFly: false,
    goldCost: 55,
    manaCost: 0,
    manpowerCost: 70,
    trainTicks: 14,
  },
  mages: {
    id: 'mages',
    name: 'Arcane Mages',
    role: 'back',
    icon: '✦',
    color: '#a855f7',
    maxHp: 75,
    maxOrg: 44,
    meleeAttack: 4,
    arcaneAttack: 30,
    defense: 8,
    breakthrough: 18,
    speed: 1.05,
    siegePower: 4,
    canFly: false,
    goldCost: 80,
    manaCost: 40,
    manpowerCost: 45,
    trainTicks: 22,
  },
  paladins: {
    id: 'paladins',
    name: 'Paladins',
    role: 'front',
    icon: '✚',
    color: '#38bdf8',
    maxHp: 165,
    maxOrg: 90,
    meleeAttack: 20,
    arcaneAttack: 10,
    defense: 30,
    breakthrough: 20,
    speed: 1.15,
    siegePower: 2,
    canFly: false,
    goldCost: 105,
    manaCost: 25,
    manpowerCost: 60,
    trainTicks: 24,
  },
  siege: {
    id: 'siege',
    name: 'Trebuchets',
    role: 'back',
    icon: '⚙',
    color: '#d97706',
    maxHp: 90,
    maxOrg: 34,
    meleeAttack: 18,
    arcaneAttack: 8,
    defense: 6,
    breakthrough: 20,
    speed: 0.75,
    siegePower: 18,
    canFly: false,
    goldCost: 90,
    manaCost: 15,
    manpowerCost: 50,
    trainTicks: 22,
  },
  gryphons: {
    id: 'gryphons',
    name: 'Gryphon Riders',
    role: 'flank',
    icon: '🦅',
    color: '#38bdf8',
    maxHp: 130,
    maxOrg: 68,
    meleeAttack: 27,
    arcaneAttack: 8,
    defense: 16,
    breakthrough: 29,
    speed: 1.72,
    siegePower: 2,
    canFly: true,
    goldCost: 110,
    manaCost: 30,
    manpowerCost: 55,
    trainTicks: 22,
  },
  bandits: {
    id: 'bandits',
    name: 'Bandit Raiders',
    role: 'front',
    icon: '🗡',
    color: '#a16207',
    maxHp: 75,
    maxOrg: 38,
    meleeAttack: 11,
    arcaneAttack: 0,
    defense: 10,
    breakthrough: 8,
    speed: 1.0,
    siegePower: 0,
    canFly: false,
    goldCost: 25,
    manaCost: 0,
    manpowerCost: 40,
    trainTicks: 10,
  },
  ogres: {
    id: 'ogres',
    name: 'Ogre Bruisers',
    role: 'front',
    icon: '👹',
    color: '#c2410c',
    maxHp: 150,
    maxOrg: 52,
    meleeAttack: 22,
    arcaneAttack: 0,
    defense: 18,
    breakthrough: 18,
    speed: 0.9,
    siegePower: 2,
    canFly: false,
    goldCost: 60,
    manaCost: 0,
    manpowerCost: 40,
    trainTicks: 15,
  },
  golems: {
    id: 'golems',
    name: 'Stone Golems',
    role: 'front',
    icon: '🪨',
    color: '#64748b',
    maxHp: 185,
    maxOrg: 68,
    meleeAttack: 20,
    arcaneAttack: 8,
    defense: 30,
    breakthrough: 16,
    speed: 0.75,
    siegePower: 3,
    canFly: false,
    goldCost: 80,
    manaCost: 20,
    manpowerCost: 20,
    trainTicks: 18,
  },
  dragon: {
    id: 'dragon',
    name: 'Elder Dragon',
    role: 'flank',
    icon: '🐉',
    color: '#ef4444',
    maxHp: 680,
    maxOrg: 115,
    meleeAttack: 54,
    arcaneAttack: 48,
    defense: 44,
    breakthrough: 48,
    speed: 1.5,
    siegePower: 10,
    canFly: true,
    goldCost: 200,
    manaCost: 100,
    manpowerCost: 10,
    trainTicks: 30,
  },
}

export const UNIT_TYPE_LIST: UnitTypeId[] = [
  'footmen',
  'knights',
  'archers',
  'mages',
  'paladins',
  'siege',
  'gryphons',
]

export const ALL_UNIT_TYPE_LIST: UnitTypeId[] = [
  ...UNIT_TYPE_LIST,
  'bandits',
  'ogres',
  'golems',
  'dragon',
]

export const CAMP_REWARDS: Record<CampTier, CampReward> = {
  bandits: { tier: 'bandits', label: 'Bandit Camp', gold: 55, mana: 10, manpower: 40 },
  ogres: { tier: 'ogres', label: 'Ogre Den', gold: 95, mana: 25, manpower: 65 },
  golems: { tier: 'golems', label: 'Golem Ruins', gold: 135, mana: 60, manpower: 80 },
  dragon: { tier: 'dragon', label: 'Dragon Lair', gold: 260, mana: 125, manpower: 140 },
}

export const NEUTRAL_CAMP_ROSTERS: Record<CampTier, { name: string; units: UnitTypeId[] }> = {
  bandits: { name: 'Bandit Gang', units: ['bandits', 'bandits', 'bandits'] },
  ogres: { name: 'Ogre Warband', units: ['ogres', 'ogres', 'ogres'] },
  golems: { name: 'Runic Golems', units: ['golems', 'golems', 'golems'] },
  dragon: { name: 'Elder Dragon', units: ['golems', 'dragon'] },
}

export const STANCE_DEFINITIONS: Record<
  RealmStance,
  {
    id: RealmStance
    name: string
    icon: string
    summary: string
    breakthroughMult: number
    defenseMult: number
    arcaneMult: number
    speedMult: number
    orgRecoveryMult: number
    manaIncomeMult: number
  }
> = {
  balanced: {
    id: 'balanced',
    name: 'Balanced',
    icon: '⚖',
    summary: 'No bonuses or penalties. Steady administration.',
    breakthroughMult: 1.0,
    defenseMult: 1.0,
    arcaneMult: 1.0,
    speedMult: 1.0,
    orgRecoveryMult: 1.0,
    manaIncomeMult: 1.0,
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    icon: '⚔',
    summary: '+18% Breakthrough, +15% March Speed, -10% Defense.',
    breakthroughMult: 1.18,
    defenseMult: 0.9,
    arcaneMult: 1.0,
    speedMult: 1.15,
    orgRecoveryMult: 1.0,
    manaIncomeMult: 1.0,
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    icon: '🛡',
    summary: '+20% Defense, +30% Morale Recovery, -10% March Speed.',
    breakthroughMult: 1.0,
    defenseMult: 1.2,
    arcaneMult: 1.0,
    speedMult: 0.9,
    orgRecoveryMult: 1.3,
    manaIncomeMult: 1.0,
  },
  arcane: {
    id: 'arcane',
    name: 'Arcane Surge',
    icon: '✦',
    summary: '+25% Arcane Attack, +30% Mana Income, -8% Defense.',
    breakthroughMult: 1.0,
    defenseMult: 0.92,
    arcaneMult: 1.25,
    speedMult: 1.0,
    orgRecoveryMult: 1.0,
    manaIncomeMult: 1.3,
  },
}

export const UPGRADE_DEFINITIONS: Record<
  ProvinceUpgradeId,
  {
    id: ProvinceUpgradeId
    name: string
    icon: string
    goldCost: number
    manaCost: number
    summary: string
  }
> = {
  fort: {
    id: 'fort',
    name: 'Watchtower Fort',
    icon: '🏰',
    goldCost: 110,
    manaCost: 0,
    summary: '+20% Defense and -12% enemy attack in this province.',
  },
  market: {
    id: 'market',
    name: 'Guildhall',
    icon: '⚒',
    goldCost: 120,
    manaCost: 0,
    summary: '+4 Gold and +2 Manpower per income cycle.',
  },
  spire: {
    id: 'spire',
    name: 'Arcane Spire',
    icon: '🔮',
    goldCost: 90,
    manaCost: 25,
    summary: '+6 Mana per cycle and +50% Morale recovery for stationed squads.',
  },
}

export const TERRAIN_MODIFIERS: Record<
  TerrainType,
  {
    label: string
    defenseBonus: number
    attackerPenalty: number
    moveCost: number
    roadBuildCost: number
    supplyLimit: number
    color: string
    accentColor: string
    isFortified: boolean
    isImpassable: boolean
  }
> = {
  plains: {
    label: 'Plains',
    defenseBonus: 0,
    attackerPenalty: 0,
    moveCost: 1.0,
    roadBuildCost: 1.0,
    supplyLimit: 5,
    color: '#7da852',
    accentColor: '#91bc65',
    isFortified: false,
    isImpassable: false,
  },
  forest: {
    label: 'Woodlands',
    defenseBonus: 0.2,
    attackerPenalty: 0.12,
    moveCost: 1.35,
    roadBuildCost: 2.2,
    supplyLimit: 4,
    color: '#4f7d42',
    accentColor: '#3a6131',
    isFortified: false,
    isImpassable: false,
  },
  hills: {
    label: 'Highlands',
    defenseBonus: 0.25,
    attackerPenalty: 0.15,
    moveCost: 1.35,
    roadBuildCost: 1.8,
    supplyLimit: 4,
    color: '#9c8f62',
    accentColor: '#b3a576',
    isFortified: false,
    isImpassable: false,
  },
  mountains: {
    label: 'Mountain Pass',
    defenseBonus: 0.4,
    attackerPenalty: 0.25,
    moveCost: 1.75,
    roadBuildCost: 4.5,
    supplyLimit: 3,
    color: '#797d85',
    accentColor: '#cbd5e1',
    isFortified: false,
    isImpassable: false,
  },
  peaks: {
    label: 'Impassable Peaks',
    defenseBonus: 0.6,
    attackerPenalty: 0.35,
    moveCost: 99,
    roadBuildCost: 999,
    supplyLimit: 2,
    color: '#5c636e',
    accentColor: '#f1f5f9',
    isFortified: false,
    isImpassable: true,
  },
  marsh: {
    label: 'Fenlands',
    defenseBonus: 0.15,
    attackerPenalty: 0.15,
    moveCost: 1.55,
    roadBuildCost: 3.4,
    supplyLimit: 3,
    color: '#526b5c',
    accentColor: '#3d5447',
    isFortified: false,
    isImpassable: false,
  },
  citadel: {
    label: 'Citadel',
    defenseBonus: 0.35,
    attackerPenalty: 0.2,
    moveCost: 1.0,
    roadBuildCost: 1.0,
    supplyLimit: 6,
    color: '#8f9868',
    accentColor: '#cbd5e1',
    isFortified: true,
    isImpassable: false,
  },
}

export const UNIT_FORTIFY_BONUS: Record<UnitTypeId, number> = {
  footmen: 0.4,
  archers: 0.35,
  paladins: 0.3,
  siege: 0.2,
  knights: 0.12,
  mages: 0.1,
  gryphons: 0.05,
  bandits: 0.1,
  ogres: 0.1,
  golems: 0.15,
  dragon: 0.05,
}

export const computeMaxFortifyBonus = (unitCounts: Record<UnitTypeId, number>): number => {
  let totalUnits = 0
  let weightedSum = 0
  for (const u of ALL_UNIT_TYPE_LIST) {
    const count = unitCounts[u] ?? 0
    if (count <= 0) continue
    totalUnits += count
    weightedSum += count * UNIT_FORTIFY_BONUS[u]
  }
  if (totalUnits === 0) return 0
  return Number((weightedSum / totalUnits).toFixed(3))
}

export const computeSquadFortifyBonus = (
  unitCounts: Record<UnitTypeId, number>,
  entrenchProgress = 0,
): number => {
  const ratio = Math.max(0, Math.min(1, entrenchProgress / 100))
  if (ratio <= 0) return 0
  return Number((computeMaxFortifyBonus(unitCounts) * ratio).toFixed(3))
}

export const MAX_GROUP_SIZE = 6
export const MIN_LEADER_STARS = 2
export const STAR_XP_THRESHOLDS = [0, 80, 180, 320] as const
export const MAX_UNIT_XP = 320
export const STAR_STAT_MULT: Record<0 | 1 | 2 | 3, number> = {
  0: 1.0,
  1: 1.08,
  2: 1.16,
  3: 1.25,
}

export const computeStarsForXp = (xp: number): 0 | 1 | 2 | 3 => {
  if (xp >= STAR_XP_THRESHOLDS[3]) return 3
  if (xp >= STAR_XP_THRESHOLDS[2]) return 2
  if (xp >= STAR_XP_THRESHOLDS[1]) return 1
  return 0
}

export const getNextStarXp = (stars: 0 | 1 | 2 | 3): number => {
  if (stars === 0) return STAR_XP_THRESHOLDS[1]
  if (stars === 1) return STAR_XP_THRESHOLDS[2]
  return STAR_XP_THRESHOLDS[3]
}

export const formatStars = (stars: 0 | 1 | 2 | 3): string =>
  stars > 0 ? '★'.repeat(stars) : ''

export const pickGroupLeader = (members: UnitMember[]): UnitMember | null => {
  const eligible = members.filter((m) => m.stars >= MIN_LEADER_STARS)
  if (eligible.length === 0) return null
  return eligible.reduce((best, cur) => {
    if (cur.stars !== best.stars) return cur.stars > best.stars ? cur : best
    if (cur.xp !== best.xp) return cur.xp > best.xp ? cur : best
    const curDef = UNIT_TYPES[cur.unitType]
    const bestDef = UNIT_TYPES[best.unitType]
    const curPower = curDef.maxHp + curDef.meleeAttack + curDef.arcaneAttack
    const bestPower = bestDef.maxHp + bestDef.meleeAttack + bestDef.arcaneAttack
    return curPower > bestPower ? cur : best
  })
}

const VALORIA_HERO_NAMES = [
  'Sir Aldric',
  'Lady Seraphina',
  'Commander Gareth',
  'Lyra Dawnweaver',
  'Kaelen Stormwing',
  'Captain Cedric',
  'Isolde Brightshield',
  'Varian Oakheart',
]

const IRONHOLD_HERO_NAMES = [
  'Dreadlord Varek',
  'Ashenna Cinderborn',
  'General Korvus',
  'Thane Drakar',
  'Vexia Bloodspire',
  'Warboss Morgul',
  'Kaelith Ironbrand',
  'Ragnor Ashclaw',
]

const HERO_TITLES_BY_UNIT: Record<UnitTypeId, string> = {
  footmen: 'the Steadfast',
  knights: 'the Lance',
  archers: 'Eagle-Eye',
  mages: 'Archmage',
  paladins: 'Sunbreaker',
  siege: 'Wallbreaker',
  gryphons: 'Sky-Captain',
  bandits: 'Cutthroat',
  ogres: 'Crusher',
  golems: 'Monolith',
  dragon: 'Wyrmlord',
}

const ROMAN_SUFFIXES = ['', ' II', ' III', ' IV', ' V', ' VI']

export const generateHeroIdentity = (
  factionId: FactionId,
  unitType: UnitTypeId,
  seq: number,
  usedNames: Set<string> = new Set(),
): { name: string; title: string } => {
  const pool = factionId === 'ironhold' ? IRONHOLD_HERO_NAMES : VALORIA_HERO_NAMES
  let chosen = pool[seq % pool.length]
  let found = false
  for (let round = 0; round < ROMAN_SUFFIXES.length && !found; round++) {
    const suffix = ROMAN_SUFFIXES[round]
    for (let offset = 0; offset < pool.length; offset++) {
      const candidate = `${pool[(seq + offset) % pool.length]}${suffix}`
      if (!usedNames.has(candidate)) {
        chosen = candidate
        found = true
        break
      }
    }
  }
  return {
    name: chosen,
    title: HERO_TITLES_BY_UNIT[unitType] ?? 'Champion',
  }
}

export const createUnitMember = (
  id: string,
  unitType: UnitTypeId,
  stars: 0 | 1 | 2 | 3 = 0,
  customName?: string,
  title?: string,
): UnitMember => ({
  id,
  name: customName ?? UNIT_TYPES[unitType].name,
  unitType,
  xp: STAR_XP_THRESHOLDS[stars],
  maxXp: getNextStarXp(stars),
  stars,
  title,
})

export const isSquadFlying = (members: UnitMember[]): boolean => {
  if (members.length === 0) return false
  return members.every((m) => UNIT_TYPES[m.unitType].canFly)
}

export const emptyCounts = (): Record<UnitTypeId, number> => ({
  footmen: 0,
  knights: 0,
  archers: 0,
  mages: 0,
  paladins: 0,
  siege: 0,
  gryphons: 0,
  bandits: 0,
  ogres: 0,
  golems: 0,
  dragon: 0,
})

export const computeSquadStats = (members: UnitMember[]): SquadStats => {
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
  let maxTrainTicks = 8

  for (const m of members) {
    const def = UNIT_TYPES[m.unitType]
    const mult = STAR_STAT_MULT[m.stars]

    counts[m.unitType] += 1
    unitCount += 1
    maxHp += def.maxHp * mult
    orgSum += def.maxOrg * mult
    meleeAttack += def.meleeAttack * mult
    arcaneAttack += def.arcaneAttack * mult
    defense += def.defense * mult
    breakthrough += def.breakthrough * mult
    minSpeed = Math.min(minSpeed, def.speed)
    siegePower += def.siegePower * (m.stars >= 2 ? 1.15 : 1.0)
    goldCost += def.goldCost
    manaCost += def.manaCost
    manpowerCost += def.manpowerCost
    maxTrainTicks = Math.max(maxTrainTicks, def.trainTicks)
  }

  const maxOrg = unitCount > 0 ? Math.round(orgSum / unitCount) : 0
  const speed = unitCount > 0 ? Number(minSpeed.toFixed(2)) : 1.0

  return {
    unitCount,
    maxHp: Math.round(maxHp),
    maxOrg,
    meleeAttack: Math.round(meleeAttack),
    arcaneAttack: Math.round(arcaneAttack),
    defense: Math.round(defense),
    breakthrough: Math.round(breakthrough),
    speed,
    siegePower: Math.round(siegePower),
    canFly: isSquadFlying(members),
    goldCost,
    manaCost,
    manpowerCost,
    trainTicks: maxTrainTicks,
    counts,
  }
}

export const computeSquadUpkeep = (
  members: UnitMember[],
): { gold: number; mana: number } => {
  if (members.length === 0) return { gold: 0, mana: 0 }
  const st = computeSquadStats(members)
  return {
    gold: Math.max(1, Math.round(st.goldCost * 0.06)),
    mana: Math.round(st.manaCost * 0.14),
  }
}

export const formatOrdinal = (n: number): string => {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  const mod10 = n % 10
  if (mod10 === 1) return `${n}st`
  if (mod10 === 2) return `${n}nd`
  if (mod10 === 3) return `${n}rd`
  return `${n}th`
}
