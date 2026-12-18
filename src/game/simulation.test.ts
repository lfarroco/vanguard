import { describe, expect, it } from 'vitest'
import { planAiActions } from './ai'
import { computeAlerts } from './alerts'
import { estimateCombatOutcome } from './combat'
import {
  createInitialGameState,
  DEFAULT_TRUCE_TICKS,
  MAP_DEFINITIONS,
} from './mapGen'
import {
  advanceTick,
  buildProvinceUpgrade,
  canRecruitInProvince,
  computeAttritionRate,
  computeEdgeMoveCost,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  createDemoGameState,
  detachMemberFromGroup,
  findProvincePath,
  formGroupFromFreeUnits,
  gatherFreeUnitsIntoGroup,
  getProvinceSupplyLimit,
  HALFWAY_THRESHOLD,
  issueMoveOrder,
  joinGroup,
  queueRecruitment,
  ROAD_MOVE_COST,
  toggleFortifyOrder,
  transferMemberBetweenGroups,
} from './simulation'
import {
  computeSquadFortifyBonus,
  computeStarsForXp,
  createUnitMember,
  isSquadFlying,
  MAX_GROUP_SIZE,
  MIN_LEADER_STARS,
  pickGroupLeader,
  STAR_XP_THRESHOLDS,
  TERRAIN_MODIFIERS,
} from './units'

describe('halfway combat simulation', () => {
  it('does not start combat before 50% movement, then triggers multi-tick combat at 50%', () => {
    let state = createInitialGameState(1042)
    state = { ...state, paused: false }

    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const originProv = state.provinces[valoriaSquad.provinceId]
    const enemyNeighborId = originProv.neighbors.find(
      (nId) => state.provinces[nId].ownerId !== 'valoria',
    )!

    const enemySquad = Object.values(state.squads).find((s) => s.factionId !== 'valoria')!
    state = {
      ...state,
      squads: {
        ...state.squads,
        [enemySquad.id]: {
          ...enemySquad,
          provinceId: enemyNeighborId,
          status: 'idle',
          movement: null,
        },
      },
    }

    state = issueMoveOrder(state, valoriaSquad.id, enemyNeighborId)
    expect(Object.keys(state.battles)).toHaveLength(0)

    state = advanceTick(state)
    const sqAfterOneTick = state.squads[valoriaSquad.id]
    expect(sqAfterOneTick.status).toBe('moving')
    expect(sqAfterOneTick.movement!.progress).toBeGreaterThan(0)
    expect(sqAfterOneTick.movement!.progress).toBeLessThan(HALFWAY_THRESHOLD)
    expect(Object.keys(state.battles)).toHaveLength(0)

    let battleStarted = false
    for (let i = 0; i < 30; i++) {
      state = advanceTick(state)
      if (Object.keys(state.battles).length > 0) {
        battleStarted = true
        break
      }
    }

    expect(battleStarted).toBe(true)
    const activeBattle = Object.values(state.battles)[0]
    expect(activeBattle.targetProvinceId).toBe(enemyNeighborId)
    expect(state.squads[valoriaSquad.id].status).toBe('fighting')
    expect(state.squads[valoriaSquad.id].movement!.progress).toBe(HALFWAY_THRESHOLD)
    expect(state.squads[enemySquad.id].status).toBe('fighting')

    state = advanceTick(state)
    const afterOneCombatTick = Object.values(state.battles)[0]
    expect(afterOneCombatTick).toBeDefined()
    expect(afterOneCombatTick.ticksElapsed).toBe(1)
  })

  it('retreats defender and lets victorious attacker finish movement to conquer province', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const originProv = state.provinces[valoriaSquad.provinceId]
    const enemyNeighborId = originProv.neighbors.find(
      (nId) => !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable,
    )!
    const enemySquad = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!
    const ironholdRetreatId = state.provinces[enemyNeighborId].neighbors.find(
      (nId) => nId !== originProv.id && !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable,
    )!

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [enemyNeighborId]: { ...state.provinces[enemyNeighborId], ownerId: 'ironhold', campReward: null },
        [ironholdRetreatId]: { ...state.provinces[ironholdRetreatId], ownerId: 'ironhold', campReward: null },
      },
      squads: {
        [valoriaSquad.id]: { ...valoriaSquad, org: 120, maxOrg: 120, hp: 500, maxHp: 500 },
        [enemySquad.id]: {
          ...enemySquad,
          provinceId: enemyNeighborId,
          status: 'idle',
          movement: null,
          org: 10,
          hp: 150,
        },
      },
    }

    state = issueMoveOrder(state, valoriaSquad.id, enemyNeighborId)

    let battleOccurred = false
    let defenderRetreated = false
    for (let i = 0; i < 90; i++) {
      state = advanceTick(state)
      if (Object.keys(state.battles).length > 0) battleOccurred = true
      const def = state.squads[enemySquad.id]
      if (def && def.status === 'retreating') defenderRetreated = true
      if (state.provinces[enemyNeighborId].ownerId === 'valoria') break
    }

    expect(battleOccurred).toBe(true)
    expect(defenderRetreated).toBe(true)
    expect(state.provinces[enemyNeighborId].ownerId).toBe('valoria')
    expect(state.squads[valoriaSquad.id].provinceId).toBe(enemyNeighborId)
  })

  it('retreats attacker back to origin province when attacker loses combat', () => {
    let state = createInitialGameState(1042)
    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const originProvId = valoriaSquad.provinceId
    const originProv = state.provinces[originProvId]
    const enemyNeighborId = originProv.neighbors.find(
      (nId) => state.provinces[nId].ownerId !== 'valoria',
    )!
    const enemyFaction = state.provinces[enemyNeighborId].ownerId
    const enemySquad = Object.values(state.squads).find((s) => s.factionId === enemyFaction)!

    state = {
      ...state,
      squads: {
        [valoriaSquad.id]: { ...valoriaSquad, org: 8, hp: 200 },
        [enemySquad.id]: {
          ...enemySquad,
          provinceId: enemyNeighborId,
          status: 'idle',
          movement: null,
          org: 120,
          maxOrg: 120,
          hp: 500,
          maxHp: 500,
        },
      },
    }

    state = issueMoveOrder(state, valoriaSquad.id, enemyNeighborId)

    let sawAttackerRetreat = false
    for (let i = 0; i < 60; i++) {
      state = advanceTick(state)
      const atk = state.squads[valoriaSquad.id]
      if (atk && atk.status === 'retreating' && atk.movement?.isReversing) {
        sawAttackerRetreat = true
      }
      if (sawAttackerRetreat && atk && atk.status === 'idle') break
    }

    expect(sawAttackerRetreat).toBe(true)
    expect(state.squads[valoriaSquad.id].provinceId).toBe(originProvId)
    expect(state.provinces[enemyNeighborId].ownerId).toBe(enemyFaction)
  })

  it('queues multi-province paths when ordering a squad to a distant province', () => {
    let state = createInitialGameState(1042)
    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const originProv = state.provinces[valoriaSquad.provinceId]
    const distantProv = Object.values(state.provinces).find(
      (p) =>
        p.id !== originProv.id &&
        !originProv.neighbors.includes(p.id) &&
        !TERRAIN_MODIFIERS[p.terrain].isImpassable,
    )!

    state = issueMoveOrder(state, valoriaSquad.id, distantProv.id)
    const sq = state.squads[valoriaSquad.id]
    expect(sq.status).toBe('moving')
    expect(sq.movement).not.toBeNull()
    expect(sq.movement!.queuedPath.length).toBeGreaterThanOrEqual(1)
    expect(sq.movement!.queuedPath[sq.movement!.queuedPath.length - 1]).toBe(distantProv.id)

    state = issueMoveOrder(state, valoriaSquad.id, originProv.id)
    expect(state.squads[valoriaSquad.id].status).toBe('idle')
    expect(state.squads[valoriaSquad.id].movement).toBeNull()
  })

  it('is pure and deterministic across repeated multi-tick runs', () => {
    let runA = createInitialGameState(1042)
    let runB = createInitialGameState(1042)
    const snapshotBefore = structuredClone(runA)

    for (let i = 0; i < 40; i++) {
      runA = advanceTick(runA)
      runB = advanceTick(runB)
    }

    expect(runA).toEqual(runB)
    expect(createInitialGameState(1042)).toEqual(snapshotBefore)
  })

  it('connects cities with sparse roads, blocks ground entry to impassable peaks, and applies off-road penalty', () => {
    const state = createInitialGameState(1042)
    expect(Object.keys(state.provinces)).toHaveLength(49)
    expect(state.roadEdges.length).toBeGreaterThan(0)
    expect(state.roadEdges.length).toBeLessThan(45)

    for (const [a, b] of state.roadEdges) {
      expect(TERRAIN_MODIFIERS[state.provinces[a].terrain].isImpassable).toBe(false)
      expect(TERRAIN_MODIFIERS[state.provinces[b].terrain].isImpassable).toBe(false)
    }

    const [roadA, roadB] = state.roadEdges[0]
    const roadCost = computeEdgeMoveCost(roadA, roadB, state.provinces, state.roadEdges, false)
    expect(roadCost).toBe(ROAD_MOVE_COST)

    const offRoadNeighbor = state.provinces[roadA].neighbors.find(
      (nId) =>
        nId !== roadB &&
        !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable &&
        !state.roadEdges.some(([x, y]) => (x === roadA && y === nId) || (x === nId && y === roadA)),
    )!
    const offRoadCost = computeEdgeMoveCost(
      roadA,
      offRoadNeighbor,
      state.provinces,
      state.roadEdges,
      false,
    )
    expect(offRoadCost).toBeGreaterThan(roadCost)

    const peaksProv = Object.values(state.provinces).find((p) => p.terrain === 'peaks')!
    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const groundPathToPeaks = findProvincePath(
      valoriaSquad.provinceId,
      peaksProv.id,
      state.provinces,
      state.roadEdges,
      false,
    )
    expect(groundPathToPeaks).toHaveLength(0)

    const flyingPathToPeaks = findProvincePath(
      valoriaSquad.provinceId,
      peaksProv.id,
      state.provinces,
      state.roadEdges,
      true,
    )
    expect(flyingPathToPeaks.length).toBeGreaterThan(0)
  })

  it('applies 20% strength loss upon retreating from combat', () => {
    let state = createInitialGameState(1042)
    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const originProv = state.provinces[valoriaSquad.provinceId]
    const enemyNeighborId = originProv.neighbors.find(
      (nId) =>
        state.provinces[nId].ownerId !== 'valoria' &&
        !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable,
    )!
    const enemySquad = Object.values(state.squads).find((s) => s.factionId !== 'valoria')!

    state = {
      ...state,
      squads: {
        [valoriaSquad.id]: { ...valoriaSquad, org: 1, hp: 400, maxHp: 400 },
        [enemySquad.id]: {
          ...enemySquad,
          provinceId: enemyNeighborId,
          status: 'idle',
          movement: null,
          org: 120,
          maxOrg: 120,
          hp: 500,
          maxHp: 500,
        },
      },
    }

    state = issueMoveOrder(state, valoriaSquad.id, enemyNeighborId)

    let hpBeforeRetreat = 400
    let hpAfterRetreat = 400
    for (let i = 0; i < 60; i++) {
      const prevSq = state.squads[valoriaSquad.id]
      state = advanceTick(state)
      const nextSq = state.squads[valoriaSquad.id]
      if (prevSq && nextSq && prevSq.status === 'fighting' && nextSq.status === 'retreating') {
        hpBeforeRetreat = prevSq.hp
        hpAfterRetreat = nextSq.hp
        break
      }
    }

    expect(hpAfterRetreat).toBeLessThanOrEqual(hpBeforeRetreat * 0.8)
  })

  it('supports flying Gryphon Riders, supply cut-offs, province upgrades, and 120-tick stability', () => {
    let state = createInitialGameState(1042, 'standard')

    const skywingMembers = [createUnitMember('g1', 'gryphons', 0)]
    expect(isSquadFlying(skywingMembers)).toBe(true)

    const valoriaProv = Object.values(state.provinces).find(
      (p) => p.ownerId === 'valoria' && !TERRAIN_MODIFIERS[p.terrain].isImpassable,
    )!
    state = buildProvinceUpgrade(state, 'valoria', valoriaProv.id, 'fort')
    expect(state.provinces[valoriaProv.id].hasFort).toBe(false)
    expect(state.constructionQueue.length).toBe(1)
    const buildTicks = state.constructionQueue[0].totalTicks
    expect(buildTicks).toBeGreaterThanOrEqual(20)
    for (let t = 0; t < buildTicks; t++) {
      state = advanceTick(state)
    }
    expect(state.provinces[valoriaProv.id].hasFort).toBe(true)
    expect(state.constructionQueue.filter((c) => c.factionId === 'valoria').length).toBe(0)

    const isolatedProv = Object.values(state.provinces).find(
      (p) =>
        p.ownerId === 'neutral' &&
        !p.isCapital &&
        !p.isControlPoint &&
        p.terrain !== 'citadel' &&
        !TERRAIN_MODIFIERS[p.terrain].isImpassable &&
        p.neighbors.every((nId) => state.provinces[nId].ownerId !== 'valoria'),
    )
    if (isolatedProv) {
      const cutProvs = {
        ...state.provinces,
        [isolatedProv.id]: { ...isolatedProv, ownerId: 'valoria' as const },
      }
      const valoriaSupply = computeSuppliedProvinces('valoria', cutProvs)
      expect(valoriaSupply.has(isolatedProv.id)).toBe(false)
    }

    for (let i = 0; i < 120; i++) {
      state = advanceTick(state)
    }

    expect(state.tick).toBe(120 + buildTicks)
    expect(Number.isFinite(state.factions.valoria.gold)).toBe(true)
    expect(Number.isFinite(state.factions.ironhold.gold)).toBe(true)
    for (const sq of Object.values(state.squads)) {
      expect(Number.isFinite(sq.hp)).toBe(true)
      expect(Number.isFinite(sq.org)).toBe(true)
    }
  })

  it('enforces truce between major powers while allowing neutral creep camp clearing for loot', () => {
    let state = createInitialGameState(1042, 'standard', 120)

    const valoriaProvs = Object.values(state.provinces).filter((p) => p.ownerId === 'valoria')
    const ironholdProvs = Object.values(state.provinces).filter((p) => p.ownerId === 'ironhold')
    expect(valoriaProvs).toHaveLength(1)
    expect(ironholdProvs).toHaveLength(1)

    const valoriaSquad = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironholdCapital = ironholdProvs[0]

    const blockedState = issueMoveOrder(state, valoriaSquad.id, ironholdCapital.id)
    expect(blockedState.squads[valoriaSquad.id].status).toBe('idle')

    const banditProv = Object.values(state.provinces).find(
      (p) =>
        p.ownerId === 'neutral' &&
        p.campReward?.tier === 'bandits' &&
        state.provinces[valoriaSquad.provinceId].neighbors.includes(p.id),
    )!
    const goldBefore = state.factions.valoria.gold
    state = issueMoveOrder(state, valoriaSquad.id, banditProv.id)
    expect(state.squads[valoriaSquad.id].status).toBe('moving')

    for (let i = 0; i < 90; i++) {
      state = advanceTick(state)
      if (state.provinces[banditProv.id].ownerId === 'valoria') break
    }

    expect(state.provinces[banditProv.id].ownerId).toBe('valoria')
    expect(state.provinces[banditProv.id].campReward).toBeNull()
    expect(state.factions.valoria.gold).toBeGreaterThan(goldBefore + 20)
  })

  it('uses 15-day truce duration, enforces Citadel recruitment, and besieges fortified provinces', () => {
    let state = createInitialGameState(1042)
    expect(state.truceEndTick).toBe(DEFAULT_TRUCE_TICKS)
    expect(DEFAULT_TRUCE_TICKS).toBe(90)

    const nonCitadel = Object.values(state.provinces).find(
      (p) => !canRecruitInProvince(p) && !TERRAIN_MODIFIERS[p.terrain].isImpassable,
    )!
    const ownedNonCitadelState = {
      ...state,
      provinces: {
        ...state.provinces,
        [nonCitadel.id]: { ...nonCitadel, ownerId: 'valoria' as const },
      },
    }
    const blockedRecruit = queueRecruitment(
      ownedNonCitadelState,
      'valoria',
      'footmen',
      nonCitadel.id,
    )
    expect(blockedRecruit.recruitmentQueue).toHaveLength(0)

    const supplied = {
      valoria: computeSuppliedProvinces('valoria', state.provinces),
      ironhold: computeSuppliedProvinces('ironhold', state.provinces),
      neutral: new Set<string>(Object.keys(state.provinces)),
    }

    const heroGroup = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && s.isGroup,
    )!
    const scoutKnight = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && !s.isGroup,
    )!
    const banditProv = Object.values(state.provinces).find((p) => p.campReward?.tier === 'bandits')!
    const dragonProv = Object.values(state.provinces).find((p) => p.campReward?.tier === 'dragon')!

    const easyForecast = estimateCombatOutcome([heroGroup.id], banditProv.id, state, supplied)
    expect(easyForecast?.forecast).toBe('victory')

    const bossForecast = estimateCombatOutcome([scoutKnight.id], dragonProv.id, state, supplied)
    expect(bossForecast?.forecast).toBe('defeat')

    const originProv = state.provinces[heroGroup.provinceId]
    const fortTargetId = originProv.neighbors.find(
      (nId) => !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable,
    )!
    state = {
      ...state,
      truceEndTick: 0,
      provinces: {
        ...state.provinces,
        [fortTargetId]: {
          ...state.provinces[fortTargetId],
          ownerId: 'ironhold',
          hasFort: true,
          campReward: null,
          siegeProgress: 0,
        },
      },
      squads: { [heroGroup.id]: heroGroup },
    }

    state = issueMoveOrder(state, heroGroup.id, fortTargetId)
    let sawSiege = false
    for (let i = 0; i < 60; i++) {
      state = advanceTick(state)
      if (state.squads[heroGroup.id]?.status === 'sieging' || state.provinces[fortTargetId].siegeProgress > 0) {
        sawSiege = true
      }
      if (state.provinces[fortTargetId].ownerId === 'valoria') break
    }
    expect(sawSiege).toBe(true)
    expect(state.provinces[fortTargetId].ownerId).toBe('valoria')
    expect(state.squads[heroGroup.id].hp).toBeLessThan(heroGroup.maxHp)
  })

  it('recruits individual units, joins/detaches/forms Groups, and auto-elects strongest 2-star+ leader', () => {
    let state = createInitialGameState(1042)
    const valenhold = Object.values(state.provinces).find((p) => p.ownerId === 'valoria' && p.isCapital)!
    const heroGroup = Object.values(state.squads).find((s) => s.factionId === 'valoria' && s.isGroup)!
    const soloKnight = Object.values(state.squads).find((s) => s.factionId === 'valoria' && !s.isGroup)!
    expect(heroGroup.leaderId).not.toBeNull()
    expect(heroGroup.members.some((m) => m.stars >= MIN_LEADER_STARS)).toBe(true)

    const blockedSingle = formGroupFromFreeUnits(state, 'valoria', valenhold.id)
    expect(Object.values(blockedSingle.squads).filter((s) => s.factionId === 'valoria' && s.isGroup)).toHaveLength(1)

    const initialMemberCount = heroGroup.members.length
    state = joinGroup(state, soloKnight.id, heroGroup.id)
    expect(state.squads[soloKnight.id]).toBeUndefined()
    expect(state.squads[heroGroup.id].members.length).toBe(initialMemberCount + 1)

    const detachable = state.squads[heroGroup.id].members.find((m) => m.stars < MIN_LEADER_STARS)!
    state = detachMemberFromGroup(state, heroGroup.id, detachable.id)
    expect(state.squads[heroGroup.id].members.length).toBe(initialMemberCount)

    const detachedSq = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && !s.isGroup,
    )!
    const veteranMember = {
      ...detachedSq.members[0],
      name: 'Sir Aldric',
      xp: STAR_XP_THRESHOLDS[2],
      maxXp: STAR_XP_THRESHOLDS[3],
      stars: 2 as const,
    }
    state = {
      ...state,
      squads: {
        ...state.squads,
        [detachedSq.id]: { ...detachedSq, members: [veteranMember] },
      },
    }

    state = formGroupFromFreeUnits(state, 'valoria', valenhold.id)
    const formedGroup = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && s.isGroup && s.id !== heroGroup.id,
    )!
    expect(formedGroup).toBeDefined()
    expect(formedGroup.leaderId).toBe(veteranMember.id)
    expect(formedGroup.name).toContain('Sir Aldric')

    state = {
      ...state,
      factions: {
        ...state.factions,
        valoria: { ...state.factions.valoria, gold: 400, manpower: 400 },
      },
    }
    const beforeQueueLen = state.recruitmentQueue.length
    state = queueRecruitment(state, 'valoria', 'footmen', valenhold.id)
    state = queueRecruitment(state, 'valoria', 'archers', valenhold.id)
    expect(state.recruitmentQueue.length).toBe(beforeQueueLen + 2)
    const firstTicksBefore = state.recruitmentQueue[beforeQueueLen].ticksRemaining
    const secondTicksBefore = state.recruitmentQueue[beforeQueueLen + 1].ticksRemaining
    state = advanceTick(state)
    expect(state.recruitmentQueue[beforeQueueLen].ticksRemaining).toBe(firstTicksBefore - 1)
    expect(state.recruitmentQueue[beforeQueueLen + 1].ticksRemaining).toBe(secondTicksBefore)

    const transferable = state.squads[heroGroup.id].members.find((m) => m.id !== heroGroup.leaderId)!
    const countBeforeFrom = state.squads[heroGroup.id].members.length
    const countBeforeTo = state.squads[formedGroup.id].members.length
    state = transferMemberBetweenGroups(state, heroGroup.id, transferable.id, formedGroup.id)
    expect(state.squads[heroGroup.id].members.length).toBe(countBeforeFrom - 1)
    expect(state.squads[formedGroup.id].members.length).toBe(countBeforeTo + 1)
  })

  it('reveals controlled provinces and immediate neighbors under Fog of War while shrouding distant enemy territory', () => {
    const state = createInitialGameState(1042)
    const visible = computeVisibleProvinces('valoria', state.provinces, state.squads)
    const valenhold = Object.values(state.provinces).find((p) => p.ownerId === 'valoria')!
    const obsidianGate = Object.values(state.provinces).find((p) => p.ownerId === 'ironhold')!

    expect(visible.has(valenhold.id)).toBe(true)
    for (const nId of valenhold.neighbors) {
      expect(visible.has(nId)).toBe(true)
    }
    expect(visible.has(obsidianGate.id)).toBe(false)
  })

  it('generates a mirror-symmetric map and symmetric roads into Crownreach', () => {
    const state = createInitialGameState(1042)
    const provinces = Object.values(state.provinces)
    const findMirror = (p: (typeof provinces)[number]) =>
      provinces.reduce((best, q) => {
        const dBest = (best.center.x + p.center.x) ** 2 + (best.center.z - p.center.z) ** 2
        const dQ = (q.center.x + p.center.x) ** 2 + (q.center.z - p.center.z) ** 2
        return dQ < dBest ? q : best
      }, provinces[0])

    for (const p of provinces) {
      const m = findMirror(p)
      expect(Math.abs(p.center.x + m.center.x)).toBeLessThan(0.05)
      expect(Math.abs(p.center.z - m.center.z)).toBeLessThan(0.05)
      expect(p.terrain).toBe(m.terrain)
      expect(p.isCapital).toBe(m.isCapital)
      expect(p.isControlPoint).toBe(m.isControlPoint)
      expect(p.campReward?.tier ?? null).toBe(m.campReward?.tier ?? null)
      expect(p.neighbors.length).toBe(m.neighbors.length)
    }

    const edgeSet = new Set(state.roadEdges.map(([a, b]) => (a < b ? `${a}:${b}` : `${b}:${a}`)))
    for (const [a, b] of state.roadEdges) {
      const ma = findMirror(state.provinces[a]).id
      const mb = findMirror(state.provinces[b]).id
      const mKey = ma < mb ? `${ma}:${mb}` : `${mb}:${ma}`
      expect(edgeSet.has(mKey)).toBe(true)
    }

    const crownreach = provinces.find((p) => p.name === 'Crownreach')!
    const crownRoadNeighbors = state.roadEdges
      .filter(([a, b]) => a === crownreach.id || b === crownreach.id)
      .map(([a, b]) => state.provinces[a === crownreach.id ? b : a])
    expect(crownRoadNeighbors.some((n) => n.center.x < -0.5)).toBe(true)
    expect(crownRoadNeighbors.some((n) => n.center.x > 0.5)).toBe(true)
  })

  it('routes multi-hop paths around hostile neutral camps, combines converging forecasts, and defends AI capital', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const valenhold = Object.values(state.provinces).find((p) => p.name === 'Valenhold')!
    const sunspire = Object.values(state.provinces).find((p) => p.name === 'Sunspire')!
    const greenhollow = Object.values(state.provinces).find((p) => p.name === 'Greenhollow')!
    const oakhaven = Object.values(state.provinces).find((p) => p.name === 'Oakhaven')!
    const dreadmoor = Object.values(state.provinces).find((p) => p.name === 'Dreadmoor')!

    const safeProvs = {
      ...state.provinces,
      [sunspire.id]: { ...sunspire, ownerId: 'valoria' as const, campReward: null },
      [greenhollow.id]: { ...greenhollow, ownerId: 'valoria' as const, campReward: null },
      [oakhaven.id]: { ...oakhaven, ownerId: 'valoria' as const, campReward: null },
    }
    const path = findProvincePath(
      valenhold.id,
      oakhaven.id,
      safeProvs,
      state.roadEdges,
      false,
      'valoria',
      false,
    )
    expect(path.length).toBeGreaterThan(0)
    expect(path.includes(dreadmoor.id)).toBe(false)

    const valSquads = Object.values(state.squads).filter((s) => s.factionId === 'valoria')
    const crownreach = Object.values(state.provinces).find((p) => p.name === 'Crownreach')!
    const supplied = {
      valoria: computeSuppliedProvinces('valoria', state.provinces),
      ironhold: computeSuppliedProvinces('ironhold', state.provinces),
      neutral: new Set<string>(Object.keys(state.provinces)),
    }
    const soloFc = estimateCombatOutcome([valSquads[0].id], crownreach.id, state, supplied)!
    const convergingState = {
      ...state,
      squads: {
        ...state.squads,
        [valSquads[1].id]: {
          ...valSquads[1],
          status: 'moving' as const,
          movement: {
            fromProvinceId: valSquads[1].provinceId,
            toProvinceId: crownreach.id,
            progress: 20,
            queuedPath: [],
            isRetreat: false,
            isReversing: false,
          },
        },
      },
    }
    const combinedFc = estimateCombatOutcome(
      [valSquads[0].id],
      crownreach.id,
      convergingState,
      supplied,
    )!
    expect(combinedFc.ratio).toBeGreaterThan(soloFc.ratio)

    let truceSim = createInitialGameState(1042, 'standard', DEFAULT_TRUCE_TICKS)
    for (let i = 0; i < 120; i++) {
      truceSim = advanceTick(truceSim)
    }
    const ironProvs = Object.values(truceSim.provinces).filter((p) => p.ownerId === 'ironhold')
    const ironCapital = ironProvs.find((p) => p.isCapital)!
    const ironSquads = Object.values(truceSim.squads).filter((s) => s.factionId === 'ironhold')
    const ironTotalUnits =
      ironSquads.reduce((sum, s) => sum + s.members.length, 0) +
      truceSim.recruitmentQueue.filter((r) => r.factionId === 'ironhold').length
    const ironBuildingMarket = truceSim.constructionQueue.some(
      (c) => c.provinceId === ironCapital.id && c.upgradeId === 'market',
    )
    expect(ironProvs.length).toBeGreaterThanOrEqual(4)
    expect(ironCapital.hasMarket || ironBuildingMarket).toBe(true)
    expect(ironTotalUnits).toBeGreaterThanOrEqual(6)
  })

  it('applies overcrowding attrition when squads exceed a province supply limit', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const plainsProv = Object.values(state.provinces).find((p) => p.terrain === 'plains')!
    const mountainProv = Object.values(state.provinces).find((p) => p.terrain === 'mountains')!
    expect(getProvinceSupplyLimit(plainsProv)).toBe(5)
    expect(getProvinceSupplyLimit(mountainProv)).toBe(3)
    expect(computeAttritionRate(5, 5)).toBe(0)
    expect(computeAttritionRate(6, 5)).toBeGreaterThan(0)

    const baseSq = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const overcrowdedSquads: Record<string, typeof baseSq> = {}
    for (let i = 0; i < 6; i++) {
      overcrowdedSquads[`stack-${i}`] = {
        ...baseSq,
        id: `stack-${i}`,
        provinceId: plainsProv.id,
        hp: baseSq.maxHp,
        org: baseSq.maxOrg,
        status: 'idle',
        movement: null,
      }
    }
    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [plainsProv.id]: { ...plainsProv, ownerId: 'valoria', campReward: null },
      },
      squads: overcrowdedSquads,
    }

    for (let t = 0; t < 6; t++) {
      state = advanceTick(state)
    }
    expect(state.squads['stack-0'].hp).toBeLessThan(baseSq.maxHp)
  })

  it('computes EU4-style red, yellow, and green alerts accurately', () => {
    const base = createInitialGameState(1042, 'standard', 90)
    const initialAlerts = computeAlerts(base)
    expect(initialAlerts.some((a) => a.id === 'idle' && a.severity === 'yellow')).toBe(true)
    expect(initialAlerts.some((a) => a.id === 'recruit' && a.severity === 'green')).toBe(true)
    expect(initialAlerts.some((a) => a.id === 'upgrade' && a.severity === 'green')).toBe(true)
    expect(initialAlerts.some((a) => a.severity === 'red')).toBe(false)

    const valenhold = Object.values(base.provinces).find((p) => p.ownerId === 'valoria')!
    const ironSq = Object.values(base.squads).find((s) => s.factionId === 'ironhold')!
    const urgentState = {
      ...base,
      tick: 80,
      provinces: {
        ...base.provinces,
        [valenhold.id]: { ...valenhold, siegeProgress: 35 },
      },
      squads: {
        ...base.squads,
        [ironSq.id]: {
          ...ironSq,
          status: 'moving' as const,
          movement: {
            fromProvinceId: valenhold.neighbors[0],
            toProvinceId: valenhold.id,
            queuedPath: [],
            progress: 0.3,
            isRetreat: false,
            isReversing: false,
          },
        },
      },
    }
    const urgentAlerts = computeAlerts(urgentState)
    expect(urgentAlerts.some((a) => a.id === 'siege' && a.severity === 'red')).toBe(true)
    expect(urgentAlerts.some((a) => a.id === 'incoming' && a.severity === 'red')).toBe(true)
    expect(urgentAlerts.some((a) => a.id === 'truce' && a.severity === 'yellow')).toBe(true)
  })

  it('entranches squads via fortify order, removes them from idle alerts, and favors infantry over cavalry', () => {
    let state = createInitialGameState(1042, 'standard', 90)
    const valSquads = Object.values(state.squads).filter((s) => s.factionId === 'valoria')
    const vanguard = valSquads.find((s) => s.isGroup)!
    const lancer = valSquads.find((s) => !s.isGroup)!

    for (const sq of valSquads) {
      state = toggleFortifyOrder(state, sq.id)
    }
    expect(state.squads[vanguard.id].status).toBe('fortifying')
    expect(computeAlerts(state).some((a) => a.id === 'idle')).toBe(false)

    for (let t = 0; t < 18; t++) {
      state = advanceTick(state)
    }
    expect(state.squads[vanguard.id].entrenchProgress).toBe(100)
    expect(state.squads[lancer.id].entrenchProgress).toBe(100)

    const infantryBonus = computeSquadFortifyBonus(state.squads[vanguard.id].unitCounts, 100)
    const cavalryBonus = computeSquadFortifyBonus(state.squads[lancer.id].unitCounts, 100)
    expect(infantryBonus).toBeGreaterThan(cavalryBonus * 2)

    const neighborId = state.provinces[state.squads[vanguard.id].provinceId].neighbors[0]
    state = issueMoveOrder(state, vanguard.id, neighborId)
    expect(state.squads[vanguard.id].status).toBe('moving')
    expect(state.squads[vanguard.id].entrenchProgress).toBe(0)
  })

  it('recalls moving AI Hero Groups to defend the Capital when an enemy comes within 3 hops', () => {
    let state = createInitialGameState(1042, 'brutal', 0)
    const obsidianGate = Object.values(state.provinces).find(
      (p) => p.ownerId === 'ironhold' && p.isCapital,
    )!
    const ironHeroGroup = Object.values(state.squads).find(
      (s) => s.factionId === 'ironhold' && s.isGroup,
    )!
    const valHeroGroup = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && s.isGroup,
    )!
    const farProv = Object.values(state.provinces).find((p) => p.name === 'Blackcrag')!
    const farNeighbor = farProv.neighbors[0]
    const threatProv = Object.values(state.provinces).find((p) => p.name === 'Willowfen')!

    state = {
      ...state,
      squads: {
        ...state.squads,
        [ironHeroGroup.id]: {
          ...ironHeroGroup,
          provinceId: farProv.id,
          status: 'moving',
          movement: {
            fromProvinceId: farProv.id,
            toProvinceId: farNeighbor,
            queuedPath: [],
            progress: 0.3,
            isRetreat: false,
            isReversing: false,
          },
        },
        [valHeroGroup.id]: {
          ...valHeroGroup,
          provinceId: threatProv.id,
          status: 'idle',
          movement: null,
        },
      },
    }

    const actions = planAiActions(state)
    const recall = actions.find(
      (a) => a.type === 'move' && a.squadId === ironHeroGroup.id && a.targetProvinceId === obsidianGate.id,
    )
    expect(recall).toBeDefined()
  })

  it('gathers free units, enforces 2-star leader eligibility, regenerates neutral camps, and slows shaken morale recovery', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const valGroup = Object.values(state.squads).find(
      (s) => s.factionId === 'valoria' && s.isGroup,
    )!
    const beforeCount = valGroup.members.length
    state = gatherFreeUnitsIntoGroup(state, valGroup.id)
    expect(state.squads[valGroup.id].members.length).toBe(Math.min(MAX_GROUP_SIZE, beforeCount + 1))

    expect(computeStarsForXp(0)).toBe(0)
    expect(computeStarsForXp(STAR_XP_THRESHOLDS[1])).toBe(1)
    expect(computeStarsForXp(STAR_XP_THRESHOLDS[2])).toBe(2)
    expect(computeStarsForXp(STAR_XP_THRESHOLDS[3])).toBe(3)
    expect(pickGroupLeader([createUnitMember('u1', 'footmen', 1)])).toBeNull()
    expect(
      pickGroupLeader([
        createUnitMember('u1', 'footmen', 2, 'Sir Aldric'),
        createUnitMember('u2', 'paladins', 3, 'Lady Seraphina'),
      ])?.id,
    ).toBe('u2')

    const neutralSq = Object.values(state.squads).find((s) => s.factionId === 'neutral')!
    const woundedNeutralHp = Math.round(neutralSq.maxHp * 0.5)
    const woundedNeutralOrg = 10
    const shakenHeroSq = state.squads[valGroup.id]
    state = {
      ...state,
      squads: {
        ...state.squads,
        [neutralSq.id]: { ...neutralSq, hp: woundedNeutralHp, org: woundedNeutralOrg },
        [shakenHeroSq.id]: { ...shakenHeroSq, org: 5 },
      },
    }

    const next = advanceTick(state)
    expect(next.squads[neutralSq.id].hp).toBeGreaterThan(woundedNeutralHp)
    expect(next.squads[neutralSq.id].org).toBeGreaterThan(woundedNeutralOrg)
    expect(next.squads[shakenHeroSq.id].org - 5).toBeLessThan(1.2)
  })

  it('applies customizable GameSettings multipliers and runs AI-vs-AI spectator demo cleanly', () => {
    const slowRecruit = createInitialGameState(1042, 'standard', undefined, {
      recruitTimeMult: 2.0,
      truceDays: 5,
    })
    expect(slowRecruit.truceEndTick).toBe(30)
    const valCap = Object.values(slowRecruit.provinces).find((p) => p.ownerId === 'valoria' && p.isCapital)!
    const queued = queueRecruitment(slowRecruit, 'valoria', 'footmen', valCap.id)
    expect(queued.recruitmentQueue[0].totalTicks).toBe(68)

    const demo = createDemoGameState(2048, 'crownreach', 90)
    expect(demo.factions.valoria.isPlayer).toBe(false)
    expect(demo.factions.ironhold.isPlayer).toBe(false)
    expect(demo.truceEndTick).toBe(0)
    expect(demo.tick).toBe(90)
    const valProvs = Object.values(demo.provinces).filter((p) => p.ownerId === 'valoria').length
    const ironProvs = Object.values(demo.provinces).filter((p) => p.ownerId === 'ironhold').length
    expect(valProvs).toBeGreaterThan(2)
    expect(ironProvs).toBeGreaterThan(2)
  })

  it('generates all 3 selectable maps with valid roads and passable paths between capitals', () => {
    expect(MAP_DEFINITIONS).toHaveLength(3)
    const peakCounts: Record<string, number> = {}
    for (const def of MAP_DEFINITIONS) {
      const st = createInitialGameState(def.defaultSeed, 'standard', 0, undefined, def.id)
      expect(st.mapId).toBe(def.id)
      const valCap = Object.values(st.provinces).find((p) => p.ownerId === 'valoria' && p.isCapital)!
      const ironCap = Object.values(st.provinces).find((p) => p.ownerId === 'ironhold' && p.isCapital)!
      expect(valCap).toBeDefined()
      expect(ironCap).toBeDefined()
      const groundPath = findProvincePath(valCap.id, ironCap.id, st.provinces, st.roadEdges, false)
      expect(groundPath.length).toBeGreaterThan(2)
      expect(st.roadEdges.length).toBeGreaterThan(4)
      peakCounts[def.id] = Object.values(st.provinces).filter((p) => p.terrain === 'peaks').length
    }
    expect(peakCounts.twin_peaks).toBeGreaterThan(peakCounts.crownreach)
    expect(peakCounts.shattered_fen).toBe(0)
  })
})
