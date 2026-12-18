export type FactionId = 'valoria' | 'ironhold' | 'neutral'

export type MapMode = 'political' | 'terrain'

export type TerrainType = 'plains' | 'forest' | 'hills' | 'mountains' | 'peaks' | 'marsh' | 'citadel'

export type UnitTypeId =
  | 'footmen'
  | 'knights'
  | 'archers'
  | 'mages'
  | 'paladins'
  | 'siege'
  | 'gryphons'
  | 'bandits'
  | 'ogres'
  | 'golems'
  | 'dragon'

export type CampTier = 'bandits' | 'ogres' | 'golems' | 'dragon'

export type CampReward = {
  tier: CampTier
  label: string
  gold: number
  mana: number
  manpower: number
}

export type Difficulty = 'skirmish' | 'standard' | 'brutal'

export type MapId = 'crownreach' | 'twin_peaks' | 'shattered_fen'

export type ProvinceUpgradeId = 'fort' | 'market' | 'spire'

export type FormationRow = 'front' | 'flank' | 'back'

export type UnitDefinition = {
  id: UnitTypeId
  name: string
  role: FormationRow
  icon: string
  color: string
  maxHp: number
  maxOrg: number
  meleeAttack: number
  arcaneAttack: number
  defense: number
  breakthrough: number
  speed: number
  siegePower: number
  canFly: boolean
  goldCost: number
  manaCost: number
  manpowerCost: number
  trainTicks: number
}

export type UnitMember = {
  id: string
  name: string
  unitType: UnitTypeId
  xp: number
  maxXp: number
  stars: 0 | 1 | 2 | 3
  title?: string
}

export type SquadStats = {
  unitCount: number
  maxHp: number
  maxOrg: number
  meleeAttack: number
  arcaneAttack: number
  defense: number
  breakthrough: number
  speed: number
  siegePower: number
  canFly: boolean
  goldCost: number
  manaCost: number
  manpowerCost: number
  trainTicks: number
  counts: Record<UnitTypeId, number>
}

export type Vec2 = {
  x: number
  z: number
}

export type Province = {
  id: string
  name: string
  ownerId: FactionId
  terrain: TerrainType
  center: Vec2
  polygon: Vec2[]
  neighbors: string[]
  goldIncome: number
  manaIncome: number
  manpowerIncome: number
  elevation: number
  isCapital: boolean
  isControlPoint: boolean
  hasFort: boolean
  hasMarket: boolean
  hasSpire: boolean
  siegeProgress: number
  campReward: CampReward | null
}

export type SquadStatus = 'idle' | 'moving' | 'fighting' | 'retreating' | 'sieging' | 'fortifying'

export type SquadMovement = {
  fromProvinceId: string
  toProvinceId: string
  queuedPath: string[]
  progress: number
  isRetreat: boolean
  isReversing: boolean
}

export type Squad = {
  id: string
  name: string
  factionId: FactionId
  provinceId: string
  members: UnitMember[]
  leaderId: string | null
  isGroup: boolean
  hp: number
  maxHp: number
  org: number
  maxOrg: number
  status: SquadStatus
  movement: SquadMovement | null
  battleId: string | null
  entrenchProgress?: number
  unitCounts: Record<UnitTypeId, number>
}

export type CombatPhase = 'skirmish' | 'charge' | 'arcane' | 'melee'

export type BattleLogEntry = {
  tick: number
  phase: CombatPhase
  attackerRoll: number
  defenderRoll: number
  attackerOrgLoss: number
  defenderOrgLoss: number
  attackerHpLoss: number
  defenderHpLoss: number
}

export type Battle = {
  id: string
  targetProvinceId: string
  originProvinceIds: string[]
  attackerFactionId: FactionId
  defenderFactionId: FactionId
  attackerSquadIds: string[]
  defenderSquadIds: string[]
  startedTick: number
  ticksElapsed: number
  phase: CombatPhase
  attackerRoll: number
  defenderRoll: number
  progress: number
  position: Vec2
  log: BattleLogEntry[]
}

export type RecruitmentOrder = {
  id: string
  factionId: FactionId
  unitType: UnitTypeId
  provinceId: string
  ticksRemaining: number
  totalTicks: number
}

export type ConstructionOrder = {
  id: string
  factionId: FactionId
  upgradeId: ProvinceUpgradeId
  provinceId: string
  ticksRemaining: number
  totalTicks: number
}

export type Faction = {
  id: FactionId
  name: string
  title: string
  color: string
  secondaryColor: string
  emblem: string
  gold: number
  mana: number
  manpower: number
  hasDragonbane: boolean
  isPlayer: boolean
}

export type MatchStats = {
  battlesWon: Record<FactionId, number>
  provincesConquered: Record<FactionId, number>
  squadsRaised: Record<FactionId, number>
  squadsShattered: Record<FactionId, number>
}

export type CombatForecast = 'victory' | 'risky' | 'defeat'

export type GameEvent = {
  id: string
  tick: number
  text: string
  kind: 'combat' | 'conquest' | 'recruit' | 'build' | 'retreat' | 'shatter' | 'promote' | 'truce_end'
  factionId?: FactionId
  previousOwnerId?: FactionId
  provinceId?: string
  loot?: CampReward
  promotedName?: string
  promotedStars?: 1 | 2 | 3
  promotedSquadId?: string
}

export type GameSettings = {
  recruitTimeMult: number
  resourceIncomeMult: number
  manpowerIncomeMult: number
  upkeepMult: number
  moraleRecoveryMult: number
  truceDays: number
  tiltShift: boolean
  musicEnabled: boolean
}

export type GameState = {
  tick: number
  truceEndTick: number
  paused: boolean
  speed: 1 | 2 | 3 | 5
  difficulty: Difficulty
  mapId: MapId
  seed: number
  settings: GameSettings
  playerFactionId: FactionId
  factions: Record<FactionId, Faction>
  provinces: Record<string, Province>
  roadEdges: Array<[string, string]>
  squads: Record<string, Squad>
  battles: Record<string, Battle>
  recruitmentQueue: RecruitmentOrder[]
  constructionQueue: ConstructionOrder[]
  events: GameEvent[]
  stats: MatchStats
  nextEntityId: number
  winnerFactionId: FactionId | null
}
