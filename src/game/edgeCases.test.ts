import { describe, expect, it } from 'vitest'
import { createInitialGameState } from './mapGen'
import { advanceTick, HALFWAY_THRESHOLD, issueMoveOrder } from './simulation'
import type { GameState, Squad } from './types'
import { createUnitMember } from './units'

const assertStateInvariants = (state: GameState) => {
  const battleTargets = new Set<string>()
  for (const bat of Object.values(state.battles)) {
    expect(battleTargets.has(bat.targetProvinceId)).toBe(false)
    battleTargets.add(bat.targetProvinceId)
  }

  for (const sq of Object.values(state.squads)) {
    if (sq.status === 'fighting') {
      expect(sq.battleId).not.toBeNull()
      const bat = state.battles[sq.battleId!]
      expect(bat).toBeDefined()
      const inBat =
        bat.attackerSquadIds.includes(sq.id) || bat.defenderSquadIds.includes(sq.id)
      expect(inBat).toBe(true)
    } else {
      expect(sq.battleId).toBeNull()
    }
  }

  const idleFactionsByProv = new Map<string, Set<string>>()
  for (const sq of Object.values(state.squads)) {
    if (sq.status !== 'idle') continue
    const set = idleFactionsByProv.get(sq.provinceId) ?? new Set<string>()
    set.add(sq.factionId)
    idleFactionsByProv.set(sq.provinceId, set)
  }
  for (const factions of idleFactionsByProv.values()) {
    expect(factions.size).toBeLessThanOrEqual(1)
  }
}

const pickThreeConnectedProvinces = (state: GameState) => {
  const crown = Object.values(state.provinces).find((p) => p.name === 'Crownreach')!
  const west = state.provinces[crown.neighbors.find((id) => state.provinces[id].center.x < -1)!]
  const east = state.provinces[crown.neighbors.find((id) => state.provinces[id].center.x > 1)!]
  return { west, center: crown, east }
}

describe('simulation combat, siege, and movement edge cases', () => {
  it('holds third-party Force B at 50% while Force A fights Neutral, then clashes with the victor', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center, east } = pickThreeConnectedProvinces(state)

    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!
    const neutralBase = Object.values(state.squads).find((s) => s.provinceId === center.id)!

    const sqA: Squad = {
      ...valBase,
      id: 'sq-a',
      provinceId: west.id,
      hp: 650,
      maxHp: 650,
      org: 120,
      maxOrg: 120,
      status: 'idle',
      movement: null,
      battleId: null,
    }
    const sqB: Squad = {
      ...ironBase,
      id: 'sq-b',
      provinceId: east.id,
      hp: 500,
      maxHp: 500,
      org: 100,
      maxOrg: 100,
      status: 'idle',
      movement: null,
      battleId: null,
    }
    const sqNeutral: Squad = {
      ...neutralBase,
      id: 'sq-n',
      members: [
        createUnitMember('nb-1', 'bandits', 0),
        createUnitMember('nb-2', 'bandits', 0),
        createUnitMember('nb-3', 'bandits', 0),
      ],
      provinceId: center.id,
      hp: 180,
      maxHp: 180,
      org: 28,
      maxOrg: 28,
      status: 'idle',
      movement: null,
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [west.id]: { ...west, ownerId: 'valoria', campReward: null },
        [east.id]: { ...east, ownerId: 'ironhold', campReward: null },
        [center.id]: { ...center, ownerId: 'neutral', terrain: 'plains', campReward: null },
      },
      squads: { 'sq-a': sqA, 'sq-b': sqB, 'sq-n': sqNeutral },
    }

    state = issueMoveOrder(state, 'sq-a', center.id)
    for (let i = 0; i < 3; i++) {
      state = advanceTick(state)
    }
    state = issueMoveOrder(state, 'sq-b', center.id)

    let sawBWaitingAtHalfway = false
    let sawBClashWithA = false
    for (let i = 0; i < 80; i++) {
      state = advanceTick(state)
      assertStateInvariants(state)
      const battlesAtCenter = Object.values(state.battles).filter(
        (b) => b.targetProvinceId === center.id,
      )
      expect(battlesAtCenter.length).toBeLessThanOrEqual(1)
      const curB = state.squads['sq-b']
      const activeBat = battlesAtCenter[0]
      if (
        activeBat &&
        activeBat.attackerFactionId === 'valoria' &&
        activeBat.defenderFactionId === 'neutral' &&
        curB &&
        curB.status === 'moving' &&
        curB.movement &&
        Math.abs(curB.movement.progress - HALFWAY_THRESHOLD) < 0.01
      ) {
        sawBWaitingAtHalfway = true
      }
      if (
        activeBat &&
        ((activeBat.attackerFactionId === 'ironhold' && activeBat.defenderFactionId === 'valoria') ||
          (activeBat.attackerFactionId === 'valoria' && activeBat.defenderFactionId === 'ironhold'))
      ) {
        sawBClashWithA = true
        break
      }
    }

    expect(sawBWaitingAtHalfway).toBe(true)
    expect(sawBClashWithA).toBe(true)
  })

  it('intercepts victorious attacker continuing past 50% when a fresh enemy squad enters the target province', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center, east } = pickThreeConnectedProvinces(state)

    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!

    const sqA: Squad = {
      ...valBase,
      id: 'sq-a',
      provinceId: west.id,
      hp: 600,
      maxHp: 600,
      org: 110,
      maxOrg: 110,
      status: 'moving',
      movement: {
        fromProvinceId: west.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.72,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }
    const sqB2: Squad = {
      ...ironBase,
      id: 'sq-b2',
      provinceId: east.id,
      hp: 450,
      maxHp: 450,
      org: 90,
      maxOrg: 90,
      status: 'moving',
      movement: {
        fromProvinceId: east.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.96,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [west.id]: { ...west, ownerId: 'valoria', campReward: null },
        [east.id]: { ...east, ownerId: 'ironhold', campReward: null },
        [center.id]: { ...center, ownerId: 'ironhold', terrain: 'plains', campReward: null },
      },
      squads: { 'sq-a': sqA, 'sq-b2': sqB2 },
    }

    let intercepted = false
    for (let i = 0; i < 15; i++) {
      state = advanceTick(state)
      assertStateInvariants(state)
      const bat = Object.values(state.battles).find((b) => b.targetProvinceId === center.id)
      if (bat && bat.attackerSquadIds.includes('sq-a') && bat.defenderSquadIds.includes('sq-b2')) {
        intercepted = true
        break
      }
    }

    expect(intercepted).toBe(true)
    expect(state.provinces[center.id].ownerId).toBe('ironhold')
  })

  it('interrupts an active siege with combat when a defending squad finishes recruiting inside the besieged province', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center } = pickThreeConnectedProvinces(state)

    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!

    const besieger: Squad = {
      ...valBase,
      id: 'sq-besieger',
      provinceId: west.id,
      hp: 500,
      maxHp: 500,
      org: 90,
      maxOrg: 90,
      status: 'sieging',
      movement: {
        fromProvinceId: west.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.96,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [west.id]: { ...west, ownerId: 'valoria', campReward: null },
        [center.id]: {
          ...center,
          ownerId: 'ironhold',
          terrain: 'citadel',
          hasFort: true,
          siegeProgress: 50,
          campReward: null,
        },
      },
      squads: { 'sq-besieger': besieger },
      recruitmentQueue: [
        {
          id: 'rec-test',
          factionId: 'ironhold',
          unitType: 'footmen',
          provinceId: center.id,
          ticksRemaining: 1,
          totalTicks: 12,
        },
      ],
    }

    state = advanceTick(state)
    assertStateInvariants(state)

    const spawnedDef = Object.values(state.squads).find((s) => s.factionId === 'ironhold')
    expect(spawnedDef).toBeDefined()
    const siegeBattle = Object.values(state.battles).find((b) => b.targetProvinceId === center.id)
    expect(siegeBattle).toBeDefined()
    expect(siegeBattle!.attackerSquadIds).toContain('sq-besieger')
    expect(siegeBattle!.defenderSquadIds).toContain(spawnedDef!.id)
    expect(state.squads['sq-besieger'].status).toBe('fighting')
    expect(state.provinces[center.id].ownerId).toBe('ironhold')
    expect(state.provinces[center.id].siegeProgress).toBe(50)
  })

  it('merges incoming friendly defender reinforcements into an active battle', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center, east } = pickThreeConnectedProvinces(state)

    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!

    const sqA: Squad = {
      ...valBase,
      id: 'sq-a',
      provinceId: west.id,
      hp: 600,
      maxHp: 600,
      org: 100,
      maxOrg: 100,
      status: 'moving',
      movement: {
        fromProvinceId: west.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.48,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }
    const sqB1: Squad = {
      ...ironBase,
      id: 'sq-b1',
      provinceId: center.id,
      hp: 400,
      maxHp: 400,
      org: 90,
      maxOrg: 90,
      status: 'idle',
      movement: null,
      battleId: null,
    }
    const sqB2: Squad = {
      ...ironBase,
      id: 'sq-b2',
      provinceId: east.id,
      hp: 400,
      maxHp: 400,
      org: 90,
      maxOrg: 90,
      status: 'moving',
      movement: {
        fromProvinceId: east.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.42,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [west.id]: { ...west, ownerId: 'valoria', campReward: null },
        [east.id]: { ...east, ownerId: 'ironhold', campReward: null },
        [center.id]: { ...center, ownerId: 'ironhold', terrain: 'plains', campReward: null },
      },
      squads: { 'sq-a': sqA, 'sq-b1': sqB1, 'sq-b2': sqB2 },
    }

    let reinforced = false
    for (let i = 0; i < 12; i++) {
      state = advanceTick(state)
      assertStateInvariants(state)
      const bat = Object.values(state.battles).find((b) => b.targetProvinceId === center.id)
      if (bat && bat.defenderSquadIds.includes('sq-b1') && bat.defenderSquadIds.includes('sq-b2')) {
        reinforced = true
        break
      }
    }

    expect(reinforced).toBe(true)
    expect(state.squads['sq-b2'].status).toBe('fighting')
    expect(state.squads['sq-b2'].provinceId).toBe(center.id)
  })

  it('resolves head-on collision and same-tick race into an empty province cleanly', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center, east } = pickThreeConnectedProvinces(state)
    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!

    const racerA: Squad = {
      ...valBase,
      id: 'racer-a',
      provinceId: west.id,
      hp: 450,
      maxHp: 450,
      org: 90,
      maxOrg: 90,
      status: 'moving',
      movement: {
        fromProvinceId: west.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.96,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }
    const racerB: Squad = {
      ...ironBase,
      id: 'racer-b',
      provinceId: east.id,
      hp: 450,
      maxHp: 450,
      org: 90,
      maxOrg: 90,
      status: 'moving',
      movement: {
        fromProvinceId: east.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.96,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [west.id]: { ...west, ownerId: 'valoria', campReward: null },
        [east.id]: { ...east, ownerId: 'ironhold', campReward: null },
        [center.id]: { ...center, ownerId: 'neutral', terrain: 'plains', campReward: null },
      },
      squads: { 'racer-a': racerA, 'racer-b': racerB },
    }

    state = advanceTick(state)
    assertStateInvariants(state)
    expect(Object.keys(state.battles)).toHaveLength(1)
    expect(state.squads['racer-a'].status).toBe('fighting')
    expect(state.squads['racer-b'].status).toBe('fighting')
  })

  it('diverts or shatters a reversing attacker if its origin province was captured while fighting', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west, center, east } = pickThreeConnectedProvinces(state)
    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria')!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold')!

    const retreatingA: Squad = {
      ...valBase,
      id: 'ret-a',
      provinceId: west.id,
      hp: 200,
      maxHp: 400,
      org: 5,
      maxOrg: 80,
      status: 'retreating',
      movement: {
        fromProvinceId: west.id,
        toProvinceId: center.id,
        queuedPath: [],
        progress: 0.04,
        isRetreat: true,
        isReversing: true,
      },
      battleId: null,
    }
    const occupierB: Squad = {
      ...ironBase,
      id: 'occ-b',
      provinceId: west.id,
      hp: 400,
      maxHp: 400,
      org: 80,
      maxOrg: 80,
      status: 'idle',
      movement: null,
      battleId: null,
    }

    const updatedProvs = { ...state.provinces }
    for (const p of Object.values(updatedProvs)) {
      updatedProvs[p.id] = { ...p, ownerId: 'ironhold', campReward: null }
    }
    updatedProvs[east.id] = { ...east, ownerId: 'ironhold', campReward: null }

    state = {
      ...state,
      provinces: updatedProvs,
      squads: { 'ret-a': retreatingA, 'occ-b': occupierB },
    }

    state = advanceTick(state)
    assertStateInvariants(state)
    expect(state.squads['ret-a']).toBeUndefined()
    expect(state.stats.squadsShattered.valoria).toBe(1)
  })

  it('preserves a marching defender progress from A to B after winning a defensive clash against C', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west: provC, center: provA, east: provB } = pickThreeConnectedProvinces(state)
    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria' && s.isGroup)!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold' && !s.isGroup)!

    const defenderA: Squad = {
      ...valBase,
      id: 'def-a',
      provinceId: provA.id,
      hp: 650,
      maxHp: 650,
      org: 95,
      maxOrg: 95,
      status: 'moving',
      movement: {
        fromProvinceId: provA.id,
        toProvinceId: provB.id,
        queuedPath: [],
        progress: 0.35,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }
    const attackerC: Squad = {
      ...ironBase,
      id: 'atk-c',
      provinceId: provC.id,
      hp: 110,
      maxHp: 110,
      org: 28,
      maxOrg: 28,
      status: 'moving',
      movement: {
        fromProvinceId: provC.id,
        toProvinceId: provA.id,
        queuedPath: [],
        progress: 0.49,
        isRetreat: false,
        isReversing: false,
      },
      battleId: null,
    }

    state = {
      ...state,
      provinces: {
        ...state.provinces,
        [provA.id]: { ...provA, ownerId: 'valoria', terrain: 'plains', campReward: null },
        [provB.id]: { ...provB, ownerId: 'valoria', terrain: 'plains', campReward: null },
        [provC.id]: { ...provC, ownerId: 'ironhold', terrain: 'plains', campReward: null },
      },
      squads: { 'def-a': defenderA, 'atk-c': attackerC },
    }

    let sawBattle = false
    let resumedWithProgress = false
    for (let i = 0; i < 60; i++) {
      state = advanceTick(state)
      assertStateInvariants(state)
      const cur = state.squads['def-a']
      if (cur?.status === 'fighting') {
        sawBattle = true
      }
      if (
        sawBattle &&
        cur?.status === 'moving' &&
        cur.movement?.toProvinceId === provB.id &&
        cur.movement.progress >= 0.35
      ) {
        resumedWithProgress = true
        break
      }
    }

    expect(sawBattle).toBe(true)
    expect(resumedWithProgress).toBe(true)
  })

  it('diverts or shatters a retreating defender if its retreat destination was conquered and occupied by the enemy', () => {
    let state = createInitialGameState(1042, 'standard', 0)
    const { west: provFrom, center: provA } = pickThreeConnectedProvinces(state)
    const valBase = Object.values(state.squads).find((s) => s.factionId === 'valoria' && s.isGroup)!
    const ironBase = Object.values(state.squads).find((s) => s.factionId === 'ironhold' && !s.isGroup)!

    const retreatingEnemy: Squad = {
      ...ironBase,
      id: 'ret-enemy',
      provinceId: provFrom.id,
      hp: 80,
      maxHp: 140,
      org: 0,
      maxOrg: 58,
      status: 'retreating',
      movement: {
        fromProvinceId: provFrom.id,
        toProvinceId: provA.id,
        queuedPath: [],
        progress: 0.96,
        isRetreat: true,
        isReversing: false,
      },
      battleId: null,
    }

    const valGarrison: Squad = {
      ...valBase,
      id: 'val-gar',
      provinceId: provA.id,
      status: 'idle',
      movement: null,
      battleId: null,
    }

    const updatedProvs = { ...state.provinces }
    for (const p of Object.values(updatedProvs)) {
      updatedProvs[p.id] = { ...p, ownerId: 'valoria', campReward: null }
    }

    state = {
      ...state,
      provinces: updatedProvs,
      squads: { 'ret-enemy': retreatingEnemy, 'val-gar': valGarrison },
    }

    state = advanceTick(state)
    assertStateInvariants(state)
    expect(state.squads['ret-enemy']).toBeUndefined()
    expect(state.stats.squadsShattered.ironhold).toBe(1)
  })
})
