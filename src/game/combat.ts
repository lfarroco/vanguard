import type {
  Battle,
  BattleLogEntry,
  CombatForecast,
  CombatPhase,
  Faction,
  FactionId,
  FormationTemplate,
  GameState,
  Province,
  Squad,
  Vec2,
} from './types'
import {
  computeSquadFortifyBonus,
  computeTemplateStats,
  STANCE_DEFINITIONS,
  TERRAIN_MODIFIERS,
} from './units'

const PHASES: CombatPhase[] = ['skirmish', 'charge', 'arcane', 'melee']

export const phaseForTick = (ticksElapsed: number): CombatPhase =>
  PHASES[Math.floor(ticksElapsed / 4) % PHASES.length]

const deterministicRoll = (seedStr: string, tick: number, salt: number): number => {
  let hash = (tick * 2654435761 + salt * 40503) >>> 0
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) - hash + seedStr.charCodeAt(i)) >>> 0
  }
  return (hash % 6) + 1
}

type SidePower = {
  melee: number
  arcane: number
  defense: number
  breakthrough: number
  siege: number
  totalOrg: number
  maxOrg: number
  totalHp: number
  maxHp: number
}

const computeSidePower = (
  squadIds: string[],
  squads: Record<string, Squad>,
  templates: Record<string, FormationTemplate>,
  suppliedProvinces: Set<string>,
  faction: Faction,
): SidePower => {
  const stance = STANCE_DEFINITIONS[faction.stance]
  const dragonMult = faction.hasDragonbane ? 1.15 : 1.0
  let melee = 0
  let arcane = 0
  let defense = 0
  let breakthrough = 0
  let siege = 0
  let totalOrg = 0
  let maxOrg = 0
  let totalHp = 0
  let maxHp = 0

  for (const id of squadIds) {
    const sq = squads[id]
    if (!sq || sq.org <= 0 || sq.hp <= 0) continue
    const tpl = templates[sq.templateId]
    if (!tpl) continue
    const stats = computeTemplateStats(tpl)
    const hpRatio = Math.max(0.2, sq.hp / Math.max(1, sq.maxHp))
    const supplyFactor = suppliedProvinces.has(sq.provinceId) ? 1.0 : 0.75
    const mult = hpRatio * supplyFactor
    melee += stats.meleeAttack * mult * dragonMult
    arcane += stats.arcaneAttack * mult * stance.arcaneMult * dragonMult
    defense += stats.defense * mult * stance.defenseMult
    breakthrough += stats.breakthrough * mult * stance.breakthroughMult * dragonMult
    siege += stats.siegePower * mult
    totalOrg += sq.org
    maxOrg += sq.maxOrg
    totalHp += sq.hp
    maxHp += sq.maxHp
  }

  return { melee, arcane, defense, breakthrough, siege, totalOrg, maxOrg, totalHp, maxHp }
}

const phaseAttackMultiplier = (phase: CombatPhase, melee: number, arcane: number): number => {
  switch (phase) {
    case 'skirmish':
      return melee * 0.75 + arcane * 1.15
    case 'charge':
      return melee * 1.2 + arcane * 0.75
    case 'arcane':
      return melee * 0.65 + arcane * 1.45
    case 'melee':
      return melee * 1.15 + arcane * 0.9
  }
}

const computeDamageOutput = (
  attack: number,
  opposingMitigation: number,
  roll: number,
): { orgDamage: number; hpDamage: number } => {
  const rollFactor = 0.72 + roll * 0.1
  const effectiveAttack = attack * rollFactor
  const blocked = Math.min(effectiveAttack, opposingMitigation)
  const overflow = Math.max(0, effectiveAttack - opposingMitigation)
  const raw = blocked * 0.18 + overflow * 0.52
  const orgDamage = Math.max(0.85, raw * 0.13)
  const hpDamage = Math.max(0.55, raw * 0.09)
  return { orgDamage, hpDamage }
}

export const computeBattleProgress = (
  attackerIds: string[],
  defenderIds: string[],
  squads: Record<string, Squad>,
): number => {
  const sumStrength = (ids: string[]) =>
    ids.reduce((acc, id) => {
      const sq = squads[id]
      if (!sq || sq.org <= 0 || sq.hp <= 0) return acc
      return acc + sq.org * 1.6 + sq.hp * 0.35
    }, 0)

  const atk = sumStrength(attackerIds)
  const def = sumStrength(defenderIds)
  if (atk + def <= 0) return 50
  return Math.round((atk / (atk + def)) * 100)
}

export const computeBattleMidpoint = (
  targetProvince: Province,
  originIds: string[],
  provinces: Record<string, Province>,
): Vec2 => {
  if (originIds.length === 0) return targetProvince.center
  let ox = 0
  let oz = 0
  let count = 0
  for (const id of originIds) {
    const p = provinces[id]
    if (!p) continue
    ox += p.center.x
    oz += p.center.z
    count += 1
  }
  if (count === 0) return targetProvince.center
  return {
    x: (targetProvince.center.x + ox / count) * 0.5,
    z: (targetProvince.center.z + oz / count) * 0.5,
  }
}

export type BattleTickResult = {
  battle: Battle
  updatedSquads: Record<string, Squad>
  brokenAttackerIds: string[]
  brokenDefenderIds: string[]
  winner: 'attacker' | 'defender' | null
}

export const resolveBattleTick = (
  battle: Battle,
  tick: number,
  squads: Record<string, Squad>,
  provinces: Record<string, Province>,
  templates: Record<string, FormationTemplate>,
  factions: Record<FactionId, Faction>,
  suppliedByFaction: Record<FactionId, Set<string>>,
): BattleTickResult => {
  const phase = phaseForTick(battle.ticksElapsed)
  const attackerRoll = deterministicRoll(battle.id, tick, 1)
  const defenderRoll = deterministicRoll(battle.id, tick, 2)

  const targetProv = provinces[battle.targetProvinceId]
  const terrainMod = TERRAIN_MODIFIERS[targetProv.terrain]

  const atkPower = computeSidePower(
    battle.attackerSquadIds,
    squads,
    templates,
    suppliedByFaction[battle.attackerFactionId],
    factions[battle.attackerFactionId],
  )
  const defPower = computeSidePower(
    battle.defenderSquadIds,
    squads,
    templates,
    suppliedByFaction[battle.defenderFactionId],
    factions[battle.defenderFactionId],
  )

  const fortDefBonus = targetProv.hasFort ? 0.2 : 0
  const fortAtkPenalty = targetProv.hasFort ? 0.12 : 0
  const activeDefList = battle.defenderSquadIds
    .map((id) => squads[id])
    .filter((s) => s && s.hp > 0 && s.org > 0)
  const avgEntrenchBonus =
    activeDefList.length > 0
      ? activeDefList.reduce(
          (sum, s) => sum + computeSquadFortifyBonus(s.unitCounts, s.entrenchProgress ?? 0),
          0,
        ) / activeDefList.length
      : 0
  const totalDefBonus = terrainMod.defenseBonus + fortDefBonus + avgEntrenchBonus
  const totalAtkPenalty = terrainMod.attackerPenalty + fortAtkPenalty
  const isFortified = terrainMod.isFortified || targetProv.hasFort
  const siegeBreachRatio = isFortified ? Math.min(0.85, atkPower.siege * 0.024) : 0
  const effectiveTerrainBonus = Math.max(0, totalDefBonus * (1 - siegeBreachRatio))
  const effectiveAtkPenalty = Math.max(0, totalAtkPenalty * (1 - siegeBreachRatio))
  const flankingMultiplier = 1 + Math.min(0.6, Math.max(0, battle.originProvinceIds.length - 1) * 0.25)

  const atkRaw =
    phaseAttackMultiplier(phase, atkPower.melee, atkPower.arcane) *
    (1 - effectiveAtkPenalty) *
    flankingMultiplier
  const defRaw =
    phaseAttackMultiplier(phase, defPower.melee, defPower.arcane) *
    (1 + effectiveTerrainBonus * 0.45)

  const defenderMitigation = defPower.defense * (1 + effectiveTerrainBonus)
  const attackerMitigation = atkPower.breakthrough * (1 - effectiveAtkPenalty * 0.5)

  const dmgToDefenders = computeDamageOutput(atkRaw, defenderMitigation, attackerRoll)
  const dmgToAttackers = computeDamageOutput(defRaw, attackerMitigation, defenderRoll)

  const updatedSquads: Record<string, Squad> = { ...squads }

  const activeDefenders = battle.defenderSquadIds.filter(
    (id) => updatedSquads[id] && updatedSquads[id].org > 0 && updatedSquads[id].hp > 0,
  )
  const activeAttackers = battle.attackerSquadIds.filter(
    (id) => updatedSquads[id] && updatedSquads[id].org > 0 && updatedSquads[id].hp > 0,
  )

  const defShareOrg = activeDefenders.length > 0 ? dmgToDefenders.orgDamage / activeDefenders.length : 0
  const defShareHp = activeDefenders.length > 0 ? dmgToDefenders.hpDamage / activeDefenders.length : 0
  const atkShareOrg = activeAttackers.length > 0 ? dmgToAttackers.orgDamage / activeAttackers.length : 0
  const atkShareHp = activeAttackers.length > 0 ? dmgToAttackers.hpDamage / activeAttackers.length : 0

  const brokenDefenderIds: string[] = []
  const brokenAttackerIds: string[] = []

  for (const id of activeDefenders) {
    const sq = updatedSquads[id]
    const nextOrg = Math.max(0, Number((sq.org - defShareOrg).toFixed(1)))
    const nextHp = Math.max(0, Number((sq.hp - defShareHp).toFixed(1)))
    updatedSquads[id] = { ...sq, org: nextOrg, hp: nextHp }
    if (nextOrg <= 0 || nextHp <= 0) {
      brokenDefenderIds.push(id)
    }
  }

  for (const id of activeAttackers) {
    const sq = updatedSquads[id]
    const nextOrg = Math.max(0, Number((sq.org - atkShareOrg).toFixed(1)))
    const nextHp = Math.max(0, Number((sq.hp - atkShareHp).toFixed(1)))
    updatedSquads[id] = { ...sq, org: nextOrg, hp: nextHp }
    if (nextOrg <= 0 || nextHp <= 0) {
      brokenAttackerIds.push(id)
    }
  }

  const remainingAttackers = activeAttackers.filter((id) => !brokenAttackerIds.includes(id))
  const remainingDefenders = activeDefenders.filter((id) => !brokenDefenderIds.includes(id))

  let winner: 'attacker' | 'defender' | null = null
  if (remainingDefenders.length === 0 && remainingAttackers.length > 0) {
    winner = 'attacker'
  } else if (remainingAttackers.length === 0) {
    winner = 'defender'
  }

  const entry: BattleLogEntry = {
    tick,
    phase,
    attackerRoll,
    defenderRoll,
    attackerOrgLoss: Number(dmgToAttackers.orgDamage.toFixed(1)),
    defenderOrgLoss: Number(dmgToDefenders.orgDamage.toFixed(1)),
    attackerHpLoss: Number(dmgToAttackers.hpDamage.toFixed(1)),
    defenderHpLoss: Number(dmgToDefenders.hpDamage.toFixed(1)),
  }

  const nextLog = [...battle.log.slice(-11), entry]
  const nextProgress =
    winner === 'attacker'
      ? 100
      : winner === 'defender'
        ? 0
        : computeBattleProgress(remainingAttackers, remainingDefenders, updatedSquads)

  const nextBattle: Battle = {
    ...battle,
    ticksElapsed: battle.ticksElapsed + 1,
    phase,
    attackerRoll,
    defenderRoll,
    progress: nextProgress,
    log: nextLog,
  }

  return {
    battle: nextBattle,
    updatedSquads,
    brokenAttackerIds,
    brokenDefenderIds,
    winner,
  }
}

export const findRetreatProvince = (
  fromProvinceId: string,
  factionId: FactionId,
  provinces: Record<string, Province>,
  squads: Record<string, Squad>,
): string | null => {
  const origin = provinces[fromProvinceId]
  if (!origin) return null

  const candidates = origin.neighbors
    .map((id) => provinces[id])
    .filter((p) => {
      if (!p || p.ownerId !== factionId || TERRAIN_MODIFIERS[p.terrain].isImpassable) return false
      const hasHostile = Object.values(squads).some(
        (sq) => sq.provinceId === p.id && sq.factionId !== factionId && sq.hp > 0,
      )
      return !hasHostile
    })

  if (candidates.length === 0) return null

  const scored = candidates.map((p) => {
    const friendlyCount = Object.values(squads).filter(
      (sq) => sq.provinceId === p.id && sq.factionId === factionId,
    ).length
    const terrainDef = TERRAIN_MODIFIERS[p.terrain].defenseBonus
    const score = friendlyCount * 3 + (p.isCapital ? 2 : 0) + terrainDef * 4
    return { id: p.id, score }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored[0].id
}

export const estimateCombatOutcome = (
  attackerSquadIds: string[],
  targetProvinceId: string,
  state: GameState,
  suppliedByFaction: Record<FactionId, Set<string>>,
): { forecast: CombatForecast; ratio: number } | null => {
  const targetProv = state.provinces[targetProvinceId]
  if (!targetProv) return null

  const explicitAttackers = attackerSquadIds
    .map((id) => state.squads[id])
    .filter((s) => s && s.hp > 0 && s.org > 0)
  if (explicitAttackers.length === 0) return null

  const atkFactionId = explicitAttackers[0].factionId
  const attackerIdSet = new Set(explicitAttackers.map((s) => s.id))
  for (const s of Object.values(state.squads)) {
    if (
      s.factionId === atkFactionId &&
      s.hp > 0 &&
      s.org > 0 &&
      !attackerIdSet.has(s.id) &&
      (s.status === 'moving' || s.status === 'fighting' || s.status === 'sieging') &&
      s.movement?.toProvinceId === targetProvinceId
    ) {
      attackerIdSet.add(s.id)
    }
  }
  const attackers = Array.from(attackerIdSet)
    .map((id) => state.squads[id])
    .filter((s) => s && s.hp > 0 && s.org > 0)
  const defenders = Object.values(state.squads).filter(
    (s) =>
      s.provinceId === targetProvinceId &&
      s.factionId !== atkFactionId &&
      s.status !== 'retreating' &&
      s.hp > 0 &&
      s.org > 0,
  )
  if (defenders.length === 0) return null

  const defFactionId = defenders[0].factionId
  const atkPower = computeSidePower(
    attackers.map((s) => s.id),
    state.squads,
    state.templates,
    suppliedByFaction[atkFactionId],
    state.factions[atkFactionId],
  )
  const defPower = computeSidePower(
    defenders.map((s) => s.id),
    state.squads,
    state.templates,
    suppliedByFaction[defFactionId],
    state.factions[defFactionId],
  )

  const terrainMod = TERRAIN_MODIFIERS[targetProv.terrain]
  const fortDefBonus = targetProv.hasFort ? 0.2 : 0
  const fortAtkPenalty = targetProv.hasFort ? 0.12 : 0
  const avgEntrenchBonus =
    defenders.length > 0
      ? defenders.reduce(
          (sum, s) => sum + computeSquadFortifyBonus(s.unitCounts, s.entrenchProgress ?? 0),
          0,
        ) / defenders.length
      : 0
  const totalDefBonus = terrainMod.defenseBonus + fortDefBonus + avgEntrenchBonus
  const totalAtkPenalty = terrainMod.attackerPenalty + fortAtkPenalty
  const isFortified = terrainMod.isFortified || targetProv.hasFort
  const siegeBreachRatio = isFortified ? Math.min(0.85, atkPower.siege * 0.024) : 0
  const effectiveDefBonus = Math.max(0, totalDefBonus * (1 - siegeBreachRatio))
  const effectiveAtkPenalty = Math.max(0, totalAtkPenalty * (1 - siegeBreachRatio))

  const distinctOrigins = new Set(attackers.map((s) => s.provinceId)).size
  const flankingMult = 1 + Math.min(0.6, Math.max(0, distinctOrigins - 1) * 0.25)

  const atkOff = (atkPower.melee + atkPower.arcane * 1.1) * (1 - effectiveAtkPenalty) * flankingMult
  const defOff = (defPower.melee + defPower.arcane * 1.1) * (1 + effectiveDefBonus * 0.45)

  const atkScore = (atkOff + atkPower.breakthrough * 0.65) * (0.5 + atkPower.totalOrg / Math.max(1, atkPower.maxOrg) * 0.5)
  const defScore = (defOff + defPower.defense * (1 + effectiveDefBonus) * 0.65) * (0.5 + defPower.totalOrg / Math.max(1, defPower.maxOrg) * 0.5)

  const ratio = atkScore / Math.max(1, defScore)
  const forecast: CombatForecast =
    ratio >= 1.2 ? 'victory' : ratio >= 0.82 ? 'risky' : 'defeat'

  return { forecast, ratio: Number(ratio.toFixed(2)) }
}
