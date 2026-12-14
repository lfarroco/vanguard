import type { GameState } from '../game/types'
import type { ProjectedOverlayData } from '../render/scene'

type MapOverlaysProps = {
  state: GameState
  projected: ProjectedOverlayData
  selectedSquadIds: string[]
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectBattle: (battleId: string) => void
}

export const MapOverlays = ({
  state,
  projected,
  selectedSquadIds,
  onSelectSquad,
  onSelectBattle,
}: MapOverlaysProps) => {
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

      {Object.values(state.squads).map((sq) => {
        const marker = projected.squads[sq.id]
        if (!marker || !marker.visible) return null
        const faction = state.factions[sq.factionId]
        const tpl = state.templates[sq.templateId]
        const isSelected = selectedSquadIds.includes(sq.id)
        const orgPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
        const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)

        return (
          <div
            key={sq.id}
            className={`squad-badge ${isSelected ? 'selected' : ''}`}
            style={{
              left: marker.x,
              top: marker.y - 6,
              borderLeftWidth: 4,
              borderLeftColor: faction.color,
            }}
            onClick={(e) => {
              e.stopPropagation()
              onSelectSquad(sq.id, e.shiftKey)
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5 }}>
              <span style={{ fontSize: 11 }}>{tpl?.icon ?? '⚔'}</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#f8fafc' }}>
                {sq.status === 'moving' && sq.movement
                  ? `${Math.round(sq.movement.progress * 100)}%`
                  : sq.status === 'fighting'
                    ? '⚔'
                    : sq.status === 'retreating'
                      ? '↩'
                      : Math.round(sq.hp)}
              </span>
            </div>
            <div className="bar-track" style={{ height: 4 }}>
              <div className="bar-fill" style={{ width: `${orgPct}%`, background: '#22c55e' }} />
            </div>
            <div className="bar-track" style={{ height: 4 }}>
              <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#f59e0b' }} />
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
            title="Click to inspect active battle"
          >
            <span style={{ fontSize: 12, lineHeight: 1 }}>⚔</span>
            <span style={{ fontSize: 10 }}>{playerProgress}%</span>
          </div>
        )
      })}
    </div>
  )
}
