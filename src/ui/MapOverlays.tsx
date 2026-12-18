import { useMemo, useRef } from 'react'
import { estimateCombatOutcome } from '../game/combat'
import {
  computeAttritionRate,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  getProvinceSupplyLimit,
  isBlockedByTruce,
  isTruceActive,
} from '../game/simulation'
import type { CampReward, CombatForecast, FactionId, GameState, Squad, SquadStatus } from '../game/types'
import { formatStars } from '../game/units'
import type { OverlayRegistry } from '../render/scene'
import { FactionFlag } from './FactionFlag'
import { GameIcon, squadIconId } from './GameIcon'

export type LootPopupItem = {
  id: string
  provinceId: string
  reward: CampReward
}

export type PromotionPopupItem = {
  id: string
  provinceId: string
  squadId?: string
  name: string
  stars: 1 | 2 | 3
}

type MapOverlaysProps = {
  state: GameState
  overlayRegistry: OverlayRegistry | null
  selectedProvinceId: string | null
  selectedSquadIds: string[]
  marchOrderArmed: boolean
  hoveredProvinceId: string | null
  lootPopups: LootPopupItem[]
  promotionPopups: PromotionPopupItem[]
  onSelectSquadGroup: (squadIds: string[], additive: boolean) => void
  onSelectBattle: (battleId: string) => void
  onHoverSquads: (squadIds: string[] | null) => void
  onLongPressSquads: (squadIds: string[]) => void
}

const FORECAST_STYLES: Record<
  CombatForecast,
  { label: string; bg: string; border: string; color: string }
> = {
  victory: {
    label: '✓ Victory',
    bg: 'rgba(20, 83, 45, 0.94)',
    border: '#4ade80',
    color: '#dcfce7',
  },
  risky: {
    label: '⚠ Risky',
    bg: 'rgba(120, 53, 15, 0.94)',
    border: '#facc15',
    color: '#fef08a',
  },
  defeat: {
    label: '✕ Defeat',
    bg: 'rgba(127, 29, 29, 0.94)',
    border: '#f87171',
    color: '#fee2e2',
  },
}

type SquadNameplateGroup = {
  key: string
  factionId: FactionId
  squads: Squad[]
  status: SquadStatus
  avgOrgPct: number
  avgHpPct: number
  avgProgress: number | null
  avgEntrenchPct: number
  isFortifying: boolean
}

const buildNameplateGroups = (
  state: GameState,
  visibleProvs: Set<string>,
): SquadNameplateGroup[] => {
  const buckets = new Map<string, Squad[]>()

  for (const sq of Object.values(state.squads)) {
    const isVisible =
      sq.factionId === state.playerFactionId ||
      visibleProvs.has(sq.provinceId) ||
      Boolean(sq.movement && visibleProvs.has(sq.movement.toProvinceId))
    if (!isVisible) continue

    const key = sq.movement
      ? `move:${sq.factionId}:${sq.movement.fromProvinceId}->${sq.movement.toProvinceId}:${sq.status}`
      : `prov:${sq.factionId}:${sq.provinceId}`

    const list = buckets.get(key)
    if (list) {
      list.push(sq)
    } else {
      buckets.set(key, [sq])
    }
  }

  const groups: SquadNameplateGroup[] = []
  for (const [key, squads] of buckets.entries()) {
    let sumOrgPct = 0
    let sumHpPct = 0
    let sumProgress = 0
    let progressCount = 0
    let sumEntrench = 0

    for (const sq of squads) {
      sumOrgPct += (sq.org / Math.max(1, sq.maxOrg)) * 100
      sumHpPct += (sq.hp / Math.max(1, sq.maxHp)) * 100
      sumEntrench += sq.entrenchProgress ?? 0
      if (sq.movement) {
        sumProgress += sq.movement.progress
        progressCount += 1
      }
    }

    const n = squads.length
    const hasFortifying = squads.some((s) => s.status === 'fortifying')
    const primaryStatus: SquadStatus = squads.some((s) => s.status === 'fighting')
      ? 'fighting'
      : squads.some((s) => s.status === 'retreating')
        ? 'retreating'
        : squads.some((s) => s.status === 'moving')
          ? 'moving'
          : hasFortifying
            ? 'fortifying'
            : 'idle'

    groups.push({
      key,
      factionId: squads[0].factionId,
      squads,
      status: primaryStatus,
      avgOrgPct: Math.round(sumOrgPct / n),
      avgHpPct: Math.round(sumHpPct / n),
      avgProgress: progressCount > 0 ? Math.round((sumProgress / progressCount) * 100) : null,
      avgEntrenchPct: Math.round(sumEntrench / n),
      isFortifying: hasFortifying,
    })
  }

  return groups
}

export const MapOverlays = ({
  state,
  overlayRegistry,
  selectedProvinceId,
  selectedSquadIds,
  marchOrderArmed,
  hoveredProvinceId,
  lootPopups,
  promotionPopups,
  onSelectSquadGroup,
  onSelectBattle,
  onHoverSquads,
  onLongPressSquads,
}: MapOverlaysProps) => {
  const holdTimerRef = useRef<number | null>(null)
  const holdTriggeredRef = useRef(false)

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const startHold = (pointerType: string, squadIds: string[]) => {
    if (pointerType !== 'touch') return
    clearHold()
    holdTriggeredRef.current = false
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null
      holdTriggeredRef.current = true
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(20)
      }
      onLongPressSquads(squadIds)
    }, 380)
  }
  const visibleProvs = useMemo(
    () => computeVisibleProvinces(state.playerFactionId, state.provinces, state.squads),
    [state.playerFactionId, state.provinces, state.squads],
  )
  const groups = useMemo(() => buildNameplateGroups(state, visibleProvs), [state, visibleProvs])
  const suppliedByFaction: Record<FactionId, Set<string>> = useMemo(
    () => ({
      valoria: computeSuppliedProvinces('valoria', state.provinces),
      ironhold: computeSuppliedProvinces('ironhold', state.provinces),
      neutral: new Set<string>(Object.keys(state.provinces)),
    }),
    [state.provinces],
  )
  const stackCountByFactionProv = useMemo(() => {
    const counts = new Map<string, number>()
    for (const sq of Object.values(state.squads)) {
      if (sq.factionId === 'neutral') continue
      const key = `${sq.factionId}:${sq.provinceId}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  }, [state.squads])

  const playerSelectedIds = selectedSquadIds.filter((id) => {
    const sq = state.squads[id]
    return (
      sq &&
      sq.factionId === state.playerFactionId &&
      sq.status !== 'fighting' &&
      sq.status !== 'retreating'
    )
  })

  const hoveredProv = hoveredProvinceId ? state.provinces[hoveredProvinceId] : null
  const truceBlocked =
    hoveredProv !== null &&
    isBlockedByTruce(state.playerFactionId, hoveredProv.ownerId, isTruceActive(state))
  const hoverForecast =
    hoveredProv && visibleProvs.has(hoveredProv.id) && !truceBlocked && playerSelectedIds.length > 0
      ? estimateCombatOutcome(playerSelectedIds, hoveredProv.id, state, suppliedByFaction)
      : null

  return (
    <div className="overlay-layer">
      {Object.values(state.provinces).map((prov) => (
        <div
          key={prov.id}
          className="overlay-anchor"
          ref={(el) => {
            overlayRegistry?.setTarget(
              `prov:${prov.id}`,
              el ? { kind: 'province', id: prov.id, el } : null,
            )
          }}
        >
          <div className="prov-label" style={{ opacity: visibleProvs.has(prov.id) ? 0.92 : 0.42 }}>
            {prov.isCapital ? '♛ ' : ''}
            {prov.name}
          </div>
        </div>
      ))}

      {groups.map((group) => {
        const faction = state.factions[group.factionId]
        const squadIds = group.squads.map((s) => s.id)
        const selectedCount = squadIds.filter((id) => selectedSquadIds.includes(id)).length
        const isSelected = selectedCount > 0
        const hasUnsupplied = group.squads.some(
          (sq) => !suppliedByFaction[sq.factionId].has(sq.provinceId),
        )
        const groupProv = state.provinces[group.squads[0].provinceId]
        const groupSupplyLimit = groupProv ? getProvinceSupplyLimit(groupProv) : 5
        const totalUnits = group.squads.reduce((sum, s) => sum + s.members.length, 0)
        const isExpanded =
          isSelected &&
          !marchOrderArmed &&
          group.squads.length > 1 &&
          group.factionId === state.playerFactionId
        const sortedSubSquads = isExpanded
          ? [...group.squads].sort((a, b) => {
              if (a.isGroup !== b.isGroup) return a.isGroup ? -1 : 1
              return b.members.length - a.members.length
            })
          : group.squads
        const stackTotalInProv =
          group.factionId === 'neutral'
            ? 0
            : (stackCountByFactionProv.get(`${group.factionId}:${group.squads[0].provinceId}`) ?? 0)
        const attritionRate = computeAttritionRate(stackTotalInProv, groupSupplyLimit)

        return (
          <div
            key={group.key}
            className={`overlay-anchor ${isExpanded ? 'squad-expanded-anchor' : ''}`}
            ref={(el) => {
              overlayRegistry?.setTarget(
                `group:${group.key}`,
                el ? { kind: 'squadGroup', squadIds, el } : null,
              )
            }}
          >
            {isExpanded ? (
              <div className="squad-sub-stack">
                {sortedSubSquads.map((sq) => {
                  const subSelected = selectedSquadIds.includes(sq.id)
                  const orgPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
                  const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
                  const movePct = sq.movement ? Math.round(sq.movement.progress * 100) : null
                  return (
                    <div
                      key={sq.id}
                      className={`squad-sub-badge ${subSelected ? 'selected' : ''}`}
                      style={{ borderColor: subSelected ? '#facc15' : `${faction.color}aa` }}
                      onMouseEnter={() => onHoverSquads([sq.id])}
                      onMouseLeave={() => onHoverSquads(null)}
                      onPointerDown={(e) => startHold(e.pointerType, [sq.id])}
                      onPointerUp={clearHold}
                      onPointerCancel={clearHold}
                      onPointerMove={clearHold}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (holdTriggeredRef.current) {
                          holdTriggeredRef.current = false
                          return
                        }
                        onSelectSquadGroup([sq.id], e.shiftKey)
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <GameIcon id={squadIconId(sq)} size={18} rounded={3} />
                        <span className="squad-sub-name">
                          {sq.isGroup ? '♛ ' : ''}
                          {sq.name}
                        </span>
                        <span className="squad-sub-count">{sq.members.length}</span>
                        {sq.status === 'moving' && (
                          <span style={{ fontSize: 9, fontWeight: 700, color: '#38bdf8' }}>
                            →{movePct !== null ? `${movePct}%` : ''}
                          </span>
                        )}
                        {sq.status === 'sieging' && (
                          <span style={{ fontSize: 9, color: '#facc15' }}>🏰</span>
                        )}
                        {sq.status === 'fighting' && (
                          <span style={{ fontSize: 9, color: '#f87171' }}>⚔</span>
                        )}
                        {sq.status === 'retreating' && (
                          <span style={{ fontSize: 9, color: '#94a3b8' }}>↩</span>
                        )}
                        {sq.status === 'fortifying' && (
                          <span style={{ fontSize: 9, color: '#38bdf8' }}>🛡</span>
                        )}
                      </div>
                      <div className="bar-track" style={{ height: 3 }}>
                        <div className="bar-fill" style={{ width: `${orgPct}%`, background: '#22c55e' }} />
                      </div>
                      <div className="bar-track" style={{ height: 3 }}>
                        <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#f59e0b' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div
                className={`squad-badge ${isSelected ? 'selected' : ''}`}
                style={{ borderColor: isSelected ? '#facc15' : `${faction.color}cc` }}
                onMouseEnter={() => onHoverSquads(squadIds)}
                onMouseLeave={() => onHoverSquads(null)}
                onPointerDown={(e) => startHold(e.pointerType, squadIds)}
                onPointerUp={clearHold}
                onPointerCancel={clearHold}
                onPointerMove={clearHold}
                onClick={(e) => {
                  e.stopPropagation()
                  if (holdTriggeredRef.current) {
                    holdTriggeredRef.current = false
                    return
                  }
                  onSelectSquadGroup(squadIds, e.shiftKey)
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <FactionFlag factionId={group.factionId} width={22} height={15} />
                  <GameIcon id={squadIconId(group.squads[0])} size={24} rounded={3} />
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: '#f8fafc',
                      fontVariantNumeric: 'tabular-nums',
                      minWidth: 13,
                      textAlign: 'center',
                    }}
                  >
                    {totalUnits}
                  </span>
                  {group.status === 'moving' && group.avgProgress !== null && (
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: '#38bdf8' }}>
                      → {group.avgProgress}%
                    </span>
                  )}
                  {group.status === 'fighting' && (
                    <span style={{ fontSize: 10, color: '#f87171' }}>⚔</span>
                  )}
                  {group.status === 'retreating' && (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>↩</span>
                  )}
                  {group.avgEntrenchPct >= 100 && (
                    <span style={{ fontSize: 10, color: '#38bdf8' }} title="Fortified (Defending bonus active)">
                      🛡
                    </span>
                  )}
                  {hasUnsupplied && (
                    <span style={{ fontSize: 10, color: '#facc15' }} title="Out of Supply (-25% combat)">
                      ⚠
                    </span>
                  )}
                  {attritionRate > 0 && (
                    <span
                      style={{ fontSize: 10, color: '#f87171' }}
                      title={`Overcrowded (${stackTotalInProv}/${groupSupplyLimit}): -${Math.round(attritionRate * 100)}% HP/day`}
                    >
                      ☠
                    </span>
                  )}
                </div>
                <div className="bar-track" style={{ height: 4 }}>
                  <div className="bar-fill" style={{ width: `${group.avgOrgPct}%`, background: '#22c55e' }} />
                </div>
                <div className="bar-track" style={{ height: 4 }}>
                  <div className="bar-fill" style={{ width: `${group.avgHpPct}%`, background: '#f59e0b' }} />
                </div>
                {group.isFortifying && group.avgEntrenchPct < 100 && (
                  <div className="bar-track" style={{ height: 3 }}>
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.max(4, group.avgEntrenchPct)}%`, background: '#38bdf8' }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}

      {Object.values(state.battles)
        .filter(
          (bat) =>
            visibleProvs.has(bat.targetProvinceId) ||
            bat.originProvinceIds.some((oId) => visibleProvs.has(oId)),
        )
        .map((bat) => {
        const isPlayerAttacker = bat.attackerFactionId === state.playerFactionId
        const isPlayerDefender = bat.defenderFactionId === state.playerFactionId
        const playerProgress = isPlayerDefender ? 100 - bat.progress : bat.progress
        const bubbleColor =
          isPlayerAttacker || isPlayerDefender
            ? playerProgress >= 50
              ? 'rgba(22, 163, 74, 0.94)'
              : 'rgba(220, 38, 38, 0.94)'
            : 'rgba(217, 119, 6, 0.92)'

        return (
          <div
            key={bat.id}
            className="overlay-anchor"
            ref={(el) => {
              overlayRegistry?.setTarget(
                `battle:${bat.id}`,
                el ? { kind: 'battle', id: bat.id, el } : null,
              )
            }}
          >
            <div
              className="battle-bubble"
              style={{ background: bubbleColor }}
              onClick={(e) => {
                e.stopPropagation()
                onSelectBattle(bat.id)
              }}
            >
              <GameIcon id="battle" size={24} rounded={99} />
              <span style={{ fontSize: 10, lineHeight: 1 }}>{playerProgress}%</span>
            </div>
          </div>
        )
      })}

      {hoveredProv && hoverForecast && (
        <div
          className="overlay-anchor"
          style={{ zIndex: 22 }}
          ref={(el) => {
            overlayRegistry?.setTarget(
              'hover-forecast',
              el ? { kind: 'province', id: hoveredProv.id, el } : null,
            )
          }}
        >
          <div
            className="forecast-pill"
            style={{
              background: FORECAST_STYLES[hoverForecast.forecast].bg,
              borderColor: FORECAST_STYLES[hoverForecast.forecast].border,
              color: FORECAST_STYLES[hoverForecast.forecast].color,
            }}
          >
            {FORECAST_STYLES[hoverForecast.forecast].label}
          </div>
        </div>
      )}

      {Object.values(state.provinces)
        .filter(
          (prov) =>
            !(selectedProvinceId === prov.id && selectedSquadIds.length === 0) &&
            (state.recruitmentQueue.some(
              (r) => r.provinceId === prov.id && r.factionId === state.playerFactionId,
            ) ||
              (state.constructionQueue ?? []).some(
                (c) => c.provinceId === prov.id && c.factionId === state.playerFactionId,
              )),
        )
        .map((prov) => {
          const orders = state.recruitmentQueue.filter(
            (r) => r.provinceId === prov.id && r.factionId === state.playerFactionId,
          )
          const builds = (state.constructionQueue ?? []).filter(
            (c) => c.provinceId === prov.id && c.factionId === state.playerFactionId,
          )
          const activeTrain = orders[0] ?? null
          const activeBuild = builds[0] ?? null
          const trainPct = activeTrain
            ? Math.round(
                ((activeTrain.totalTicks - activeTrain.ticksRemaining) /
                  Math.max(1, activeTrain.totalTicks)) *
                  100,
              )
            : 0
          const buildPct = activeBuild
            ? Math.round(
                ((activeBuild.totalTicks - activeBuild.ticksRemaining) /
                  Math.max(1, activeBuild.totalTicks)) *
                  100,
              )
            : 0
          return (
            <div
              key={`train-${prov.id}`}
              className="overlay-anchor"
              style={{ zIndex: 21 }}
              ref={(el) => {
                overlayRegistry?.setTarget(
                  `train:${prov.id}`,
                  el ? { kind: 'province', id: prov.id, el } : null,
                )
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
                {activeBuild && (
                  <div className="train-pill" style={{ borderColor: '#34d399' }}>
                    <GameIcon id={activeBuild.upgradeId} size={20} rounded={2} />
                    <div style={{ width: 52, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#6ee7b7', fontWeight: 700 }}>
                        <span>{builds.length > 1 ? `Bld×${builds.length}` : 'Build'}</span>
                        <span>{activeBuild.ticksRemaining}t</span>
                      </div>
                      <div className="bar-track" style={{ height: 4 }}>
                        <div className="bar-fill" style={{ width: `${buildPct}%`, background: '#34d399' }} />
                      </div>
                    </div>
                  </div>
                )}
                {activeTrain && (
                  <div className="train-pill">
                    <GameIcon id={activeTrain.unitType} size={20} rounded={2} />
                    <div style={{ width: 52, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#fef08a', fontWeight: 700 }}>
                        <span>{orders.length > 1 ? `×${orders.length}` : 'Train'}</span>
                        <span>{activeTrain.ticksRemaining}t</span>
                      </div>
                      <div className="bar-track" style={{ height: 4 }}>
                        <div className="bar-fill" style={{ width: `${trainPct}%`, background: '#facc15' }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}

      {Object.values(state.provinces)
        .filter((prov) => prov.siegeProgress > 0 && visibleProvs.has(prov.id))
        .map((prov) => (
          <div
            key={`siege-${prov.id}`}
            className="overlay-anchor"
            style={{ zIndex: 22 }}
            ref={(el) => {
              overlayRegistry?.setTarget(
                `siege:${prov.id}`,
                el ? { kind: 'province', id: prov.id, el } : null,
              )
            }}
          >
            <div className="train-pill" style={{ borderColor: '#f97316' }}>
              <GameIcon id="siege" size={20} rounded={2} />
              <div style={{ width: 54, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#fdba74', fontWeight: 700 }}>
                  <span>Siege</span>
                  <span>{Math.round(prov.siegeProgress)}%</span>
                </div>
                <div className="bar-track" style={{ height: 4 }}>
                  <div className="bar-fill" style={{ width: `${Math.round(prov.siegeProgress)}%`, background: '#f97316' }} />
                </div>
              </div>
            </div>
          </div>
        ))}

      {lootPopups.map((popup) => (
        <div
          key={popup.id}
          className="overlay-anchor"
          style={{ zIndex: 23 }}
          ref={(el) => {
            overlayRegistry?.setTarget(
              `loot:${popup.id}`,
              el ? { kind: 'province', id: popup.provinceId, el } : null,
            )
          }}
        >
          <div className="loot-popup">
            <span style={{ color: '#facc15' }}>+{popup.reward.gold}g</span>
            {popup.reward.mana > 0 && (
              <span style={{ color: '#d8b4fe' }}>+{popup.reward.mana}✦</span>
            )}
            {popup.reward.manpower > 0 && (
              <span style={{ color: '#7dd3fc' }}>+{popup.reward.manpower}mp</span>
            )}
          </div>
        </div>
      ))}

      {promotionPopups.map((popup) => (
        <div
          key={popup.id}
          className="overlay-anchor"
          style={{ zIndex: 24 }}
          ref={(el) => {
            if (!overlayRegistry) return
            if (!el) {
              overlayRegistry.setTarget(`promo:${popup.id}`, null)
            } else if (popup.squadId && state.squads[popup.squadId]) {
              overlayRegistry.setTarget(`promo:${popup.id}`, {
                kind: 'squadGroup',
                squadIds: [popup.squadId],
                el,
              })
            } else {
              overlayRegistry.setTarget(`promo:${popup.id}`, {
                kind: 'province',
                id: popup.provinceId,
                el,
              })
            }
          }}
        >
          <div className="promo-burst-ring" />
          <div className="promo-popup">
            <span style={{ color: '#fef08a' }}>⬆ {popup.name}</span>
            <span style={{ color: '#facc15' }}>{formatStars(popup.stars)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
