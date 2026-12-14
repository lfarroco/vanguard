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

const squadStrength = (sq: Squad): number => sq.org * 1.4 + sq.hp * 0.4

const isWithinHops = (
  originId: string,
  targetId: string,
  state: GameState,
  maxHops: number,
): boolean => {
  if (originId === targetId) return true
  const visited = new Set<string>([originId])
  let frontier = [originId]
  for (let hop = 0; hop < maxHops; hop++) {
    const next: string[] = []
    for (const id of frontier) {
      const prov = state.provinces[id]
      if (!prov) continue
      for (const nId of prov.neighbors) {
        if (nId === targetId) return true
        if (!visited.has(nId)) {
          visited.add(nId)
          next.push(nId)
        }
      }
    }
    frontier = next
  }
  return false
}

const pickDiverseTemplate = (
  factionId: FactionId,
  state: GameState,
  factionSquads: Squad[],
  activeOrderTemplateIds: string[],
  gold: number,
  mana: number,
  manpower: number,
): string | null => {
  const factionTemplates = Object.values(state.templates).filter(
    (t) => t.factionId === factionId && computeTemplateStats(t).unitCount > 0,
  )
  if (factionTemplates.length === 0) return null

  const counts: Record<string, number> = {}
  for (const sq of factionSquads) {
    counts[sq.templateId] = (counts[sq.templateId] ?? 0) + 1
  }
  for (const tplId of activeOrderTemplateIds) {
    counts[tplId] = (counts[tplId] ?? 0) + 1
  }

  const totalForce = factionSquads.length + activeOrderTemplateIds.length
  const scored = factionTemplates.map((tpl) => {
    const stats = computeTemplateStats(tpl)
    const count = counts[tpl.id] ?? 0
    const isFlying = isTemplateFlying(tpl)
    const isSiege = stats.siegePower > 12
    const isArcane = stats.arcaneAttack > 15
    const isCavalry = stats.speed > 1.05 && !isFlying

    let priority = 50 - count * 24
    if (isArcane && mana >= 90 && count < 3) priority += 30
    if (isFlying && count < 2 && totalForce >= 2) priority += 26
    if (isSiege && count < 2 && totalForce >= 4) priority += 28
    if (isCavalry && count < 3) priority += 16
    return { tpl, stats, priority }
  })

  scored.sort((a, b) => b.priority - a.priority)
  const desired = scored[0]
  const canAfford = (stats: ReturnType<typeof computeTemplateStats>) =>
    gold >= stats.goldCost && mana >= stats.manaCost && manpower >= stats.manpowerCost

  if (canAfford(desired.stats)) {
    return desired.tpl.id
  }
  if (totalForce >= 2 && mana >= desired.stats.manaCost && manpower >= desired.stats.manpowerCost) {
    return null
  }
  const fallback = scored.find((entry) => canAfford(entry.stats))
  return fallback ? fallback.tpl.id : null
}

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
    const rivalSquads = Object.values(state.squads).filter(
      (s) => s.factionId !== factionId && s.factionId !== 'neutral',
    )
    const activeOrders = state.recruitmentQueue.filter((r) => r.factionId === factionId)

    const desiredStance: RealmStance =
      factionSquads.length >= rivalSquads.length + 1
        ? 'vanguard'
        : ownedProvs.length < 7
          ? 'balanced'
          : 'bulwark'
    if (faction.stance !== desiredStance && state.tick % 24 === 0) {
      actions.push({ type: 'stance', factionId, stance: desiredStance })
    }

    const capital = ownedProvs.find((p) => p.isCapital) ?? null
    const recruitHubs = ownedProvs.filter(
      (p) => p.isCapital || p.terrain === 'citadel' || p.isControlPoint,
    )
    const busyHubIds = new Set(activeOrders.map((r) => r.provinceId))
    const freeHubs = recruitHubs.filter((h) => !busyHubIds.has(h.id))

    const goldIncome = ownedProvs.reduce((sum, p) => sum + p.goldIncome + (p.hasMarket ? 6 : 0), 0)
    const currentUpkeep = factionSquads.reduce(
      (sum, s) => sum + computeSquadUpkeep(state.templates[s.templateId]).gold,
      0,
    )
    const maxSquads = state.difficulty === 'brutal' ? 18 : state.difficulty === 'standard' ? 15 : 10
    const upkeepCap =
      factionSquads.length < 4 ? Math.max(goldIncome * 1.25, 34) : goldIncome * 0.94

    let availGold = faction.gold
    let availMana = faction.mana
    let availMp = faction.manpower
    const queuedTplIds = activeOrders.map((o) => o.templateId)

    if (
      capital &&
      !capital.hasMarket &&
      availGold >= UPGRADE_DEFINITIONS.market.goldCost + 45 &&
      factionSquads.length >= 2
    ) {
      actions.push({
        type: 'upgrade',
        factionId,
        provinceId: capital.id,
        upgradeId: 'market',
      })
      availGold -= UPGRADE_DEFINITIONS.market.goldCost
    }

    let savingForRecruit = false
    for (const hub of freeHubs) {
      if (factionSquads.length + queuedTplIds.length >= maxSquads) break
      if (currentUpkeep >= upkeepCap) break
      const tplId = pickDiverseTemplate(
        factionId,
        state,
        factionSquads,
        queuedTplIds,
        availGold,
        availMana,
        availMp,
      )
      if (!tplId) {
        savingForRecruit = true
        break
      }
      const stats = computeTemplateStats(state.templates[tplId])
      actions.push({
        type: 'recruit',
        factionId,
        templateId: tplId,
        provinceId: hub.id,
      })
      queuedTplIds.push(tplId)
      availGold -= stats.goldCost
      availMana -= stats.manaCost
      availMp -= stats.manpowerCost
    }

    if (!savingForRecruit && availGold >= 180) {
      const citadelWithoutMarket = recruitHubs.find((p) => !p.hasMarket)
      const provWithoutMarket =
        citadelWithoutMarket ?? ownedProvs.find((p) => !p.hasMarket)
      const borderWithoutFort = ownedProvs.find(
        (p) =>
          !p.hasFort &&
          (p.isCapital || p.isControlPoint || p.neighbors.some((nId) => state.provinces[nId]?.ownerId !== factionId)),
      )
      if (provWithoutMarket && availGold >= UPGRADE_DEFINITIONS.market.goldCost + 85) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: provWithoutMarket.id,
          upgradeId: 'market',
        })
      } else if (borderWithoutFort && availGold >= UPGRADE_DEFINITIONS.fort.goldCost + 95) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: borderWithoutFort.id,
          upgradeId: 'fort',
        })
      }
    }

    const threateningCapitalSquads = capital
      ? rivalSquads.filter(
          (r) =>
            r.movement?.toProvinceId === capital.id ||
            isWithinHops(r.provinceId, capital.id, state, 2),
        )
      : []
    const capitalUnderThreat =
      capital !== null &&
      (capital.siegeProgress > 0 || threateningCapitalSquads.length > 0)

    const idleSquads = factionSquads.filter(
      (s) => s.status === 'idle' && s.org >= s.maxOrg * 0.55 && s.hp >= s.maxHp * 0.45,
    )

    let defendersAssignedToCapital = capital
      ? factionSquads.filter(
          (s) =>
            s.provinceId === capital.id ||
            s.movement?.toProvinceId === capital.id ||
            s.movement?.queuedPath.includes(capital.id),
        ).length
      : 0
    const neededCapitalDefenders = capitalUnderThreat
      ? Math.max(2, threateningCapitalSquads.length + 1)
      : 0

    const plannedMoves = new Map<string, string>()
    for (const sq of idleSquads) {
      if (capitalUnderThreat && capital) {
        if (sq.provinceId === capital.id) {
          continue
        }
        if (defendersAssignedToCapital < neededCapitalDefenders) {
          plannedMoves.set(sq.id, capital.id)
          actions.push({ type: 'move', squadId: sq.id, targetProvinceId: capital.id })
          defendersAssignedToCapital += 1
          continue
        }
      }

      const target = pickAiMoveTarget(sq, state, factionSquads, plannedMoves)
      if (target) {
        plannedMoves.set(sq.id, target)
        actions.push({ type: 'move', squadId: sq.id, targetProvinceId: target })
      }
    }
  }

  return actions
}

const pickAiMoveTarget = (
  sq: Squad,
  state: GameState,
  alliedSquads: Squad[],
  plannedMoves: Map<string, string>,
): string | null => {
  const current = state.provinces[sq.provinceId]
  if (!current) return null
  const isFlying = isTemplateFlying(state.templates[sq.templateId])
  const myPower = squadStrength(sq)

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
      const convergingAllies = alliedSquads.filter(
        (a) =>
          a.id !== sq.id &&
          (a.movement?.toProvinceId === prov.id ||
            plannedMoves.get(a.id) === prov.id ||
            (a.provinceId === sq.provinceId &&
              a.status === 'idle' &&
              a.org >= a.maxOrg * 0.55 &&
              !plannedMoves.has(a.id))),
      )
      const combinedPower =
        enemyPower > 0
          ? myPower + convergingAllies.reduce((sum, a) => sum + squadStrength(a) * 0.85, 0)
          : myPower
      const ongoingAlliedAttack = Object.values(state.battles).some(
        (b) => b.targetProvinceId === prov.id && b.attackerFactionId === sq.factionId,
      )
      const alreadyTargetedSquads = alliedSquads.filter(
        (a) =>
          a.id !== sq.id &&
          (a.movement?.toProvinceId === prov.id || plannedMoves.get(a.id) === prov.id),
      )
      const alreadyTargetedCount = alreadyTargetedSquads.length
      const alreadyTargetedPower = alreadyTargetedSquads.reduce(
        (sum, a) => sum + squadStrength(a),
        0,
      )

      let score = combinedPower - enemyPower * 0.92
      if (defenders.length === 0) {
        score += alreadyTargetedCount > 0 ? -120 : 120
      } else if (alreadyTargetedCount > 0 && alreadyTargetedPower >= enemyPower * 1.15) {
        score -= 140
      }
      if (prov.campReward && combinedPower > enemyPower * 0.8) score += 55
      if (ongoingAlliedAttack) score += 80
      if (prov.isCapital) score += 60
      if (prov.isControlPoint) score += 65
      return { id: prov.id, score, combinedPower, enemyPower }
    })

    scored.sort((a, b) => b.score - a.score)
    const best = scored[0]
    const minScore = state.tick < state.truceEndTick ? -30 : -15
    if (best.score > minScore && (best.enemyPower === 0 || best.combinedPower >= best.enemyPower * 0.78)) {
      return best.id
    }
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
    p.neighbors.some((nId) => {
      const n = state.provinces[nId]
      if (!n || n.ownerId === sq.factionId) return false
      if (!isFlying && TERRAIN_MODIFIERS[n.terrain].isImpassable) return false
      if (state.tick < state.truceEndTick && n.ownerId !== 'neutral') return false
      return true
    }),
  )
  if (frontier) return frontier.id

  const objectiveProv = Object.values(state.provinces)
    .filter((p) => {
      if (p.ownerId === sq.factionId) return false
      if (!isFlying && TERRAIN_MODIFIERS[p.terrain].isImpassable) return false
      if (state.tick < state.truceEndTick && p.ownerId !== 'neutral') return false
      return p.isControlPoint || p.campReward?.tier === 'bandits' || p.campReward?.tier === 'ogres'
    })
    .sort((a, b) => {
      const da = Math.hypot(a.center.x - current.center.x, a.center.z - current.center.z)
      const db = Math.hypot(b.center.x - current.center.x, b.center.z - current.center.z)
      return da - db
    })[0]

  if (objectiveProv) {
    return objectiveProv.id
  }

  if (friendlyNeighbors.length > 0) {
    const idx = (state.tick + sq.id.length) % friendlyNeighbors.length
    return friendlyNeighbors[idx].id
  }

  return null
}
