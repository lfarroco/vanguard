import type { FactionId, GameState, ProvinceUpgradeId, RealmStance, Squad } from './types'
import {
  computeSquadUpkeep,
  computeTemplateStats,
  isTemplateFlying,
  TERRAIN_MODIFIERS,
  UPGRADE_DEFINITIONS,
} from './units'

export type AiAction =
  | { type: 'move'; squadId: string; targetProvinceId: string }
  | { type: 'recruit'; factionId: FactionId; templateId: string; provinceId: string }
  | { type: 'upgrade'; factionId: FactionId; provinceId: string; upgradeId: ProvinceUpgradeId }
  | { type: 'stance'; factionId: FactionId; stance: RealmStance }

export const planAiActions = (state: GameState): AiAction[] => {
  const actions: AiAction[] = []

  for (const factionId of ['valoria', 'ironhold'] as FactionId[]) {
    const faction = state.factions[factionId]
    if (faction.isPlayer) continue

    const ownedProvs = Object.values(state.provinces).filter(
      (p) => p.ownerId === factionId && !TERRAIN_MODIFIERS[p.terrain].isImpassable,
    )
    if (ownedProvs.length === 0) continue

    const factionSquads = Object.values(state.squads).filter((s) => s.factionId === factionId)
    const enemySquads = Object.values(state.squads).filter((s) => s.factionId !== factionId)
    const activeOrders = state.recruitmentQueue.filter((r) => r.factionId === factionId)

    const desiredStance: RealmStance =
      factionSquads.length >= enemySquads.length + 1
        ? 'vanguard'
        : ownedProvs.length < 9
          ? 'bulwark'
          : 'balanced'
    if (faction.stance !== desiredStance && state.tick % 30 === 0) {
      actions.push({ type: 'stance', factionId, stance: desiredStance })
    }

    const recruitHubs = ownedProvs.filter(
      (p) => p.isCapital || p.terrain === 'citadel' || p.isControlPoint,
    )
    const goldIncome = ownedProvs.reduce((sum, p) => sum + p.goldIncome + (p.hasMarket ? 6 : 0), 0)
    const currentUpkeep = factionSquads.reduce(
      (sum, s) => sum + computeSquadUpkeep(state.templates[s.templateId]).gold,
      0,
    )
    const maxSquads = state.difficulty === 'brutal' ? 18 : state.difficulty === 'standard' ? 14 : 9

    if (
      recruitHubs.length > 0 &&
      factionSquads.length + activeOrders.length < maxSquads &&
      currentUpkeep < goldIncome * 0.82
    ) {
      const factionTemplates = Object.values(state.templates).filter(
        (t) => t.factionId === factionId,
      )
      const affordable = factionTemplates.filter((t) => {
        const stats = computeTemplateStats(t)
        return (
          stats.unitCount > 0 &&
          faction.gold >= stats.goldCost &&
          faction.mana >= stats.manaCost &&
          faction.manpower >= stats.manpowerCost
        )
      })
      if (affordable.length > 0) {
        const sorted = [...affordable].sort(
          (a, b) => computeTemplateStats(b).goldCost - computeTemplateStats(a).goldCost,
        )
        const pick =
          factionSquads.length < 4
            ? sorted[sorted.length - 1]
            : sorted[(state.tick / 10 + factionSquads.length) % Math.min(3, sorted.length)]
        const hub = recruitHubs[(state.tick + factionSquads.length) % recruitHubs.length]
        actions.push({
          type: 'recruit',
          factionId,
          templateId: pick.id,
          provinceId: hub.id,
        })
      }
    }

    if (faction.gold >= 260) {
      const borderWithoutFort = ownedProvs.find(
        (p) =>
          !p.hasFort &&
          p.neighbors.some((nId) => state.provinces[nId]?.ownerId !== factionId),
      )
      if (borderWithoutFort && faction.gold >= UPGRADE_DEFINITIONS.fort.goldCost + 120) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: borderWithoutFort.id,
          upgradeId: 'fort',
        })
      } else {
        const provWithoutMarket = ownedProvs.find((p) => !p.hasMarket)
        if (provWithoutMarket && faction.gold >= UPGRADE_DEFINITIONS.market.goldCost + 140) {
          actions.push({
            type: 'upgrade',
            factionId,
            provinceId: provWithoutMarket.id,
            upgradeId: 'market',
          })
        }
      }
    }

    const idleSquads = factionSquads.filter(
      (s) => s.status === 'idle' && s.org >= s.maxOrg * 0.6 && s.hp >= s.maxHp * 0.5,
    )

    const threatenedHub = ownedProvs.find(
      (p) =>
        (p.isCapital || p.terrain === 'citadel') &&
        (p.siegeProgress > 0 ||
          p.neighbors.some((nId) =>
            Object.values(state.squads).some(
              (other) =>
                other.provinceId === nId &&
                other.factionId !== factionId &&
                other.factionId !== 'neutral',
            ),
          )),
    )

    const plannedMoves = new Set<string>()
    for (const sq of idleSquads) {
      if (threatenedHub && sq.provinceId !== threatenedHub.id) {
        const curProv = state.provinces[sq.provinceId]
        if (curProv && curProv.neighbors.includes(threatenedHub.id)) {
          plannedMoves.add(`${sq.id}->${threatenedHub.id}`)
          actions.push({ type: 'move', squadId: sq.id, targetProvinceId: threatenedHub.id })
          continue
        }
      }
      const target = pickAiMoveTarget(sq, state, plannedMoves)
      if (target) {
        plannedMoves.add(`${sq.id}->${target}`)
        actions.push({ type: 'move', squadId: sq.id, targetProvinceId: target })
      }
    }
  }

  return actions
}

const squadStrength = (sq: Squad): number => sq.org * 1.4 + sq.hp * 0.4

const pickAiMoveTarget = (
  sq: Squad,
  state: GameState,
  plannedMoves: Set<string>,
): string | null => {
  const current = state.provinces[sq.provinceId]
  if (!current) return null
  const isFlying = isTemplateFlying(state.templates[sq.templateId])

  const enemyNeighbors = current.neighbors
    .map((id) => state.provinces[id])
    .filter((p) => {
      if (!p || p.ownerId === sq.factionId) return false
      if (!isFlying && TERRAIN_MODIFIERS[p.terrain].isImpassable) return false
      if (state.tick < state.truceEndTick && p.ownerId !== 'neutral') return false
      return true
    })

  if (enemyNeighbors.length > 0) {
    const scored = enemyNeighbors.map((prov) => {
      const defenders = Object.values(state.squads).filter(
        (other) =>
          other.provinceId === prov.id &&
          other.factionId !== sq.factionId &&
          other.status !== 'retreating',
      )
      const enemyPower = defenders.reduce((sum, d) => sum + squadStrength(d), 0)
      const myPower = squadStrength(sq)
      const ongoingAlliedAttack = Object.values(state.battles).some(
        (b) => b.targetProvinceId === prov.id && b.attackerFactionId === sq.factionId,
      )
      let score = myPower - enemyPower * 0.95
      if (defenders.length === 0) score += 95
      if (prov.campReward && myPower > enemyPower * 0.85) score += 45
      if (ongoingAlliedAttack) score += 75
      if (prov.isCapital) score += 40
      if (prov.isControlPoint) score += 30
      return { id: prov.id, score }
    })

    scored.sort((a, b) => b.score - a.score)
    const minScore = state.tick < state.truceEndTick ? -45 : -15
    if (scored[0].score > minScore && !plannedMoves.has(`${sq.id}->${scored[0].id}`)) {
      return scored[0].id
    }
    return null
  }

  const friendlyNeighbors = current.neighbors
    .map((id) => state.provinces[id])
    .filter(
      (p) =>
        p &&
        p.ownerId === sq.factionId &&
        (isFlying || !TERRAIN_MODIFIERS[p.terrain].isImpassable),
    )

  const frontier = friendlyNeighbors.find((p) =>
    p.neighbors.some(
      (nId) =>
        state.provinces[nId]?.ownerId !== sq.factionId &&
        !TERRAIN_MODIFIERS[state.provinces[nId].terrain].isImpassable,
    ),
  )
  if (frontier) return frontier.id

  if (friendlyNeighbors.length > 0) {
    const idx = (state.tick + sq.id.length) % friendlyNeighbors.length
    return friendlyNeighbors[idx].id
  }

  return null
}
