import { createSquadFromMembers } from './mapGen'
import type { FactionId, GameState, Squad, UnitMember } from './types'
import {
  computeSquadStats,
  computeStarsForXp,
  formatOrdinal,
  generateHeroIdentity,
  getNextStarXp,
  MAX_GROUP_SIZE,
  MAX_UNIT_XP,
  MIN_LEADER_STARS,
  pickGroupLeader,
  UNIT_TYPES,
} from './units'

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

export const syncSquadMemberStats = (sq: Squad, nextMembers: UnitMember[]): Squad => {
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

export const awardSquadXp = (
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
