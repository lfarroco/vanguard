import { describe, expect, it } from 'vitest'
import { resolveBattleTick } from './combat'
import { createInitialGameState, createSquadFromTemplate } from './mapGen'
import type { Battle, FormationTemplate, TerrainType } from './types'
import { createDefaultTemplates, makeSlots } from './units'

const simMatchup = (
  atkTpl: FormationTemplate,
  defTpl: FormationTemplate,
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
  const atkSq = createSquadFromTemplate('atk', 'Atk', atkTpl, provId)
  const defSq = createSquadFromTemplate('def', 'Def', defTpl, provId)
  let squads = { atk: atkSq, def: defSq }
  const templates = { [atkTpl.id]: atkTpl, [defTpl.id]: defTpl }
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
      templates,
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
  const vTpls = createDefaultTemplates('valoria')
  const iTpls = createDefaultTemplates('ironhold')

  it('gives shock cavalry victory on plains while mountains and fortified citadels hold', () => {
    const plains = simMatchup(vTpls[1], iTpls[0], 'plains')
    expect(plains.winner).toBe('attacker')
    expect(plains.ticks).toBeGreaterThanOrEqual(12)

    const mountains = simMatchup(vTpls[1], iTpls[0], 'mountains')
    expect(mountains.winner).toBe('defender')

    const fortifiedCitadel = simMatchup(vTpls[1], iTpls[0], 'citadel', true)
    expect(fortifiedCitadel.winner).toBe('defender')
  })

  it('makes siege trebuchets decisive against fortified citadels', () => {
    const siegeTpl: FormationTemplate = {
      id: 'v-siege',
      factionId: 'valoria',
      name: 'Siege Host',
      icon: '⚙',
      slots: makeSlots({
        'front-0': 'footmen',
        'front-1': 'footmen',
        'front-2': 'footmen',
        'back-0': 'siege',
        'back-2': 'siege',
      }),
    }

    const res = simMatchup(siegeTpl, iTpls[0], 'citadel', true)
    expect(res.winner).toBe('attacker')
    expect(res.ticks).toBeGreaterThanOrEqual(15)
  })

  it('gives flying Skywing Raiders victory over backline-heavy Arcane Host while losing to heavy Lancers', () => {
    const vsArcane = simMatchup(vTpls[3], iTpls[2], 'plains')
    expect(vsArcane.winner).toBe('attacker')

    const vsLancers = simMatchup(vTpls[3], iTpls[1], 'plains')
    expect(vsLancers.winner).toBe('defender')
  })
})
