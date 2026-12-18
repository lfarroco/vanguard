import type { FactionId, GameState, ProvinceUpgradeId, Squad, UnitTypeId } from './types'
import {
  computeSquadUpkeep,
  isSquadFlying,
  MARKET_GOLD_BONUS,
  MAX_GROUP_SIZE,
  SPIRE_MANA_BONUS,
  TERRAIN_MODIFIERS,
  UNIT_TYPE_LIST,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from './units'

export type AiAction =
  | { type: 'move'; squadId: string; targetProvinceId: string }
  | { type: 'recruit'; factionId: FactionId; unitType: UnitTypeId; provinceId: string }
  | { type: 'formGroup'; factionId: FactionId; provinceId: string }
  | { type: 'join'; soloSquadId: string; targetGroupId: string }
  | { type: 'upgrade'; factionId: FactionId; provinceId: string; upgradeId: ProvinceUpgradeId }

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

const pickDiverseUnit = (
  factionSquads: Squad[],
  queuedUnitTypes: UnitTypeId[],
  gold: number,
  mana: number,
  manpower: number,
): UnitTypeId | null => {
  const counts: Record<string, number> = {}
  let totalUnits = queuedUnitTypes.length
  for (const sq of factionSquads) {
    for (const m of sq.members) {
      counts[m.unitType] = (counts[m.unitType] ?? 0) + 1
      totalUnits += 1
    }
  }
  for (const u of queuedUnitTypes) {
    counts[u] = (counts[u] ?? 0) + 1
  }

  const scored = UNIT_TYPE_LIST.map((u) => {
    const def = UNIT_TYPES[u]
    const count = counts[u] ?? 0
    let priority = 50 - count * 14
    if (u === 'footmen' && count < 4) priority += 22
    if (u === 'archers' && count < 3) priority += 18
    if (u === 'knights' && count < 3) priority += 20
    if (u === 'mages' && mana >= 60 && count < 3) priority += 26
    if (u === 'gryphons' && totalUnits >= 5 && count < 2) priority += 24
    if (u === 'siege' && totalUnits >= 7 && count < 2) priority += 25
    if (u === 'paladins' && totalUnits >= 6 && count < 2) priority += 20
    return { u, def, priority }
  })

  scored.sort((a, b) => b.priority - a.priority)
  const canAfford = (u: UnitTypeId) => {
    const def = UNIT_TYPES[u]
    return gold >= def.goldCost && mana >= def.manaCost && manpower >= def.manpowerCost
  }
  const desired = scored[0]
  if (canAfford(desired.u)) return desired.u
  if (totalUnits >= 5 && mana >= desired.def.manaCost && manpower >= desired.def.manpowerCost) {
    return null
  }
  const fallback = scored.find((entry) => canAfford(entry.u))
  return fallback ? fallback.u : null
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

    const groupsByProv = new Map<string, Squad[]>()
    for (const sq of factionSquads) {
      if (!sq.isGroup || sq.status === 'fighting' || sq.status === 'retreating') continue
      const list = groupsByProv.get(sq.provinceId) ?? []
      list.push(sq)
      groupsByProv.set(sq.provinceId, list)
    }
    const mergedSoloIds = new Set<string>()
    const remainingSolosByProv = new Map<string, Squad[]>()
    const earlyScoutPhase = state.tick < Math.min(45, state.truceEndTick)
    for (const sq of factionSquads) {
      if (sq.isGroup || sq.status !== 'idle') continue
      const isFastScout =
        earlyScoutPhase &&
        sq.members.length === 1 &&
        (sq.members[0].unitType === 'knights' || sq.members[0].unitType === 'gryphons')
      const candidateGroups = groupsByProv.get(sq.provinceId) ?? []
      const targetGroup = isFastScout
        ? undefined
        : candidateGroups.find(
            (g) => g.members.length + sq.members.length <= MAX_GROUP_SIZE,
          )
      if (targetGroup) {
        actions.push({ type: 'join', soloSquadId: sq.id, targetGroupId: targetGroup.id })
        mergedSoloIds.add(sq.id)
      } else if (!isFastScout) {
        const list = remainingSolosByProv.get(sq.provinceId) ?? []
        list.push(sq)
        remainingSolosByProv.set(sq.provinceId, list)
      }
    }
    for (const [provId, solos] of remainingSolosByProv.entries()) {
      if (solos.length >= 2) {
        actions.push({ type: 'formGroup', factionId, provinceId: provId })
        for (const s of solos) mergedSoloIds.add(s.id)
      }
    }

    const capital = ownedProvs.find((p) => p.isCapital) ?? null
    const recruitHubs = ownedProvs.filter(
      (p) => p.isCapital || p.terrain === 'citadel' || p.isControlPoint,
    )
    const busyHubIds = new Set(activeOrders.map((r) => r.provinceId))
    const freeHubs = recruitHubs.filter((h) => !busyHubIds.has(h.id))

    const goldIncome = ownedProvs.reduce(
      (sum, p) => sum + p.goldIncome + (p.hasMarket ? MARKET_GOLD_BONUS : 0),
      0,
    )
    const manaIncome = ownedProvs.reduce(
      (sum, p) => sum + p.manaIncome + (p.hasSpire ? SPIRE_MANA_BONUS : 0),
      0,
    )
    const activeBuilds = (state.constructionQueue ?? []).filter((c) => c.factionId === factionId)
    const isBuilding = (provId: string, upg: 'fort' | 'market' | 'spire') =>
      activeBuilds.some((c) => c.provinceId === provId && c.upgradeId === upg)
    const currentUpkeep = factionSquads.reduce(
      (sum, s) => sum + computeSquadUpkeep(s.members).gold,
      0,
    )
    const currentManaUpkeep = factionSquads.reduce(
      (sum, s) => sum + computeSquadUpkeep(s.members).mana,
      0,
    )
    const netManaIncome = manaIncome - currentManaUpkeep
    const totalUnits =
      factionSquads.reduce((sum, s) => sum + s.members.length, 0) + activeOrders.length
    const maxUnits = state.difficulty === 'brutal' ? 32 : state.difficulty === 'standard' ? 24 : 16
    const upkeepCap = totalUnits < 8 ? Math.max(goldIncome * 1.25, 34) : goldIncome * 0.94

    let availGold = faction.gold
    let availMana = faction.mana
    let availMp = faction.manpower
    const queuedUnitTypes = activeOrders.map((o) => o.unitType)

    const wantsCapitalMarket =
      Boolean(capital) && !capital!.hasMarket && !isBuilding(capital!.id, 'market') && totalUnits >= 5
    if (wantsCapitalMarket && capital && availGold >= UPGRADE_DEFINITIONS.market.goldCost) {
      actions.push({
        type: 'upgrade',
        factionId,
        provinceId: capital.id,
        upgradeId: 'market',
      })
      availGold -= UPGRADE_DEFINITIONS.market.goldCost
    }

    const savingForCapitalMarket =
      wantsCapitalMarket && availGold < UPGRADE_DEFINITIONS.market.goldCost && availGold >= 60

    let savingForRecruit = false
    for (const hub of freeHubs) {
      if (savingForCapitalMarket) break
      if (totalUnits + queuedUnitTypes.length - activeOrders.length >= maxUnits) break
      if (currentUpkeep >= upkeepCap) break
      const unitType = pickDiverseUnit(
        factionSquads,
        queuedUnitTypes,
        availGold,
        availMana,
        availMp,
      )
      if (!unitType) {
        savingForRecruit = true
        break
      }
      const def = UNIT_TYPES[unitType]
      actions.push({
        type: 'recruit',
        factionId,
        unitType,
        provinceId: hub.id,
      })
      queuedUnitTypes.push(unitType)
      availGold -= def.goldCost
      availMana -= def.manaCost
      availMp -= def.manpowerCost
    }

    if (!savingForRecruit && !savingForCapitalMarket && availGold >= 115) {
      const marketCount =
        ownedProvs.filter((p) => p.hasMarket).length +
        activeBuilds.filter((c) => c.upgradeId === 'market').length
      const fortCount =
        ownedProvs.filter((p) => p.hasFort).length +
        activeBuilds.filter((c) => c.upgradeId === 'fort').length
      const maxAiMarkets = Math.max(4, Math.ceil(ownedProvs.length * 0.45))
      const maxAiForts = Math.max(3, Math.ceil(ownedProvs.length * 0.35))

      const citadelWithoutMarket = recruitHubs.find(
        (p) => !p.hasMarket && !isBuilding(p.id, 'market'),
      )
      const provWithoutMarket =
        marketCount < maxAiMarkets
          ? (citadelWithoutMarket ??
            ownedProvs.find((p) => !p.hasMarket && !isBuilding(p.id, 'market')))
          : undefined
      const provWithoutSpire =
        recruitHubs.find((p) => !p.hasSpire && !isBuilding(p.id, 'spire')) ??
        ownedProvs.find((p) => !p.hasSpire && !isBuilding(p.id, 'spire'))
      const borderWithoutFort =
        fortCount < maxAiForts
          ? ownedProvs.find(
              (p) =>
                !p.hasFort &&
                !isBuilding(p.id, 'fort') &&
                (p.isCapital ||
                  p.isControlPoint ||
                  p.neighbors.some((nId) => state.provinces[nId]?.ownerId !== factionId)),
            )
          : undefined

      if (
        netManaIncome < 2 &&
        provWithoutSpire &&
        availGold >= UPGRADE_DEFINITIONS.spire.goldCost &&
        availMana >= UPGRADE_DEFINITIONS.spire.manaCost
      ) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: provWithoutSpire.id,
          upgradeId: 'spire',
        })
      } else if (provWithoutMarket && availGold >= UPGRADE_DEFINITIONS.market.goldCost + 20) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: provWithoutMarket.id,
          upgradeId: 'market',
        })
      } else if (
        provWithoutSpire &&
        availGold >= UPGRADE_DEFINITIONS.spire.goldCost + 35 &&
        availMana >= UPGRADE_DEFINITIONS.spire.manaCost
      ) {
        actions.push({
          type: 'upgrade',
          factionId,
          provinceId: provWithoutSpire.id,
          upgradeId: 'spire',
        })
      } else if (borderWithoutFort && availGold >= UPGRADE_DEFINITIONS.fort.goldCost + 45) {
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
            isWithinHops(r.provinceId, capital.id, state, 3),
        )
      : []
    const capitalUnderThreat =
      capital !== null && (capital.siegeProgress > 0 || threateningCapitalSquads.length > 0)

    const plannedMoves = new Map<string, string>()

    if (capitalUnderThreat && capital) {
      let defendersAssignedToCapital = factionSquads.filter(
        (s) =>
          s.provinceId === capital.id ||
          s.movement?.toProvinceId === capital.id ||
          s.movement?.queuedPath.includes(capital.id),
      ).length
      const neededCapitalDefenders = Math.max(3, threateningCapitalSquads.length + 1)

      const recallCandidates = factionSquads
        .filter(
          (s) =>
            !mergedSoloIds.has(s.id) &&
            s.provinceId !== capital.id &&
            s.status !== 'fighting' &&
            s.status !== 'retreating' &&
            s.movement?.toProvinceId !== capital.id &&
            !s.movement?.queuedPath.includes(capital.id) &&
            s.org >= s.maxOrg * 0.4 &&
            s.hp >= s.maxHp * 0.35,
        )
        .sort((a, b) => {
          if (a.isGroup !== b.isGroup) return a.isGroup ? -1 : 1
          return squadStrength(b) - squadStrength(a)
        })

      for (const sq of recallCandidates) {
        if (defendersAssignedToCapital >= neededCapitalDefenders) break
        plannedMoves.set(sq.id, capital.id)
        actions.push({ type: 'move', squadId: sq.id, targetProvinceId: capital.id })
        defendersAssignedToCapital += 1
      }
    }

    const idleSquads = factionSquads.filter(
      (s) =>
        !mergedSoloIds.has(s.id) &&
        !plannedMoves.has(s.id) &&
        s.status === 'idle' &&
        s.org >= s.maxOrg * 0.55 &&
        s.hp >= s.maxHp * 0.45,
    )

    for (const sq of idleSquads) {
      if (capitalUnderThreat && capital && sq.provinceId === capital.id) {
        continue
      }

      if (!sq.isGroup) {
        const isFastEarlyScout =
          earlyScoutPhase &&
          sq.members.length === 1 &&
          (sq.members[0].unitType === 'knights' || sq.members[0].unitType === 'gryphons')
        if (!isFastEarlyScout) {
          const needyGroup = factionSquads.find(
            (g) =>
              g.isGroup &&
              g.members.length < MAX_GROUP_SIZE &&
              g.provinceId !== sq.provinceId &&
              g.status !== 'fighting' &&
              g.status !== 'retreating',
          )
          if (needyGroup) {
            plannedMoves.set(sq.id, needyGroup.provinceId)
            actions.push({ type: 'move', squadId: sq.id, targetProvinceId: needyGroup.provinceId })
            continue
          }
          const otherSolo = factionSquads.find(
            (other) =>
              other.id !== sq.id &&
              !other.isGroup &&
              !mergedSoloIds.has(other.id) &&
              other.provinceId !== sq.provinceId &&
              other.status === 'idle',
          )
          if (otherSolo) {
            plannedMoves.set(sq.id, otherSolo.provinceId)
            actions.push({ type: 'move', squadId: sq.id, targetProvinceId: otherSolo.provinceId })
            continue
          }
          if (busyHubIds.has(sq.provinceId)) {
            continue
          }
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
  const isFlying = isSquadFlying(sq.members)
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

  const atWar = state.tick >= state.truceEndTick
  const objectiveProv = Object.values(state.provinces)
    .filter((p) => {
      if (p.ownerId === sq.factionId) return false
      if (!isFlying && TERRAIN_MODIFIERS[p.terrain].isImpassable) return false
      if (!atWar && p.ownerId !== 'neutral') return false
      return (
        p.isControlPoint ||
        p.ownerId !== 'neutral' ||
        p.campReward?.tier === 'bandits' ||
        p.campReward?.tier === 'ogres'
      )
    })
    .sort((a, b) => {
      const scoreObj = (p: (typeof state.provinces)[string]) => {
        const dist = Math.hypot(p.center.x - current.center.x, p.center.z - current.center.z)
        let bonus = 0
        if (atWar && sq.isGroup && sq.members.length >= 4) {
          if (p.campReward?.tier === 'dragon' || p.name === 'Crownreach') bonus += 16
          if (p.isCapital) bonus += 18
          if (p.ownerId !== 'neutral') bonus += 10
        }
        if (p.isControlPoint) bonus += 8
        return dist - bonus
      }
      return scoreObj(a) - scoreObj(b)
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
