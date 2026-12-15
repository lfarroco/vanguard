import { describe, expect, it } from 'vitest'
import { resolveBattleTick } from './combat'
import { createInitialGameState, createSquadFromMembers } from './mapGen'
import type { Battle, TerrainType, UnitTypeId } from './types'
import { createUnitMember } from './units'

const simMatchup = (
  atkUnits: UnitTypeId[],
  defUnits: UnitTypeId[],
  terrain: TerrainType,
  hasFort = false,
  origins = 1,
) => {
  const base = createInitialGameState(1042)
  const provId = 'test-prov'
  const provinces = {
    ...base.provinces,
    [provId]: {
      ...Object.values(base.provinces)[0],
      id: provId,
      terrain,
      hasFort,
      isCapital: true,
      ownerId: 'ironhold' as const,
    },
  }
  const atkMembers = atkUnits.map((u, i) => createUnitMember(`a-${i}`, u, false))
  const defMembers = defUnits.map((u, i) => createUnitMember(`d-${i}`, u, false))
  const atkSq = createSquadFromMembers('atk', 'Atk', 'valoria', provId, atkMembers, false)
  const defSq = createSquadFromMembers('def', 'Def', 'ironhold', provId, defMembers, false)
  let squads = { atk: atkSq, def: defSq }
  const supplied = {
    valoria: new Set([provId]),
    ironhold: new Set([provId]),
    neutral: new Set([provId]),
  }
  let battle: Battle = {
    id: 'b1',
    targetProvinceId: provId,
    originProvinceIds: Array.from({ length: origins }, (_, i) => `o${i}`),
    attackerFactionId: 'valoria' as const,
    defenderFactionId: 'ironhold' as const,
    attackerSquadIds: ['atk'],
    defenderSquadIds: ['def'],
    startedTick: 0,
    ticksElapsed: 0,
    phase: 'skirmish' as const,
    attackerRoll: 3,
    defenderRoll: 3,
    progress: 50,
    position: { x: 0, z: 0 },
    log: [],
  }

  let winner: 'attacker' | 'defender' | null = null
  for (let t = 1; t <= 160; t++) {
    const res = resolveBattleTick(
      battle,
      t,
      squads,
      provinces,
      base.factions,
      supplied,
    )
    battle = res.battle
    squads = res.updatedSquads as typeof squads
    if (res.winner) {
      winner = res.winner
      break
    }
  }

  return { winner, ticks: battle.ticksElapsed }
}

describe('combat balance invariants', () => {
  const vanguard: UnitTypeId[] = ['footmen', 'footmen', 'footmen', 'archers']
  const lancers: UnitTypeId[] = ['paladins', 'knights', 'knights', 'mages']
  const arcanum: UnitTypeId[] = ['footmen', 'footmen', 'mages', 'mages', 'archers']
  const skywings: UnitTypeId[] = ['gryphons', 'gryphons', 'gryphons']

  it('gives shock cavalry victory on plains while mountains and fortified citadels hold', () => {
    const plains = simMatchup(lancers, vanguard, 'plains')
    expect(plains.winner).toBe('attacker')
    expect(plains.ticks).toBeGreaterThanOrEqual(12)

    const mountains = simMatchup(lancers, vanguard, 'mountains')
    expect(mountains.winner).toBe('defender')

    const fortifiedCitadel = simMatchup(lancers, vanguard, 'citadel', true)
    expect(fortifiedCitadel.winner).toBe('defender')
  })

  it('makes siege trebuchets decisive against fortified citadels', () => {
    const siegeHost: UnitTypeId[] = ['footmen', 'footmen', 'footmen', 'siege', 'siege']
    const res = simMatchup(siegeHost, vanguard, 'citadel', true)
    expect(res.winner).toBe('attacker')
    expect(res.ticks).toBeGreaterThanOrEqual(15)
  })

  it('gives flying Skywing Raiders victory over backline-heavy Arcane Host while losing to heavy Lancers', () => {
    const vsArcane = simMatchup(skywings, arcanum, 'plains')
    expect(vsArcane.winner).toBe('attacker')

    const vsLancers = simMatchup(skywings, lancers, 'plains')
    expect(vsLancers.winner).toBe('defender')
  })
})
