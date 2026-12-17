import type { FactionId, GameState, Province, Squad } from './types'
import { computeSquadUpkeep, TERRAIN_MODIFIERS } from './units'

export const HALFWAY_THRESHOLD = 0.5
export const BASE_MOVE_TICKS = 16
export const RETREAT_SPEED_MULT = 1.85
export const RETREAT_STRENGTH_PENALTY = 0.2
export const ROAD_MOVE_COST = 0.85
export const OFF_ROAD_PENALTY = 1.35

export const canRecruitInProvince = (prov: Province): boolean =>
  !TERRAIN_MODIFIERS[prov.terrain].isImpassable &&
  (prov.isCapital || prov.terrain === 'citadel' || prov.isControlPoint)

export const isProvinceFortifiedForSiege = (prov: Province): boolean =>
  prov.ownerId !== 'neutral' && (prov.terrain === 'citadel' || prov.hasFort)

export const getProvinceSupplyLimit = (prov: Province): number =>
  TERRAIN_MODIFIERS[prov.terrain].supplyLimit +
  (prov.isCapital ? 1 : 0) +
  (prov.hasMarket ? 1 : 0)

export const computeAttritionRate = (squadCount: number, supplyLimit: number): number => {
  if (squadCount <= supplyLimit) return 0
  const excess = squadCount - supplyLimit
  return Math.min(0.18, Number((0.03 + (excess - 1) * 0.025).toFixed(4)))
}

export const computeFactionUpkeep = (
  factionId: FactionId,
  state: GameState,
): { gold: number; mana: number } => {
  let gold = 0
  let mana = 0
  for (const sq of Object.values(state.squads)) {
    if (sq.factionId !== factionId) continue
    const u = computeSquadUpkeep(sq.members)
    gold += u.gold
    mana += u.mana
  }
  return { gold, mana }
}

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
        if (nProv.campReward) {
          transitPenalty =
            nProv.campReward.tier === 'dragon'
              ? 45
              : nProv.campReward.tier === 'golems'
                ? 22
                : nProv.campReward.tier === 'ogres'
                  ? 14
                  : 12
        } else if (nProv.ownerId !== 'neutral') {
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

export const getSquadWorldPosition = (
  sq: Squad,
  provinces: Record<string, Province>,
): { x: number; z: number } => {
  const from = provinces[sq.movement?.fromProvinceId ?? sq.provinceId]
  if (!from) return { x: 0, z: 0 }
  if (!sq.movement) return from.center
  const to = provinces[sq.movement.toProvinceId]
  if (!to) return from.center
  const rawT = Math.max(0, Math.min(1, sq.movement.progress))
  const t = sq.movement.isRetreat ? rawT : 0.22 + rawT * 0.78
  return {
    x: from.center.x + (to.center.x - from.center.x) * t,
    z: from.center.z + (to.center.z - from.center.z) * t,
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
      if (!nProv) continue
      if (TERRAIN_MODIFIERS[nProv.terrain].isImpassable) {
        supplied.add(nId)
        continue
      }
      if (nProv.ownerId !== factionId) continue
      supplied.add(nId)
      queue.push(nId)
    }
  }

  return supplied
}
