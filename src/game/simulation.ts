import { planAiActions } from './ai'
import {
  computeBattleMidpoint,
  computeBattleProgress,
  findRetreatProvince,
  resolveBattleTick,
} from './combat'
import { createSquadFromTemplate } from './mapGen'
import type {
  Battle,
  CampReward,
  Faction,
  FactionId,
  FormationTemplate,
  GameEvent,
  GameState,
  Province,
  ProvinceUpgradeId,
  RealmStance,
  RecruitmentOrder,
  Squad,
} from './types'
import {
  computeSquadUpkeep,
  computeTemplateStats,
  formatOrdinal,
  isTemplateFlying,
  STANCE_DEFINITIONS,
  TERRAIN_MODIFIERS,
  UPGRADE_DEFINITIONS,
} from './units'

export const canRecruitInProvince = (prov: Province): boolean =>
  !TERRAIN_MODIFIERS[prov.terrain].isImpassable &&
  (prov.isCapital || prov.terrain === 'citadel' || prov.isControlPoint)

export const isProvinceFortifiedForSiege = (prov: Province): boolean =>
  prov.ownerId !== 'neutral' && (prov.terrain === 'citadel' || prov.hasFort)

export const computeFactionUpkeep = (
  factionId: FactionId,
  state: GameState,
): { gold: number; mana: number } => {
  let gold = 0
  let mana = state.factions[factionId]?.stance === 'arcane' ? 12 : 0
  for (const sq of Object.values(state.squads)) {
    if (sq.factionId !== factionId) continue
    const u = computeSquadUpkeep(state.templates[sq.templateId])
    gold += u.gold
    mana += u.mana
  }
  return { gold, mana }
}

export const HALFWAY_THRESHOLD = 0.5
export const BASE_MOVE_TICKS = 16
export const RETREAT_SPEED_MULT = 1.85
export const RETREAT_STRENGTH_PENALTY = 0.2
export const ROAD_MOVE_COST = 0.85
export const OFF_ROAD_PENALTY = 1.35

export const hasRoadBetween = (
  provAId: string,
  provBId: string,
  roadEdges: Array<[string, string]>,
): boolean =>
  roadEdges.some(
    ([a, b]) => (a === provAId && b === provBId) || (a === provBId && b === provAId),
  )

export const computeEdgeMoveCost = (
  fromId: string,
  toId: string,
  provinces: Record<string, Province>,
  roadEdges: Array<[string, string]>,
  isFlying: boolean,
): number => {
  const target = provinces[toId]
  if (!target) return Infinity
  const terrainMod = TERRAIN_MODIFIERS[target.terrain]
  if (isFlying) return 1.0
  if (terrainMod.isImpassable) return Infinity
  if (hasRoadBetween(fromId, toId, roadEdges)) return ROAD_MOVE_COST
  return Number((terrainMod.moveCost * OFF_ROAD_PENALTY).toFixed(2))
}

const pushEvent = (
  events: GameEvent[],
  tick: number,
  seqId: number,
  text: string,
  kind: GameEvent['kind'],
  provinceId?: string,
  loot?: CampReward,
  factionId?: FactionId,
  previousOwnerId?: FactionId,
): GameEvent[] => {
  const next: GameEvent = {
    id: `evt-${tick}-${seqId}`,
    tick,
    text,
    kind,
    factionId,
    previousOwnerId,
    provinceId,
    loot,
  }
  return [next, ...events].slice(0, 30)
}

export const isTruceActive = (state: GameState): boolean => state.tick < state.truceEndTick

export const isBlockedByTruce = (
  moverFactionId: FactionId,
  targetOwnerId: FactionId,
  truceActive: boolean,
): boolean => {
  if (!truceActive) return false
  if (moverFactionId === 'neutral' || targetOwnerId === 'neutral') return false
  return moverFactionId !== targetOwnerId
}

export const findProvincePath = (
  startId: string,
  goalId: string,
  provinces: Record<string, Province>,
  roadEdges: Array<[string, string]> = [],
  isFlying = false,
  moverFactionId?: FactionId,
  truceActive = false,
): string[] => {
  if (startId === goalId) return []
  const goalProv = provinces[goalId]
  if (!goalProv || (!isFlying && TERRAIN_MODIFIERS[goalProv.terrain].isImpassable)) return []
  if (moverFactionId && isBlockedByTruce(moverFactionId, goalProv.ownerId, truceActive)) return []

  const dist: Record<string, number> = { [startId]: 0 }
  const prev: Record<string, string | null> = { [startId]: null }
  const unvisited = new Set<string>(Object.keys(provinces))

  while (unvisited.size > 0) {
    let bestId: string | null = null
    let bestDist = Infinity
    for (const id of unvisited) {
      const d = dist[id] ?? Infinity
      if (d < bestDist) {
        bestDist = d
        bestId = id
      }
    }
    if (!bestId || bestDist === Infinity) break
    if (bestId === goalId) {
      const path: string[] = []
      let cur: string | null = goalId
      while (cur && cur !== startId) {
        path.unshift(cur)
        cur = prev[cur] ?? null
      }
      return path
    }
    unvisited.delete(bestId)

    const current = provinces[bestId]
    if (!current) continue
    for (const neighborId of current.neighbors) {
      if (!unvisited.has(neighborId)) continue
      const nProv = provinces[neighborId]
      if (moverFactionId && nProv && isBlockedByTruce(moverFactionId, nProv.ownerId, truceActive)) {
        continue
      }
      const stepCost = computeEdgeMoveCost(bestId, neighborId, provinces, roadEdges, isFlying)
      if (!Number.isFinite(stepCost)) continue
      let transitPenalty = 0
      if (moverFactionId && neighborId !== goalId && nProv && nProv.ownerId !== moverFactionId) {
        if (nProv.campReward || nProv.ownerId !== 'neutral') {
          transitPenalty = 12
        } else {
          transitPenalty = 2.5
        }
      }
      const alt = bestDist + stepCost + transitPenalty
      if (alt < (dist[neighborId] ?? Infinity)) {
        dist[neighborId] = alt
        prev[neighborId] = bestId
      }
    }
  }
  return []
}

export const issueMoveOrder = (
  state: GameState,
  squadId: string,
  targetProvinceId: string,
): GameState => {
  const sq = state.squads[squadId]
  if (!sq) return state
  if (sq.factionId === 'neutral') return state
  if (sq.status === 'retreating' || sq.status === 'fighting') return state
  if (sq.provinceId === targetProvinceId) {
    return sq.status === 'moving' || sq.status === 'sieging'
      ? cancelMoveOrder(state, squadId)
      : state
  }

  const isFlying = isTemplateFlying(state.templates[sq.templateId])
  const path = findProvincePath(
    sq.provinceId,
    targetProvinceId,
    state.provinces,
    state.roadEdges,
    isFlying,
    sq.factionId,
    isTruceActive(state),
  )
  if (path.length === 0) return state

  const [firstHop, ...restPath] = path
  const keepProgress =
    sq.status === 'moving' &&
    sq.movement &&
    sq.movement.toProvinceId === firstHop &&
    !sq.movement.isRetreat
      ? sq.movement.progress
      : 0

  const nextSquad: Squad = {
    ...sq,
    status: 'moving',
    movement: {
      fromProvinceId: sq.provinceId,
      toProvinceId: firstHop,
      queuedPath: restPath,
      progress: keepProgress,
      isRetreat: false,
      isReversing: false,
    },
  }

  return {
    ...state,
    squads: { ...state.squads, [squadId]: nextSquad },
  }
}

export const cancelMoveOrder = (state: GameState, squadId: string): GameState => {
  const sq = state.squads[squadId]
  if (!sq || (sq.status !== 'moving' && sq.status !== 'sieging') || !sq.movement) return state

  const nextSquad: Squad = {
    ...sq,
    status: 'idle',
    movement: null,
  }

  return {
    ...state,
    squads: { ...state.squads, [squadId]: nextSquad },
  }
}

export const computeTemplateEditCost = (
  existing: FormationTemplate | undefined,
  next: FormationTemplate,
): { gold: number; mana: number } => {
  if (!existing) {
    return { gold: 35, mana: 10 }
  }
  let changedSlots = 0
  for (const slot of next.slots) {
    const prev = existing.slots.find((s) => s.row === slot.row && s.col === slot.col)
    if ((prev?.unitType ?? null) !== (slot.unitType ?? null)) {
      changedSlots += 1
    }
  }
  if (changedSlots === 0) {
    return { gold: 0, mana: 0 }
  }
  return {
    gold: changedSlots * 20,
    mana: changedSlots * 8,
  }
}

export const saveTemplate = (state: GameState, template: FormationTemplate): GameState => {
  const stats = computeTemplateStats(template)
  if (stats.unitCount === 0) return state

  const existing = state.templates[template.id]
  const cost = computeTemplateEditCost(existing, template)
  const faction = state.factions[template.factionId]
  if (!faction || faction.gold < cost.gold || faction.mana < cost.mana) return state

  const nextFaction: Faction = {
    ...faction,
    gold: faction.gold - cost.gold,
    mana: faction.mana - cost.mana,
  }

  const nextSquads: Record<string, Squad> = { ...state.squads }
  for (const sqId of Object.keys(nextSquads)) {
    const sq = nextSquads[sqId]
    if (sq.templateId !== template.id) continue
    nextSquads[sqId] = {
      ...sq,
      maxHp: stats.maxHp,
      hp: Math.min(sq.hp, stats.maxHp),
      maxOrg: stats.maxOrg,
      org: Math.min(sq.org, stats.maxOrg),
      unitCounts: { ...stats.counts },
    }
  }

  return {
    ...state,
    factions: { ...state.factions, [template.factionId]: nextFaction },
    templates: {
      ...state.templates,
      [template.id]: template,
    },
    squads: nextSquads,
  }
}

export const deleteTemplate = (state: GameState, templateId: string): GameState => {
  const tpl = state.templates[templateId]
  if (!tpl) return state
  const sameFactionTemplates = Object.values(state.templates).filter(
    (t) => t.factionId === tpl.factionId,
  )
  if (sameFactionTemplates.length <= 1) return state

  const nextTemplates = { ...state.templates }
  delete nextTemplates[templateId]
  return {
    ...state,
    templates: nextTemplates,
  }
}

export const queueRecruitment = (
  state: GameState,
  factionId: FactionId,
  templateId: string,
  provinceId: string,
): GameState => {
  const faction = state.factions[factionId]
  const template = state.templates[templateId]
  const province = state.provinces[provinceId]
  if (!faction || !template || !province) return state
  if (province.ownerId !== factionId) return state
  if (!canRecruitInProvince(province)) return state
  if (template.factionId !== factionId) return state

  const stats = computeTemplateStats(template)
  if (stats.unitCount === 0) return state
  if (
    faction.gold < stats.goldCost ||
    faction.mana < stats.manaCost ||
    faction.manpower < stats.manpowerCost
  ) {
    return state
  }

  const nextFaction: Faction = {
    ...faction,
    gold: faction.gold - stats.goldCost,
    mana: faction.mana - stats.manaCost,
    manpower: faction.manpower - stats.manpowerCost,
  }

  const order: RecruitmentOrder = {
    id: `rec-${state.nextEntityId}`,
    factionId,
    templateId,
    provinceId,
    ticksRemaining: stats.trainTicks,
    totalTicks: stats.trainTicks,
  }

  return {
    ...state,
    nextEntityId: state.nextEntityId + 1,
    factions: { ...state.factions, [factionId]: nextFaction },
    recruitmentQueue: [...state.recruitmentQueue, order],
  }
}

export const getSquadWorldPosition = (
  sq: Squad,
  provinces: Record<string, Province>,
): { x: number; z: number } => {
  const from = provinces[sq.movement?.fromProvinceId ?? sq.provinceId]
  if (!from) return { x: 0, z: 0 }
  if (!sq.movement) return from.center
  const to = provinces[sq.movement.toProvinceId]
  if (!to) return from.center
  const t = Math.max(0, Math.min(1, sq.movement.progress))
  return {
    x: from.center.x + (to.center.x - from.center.x) * t,
    z: from.center.z + (to.center.z - from.center.z) * t,
  }
}

const applyRetreatStrengthLoss = (hp: number): number =>
  Math.max(1, Number((hp * (1 - RETREAT_STRENGTH_PENALTY)).toFixed(1)))

const handleBrokenAttacker = (sq: Squad): Squad => {
  const nextHp = applyRetreatStrengthLoss(sq.hp)
  if (!sq.movement) {
    return { ...sq, hp: nextHp, status: 'idle', battleId: null }
  }
  return {
    ...sq,
    hp: nextHp,
    status: 'retreating',
    battleId: null,
    movement: {
      ...sq.movement,
      isRetreat: true,
      isReversing: true,
    },
  }
}

const handleBrokenDefender = (
  sq: Squad,
  provinces: Record<string, Province>,
  squads: Record<string, Squad>,
): { squad: Squad | null; shattered: boolean; retreatToName: string | null } => {
  if (sq.hp <= 0 || sq.factionId === 'neutral') {
    return { squad: null, shattered: true, retreatToName: null }
  }
  const retreatTargetId = findRetreatProvince(sq.provinceId, sq.factionId, provinces, squads)
  if (!retreatTargetId) {
    return { squad: null, shattered: true, retreatToName: null }
  }
  const nextSquad: Squad = {
    ...sq,
    hp: applyRetreatStrengthLoss(sq.hp),
    status: 'retreating',
    battleId: null,
    movement: {
      fromProvinceId: sq.provinceId,
      toProvinceId: retreatTargetId,
      queuedPath: [],
      progress: 0,
      isRetreat: true,
      isReversing: false,
    },
  }
  return {
    squad: nextSquad,
    shattered: false,
    retreatToName: provinces[retreatTargetId]?.name ?? null,
  }
}

export const computeVisibleProvinces = (
  factionId: FactionId,
  provinces: Record<string, Province>,
  squads: Record<string, Squad>,
): Set<string> => {
  const visible = new Set<string>()
  for (const prov of Object.values(provinces)) {
    if (prov.ownerId !== factionId) continue
    visible.add(prov.id)
    for (const nId of prov.neighbors) {
      visible.add(nId)
    }
  }
  for (const sq of Object.values(squads)) {
    if (sq.factionId !== factionId) continue
    visible.add(sq.provinceId)
    const p = provinces[sq.provinceId]
    if (p) {
      for (const nId of p.neighbors) {
        visible.add(nId)
      }
    }
  }
  return visible
}

export const computeSuppliedProvinces = (
  factionId: FactionId,
  provinces: Record<string, Province>,
): Set<string> => {
  const hubs = Object.values(provinces).filter(
    (p) =>
      p.ownerId === factionId &&
      (p.isCapital || p.terrain === 'citadel' || p.isControlPoint) &&
      !TERRAIN_MODIFIERS[p.terrain].isImpassable,
  )
  const supplied = new Set<string>()
  const queue: string[] = []

  for (const hub of hubs) {
    supplied.add(hub.id)
    queue.push(hub.id)
  }

  while (queue.length > 0) {
    const curId = queue.shift()!
    const cur = provinces[curId]
    if (!cur) continue
    for (const nId of cur.neighbors) {
      if (supplied.has(nId)) continue
      const nProv = provinces[nId]
      if (!nProv || nProv.ownerId !== factionId) continue
      if (TERRAIN_MODIFIERS[nProv.terrain].isImpassable) continue
      supplied.add(nId)
      queue.push(nId)
    }
  }

  return supplied
}

export const buildProvinceUpgrade = (
  state: GameState,
  factionId: FactionId,
  provinceId: string,
  upgradeId: ProvinceUpgradeId,
): GameState => {
  const faction = state.factions[factionId]
  const prov = state.provinces[provinceId]
  if (!faction || !prov || prov.ownerId !== factionId) return state
  if (TERRAIN_MODIFIERS[prov.terrain].isImpassable) return state

  if (upgradeId === 'fort' && prov.hasFort) return state
  if (upgradeId === 'market' && prov.hasMarket) return state
  if (upgradeId === 'spire' && prov.hasSpire) return state

  const def = UPGRADE_DEFINITIONS[upgradeId]
  if (faction.gold < def.goldCost || faction.mana < def.manaCost) return state

  const nextFaction: Faction = {
    ...faction,
    gold: faction.gold - def.goldCost,
    mana: faction.mana - def.manaCost,
  }
  const nextProv: Province = {
    ...prov,
    hasFort: upgradeId === 'fort' ? true : prov.hasFort,
    hasMarket: upgradeId === 'market' ? true : prov.hasMarket,
    hasSpire: upgradeId === 'spire' ? true : prov.hasSpire,
  }

  const nextEvents =
    factionId === state.playerFactionId
      ? pushEvent(
          state.events,
          state.tick,
          state.nextEntityId,
          `Built ${def.name} in ${prov.name}.`,
          'recruit',
          prov.id,
        )
      : state.events

  return {
    ...state,
    nextEntityId: state.nextEntityId + 1,
    factions: { ...state.factions, [factionId]: nextFaction },
    provinces: { ...state.provinces, [provinceId]: nextProv },
    events: nextEvents,
  }
}

export const setFactionStance = (
  state: GameState,
  factionId: FactionId,
  stance: RealmStance,
): GameState => {
  const faction = state.factions[factionId]
  if (!faction || faction.stance === stance) return state
  return {
    ...state,
    factions: {
      ...state.factions,
      [factionId]: { ...faction, stance },
    },
  }
}

export const advanceTick = (state: GameState): GameState => {
  if (state.winnerFactionId) return state

  const nextTick = state.tick + 1
  let nextEntityId = state.nextEntityId
  let factions: Record<FactionId, Faction> = { ...state.factions }
  let provinces: Record<string, Province> = { ...state.provinces }
  let squads: Record<string, Squad> = { ...state.squads }
  let battles: Record<string, Battle> = { ...state.battles }
  let events: GameEvent[] = state.events
  const stats = {
    battlesWon: { ...state.stats.battlesWon },
    provincesConquered: { ...state.stats.provincesConquered },
    squadsRaised: { ...state.stats.squadsRaised },
    squadsShattered: { ...state.stats.squadsShattered },
  }

  const suppliedByFaction: Record<FactionId, Set<string>> = {
    valoria: computeSuppliedProvinces('valoria', provinces),
    ironhold: computeSuppliedProvinces('ironhold', provinces),
    neutral: new Set<string>(Object.keys(provinces)),
  }

  if (nextTick === state.truceEndTick) {
    events = pushEvent(
      events,
      nextTick,
      nextEntityId++,
      'THE TRUCE HAS ENDED! Full war between Valoria and Ironhold begins!',
      'combat',
    )
  }

  if (nextTick % 6 === 0) {
    const incomeMap: Record<FactionId, { gold: number; mana: number; manpower: number }> = {
      valoria: { gold: 0, mana: 0, manpower: 0 },
      ironhold: { gold: 0, mana: 0, manpower: 0 },
      neutral: { gold: 0, mana: 0, manpower: 0 },
    }
    for (const prov of Object.values(provinces)) {
      if (prov.ownerId === 'neutral') continue
      const inc = incomeMap[prov.ownerId]
      inc.gold += prov.goldIncome + (prov.hasMarket ? 6 : 0)
      inc.mana += prov.manaIncome + (prov.hasSpire ? 6 : 0)
      inc.manpower += prov.manpowerIncome + (prov.hasMarket ? 3 : 0)
    }
    const aiMult =
      state.difficulty === 'brutal' ? 1.3 : state.difficulty === 'skirmish' ? 0.8 : 1.0
    for (const fId of ['valoria', 'ironhold'] as FactionId[]) {
      const f = factions[fId]
      const inc = incomeMap[fId]
      const stance = STANCE_DEFINITIONS[f.stance]
      const mult = f.isPlayer ? 1.0 : aiMult
      let goldUpkeep = 0
      let manaUpkeep = f.stance === 'arcane' ? 12 : 0
      for (const sq of Object.values(squads)) {
        if (sq.factionId !== fId) continue
        const u = computeSquadUpkeep(state.templates[sq.templateId])
        goldUpkeep += u.gold
        manaUpkeep += u.mana
      }
      const nextGold = Math.max(0, f.gold + Math.round(inc.gold * mult) - goldUpkeep)
      const rawMana = f.mana + Math.round(inc.mana * stance.manaIncomeMult * mult) - manaUpkeep
      const nextMana = Math.max(0, rawMana)
      const nextStance = f.stance === 'arcane' && rawMana < 0 ? 'balanced' : f.stance
      factions[fId] = {
        ...f,
        gold: nextGold,
        mana: nextMana,
        manpower: f.manpower + Math.round(inc.manpower * mult),
        stance: nextStance,
      }
    }
  }

  const nextQueue: RecruitmentOrder[] = []
  for (const order of state.recruitmentQueue) {
    const remaining = order.ticksRemaining - 1
    if (remaining > 0) {
      nextQueue.push({ ...order, ticksRemaining: remaining })
      continue
    }
    const tpl = state.templates[order.templateId]
    if (!tpl) continue
    let deployProv = provinces[order.provinceId]
    if (!deployProv || deployProv.ownerId !== order.factionId) {
      const fallback = Object.values(provinces).find((p) => p.ownerId === order.factionId)
      if (!fallback) continue
      deployProv = fallback
    }
    const sqId = `sq-${nextEntityId++}`
    const existingCount = Object.values(squads).filter(
      (s) => s.factionId === order.factionId,
    ).length
    const sqName = `${formatOrdinal(existingCount + 1)} ${tpl.name}`
    squads[sqId] = createSquadFromTemplate(sqId, sqName, tpl, deployProv.id)
    stats.squadsRaised[order.factionId] += 1
    if (order.factionId === state.playerFactionId) {
      events = pushEvent(
        events,
        nextTick,
        nextEntityId++,
        `${sqName} deployed in ${deployProv.name}.`,
        'recruit',
        deployProv.id,
      )
    }
  }

  for (const sqId of Object.keys(squads)) {
    const sq = squads[sqId]
    if (sq.status !== 'idle' || sq.factionId === 'neutral') continue
    const faction = factions[sq.factionId]
    const stance = STANCE_DEFINITIONS[faction.stance]
    const prov = provinces[sq.provinceId]
    const isSupplied = suppliedByFaction[sq.factionId].has(sq.provinceId)
    const spireBonus = prov?.hasSpire ? 1.5 : 1.0
    const supplyOrgMult = isSupplied ? 1.0 : 0.25

    let nextOrg = sq.org
    let nextHp = sq.hp
    if (nextOrg < sq.maxOrg) {
      const orgGain = 2.4 * stance.orgRecoveryMult * spireBonus * supplyOrgMult
      nextOrg = Math.min(sq.maxOrg, Number((nextOrg + orgGain).toFixed(1)))
    }
    if (isSupplied && nextHp < sq.maxHp && faction && faction.manpower >= 3) {
      const heal = Math.min(sq.maxHp - nextHp, 4.5)
      nextHp = Number((nextHp + heal).toFixed(1))
      factions[sq.factionId] = { ...faction, manpower: Math.max(0, faction.manpower - 3) }
    }
    if (nextOrg !== sq.org || nextHp !== sq.hp) {
      squads[sqId] = { ...sq, org: nextOrg, hp: nextHp }
    }
  }

  const nextBattles: Record<string, Battle> = {}
  for (const battle of Object.values(battles)) {
    const result = resolveBattleTick(
      battle,
      nextTick,
      squads,
      provinces,
      state.templates,
      factions,
      suppliedByFaction,
    )
    squads = result.updatedSquads

    const stillActiveAttackers = result.battle.attackerSquadIds.filter(
      (id) => !result.brokenAttackerIds.includes(id) && squads[id] && squads[id].hp > 0,
    )
    const stillActiveDefenders = result.battle.defenderSquadIds.filter(
      (id) => !result.brokenDefenderIds.includes(id) && squads[id] && squads[id].hp > 0,
    )

    for (const brokenAtkId of result.brokenAttackerIds) {
      const sq = squads[brokenAtkId]
      if (!sq) continue
      if (sq.hp <= 0) {
        delete squads[brokenAtkId]
        stats.squadsShattered[sq.factionId] += 1
        events = pushEvent(
          events,
          nextTick,
          nextEntityId++,
          `${sq.name} was destroyed at ${provinces[battle.targetProvinceId]?.name}!`,
          'shatter',
          battle.targetProvinceId,
        )
      } else {
        squads[brokenAtkId] = handleBrokenAttacker(sq)
      }
    }

    for (const brokenDefId of result.brokenDefenderIds) {
      const sq = squads[brokenDefId]
      if (!sq) continue
      const defOutcome = handleBrokenDefender(sq, provinces, squads)
      if (defOutcome.shattered || !defOutcome.squad) {
        delete squads[brokenDefId]
        stats.squadsShattered[sq.factionId] += 1
        events = pushEvent(
          events,
          nextTick,
          nextEntityId++,
          `${sq.name} was encircled and shattered in ${provinces[battle.targetProvinceId]?.name}!`,
          'shatter',
          battle.targetProvinceId,
        )
      } else {
        squads[brokenDefId] = defOutcome.squad
        events = pushEvent(
          events,
          nextTick,
          nextEntityId++,
          `${sq.name} retreated to ${defOutcome.retreatToName}.`,
          'retreat',
          battle.targetProvinceId,
        )
      }
    }

    if (result.winner === 'attacker') {
      stats.battlesWon[battle.attackerFactionId] += 1
      for (const atkId of stillActiveAttackers) {
        const sq = squads[atkId]
        if (!sq) continue
        squads[atkId] = { ...sq, status: 'moving', battleId: null }
      }
      for (const defId of stillActiveDefenders) {
        const sq = squads[defId]
        if (!sq) continue
        const defOutcome = handleBrokenDefender(sq, provinces, squads)
        if (defOutcome.shattered || !defOutcome.squad) {
          delete squads[defId]
        } else {
          squads[defId] = defOutcome.squad
        }
      }
      events = pushEvent(
        events,
        nextTick,
        nextEntityId++,
        `${factions[battle.attackerFactionId].name} won the clash for ${provinces[battle.targetProvinceId]?.name}!`,
        'combat',
        battle.targetProvinceId,
      )
    } else if (result.winner === 'defender') {
      stats.battlesWon[battle.defenderFactionId] += 1
      for (const defId of stillActiveDefenders) {
        const sq = squads[defId]
        if (!sq) continue
        squads[defId] = { ...sq, status: 'idle', battleId: null }
      }
      for (const atkId of stillActiveAttackers) {
        const sq = squads[atkId]
        if (!sq) continue
        squads[atkId] = handleBrokenAttacker(sq)
      }
      events = pushEvent(
        events,
        nextTick,
        nextEntityId++,
        `${factions[battle.defenderFactionId].name} repelled the assault on ${provinces[battle.targetProvinceId]?.name}!`,
        'retreat',
        battle.targetProvinceId,
      )
    } else {
      nextBattles[battle.id] = {
        ...result.battle,
        attackerSquadIds: stillActiveAttackers,
        defenderSquadIds: stillActiveDefenders,
      }
    }
  }
  battles = nextBattles

  const siegeDamageByProv: Record<string, number> = {}
  const besiegersByProv: Record<string, string[]> = {}
  const hasSiegeEngineByProv: Record<string, boolean> = {}
  for (const sq of Object.values(squads)) {
    if (sq.status !== 'sieging' || !sq.movement) continue
    const tId = sq.movement.toProvinceId
    const tProv = provinces[tId]
    if (!tProv || tProv.ownerId === sq.factionId) {
      squads[sq.id] = { ...sq, status: 'idle', movement: null }
      continue
    }
    const tpl = state.templates[sq.templateId]
    const siegePow = tpl ? computeTemplateStats(tpl).siegePower : 1
    if (siegePow >= 15) hasSiegeEngineByProv[tId] = true
    siegeDamageByProv[tId] = (siegeDamageByProv[tId] ?? 0) + 2.6 + siegePow * 0.85
    besiegersByProv[tId] = [...(besiegersByProv[tId] ?? []), sq.id]
  }

  for (const prov of Object.values(provinces)) {
    const rawDmg = siegeDamageByProv[prov.id] ?? 0
    if (rawDmg > 0) {
      const toughness =
        (prov.isCapital ? 2.4 : prov.terrain === 'citadel' ? 1.6 : 1.0) +
        (prov.hasFort ? 0.55 : 0)
      const effectiveDmg = rawDmg / toughness
      const besiegers = besiegersByProv[prov.id] ?? []
      const hasEngine = Boolean(hasSiegeEngineByProv[prov.id])
      const garrisonAttrition =
        (prov.isCapital ? 8.5 : prov.terrain === 'citadel' ? 5.5 : 3.5) * (hasEngine ? 0.45 : 1.0)

      for (const bId of besiegers) {
        const bSq = squads[bId]
        if (!bSq) continue
        const nextHp = Math.max(1, Number((bSq.hp - garrisonAttrition / besiegers.length).toFixed(1)))
        const nextOrg = Math.max(4, Number((bSq.org - 0.8).toFixed(1)))
        squads[bId] = { ...bSq, hp: nextHp, org: nextOrg }
      }

      const nextSiege = Math.min(100, Number((prov.siegeProgress + effectiveDmg).toFixed(1)))
      if (nextSiege >= 100) {
        const victorFaction = squads[besiegers[0]]?.factionId
        if (victorFaction) {
          provinces[prov.id] = {
            ...prov,
            ownerId: victorFaction,
            siegeProgress: 0,
          }
          stats.provincesConquered[victorFaction] += 1
          events = pushEvent(
            events,
            nextTick,
            nextEntityId++,
            `${factions[victorFaction].name} breached and captured ${prov.name}!`,
            'conquest',
            prov.id,
            undefined,
            victorFaction,
            prov.ownerId,
          )
          for (const bId of besiegers) {
            const bSq = squads[bId]
            if (!bSq || !bSq.movement) continue
            const remainingPath = bSq.movement.queuedPath
            if (remainingPath.length > 0) {
              const [nextHop, ...afterNext] = remainingPath
              squads[bId] = {
                ...bSq,
                provinceId: prov.id,
                status: 'moving',
                movement: {
                  fromProvinceId: prov.id,
                  toProvinceId: nextHop,
                  queuedPath: afterNext,
                  progress: 0,
                  isRetreat: false,
                  isReversing: false,
                },
              }
            } else {
              squads[bId] = {
                ...bSq,
                provinceId: prov.id,
                status: 'idle',
                movement: null,
              }
            }
          }
        }
      } else {
        provinces[prov.id] = { ...prov, siegeProgress: nextSiege }
      }
    } else if (prov.siegeProgress > 0) {
      provinces[prov.id] = {
        ...prov,
        siegeProgress: Math.max(0, Number((prov.siegeProgress - 6).toFixed(1))),
      }
    }
  }

  for (const sqId of Object.keys(squads)) {
    const sq = squads[sqId]
    if (!sq || !sq.movement) continue

    const targetProv = provinces[sq.movement.toProvinceId]
    if (!targetProv) {
      squads[sqId] = { ...sq, status: 'idle', movement: null }
      continue
    }

    const tpl = state.templates[sq.templateId]
    const speed = tpl ? computeTemplateStats(tpl).speed : 1.0
    const stanceSpeed = STANCE_DEFINITIONS[factions[sq.factionId].stance].speedMult
    const isFlying = isTemplateFlying(tpl)
    const edgeCost = computeEdgeMoveCost(
      sq.movement.fromProvinceId,
      sq.movement.toProvinceId,
      provinces,
      state.roadEdges,
      isFlying,
    )
    const baseStep = (speed * stanceSpeed) / (BASE_MOVE_TICKS * Math.max(0.5, edgeCost))

    if (sq.status === 'retreating') {
      if (sq.movement.isReversing) {
        const nextProgress = sq.movement.progress - baseStep * RETREAT_SPEED_MULT
        if (nextProgress <= 0) {
          squads[sqId] = { ...sq, status: 'idle', movement: null }
        } else {
          squads[sqId] = {
            ...sq,
            movement: { ...sq.movement, progress: nextProgress },
          }
        }
      } else {
        const nextProgress = sq.movement.progress + baseStep * RETREAT_SPEED_MULT
        if (nextProgress >= 1) {
          squads[sqId] = {
            ...sq,
            provinceId: sq.movement.toProvinceId,
            status: 'idle',
            movement: null,
          }
        } else {
          squads[sqId] = {
            ...sq,
            movement: { ...sq.movement, progress: nextProgress },
          }
        }
      }
      continue
    }

    if (sq.status !== 'moving') continue

    const truceNow = nextTick < state.truceEndTick
    if (isBlockedByTruce(sq.factionId, targetProv.ownerId, truceNow)) {
      squads[sqId] = { ...sq, status: 'idle', movement: null }
      continue
    }

    const prevProgress = sq.movement.progress
    const nextProgress = prevProgress + baseStep

    const crossedHalfway = prevProgress < HALFWAY_THRESHOLD && nextProgress >= HALFWAY_THRESHOLD
    const pastHalfway = prevProgress >= HALFWAY_THRESHOLD

    if (crossedHalfway || pastHalfway) {
      const hostileDefenders = Object.values(squads).filter(
        (other) =>
          other.id !== sq.id &&
          other.factionId !== sq.factionId &&
          other.provinceId === sq.movement!.toProvinceId &&
          other.status !== 'retreating' &&
          other.hp > 0 &&
          other.org > 0,
      )

      const existingBattle = Object.values(battles).find(
        (b) =>
          b.targetProvinceId === sq.movement!.toProvinceId &&
          b.attackerFactionId === sq.factionId,
      )

      if (hostileDefenders.length > 0 || existingBattle) {
        const clampedProgress = crossedHalfway ? HALFWAY_THRESHOLD : prevProgress

        if (existingBattle) {
          const nextOrigins = existingBattle.originProvinceIds.includes(sq.movement.fromProvinceId)
            ? existingBattle.originProvinceIds
            : [...existingBattle.originProvinceIds, sq.movement.fromProvinceId]
          const nextAtkIds = existingBattle.attackerSquadIds.includes(sq.id)
            ? existingBattle.attackerSquadIds
            : [...existingBattle.attackerSquadIds, sq.id]

          battles[existingBattle.id] = {
            ...existingBattle,
            originProvinceIds: nextOrigins,
            attackerSquadIds: nextAtkIds,
            position: computeBattleMidpoint(targetProv, nextOrigins, provinces),
            progress: computeBattleProgress(nextAtkIds, existingBattle.defenderSquadIds, squads),
          }
          squads[sqId] = {
            ...sq,
            status: 'fighting',
            battleId: existingBattle.id,
            movement: { ...sq.movement, progress: clampedProgress },
          }
        } else {
          const battleId = `bat-${nextEntityId++}`
          const defenderIds = hostileDefenders.map((d) => d.id)
          const defenderFactionId = hostileDefenders[0].factionId
          const originIds = [sq.movement.fromProvinceId]

          squads[sqId] = {
            ...sq,
            status: 'fighting',
            battleId,
            movement: { ...sq.movement, progress: clampedProgress },
          }

          for (const def of hostileDefenders) {
            squads[def.id] = {
              ...squads[def.id],
              status: 'fighting',
              battleId,
              movement: null,
            }
          }

          battles[battleId] = {
            id: battleId,
            targetProvinceId: targetProv.id,
            originProvinceIds: originIds,
            attackerFactionId: sq.factionId,
            defenderFactionId,
            attackerSquadIds: [sqId],
            defenderSquadIds: defenderIds,
            startedTick: nextTick,
            ticksElapsed: 0,
            phase: 'skirmish',
            attackerRoll: 3,
            defenderRoll: 3,
            progress: computeBattleProgress([sqId], defenderIds, squads),
            position: computeBattleMidpoint(targetProv, originIds, provinces),
            log: [],
          }

          events = pushEvent(
            events,
            nextTick,
            nextEntityId++,
            `Halfway clash erupted on the march to ${targetProv.name}!`,
            'combat',
            targetProv.id,
          )
        }
        continue
      }
    }

    if (nextProgress >= 1) {
      const remainingPath = sq.movement.queuedPath
      if (targetProv.ownerId !== sq.factionId) {
        if (isProvinceFortifiedForSiege(targetProv) && targetProv.siegeProgress < 100) {
          squads[sqId] = {
            ...sq,
            status: 'sieging',
            movement: { ...sq.movement, progress: 0.96 },
          }
          if (targetProv.siegeProgress === 0) {
            events = pushEvent(
              events,
              nextTick,
              nextEntityId++,
              `${sq.name} began besieging ${targetProv.name}!`,
              'combat',
              targetProv.id,
            )
          }
          continue
        }

        const reward = targetProv.campReward
        provinces[targetProv.id] = {
          ...targetProv,
          ownerId: sq.factionId,
          siegeProgress: 0,
          campReward: null,
        }
        stats.provincesConquered[sq.factionId] += 1

        if (reward && sq.factionId !== 'neutral') {
          const f = factions[sq.factionId]
          const wonDragon = reward.tier === 'dragon'
          factions[sq.factionId] = {
            ...f,
            gold: f.gold + reward.gold,
            mana: f.mana + reward.mana,
            manpower: f.manpower + reward.manpower,
            hasDragonbane: f.hasDragonbane || wonDragon,
          }
          const isPlayerClear = sq.factionId === state.playerFactionId
          events = pushEvent(
            events,
            nextTick,
            nextEntityId++,
            wonDragon
              ? isPlayerClear
                ? `DRAGONBANE! ${f.name} slayed the Elder Dragon in ${targetProv.name}! (+15% Attack & Breakthrough, +${reward.gold}g)`
                : `DRAGONBANE! ${f.name} slayed the Elder Dragon in ${targetProv.name}!`
              : isPlayerClear
                ? `${f.name} cleared ${reward.label} in ${targetProv.name}! (+${reward.gold}g, +${reward.mana}✦, +${reward.manpower}mp)`
                : `${f.name} cleared ${reward.label} in ${targetProv.name}!`,
            'conquest',
            targetProv.id,
            isPlayerClear ? reward : undefined,
            sq.factionId,
            targetProv.ownerId,
          )
        } else {
          events = pushEvent(
            events,
            nextTick,
            nextEntityId++,
            `${factions[sq.factionId].name} claimed ${targetProv.name}!`,
            'conquest',
            targetProv.id,
            undefined,
            sq.factionId,
            targetProv.ownerId,
          )
        }
      }
      if (remainingPath.length > 0) {
        const [nextHop, ...afterNext] = remainingPath
        squads[sqId] = {
          ...sq,
          provinceId: targetProv.id,
          status: 'moving',
          movement: {
            fromProvinceId: targetProv.id,
            toProvinceId: nextHop,
            queuedPath: afterNext,
            progress: 0,
            isRetreat: false,
            isReversing: false,
          },
        }
      } else {
        squads[sqId] = {
          ...sq,
          provinceId: targetProv.id,
          status: 'idle',
          movement: null,
        }
      }
    } else {
      squads[sqId] = {
        ...sq,
        movement: { ...sq.movement, progress: nextProgress },
      }
    }
  }

  let nextState: GameState = {
    ...state,
    tick: nextTick,
    nextEntityId,
    factions,
    provinces,
    squads,
    battles,
    recruitmentQueue: nextQueue,
    events,
    stats,
  }

  if (nextTick === 1 || nextTick % 5 === 0) {
    const aiActions = planAiActions(nextState)
    for (const action of aiActions) {
      if (action.type === 'move') {
        nextState = issueMoveOrder(nextState, action.squadId, action.targetProvinceId)
      } else if (action.type === 'recruit') {
        nextState = queueRecruitment(
          nextState,
          action.factionId,
          action.templateId,
          action.provinceId,
        )
      } else if (action.type === 'upgrade') {
        nextState = buildProvinceUpgrade(
          nextState,
          action.factionId,
          action.provinceId,
          action.upgradeId,
        )
      } else if (action.type === 'stance') {
        nextState = setFactionStance(nextState, action.factionId, action.stance)
      }
    }
  }

  const passableProvinces = Object.values(nextState.provinces).filter(
    (p) => !TERRAIN_MODIFIERS[p.terrain].isImpassable,
  )
  const countsByFaction: Record<FactionId, number> = {
    valoria: 0,
    ironhold: 0,
    neutral: 0,
  }
  for (const p of passableProvinces) {
    countsByFaction[p.ownerId] += 1
  }
  const winThreshold = Math.ceil(passableProvinces.length * 0.85)
  for (const fId of ['valoria', 'ironhold'] as FactionId[]) {
    const enemyId: FactionId = fId === 'valoria' ? 'ironhold' : 'valoria'
    const enemyHasCapital = Object.values(nextState.provinces).some(
      (p) => p.isCapital && p.ownerId === enemyId,
    )
    if (
      (nextTick >= nextState.truceEndTick && !enemyHasCapital) ||
      countsByFaction[fId] >= winThreshold
    ) {
      nextState = { ...nextState, winnerFactionId: fId, paused: true }
      break
    }
  }

  return nextState
}
