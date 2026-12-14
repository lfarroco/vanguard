import type { FactionId, GameState, Squad } from './types'
import { computeTemplateStats, TERRAIN_MODIFIERS } from './units'

export type AiAction =
  | { type: 'move'; squadId: string; targetProvinceId: string }
  | { type: 'recruit'; factionId: FactionId; templateId: string; provinceId: string }

export const planAiActions = (state: GameState): AiAction[] => {
  const actions: AiAction[] = []
  const factionIds = Object.keys(state.factions) as FactionId[]

  for (const factionId of factionIds) {
    const faction = state.factions[factionId]
    if (faction.isPlayer) continue

    const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === factionId)
    if (ownedProvs.length === 0) continue

    const factionSquads = Object.values(state.squads).filter((s) => s.factionId === factionId)
    const activeOrders = state.recruitmentQueue.filter((r) => r.factionId === factionId)

    if (factionSquads.length + activeOrders.length < Math.min(8, ownedProvs.length + 2)) {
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
        const pick = affordable[(state.tick + factionSquads.length) % affordable.length]
        const capital = ownedProvs.find((p) => p.isCapital) ?? ownedProvs[0]
        actions.push({
          type: 'recruit',
          factionId,
          templateId: pick.id,
          provinceId: capital.id,
        })
      }
    }

    const idleSquads = factionSquads.filter(
      (s) => s.status === 'idle' && s.org >= s.maxOrg * 0.65 && s.hp >= s.maxHp * 0.55,
    )

    const plannedMoves = new Set<string>()
    for (const sq of idleSquads) {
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

  const enemyNeighbors = current.neighbors
    .map((id) => state.provinces[id])
    .filter((p) => p && p.ownerId !== sq.factionId && !TERRAIN_MODIFIERS[p.terrain].isImpassable)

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
      let score = myPower - enemyPower * 0.85
      if (defenders.length === 0) score += 80
      if (ongoingAlliedAttack) score += 65
      if (prov.isCapital) score += 25
      return { id: prov.id, score }
    })

    scored.sort((a, b) => b.score - a.score)
    if (scored[0].score > -25 && !plannedMoves.has(`${sq.id}->${scored[0].id}`)) {
      return scored[0].id
    }
    return null
  }

  const friendlyNeighbors = current.neighbors
    .map((id) => state.provinces[id])
    .filter((p) => p && p.ownerId === sq.factionId && !TERRAIN_MODIFIERS[p.terrain].isImpassable)

  const frontier = friendlyNeighbors.find((p) =>
    p.neighbors.some((nId) => state.provinces[nId]?.ownerId !== sq.factionId),
  )
  if (frontier) return frontier.id

  if (friendlyNeighbors.length > 0) {
    const idx = (state.tick + sq.id.length) % friendlyNeighbors.length
    return friendlyNeighbors[idx].id
  }

  return null
}
