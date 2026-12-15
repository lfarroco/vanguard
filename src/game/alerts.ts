import {
  canRecruitInProvince,
  computeAttritionRate,
  computeSuppliedProvinces,
  getProvinceSupplyLimit,
} from './pathing'
import type { GameState } from './types'
import { MAX_HEROES, UNIT_TYPE_LIST, UNIT_TYPES, UPGRADE_DEFINITIONS } from './units'

export type AlertSeverity = 'red' | 'yellow' | 'green'

export type AlertKind =
  | 'siege'
  | 'incoming'
  | 'battle'
  | 'attrition'
  | 'truce'
  | 'idle'
  | 'supply'
  | 'promote'
  | 'recruit'
  | 'upgrade'

export type GameAlert = {
  id: AlertKind
  severity: AlertSeverity
  title: string
  body: string
  count?: number
  provinceId?: string
  squadIds?: string[]
  battleId?: string
}

export const computeAlerts = (state: GameState): GameAlert[] => {
  const alerts: GameAlert[] = []
  const factionId = state.playerFactionId
  const faction = state.factions[factionId]
  if (!faction) return alerts

  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === factionId)
  const playerSquads = Object.values(state.squads).filter((s) => s.factionId === factionId)

  const besiegedProvs = ownedProvs.filter((p) => p.siegeProgress > 0)
  if (besiegedProvs.length > 0) {
    const first = besiegedProvs[0]
    alerts.push({
      id: 'siege',
      severity: 'red',
      title: 'Province Under Siege!',
      body: `${besiegedProvs.map((p) => `${p.name} (${Math.round(p.siegeProgress)}%)`).join(', ')}. Click to inspect.`,
      count: besiegedProvs.length > 1 ? besiegedProvs.length : undefined,
      provinceId: first.id,
    })
  }

  const incomingEnemyTargets = new Map<string, number>()
  for (const sq of Object.values(state.squads)) {
    if (sq.factionId === factionId || sq.factionId === 'neutral') continue
    if (sq.status !== 'moving' || !sq.movement || sq.movement.isRetreat) continue
    const target = state.provinces[sq.movement.toProvinceId]
    if (target && target.ownerId === factionId) {
      incomingEnemyTargets.set(target.id, (incomingEnemyTargets.get(target.id) ?? 0) + 1)
    }
  }
  if (incomingEnemyTargets.size > 0) {
    const targetIds = Array.from(incomingEnemyTargets.keys())
    const names = targetIds.map((id) => state.provinces[id]?.name ?? id)
    alerts.push({
      id: 'incoming',
      severity: 'red',
      title: 'Incoming Enemy Attack!',
      body: `Hostile forces marching toward ${names.join(', ')}. Click to focus.`,
      count: targetIds.length > 1 ? targetIds.length : undefined,
      provinceId: targetIds[0],
    })
  }

  const playerBattles = Object.values(state.battles).filter(
    (b) => b.attackerFactionId === factionId || b.defenderFactionId === factionId,
  )
  if (playerBattles.length > 0) {
    const first = playerBattles[0]
    const names = playerBattles.map((b) => state.provinces[b.targetProvinceId]?.name ?? b.targetProvinceId)
    alerts.push({
      id: 'battle',
      severity: 'red',
      title: 'Active Battle',
      body: `Combat underway at ${names.join(', ')}. Click to inspect.`,
      count: playerBattles.length > 1 ? playerBattles.length : undefined,
      battleId: first.id,
      provinceId: first.targetProvinceId,
    })
  }

  const squadsByProv = new Map<string, string[]>()
  for (const sq of playerSquads) {
    const list = squadsByProv.get(sq.provinceId)
    if (list) list.push(sq.id)
    else squadsByProv.set(sq.provinceId, [sq.id])
  }
  const overcrowdedProvs: Array<{ provId: string; squadIds: string[]; count: number; limit: number }> = []
  for (const [provId, ids] of squadsByProv.entries()) {
    const prov = state.provinces[provId]
    if (!prov) continue
    const limit = getProvinceSupplyLimit(prov)
    if (computeAttritionRate(ids.length, limit) > 0) {
      overcrowdedProvs.push({ provId, squadIds: ids, count: ids.length, limit })
    }
  }
  if (overcrowdedProvs.length > 0) {
    const first = overcrowdedProvs[0]
    const desc = overcrowdedProvs
      .map((o) => `${state.provinces[o.provId]?.name} (${o.count}/${o.limit})`)
      .join(', ')
    alerts.push({
      id: 'attrition',
      severity: 'red',
      title: 'Stack Attrition!',
      body: `Overcrowded stacks losing HP in ${desc}. Split squads to stop attrition.`,
      count: overcrowdedProvs.length > 1 ? overcrowdedProvs.length : undefined,
      provinceId: first.provId,
      squadIds: first.squadIds,
    })
  }

  const truceLeft = state.truceEndTick - state.tick
  if (truceLeft > 0 && truceLeft <= 18) {
    const days = Math.ceil((truceLeft * 4) / 24)
    alerts.push({
      id: 'truce',
      severity: 'yellow',
      title: 'Truce Ending Soon',
      body: `War with Ironhold begins in ${days} day${days === 1 ? '' : 's'}! Position your armies on the frontier.`,
      count: days,
    })
  }

  const idleSquads = playerSquads.filter((s) => s.status === 'idle')
  if (idleSquads.length > 0) {
    alerts.push({
      id: 'idle',
      severity: 'yellow',
      title: `${idleSquads.length} Idle Squad${idleSquads.length === 1 ? '' : 's'}`,
      body: `${idleSquads.slice(0, 4).map((s) => s.name).join(', ')}${idleSquads.length > 4 ? '…' : ''}. Click to cycle.`,
      count: idleSquads.length,
      squadIds: idleSquads.map((s) => s.id),
    })
  }

  const supplied = computeSuppliedProvinces(factionId, state.provinces)
  const unsuppliedSquads = playerSquads.filter((s) => !supplied.has(s.provinceId))
  if (unsuppliedSquads.length > 0) {
    alerts.push({
      id: 'supply',
      severity: 'yellow',
      title: 'Squads Out of Supply',
      body: `${unsuppliedSquads.length} squad${unsuppliedSquads.length === 1 ? '' : 's'} cut off from a Citadel (-25% combat power). Click to select.`,
      count: unsuppliedSquads.length,
      squadIds: unsuppliedSquads.map((s) => s.id),
      provinceId: unsuppliedSquads[0].provinceId,
    })
  }

  let heroCount = 0
  for (const sq of playerSquads) {
    for (const m of sq.members) {
      if (m.isHero) heroCount += 1
    }
  }
  const promotableSquads =
    heroCount < MAX_HEROES
      ? playerSquads.filter((sq) => sq.members.some((m) => !m.isHero && m.xp >= m.maxXp))
      : []
  if (promotableSquads.length > 0) {
    alerts.push({
      id: 'promote',
      severity: 'green',
      title: 'Hero Promotion Ready!',
      body: `${promotableSquads.length} squad${promotableSquads.length === 1 ? '' : 's'} ha${promotableSquads.length === 1 ? 's' : 've'} a veteran at max XP ready to promote into a Hero (${heroCount}/${MAX_HEROES})!`,
      count: promotableSquads.length,
      squadIds: [promotableSquads[0].id],
      provinceId: promotableSquads[0].provinceId,
    })
  }

  const busyHubIds = new Set(
    state.recruitmentQueue.filter((r) => r.factionId === factionId).map((r) => r.provinceId),
  )
  const freeHubs = ownedProvs.filter((p) => canRecruitInProvince(p) && !busyHubIds.has(p.id))
  const canAffordAnyUnit = UNIT_TYPE_LIST.some((uId) => {
    const def = UNIT_TYPES[uId]
    return (
      faction.gold >= def.goldCost &&
      faction.mana >= def.manaCost &&
      faction.manpower >= def.manpowerCost
    )
  })
  if (freeHubs.length > 0 && canAffordAnyUnit) {
    alerts.push({
      id: 'recruit',
      severity: 'green',
      title: 'Recruit Available',
      body: `You have enough resources to recruit a unit in ${freeHubs.map((p) => p.name).join(', ')}. Click to open.`,
      count: freeHubs.length > 1 ? freeHubs.length : undefined,
      provinceId: freeHubs[0].id,
    })
  }

  const minUpgradeGold = Math.min(
    UPGRADE_DEFINITIONS.fort.goldCost,
    UPGRADE_DEFINITIONS.market.goldCost,
    UPGRADE_DEFINITIONS.spire.goldCost,
  )
  if (faction.gold >= minUpgradeGold) {
    const upgradable = ownedProvs.filter((p) => {
      if (!p.hasMarket && faction.gold >= UPGRADE_DEFINITIONS.market.goldCost) return true
      if (!p.hasFort && faction.gold >= UPGRADE_DEFINITIONS.fort.goldCost) return true
      if (
        !p.hasSpire &&
        faction.gold >= UPGRADE_DEFINITIONS.spire.goldCost &&
        faction.mana >= UPGRADE_DEFINITIONS.spire.manaCost
      ) {
        return true
      }
      return false
    })
    if (upgradable.length > 0) {
      const priorityProv = upgradable.find((p) => p.isCapital || p.isControlPoint) ?? upgradable[0]
      alerts.push({
        id: 'upgrade',
        severity: 'green',
        title: 'Improvement Available',
        body: `You can construct a Guildhall, Watchtower, or Arcane Spire in ${priorityProv.name} (${upgradable.length} province${upgradable.length === 1 ? '' : 's'}). Click to inspect.`,
        provinceId: priorityProv.id,
      })
    }
  }

  return alerts
}
