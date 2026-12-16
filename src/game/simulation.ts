import { planAiActions } from './ai'
import {
  computeBattleMidpoint,
  computeBattleProgress,
  findRetreatProvince,
  resolveBattleTick,
} from './combat'
import { createInitialGameState, createSquadFromMembers, MAP_DEFINITIONS } from './mapGen'
import type {
  Battle,
  CampReward,
  Faction,
  FactionId,
  GameEvent,
  GameState,
  MapId,
  Province,
  ProvinceUpgradeId,
  RealmStance,
  RecruitmentOrder,
  Squad,
  UnitMember,
  UnitTypeId,
} from './types'
import {
  BASE_MOVE_TICKS,
  canRecruitInProvince,
  computeAttritionRate,
  computeEdgeMoveCost,
  computeFactionUpkeep,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  findProvincePath,
  getProvinceSupplyLimit,
  getSquadWorldPosition,
  HALFWAY_THRESHOLD,
  hasRoadBetween,
  isBlockedByTruce,
  isProvinceFortifiedForSiege,
  isTruceActive,
  OFF_ROAD_PENALTY,
  RETREAT_SPEED_MULT,
  RETREAT_STRENGTH_PENALTY,
  ROAD_MOVE_COST,
} from './pathing'
import {
  computeSquadStats,
  computeSquadUpkeep,
  computeStarsForXp,
  createUnitMember,
  formatOrdinal,
  formatStars,
  generateHeroIdentity,
  getNextStarXp,
  isSquadFlying,
  MAX_GROUP_SIZE,
  MAX_UNIT_XP,
  MIN_LEADER_STARS,
  pickGroupLeader,
  STANCE_DEFINITIONS,
  TERRAIN_MODIFIERS,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from './units'

export {
  BASE_MOVE_TICKS,
  canRecruitInProvince,
  computeAttritionRate,
  computeEdgeMoveCost,
  computeFactionUpkeep,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  findProvincePath,
  getProvinceSupplyLimit,
  getSquadWorldPosition,
  HALFWAY_THRESHOLD,
  hasRoadBetween,
  isBlockedByTruce,
  isProvinceFortifiedForSiege,
  isTruceActive,
  OFF_ROAD_PENALTY,
  RETREAT_SPEED_MULT,
  RETREAT_STRENGTH_PENALTY,
  ROAD_MOVE_COST,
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
  promotedName?: string,
  promotedStars?: 1 | 2 | 3,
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
    promotedName,
    promotedStars,
  }
  return [next, ...events].slice(0, 30)
}

export const FORTIFY_TICKS = 18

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

  const isFlying = isSquadFlying(sq.members)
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
    entrenchProgress: 0,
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

export const toggleFortifyOrder = (state: GameState, squadId: string): GameState => {
  const sq = state.squads[squadId]
  if (!sq || sq.factionId === 'neutral') return state
  if (sq.status === 'fighting' || sq.status === 'retreating') return state

  if (sq.status === 'fortifying') {
    return {
      ...state,
      squads: {
        ...state.squads,
        [squadId]: {
          ...sq,
          status: 'idle',
          entrenchProgress: 0,
        },
      },
    }
  }

  return {
    ...state,
    squads: {
      ...state.squads,
      [squadId]: {
        ...sq,
        status: 'fortifying',
        movement: null,
        entrenchProgress: sq.status === 'idle' ? (sq.entrenchProgress ?? 0) : 0,
      },
    },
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

const collectUsedVeteranNames = (
  squads: Record<string, Squad>,
  factionId: FactionId,
): Set<string> => {
  const used = new Set<string>()
  for (const s of Object.values(squads)) {
    if (s.factionId !== factionId) continue
    for (const m of s.members) {
      if (m.stars >= 1) used.add(m.name)
    }
  }
  return used
}

const syncSquadMemberStats = (sq: Squad, nextMembers: UnitMember[]): Squad => {
  const stats = computeSquadStats(nextMembers)
  const leader = pickGroupLeader(nextMembers)
  const hpRatio = sq.maxHp > 0 ? sq.hp / sq.maxHp : 1
  const orgRatio = sq.maxOrg > 0 ? sq.org / sq.maxOrg : 1
  const staysGroup = sq.isGroup && (nextMembers.length >= 2 || leader !== null)

  let nextName = sq.name
  if (staysGroup) {
    if (leader) {
      const keepSpecial =
        (sq.name === "Roland's Vanguard" && leader.name === 'Lord Roland') ||
        (sq.name === "Malakor's Host" && leader.name === 'Warlord Malakor')
      if (!keepSpecial) {
        nextName = `${leader.name}'s Company`
      }
    }
  } else if (nextMembers.length === 1) {
    nextName = nextMembers[0].name
  }

  return {
    ...sq,
    name: nextName,
    members: nextMembers,
    leaderId: leader ? leader.id : null,
    isGroup: staysGroup,
    maxHp: stats.maxHp,
    hp: Math.max(1, Math.min(stats.maxHp, Number((stats.maxHp * hpRatio).toFixed(1)))),
    maxOrg: stats.maxOrg,
    org: Math.max(1, Math.min(stats.maxOrg, Number((stats.maxOrg * orgRatio).toFixed(1)))),
    unitCounts: { ...stats.counts },
  }
}

const awardSquadXp = (
  sq: Squad,
  amount: number,
  allSquads: Record<string, Squad>,
  seqBase: number,
): { squad: Squad; promotions: Array<{ name: string; stars: 1 | 2 | 3 }> } => {
  if (sq.factionId === 'neutral' || amount <= 0) return { squad: sq, promotions: [] }
  let changed = false
  let starChanged = false
  const usedNames = collectUsedVeteranNames(allSquads, sq.factionId)
  const promotions: Array<{ name: string; stars: 1 | 2 | 3 }> = []
  let seq = seqBase

  const nextMembers = sq.members.map((m) => {
    if (m.xp >= MAX_UNIT_XP) return m
    changed = true
    const nextXp = Math.min(MAX_UNIT_XP, m.xp + amount)
    const nextStars = computeStarsForXp(nextXp)
    if (nextStars === m.stars) {
      return { ...m, xp: nextXp, maxXp: getNextStarXp(nextStars) }
    }
    starChanged = true
    let nextName = m.name
    let nextTitle = m.title
    if (nextStars >= 1 && m.name === UNIT_TYPES[m.unitType].name) {
      const identity = generateHeroIdentity(sq.factionId, m.unitType, seq++, usedNames)
      nextName = identity.name
      usedNames.add(nextName)
      if (nextStars >= MIN_LEADER_STARS) {
        nextTitle = identity.title
      }
    } else if (nextStars >= MIN_LEADER_STARS && !nextTitle) {
      const identity = generateHeroIdentity(sq.factionId, m.unitType, seq++, usedNames)
      nextTitle = identity.title
    }
    if (nextStars >= 1) {
      promotions.push({ name: nextName, stars: nextStars as 1 | 2 | 3 })
    }
    return {
      ...m,
      name: nextName,
      title: nextTitle,
      xp: nextXp,
      maxXp: getNextStarXp(nextStars),
      stars: nextStars,
    }
  })

  if (!changed) return { squad: sq, promotions: [] }
  if (starChanged) {
    return { squad: syncSquadMemberStats(sq, nextMembers), promotions }
  }
  return { squad: { ...sq, members: nextMembers }, promotions }
}

export const formGroupFromFreeUnits = (
  state: GameState,
  factionId: FactionId,
  provinceId: string,
): GameState => {
  if (factionId === 'neutral') return state
  const freeUnits = Object.values(state.squads)
    .filter(
      (s) =>
        s.factionId === factionId &&
        !s.isGroup &&
        s.provinceId === provinceId &&
        s.status !== 'fighting' &&
        s.status !== 'retreating',
    )
    .sort((a, b) => {
      const sa = a.members[0]?.stars ?? 0
      const sb = b.members[0]?.stars ?? 0
      if (sb !== sa) return sb - sa
      return (b.members[0]?.xp ?? 0) - (a.members[0]?.xp ?? 0)
    })

  if (freeUnits.length === 0) return state
  const hasLeader = freeUnits.some((s) => (s.members[0]?.stars ?? 0) >= MIN_LEADER_STARS)
  if (freeUnits.length < 2 && !hasLeader) return state

  const selected = freeUnits.slice(0, MAX_GROUP_SIZE)
  const combinedMembers: UnitMember[] = selected.flatMap((s) => s.members)
  const stats = computeSquadStats(combinedMembers)
  const leader = pickGroupLeader(combinedMembers)

  const existingGroups = Object.values(state.squads).filter(
    (s) => s.factionId === factionId && s.isGroup,
  ).length
  const factionShort = factionId === 'valoria' ? 'Valoria' : 'Ironhold'
  const groupName = leader
    ? `${leader.name}'s Company`
    : `${formatOrdinal(existingGroups + 1)} ${factionShort} Company`

  const totalHp = selected.reduce((sum, s) => sum + s.hp, 0)
  const weightedOrg =
    selected.reduce((sum, s) => sum + s.org * s.members.length, 0) /
    Math.max(1, combinedMembers.length)

  const nextSquads: Record<string, Squad> = { ...state.squads }
  for (const s of selected) {
    delete nextSquads[s.id]
  }
  const newGroupId = `sq-${state.nextEntityId}`
  const baseGroup = createSquadFromMembers(
    newGroupId,
    groupName,
    factionId,
    provinceId,
    combinedMembers,
    true,
  )
  nextSquads[newGroupId] = {
    ...baseGroup,
    hp: Math.min(stats.maxHp, Number(totalHp.toFixed(1))),
    org: Math.min(stats.maxOrg, Number(weightedOrg.toFixed(1))),
  }

  return {
    ...state,
    nextEntityId: state.nextEntityId + 1,
    squads: nextSquads,
  }
}

export const joinGroup = (
  state: GameState,
  soloSquadId: string,
  targetGroupId: string,
): GameState => {
  if (soloSquadId === targetGroupId) return state
  const solo = state.squads[soloSquadId]
  const group = state.squads[targetGroupId]
  if (!solo || !group) return state
  if (solo.factionId !== group.factionId || solo.factionId === 'neutral') return state
  if (solo.provinceId !== group.provinceId) return state
  if (!group.isGroup || solo.isGroup) return state
  if (solo.status === 'fighting' || solo.status === 'retreating') return state
  if (group.status === 'fighting' || group.status === 'retreating') return state
  if (group.members.length + solo.members.length > MAX_GROUP_SIZE) return state

  const combinedMembers = [...group.members, ...solo.members]
  const stats = computeSquadStats(combinedMembers)
  const combinedHp = Math.min(stats.maxHp, Number((group.hp + solo.hp).toFixed(1)))
  const combinedOrg = Math.min(
    stats.maxOrg,
    Number(
      (
        (group.org * group.members.length + solo.org * solo.members.length) /
        combinedMembers.length
      ).toFixed(1),
    ),
  )

  const nextSquads: Record<string, Squad> = { ...state.squads }
  delete nextSquads[soloSquadId]
  nextSquads[targetGroupId] = syncSquadMemberStats(
    {
      ...group,
      hp: combinedHp,
      maxHp: stats.maxHp,
      org: combinedOrg,
      maxOrg: stats.maxOrg,
    },
    combinedMembers,
  )

  return {
    ...state,
    squads: nextSquads,
  }
}

export const gatherFreeUnitsIntoGroup = (
  state: GameState,
  groupId: string,
): GameState => {
  const group = state.squads[groupId]
  if (!group || !group.isGroup || group.factionId === 'neutral') return state
  if (group.status === 'fighting' || group.status === 'retreating') return state

  const freeUnits = Object.values(state.squads).filter(
    (s) =>
      s.id !== groupId &&
      s.factionId === group.factionId &&
      !s.isGroup &&
      s.provinceId === group.provinceId &&
      s.status !== 'fighting' &&
      s.status !== 'retreating',
  )
  let next = state
  for (const solo of freeUnits) {
    const current = next.squads[groupId]
    if (!current || current.members.length + solo.members.length > MAX_GROUP_SIZE) break
    next = joinGroup(next, solo.id, groupId)
  }
  return next
}

export const detachMemberFromGroup = (
  state: GameState,
  groupId: string,
  memberId: string,
): GameState => {
  const group = state.squads[groupId]
  if (!group || !group.isGroup || group.members.length <= 1) return state
  if (group.status === 'fighting' || group.status === 'retreating') return state

  const member = group.members.find((m) => m.id === memberId)
  if (!member) return state

  const remaining = group.members.filter((m) => m.id !== memberId)
  const hpRatio = group.maxHp > 0 ? group.hp / group.maxHp : 1
  const orgRatio = group.maxOrg > 0 ? group.org / group.maxOrg : 1

  const nextEntityId = state.nextEntityId + 1
  const soloId = `sq-${state.nextEntityId}`
  const soloBase = createSquadFromMembers(
    soloId,
    member.name,
    group.factionId,
    group.provinceId,
    [member],
    false,
  )
  const soloSquad: Squad = {
    ...soloBase,
    hp: Math.max(1, Number((soloBase.maxHp * hpRatio).toFixed(1))),
    org: Math.max(1, Number((soloBase.maxOrg * orgRatio).toFixed(1))),
  }

  return {
    ...state,
    nextEntityId,
    squads: {
      ...state.squads,
      [groupId]: syncSquadMemberStats(group, remaining),
      [soloId]: soloSquad,
    },
  }
}

export const transferMemberBetweenGroups = (
  state: GameState,
  fromGroupId: string,
  memberId: string,
  toGroupId: string,
): GameState => {
  if (fromGroupId === toGroupId) return state
  const fromGroup = state.squads[fromGroupId]
  const toGroup = state.squads[toGroupId]
  if (!fromGroup || !toGroup) return state
  if (!fromGroup.isGroup || !toGroup.isGroup) return state
  if (fromGroup.factionId !== toGroup.factionId || fromGroup.factionId === 'neutral') return state
  if (fromGroup.provinceId !== toGroup.provinceId) return state
  if (fromGroup.status === 'fighting' || fromGroup.status === 'retreating') return state
  if (toGroup.status === 'fighting' || toGroup.status === 'retreating') return state
  if (toGroup.members.length >= MAX_GROUP_SIZE) return state

  if (fromGroup.members.length <= 1) return state
  const member = fromGroup.members.find((m) => m.id === memberId)
  if (!member) return state

  const remaining = fromGroup.members.filter((m) => m.id !== memberId)
  const nextToMembers = [...toGroup.members, member]
  const fromHpRatio = fromGroup.maxHp > 0 ? fromGroup.hp / fromGroup.maxHp : 1
  const fromOrgRatio = fromGroup.maxOrg > 0 ? fromGroup.org / fromGroup.maxOrg : 1
  const memberStats = computeSquadStats([member])
  const transferredHp = memberStats.maxHp * fromHpRatio
  const transferredOrg = memberStats.maxOrg * fromOrgRatio

  const nextToStats = computeSquadStats(nextToMembers)
  const nextToHp = Math.min(nextToStats.maxHp, Number((toGroup.hp + transferredHp).toFixed(1)))
  const nextToOrg = Math.min(
    nextToStats.maxOrg,
    Number(
      ((toGroup.org * toGroup.members.length + transferredOrg) / nextToMembers.length).toFixed(1),
    ),
  )

  return {
    ...state,
    squads: {
      ...state.squads,
      [fromGroupId]: syncSquadMemberStats(fromGroup, remaining),
      [toGroupId]: syncSquadMemberStats(
        {
          ...toGroup,
          hp: nextToHp,
          maxHp: nextToStats.maxHp,
          org: nextToOrg,
          maxOrg: nextToStats.maxOrg,
        },
        nextToMembers,
      ),
    },
  }
}

export const queueRecruitment = (
  state: GameState,
  factionId: FactionId,
  unitType: UnitTypeId,
  provinceId: string,
): GameState => {
  const faction = state.factions[factionId]
  const def = UNIT_TYPES[unitType]
  const province = state.provinces[provinceId]
  if (!faction || !def || !province) return state
  if (province.ownerId !== factionId) return state
  if (!canRecruitInProvince(province)) return state

  if (
    faction.gold < def.goldCost ||
    faction.mana < def.manaCost ||
    faction.manpower < def.manpowerCost
  ) {
    return state
  }

  const nextFaction: Faction = {
    ...faction,
    gold: faction.gold - def.goldCost,
    mana: faction.mana - def.manaCost,
    manpower: faction.manpower - def.manpowerCost,
  }

  const trainTicks = Math.max(
    4,
    Math.round(def.trainTicks * (state.settings?.recruitTimeMult ?? 1.0)),
  )
  const order: RecruitmentOrder = {
    id: `rec-${state.nextEntityId}`,
    factionId,
    unitType,
    provinceId,
    ticksRemaining: trainTicks,
    totalTicks: trainTicks,
  }

  return {
    ...state,
    nextEntityId: state.nextEntityId + 1,
    factions: { ...state.factions, [factionId]: nextFaction },
    recruitmentQueue: [...state.recruitmentQueue, order],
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
    entrenchProgress: 0,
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

  if (state.truceEndTick > 0 && nextTick === state.truceEndTick) {
    events = pushEvent(
      events,
      nextTick,
      nextEntityId++,
      'THE TRUCE HAS ENDED! Full war between Valoria and Ironhold begins!',
      'truce_end',
    )
  }

  const grantSquadXp = (sq: Squad, amount: number): Squad => {
    const res = awardSquadXp(sq, amount, squads, nextEntityId++)
    for (const p of res.promotions) {
      events = pushEvent(
        events,
        nextTick,
        nextEntityId++,
        `${p.name} has been promoted to ${formatStars(p.stars)}!`,
        'promote',
        res.squad.provinceId,
        undefined,
        res.squad.factionId,
        undefined,
        p.name,
        p.stars,
      )
    }
    return res.squad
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
      inc.gold += prov.goldIncome + (prov.hasMarket ? 4 : 0)
      inc.mana += prov.manaIncome + (prov.hasSpire ? 6 : 0)
      inc.manpower += prov.manpowerIncome + (prov.hasMarket ? 2 : 0)
    }
    const aiMult =
      state.difficulty === 'brutal' ? 1.2 : state.difficulty === 'skirmish' ? 0.8 : 1.0
    const resMult = state.settings?.resourceIncomeMult ?? 1.0
    const mpMult = state.settings?.manpowerIncomeMult ?? 1.0
    const upkeepMult = state.settings?.upkeepMult ?? 1.0
    for (const fId of ['valoria', 'ironhold'] as FactionId[]) {
      const f = factions[fId]
      const inc = incomeMap[fId]
      const stance = STANCE_DEFINITIONS[f.stance]
      const mult = f.isPlayer ? 1.0 : aiMult
      let goldUpkeep = 0
      let manaUpkeep = f.stance === 'arcane' ? 12 : 0
      for (const sq of Object.values(squads)) {
        if (sq.factionId !== fId) continue
        const u = computeSquadUpkeep(sq.members)
        goldUpkeep += u.gold
        manaUpkeep += u.mana
      }
      goldUpkeep = Math.round(goldUpkeep * upkeepMult)
      manaUpkeep = Math.round(manaUpkeep * upkeepMult)
      const nextGold = Math.max(0, f.gold + Math.round(inc.gold * mult * resMult) - goldUpkeep)
      const rawMana = f.mana + Math.round(inc.mana * stance.manaIncomeMult * mult * resMult) - manaUpkeep
      const nextMana = Math.max(0, rawMana)
      const nextStance = f.stance === 'arcane' && rawMana < 0 ? 'balanced' : f.stance
      factions[fId] = {
        ...f,
        gold: nextGold,
        mana: nextMana,
        manpower: f.manpower + Math.round(inc.manpower * mult * resMult * mpMult),
        stance: nextStance,
      }
    }
  }

  const nextQueue: RecruitmentOrder[] = []
  const tickedProvs = new Set<string>()
  for (const order of state.recruitmentQueue) {
    const provKey = `${order.factionId}:${order.provinceId}`
    if (tickedProvs.has(provKey)) {
      nextQueue.push(order)
      continue
    }
    tickedProvs.add(provKey)
    const remaining = order.ticksRemaining - 1
    if (remaining > 0) {
      nextQueue.push({ ...order, ticksRemaining: remaining })
      continue
    }
    const def = UNIT_TYPES[order.unitType]
    if (!def) continue
    let deployProv = provinces[order.provinceId]
    if (!deployProv || deployProv.ownerId !== order.factionId) {
      const fallback = Object.values(provinces).find((p) => p.ownerId === order.factionId)
      if (!fallback) continue
      deployProv = fallback
    }
    const unitId = `unit-${nextEntityId++}`
    const member = createUnitMember(unitId, order.unitType, 0)
    const sqId = `sq-${nextEntityId++}`
    squads[sqId] = createSquadFromMembers(
      sqId,
      def.name,
      order.factionId,
      deployProv.id,
      [member],
      false,
    )
    stats.squadsRaised[order.factionId] += 1
    if (order.factionId === state.playerFactionId) {
      events = pushEvent(
        events,
        nextTick,
        nextEntityId++,
        `${def.name} deployed in ${deployProv.name}.`,
        'recruit',
        deployProv.id,
      )
    }
  }

  const provFactionCounts = new Map<string, number>()
  for (const sq of Object.values(squads)) {
    if (sq.factionId === 'neutral') continue
    const key = `${sq.factionId}:${sq.provinceId}`
    provFactionCounts.set(key, (provFactionCounts.get(key) ?? 0) + 1)
  }

  for (const sqId of Object.keys(squads)) {
    const sq = squads[sqId]
    if (sq.factionId === 'neutral') {
      if (sq.status === 'idle' && (sq.hp < sq.maxHp || sq.org < sq.maxOrg)) {
        const nextHp = Math.min(sq.maxHp, Number((sq.hp + sq.maxHp * 0.035).toFixed(1)))
        const nextOrg = Math.min(sq.maxOrg, Number((sq.org + 2.5).toFixed(1)))
        squads[sqId] = { ...sq, hp: nextHp, org: nextOrg }
      }
      continue
    }
    const prov = provinces[sq.provinceId]
    const stackCount = provFactionCounts.get(`${sq.factionId}:${sq.provinceId}`) ?? 0
    const supplyLimit = prov ? getProvinceSupplyLimit(prov) : 5
    const attritionRate = computeAttritionRate(stackCount, supplyLimit)

    if (nextTick % 6 === 0 && attritionRate > 0) {
      const loss = sq.maxHp * attritionRate
      const nextHp = Math.max(1, Number((sq.hp - loss).toFixed(1)))
      if (nextHp !== sq.hp) {
        squads[sqId] = { ...sq, hp: nextHp }
      }
      continue
    }

    if (sq.status !== 'idle' && sq.status !== 'fortifying') continue
    const faction = factions[sq.factionId]
    const stance = STANCE_DEFINITIONS[faction.stance]
    const isSupplied = suppliedByFaction[sq.factionId].has(sq.provinceId)
    const spireBonus = prov?.hasSpire ? 1.5 : 1.0
    const supplyOrgMult = isSupplied ? 1.0 : 0.25
    const shakenMult = sq.org < sq.maxOrg * 0.35 ? 0.65 : 1.0

    let nextOrg = sq.org
    let nextHp = sq.hp
    let nextEntrench = sq.entrenchProgress ?? 0
    const moraleMult = state.settings?.moraleRecoveryMult ?? 1.0
    if (nextOrg < sq.maxOrg) {
      const orgGain =
        1.3 * shakenMult * stance.orgRecoveryMult * spireBonus * supplyOrgMult * moraleMult
      nextOrg = Math.min(sq.maxOrg, Number((nextOrg + orgGain).toFixed(1)))
    }
    if (isSupplied && attritionRate === 0 && nextHp < sq.maxHp && faction && faction.manpower >= 6) {
      const heal = Math.min(sq.maxHp - nextHp, 2.8)
      nextHp = Number((nextHp + heal).toFixed(1))
      factions[sq.factionId] = { ...faction, manpower: Math.max(0, faction.manpower - 6) }
    }
    if (sq.status === 'fortifying' && nextEntrench < 100) {
      nextEntrench = Math.min(100, Number((nextEntrench + 100 / FORTIFY_TICKS).toFixed(1)))
    }
    if (nextOrg !== sq.org || nextHp !== sq.hp || nextEntrench !== (sq.entrenchProgress ?? 0)) {
      squads[sqId] = { ...sq, org: nextOrg, hp: nextHp, entrenchProgress: nextEntrench }
    }
  }

  const nextBattles: Record<string, Battle> = {}
  for (const battle of Object.values(battles)) {
    const result = resolveBattleTick(
      battle,
      nextTick,
      squads,
      provinces,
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

    for (const activeId of [...stillActiveAttackers, ...stillActiveDefenders]) {
      const sq = squads[activeId]
      if (sq) {
        squads[activeId] = grantSquadXp(sq, 3)
      }
    }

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
        squads[atkId] = grantSquadXp({ ...sq, status: 'moving', battleId: null }, 18)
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
        const keepFortified = (sq.entrenchProgress ?? 0) > 0
        squads[defId] = grantSquadXp(
          { ...sq, status: keepFortified ? 'fortifying' : 'idle', battleId: null },
          18,
        )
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
    const siegePow = computeSquadStats(sq.members).siegePower
    if (siegePow >= 15) hasSiegeEngineByProv[tId] = true
    siegeDamageByProv[tId] = (siegeDamageByProv[tId] ?? 0) + 2.6 + siegePow * 0.85
    besiegersByProv[tId] = [...(besiegersByProv[tId] ?? []), sq.id]
  }

  for (const prov of Object.values(provinces)) {
    const besiegers = besiegersByProv[prov.id] ?? []
    if (besiegers.length > 0) {
      const reliefDefenders = Object.values(squads).filter(
        (other) =>
          other.provinceId === prov.id &&
          other.factionId !== squads[besiegers[0]]?.factionId &&
          other.status !== 'retreating' &&
          other.hp > 0 &&
          other.org > 0,
      )
      const activeProvBattle = Object.values(battles).find((b) => b.targetProvinceId === prov.id)
      if (reliefDefenders.length > 0 || activeProvBattle) {
        const atkFactionId = squads[besiegers[0]].factionId
        if (activeProvBattle) {
          if (activeProvBattle.attackerFactionId === atkFactionId) {
            const nextAtkIds = [...activeProvBattle.attackerSquadIds]
            const nextOrigins = [...activeProvBattle.originProvinceIds]
            for (const bId of besiegers) {
              const bSq = squads[bId]
              if (!bSq || !bSq.movement) continue
              if (!nextAtkIds.includes(bId)) nextAtkIds.push(bId)
              if (!nextOrigins.includes(bSq.movement.fromProvinceId)) {
                nextOrigins.push(bSq.movement.fromProvinceId)
              }
              squads[bId] = { ...bSq, status: 'fighting', battleId: activeProvBattle.id }
            }
            battles[activeProvBattle.id] = {
              ...activeProvBattle,
              originProvinceIds: nextOrigins,
              attackerSquadIds: nextAtkIds,
              position: computeBattleMidpoint(prov, nextOrigins, provinces),
              progress: computeBattleProgress(nextAtkIds, activeProvBattle.defenderSquadIds, squads),
            }
          }
        } else {
          const battleId = `bat-${nextEntityId++}`
          const defenderIds = reliefDefenders.map((d) => d.id)
          const defenderFactionId = reliefDefenders[0].factionId
          const originIds: string[] = []
          for (const bId of besiegers) {
            const bSq = squads[bId]
            if (!bSq || !bSq.movement) continue
            if (!originIds.includes(bSq.movement.fromProvinceId)) {
              originIds.push(bSq.movement.fromProvinceId)
            }
            squads[bId] = { ...bSq, status: 'fighting', battleId }
          }
          for (const def of reliefDefenders) {
            squads[def.id] = { ...squads[def.id], status: 'fighting', battleId, movement: null }
          }
          battles[battleId] = {
            id: battleId,
            targetProvinceId: prov.id,
            originProvinceIds: originIds,
            attackerFactionId: atkFactionId,
            defenderFactionId,
            attackerSquadIds: [...besiegers],
            defenderSquadIds: defenderIds,
            startedTick: nextTick,
            ticksElapsed: 0,
            phase: 'skirmish',
            attackerRoll: 3,
            defenderRoll: 3,
            progress: computeBattleProgress(besiegers, defenderIds, squads),
            position: computeBattleMidpoint(prov, originIds, provinces),
            log: [],
          }
          events = pushEvent(
            events,
            nextTick,
            nextEntityId++,
            `Garrison sortied against the siege of ${prov.name}!`,
            'combat',
            prov.id,
          )
        }
        continue
      }
    }

    const rawDmg = siegeDamageByProv[prov.id] ?? 0
    if (rawDmg > 0) {
      const toughness =
        (prov.isCapital ? 2.4 : prov.terrain === 'citadel' ? 1.6 : 1.0) +
        (prov.hasFort ? 0.55 : 0)
      const effectiveDmg = rawDmg / toughness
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

    const sqStats = computeSquadStats(sq.members)
    const speed = sqStats.speed
    const stanceSpeed = STANCE_DEFINITIONS[factions[sq.factionId].stance].speedMult
    const isFlying = sqStats.canFly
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
          const originProv = provinces[sq.provinceId]
          if (originProv && originProv.ownerId !== sq.factionId) {
            const safeRetreat = findRetreatProvince(sq.provinceId, sq.factionId, provinces, squads)
            if (safeRetreat) {
              squads[sqId] = {
                ...sq,
                status: 'retreating',
                movement: {
                  fromProvinceId: sq.provinceId,
                  toProvinceId: safeRetreat,
                  queuedPath: [],
                  progress: 0,
                  isRetreat: true,
                  isReversing: false,
                },
              }
            } else {
              delete squads[sqId]
              stats.squadsShattered[sq.factionId] += 1
            }
          } else {
            squads[sqId] = { ...sq, status: 'idle', movement: null }
          }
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
      const activeBattleAtTarget = Object.values(battles).find(
        (b) => b.targetProvinceId === sq.movement!.toProvinceId,
      )

      if (activeBattleAtTarget) {
        const clampedProgress = crossedHalfway ? HALFWAY_THRESHOLD : prevProgress
        if (activeBattleAtTarget.attackerFactionId === sq.factionId) {
          const nextOrigins = activeBattleAtTarget.originProvinceIds.includes(sq.movement.fromProvinceId)
            ? activeBattleAtTarget.originProvinceIds
            : [...activeBattleAtTarget.originProvinceIds, sq.movement.fromProvinceId]
          const nextAtkIds = activeBattleAtTarget.attackerSquadIds.includes(sq.id)
            ? activeBattleAtTarget.attackerSquadIds
            : [...activeBattleAtTarget.attackerSquadIds, sq.id]

          battles[activeBattleAtTarget.id] = {
            ...activeBattleAtTarget,
            originProvinceIds: nextOrigins,
            attackerSquadIds: nextAtkIds,
            position: computeBattleMidpoint(targetProv, nextOrigins, provinces),
            progress: computeBattleProgress(nextAtkIds, activeBattleAtTarget.defenderSquadIds, squads),
          }
          squads[sqId] = {
            ...sq,
            status: 'fighting',
            battleId: activeBattleAtTarget.id,
            movement: { ...sq.movement, progress: clampedProgress },
          }
        } else if (activeBattleAtTarget.defenderFactionId === sq.factionId) {
          const nextDefIds = activeBattleAtTarget.defenderSquadIds.includes(sq.id)
            ? activeBattleAtTarget.defenderSquadIds
            : [...activeBattleAtTarget.defenderSquadIds, sq.id]

          battles[activeBattleAtTarget.id] = {
            ...activeBattleAtTarget,
            defenderSquadIds: nextDefIds,
            progress: computeBattleProgress(activeBattleAtTarget.attackerSquadIds, nextDefIds, squads),
          }
          squads[sqId] = {
            ...sq,
            provinceId: targetProv.id,
            status: 'fighting',
            battleId: activeBattleAtTarget.id,
            movement: null,
          }
        } else {
          squads[sqId] = {
            ...sq,
            movement: { ...sq.movement, progress: clampedProgress },
          }
        }
        continue
      }

      const hostileDefenders = Object.values(squads).filter(
        (other) =>
          other.id !== sq.id &&
          other.factionId !== sq.factionId &&
          other.provinceId === sq.movement!.toProvinceId &&
          other.status !== 'retreating' &&
          other.hp > 0 &&
          other.org > 0,
      )

      if (hostileDefenders.length > 0) {
        const clampedProgress = crossedHalfway ? HALFWAY_THRESHOLD : prevProgress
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
          const campXp =
            reward.tier === 'dragon' || reward.tier === 'golems'
              ? 40
              : reward.tier === 'ogres'
                ? 25
                : 15
          squads[sqId] = grantSquadXp(sq, campXp)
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
      const latestSq = squads[sqId] ?? sq
      if (remainingPath.length > 0) {
        const [nextHop, ...afterNext] = remainingPath
        squads[sqId] = {
          ...latestSq,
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
          ...latestSq,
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
          action.unitType,
          action.provinceId,
        )
      } else if (action.type === 'formGroup') {
        nextState = formGroupFromFreeUnits(nextState, action.factionId, action.provinceId)
      } else if (action.type === 'join') {
        nextState = joinGroup(nextState, action.soloSquadId, action.targetGroupId)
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

export const createDemoGameState = (
  seed = 2048,
  mapId?: MapId,
  warmupTicks = 90,
): GameState => {
  const resolvedMapId =
    mapId ?? MAP_DEFINITIONS[Math.abs(seed) % MAP_DEFINITIONS.length].id
  const base = createInitialGameState(
    seed,
    'standard',
    0,
    { recruitTimeMult: 0.75, resourceIncomeMult: 1.25 },
    resolvedMapId,
  )
  let state: GameState = {
    ...base,
    paused: false,
    speed: 2,
    factions: {
      ...base.factions,
      valoria: { ...base.factions.valoria, isPlayer: false },
      ironhold: { ...base.factions.ironhold, isPlayer: false },
    },
  }
  for (let i = 0; i < warmupTicks; i++) {
    if (state.winnerFactionId) break
    state = advanceTick(state)
  }
  return { ...state, paused: false }
}
