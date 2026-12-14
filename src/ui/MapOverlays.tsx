import { computeSuppliedProvinces } from '../game/simulation'
import type { FactionId, GameState, Squad, SquadStatus } from '../game/types'
import type { ProjectedOverlayData } from '../render/scene'
import { FactionFlag } from './FactionFlag'

type MapOverlaysProps = {
  state: GameState
  projected: ProjectedOverlayData
  selectedSquadIds: string[]
  onSelectSquadGroup: (squadIds: string[], additive: boolean) => void
  onSelectBattle: (battleId: string) => void
}

type SquadNameplateGroup = {
  key: string
  factionId: FactionId
  squads: Squad[]
  status: SquadStatus
  x: number
  y: number
  avgOrgPct: number
  avgHpPct: number
  avgProgress: number | null
}

const buildNameplateGroups = (
  state: GameState,
  projected: ProjectedOverlayData,
): SquadNameplateGroup[] => {
  const buckets = new Map<string, Squad[]>()

  for (const sq of Object.values(state.squads)) {
    const marker = projected.squads[sq.id]
    if (!marker || !marker.visible) continue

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
    let sumX = 0
    let sumY = 0
    let sumOrgPct = 0
    let sumHpPct = 0
    let sumProgress = 0
    let progressCount = 0

    for (const sq of squads) {
      const m = projected.squads[sq.id]
      sumX += m.x
      sumY += m.y
      sumOrgPct += (sq.org / Math.max(1, sq.maxOrg)) * 100
      sumHpPct += (sq.hp / Math.max(1, sq.maxHp)) * 100
      if (sq.movement) {
        sumProgress += sq.movement.progress
        progressCount += 1
      }
    }

    const n = squads.length
    const primaryStatus: SquadStatus = squads.some((s) => s.status === 'fighting')
      ? 'fighting'
      : squads.some((s) => s.status === 'retreating')
        ? 'retreating'
        : squads.some((s) => s.status === 'moving')
          ? 'moving'
          : 'idle'

    groups.push({
      key,
      factionId: squads[0].factionId,
      squads,
      status: primaryStatus,
      x: sumX / n,
      y: sumY / n,
      avgOrgPct: Math.round(sumOrgPct / n),
      avgHpPct: Math.round(sumHpPct / n),
      avgProgress: progressCount > 0 ? Math.round((sumProgress / progressCount) * 100) : null,
    })
  }

  return groups
}

export const MapOverlays = ({
  state,
  projected,
  selectedSquadIds,
  onSelectSquadGroup,
  onSelectBattle,
}: MapOverlaysProps) => {
  const groups = buildNameplateGroups(state, projected)
  const suppliedByFaction: Record<FactionId, Set<string>> = {
    valoria: computeSuppliedProvinces('valoria', state.provinces),
    ironhold: computeSuppliedProvinces('ironhold', state.provinces),
  }

  return (
    <div className="overlay-layer">
      {Object.values(state.provinces).map((prov) => {
        const marker = projected.provinces[prov.id]
        if (!marker || !marker.visible) return null
        return (
          <div
            key={prov.id}
            className="prov-label"
            style={{ left: marker.x, top: marker.y + 18 }}
          >
            {prov.isCapital ? '♛ ' : ''}
            {prov.name}
          </div>
        )
      })}

      {groups.map((group) => {
        const faction = state.factions[group.factionId]
        const firstTpl = state.templates[group.squads[0].templateId]
        const squadIds = group.squads.map((s) => s.id)
        const selectedCount = squadIds.filter((id) => selectedSquadIds.includes(id)).length
        const isSelected = selectedCount > 0
        const hasUnsupplied = group.squads.some(
          (sq) => !suppliedByFaction[sq.factionId].has(sq.provinceId),
        )

        return (
          <div
            key={group.key}
            className={`squad-badge ${isSelected ? 'selected' : ''}`}
            style={{
              left: group.x,
              top: group.y - 6,
              borderColor: isSelected ? '#facc15' : `${faction.color}cc`,
            }}
            onClick={(e) => {
              e.stopPropagation()
              onSelectSquadGroup(squadIds, e.shiftKey)
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <FactionFlag factionId={group.factionId} width={19} height={13} />
              <span style={{ fontSize: 11, lineHeight: 1 }}>{firstTpl?.icon ?? '⚔'}</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#f8fafc',
                  fontVariantNumeric: 'tabular-nums',
                  minWidth: 12,
                  textAlign: 'center',
                }}
              >
                {group.squads.length}
              </span>
              {group.status === 'moving' && group.avgProgress !== null && (
                <span style={{ fontSize: 9.5, fontWeight: 700, color: '#38bdf8' }}>
                  {group.avgProgress}%
                </span>
              )}
              {group.status === 'fighting' && (
                <span style={{ fontSize: 10, color: '#f87171' }}>⚔</span>
              )}
              {group.status === 'retreating' && (
                <span style={{ fontSize: 10, color: '#94a3b8' }}>↩</span>
              )}
              {hasUnsupplied && (
                <span style={{ fontSize: 10, color: '#facc15' }} title="Out of Supply (-25% combat)">
                  ⚠
                </span>
              )}
            </div>
            <div className="bar-track" style={{ height: 4 }}>
              <div className="bar-fill" style={{ width: `${group.avgOrgPct}%`, background: '#22c55e' }} />
            </div>
            <div className="bar-track" style={{ height: 4 }}>
              <div className="bar-fill" style={{ width: `${group.avgHpPct}%`, background: '#f59e0b' }} />
            </div>
          </div>
        )
      })}

      {Object.values(state.battles).map((bat) => {
        const marker = projected.battles[bat.id]
        if (!marker || !marker.visible) return null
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
            className="battle-bubble"
            style={{ left: marker.x, top: marker.y, background: bubbleColor }}
            onClick={(e) => {
              e.stopPropagation()
              onSelectBattle(bat.id)
            }}
          >
            <span style={{ fontSize: 12, lineHeight: 1 }}>⚔</span>
            <span style={{ fontSize: 10 }}>{playerProgress}%</span>
          </div>
        )
      })}
    </div>
  )
}
