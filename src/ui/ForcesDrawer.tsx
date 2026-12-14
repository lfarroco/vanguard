import { computeSuppliedProvinces, getSquadWorldPosition } from '../game/simulation'
import type { GameState, Vec2 } from '../game/types'
import { ALL_UNIT_TYPE_LIST, UNIT_TYPES } from '../game/units'
import { GameIcon, squadIconId } from './GameIcon'

type ForcesDrawerProps = {
  state: GameState
  selectedSquadIds: string[]
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectMultiple: (squadIds: string[]) => void
  onFocusPosition: (pos: Vec2) => void
  onClose: () => void
}

export const ForcesDrawer = ({
  state,
  selectedSquadIds,
  onSelectSquad,
  onSelectMultiple,
  onFocusPosition,
  onClose,
}: ForcesDrawerProps) => {
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )
  const idleIds = playerSquads.filter((s) => s.status === 'idle').map((s) => s.id)
  const supplied = computeSuppliedProvinces(state.playerFactionId, state.provinces)

  return (
    <div className="panel left-drawer" style={{ width: 370 }}>
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GameIcon id="manpower" size={22} />
          <div>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
              Forces ({playerSquads.length})
            </div>
            <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
              Click to select &amp; focus. Shift+Click to multi-select.
            </div>
          </div>
        </div>
        <button className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', flex: 1 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-gold"
            style={{ flex: 1 }}
            disabled={idleIds.length === 0}
            onClick={() => onSelectMultiple(idleIds)}
          >
            ★ Select All Idle ({idleIds.length})
          </button>
          <button
            className="btn"
            style={{ flex: 1 }}
            disabled={playerSquads.length === 0}
            onClick={() => onSelectMultiple(playerSquads.map((s) => s.id))}
          >
            Select All ({playerSquads.length})
          </button>
        </div>

        {playerSquads.length === 0 ? (
          <div style={{ fontSize: 11.5, color: '#94a3b8', padding: 12, textAlign: 'center' }}>
            No active squads. Select an owned province to raise new forces.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {playerSquads.map((sq) => {
              const tpl = state.templates[sq.templateId]
              const selected = selectedSquadIds.includes(sq.id)
              const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
              const morPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
              const provName = state.provinces[sq.provinceId]?.name ?? ''
              const isSupplied = supplied.has(sq.provinceId)
              const statusColor =
                sq.status === 'fighting'
                  ? '#f87171'
                  : sq.status === 'moving'
                    ? '#38bdf8'
                    : sq.status === 'retreating'
                      ? '#94a3b8'
                      : '#4ade80'

              return (
                <button
                  key={sq.id}
                  className="btn"
                  style={{
                    width: '100%',
                    padding: '7px 9px',
                    justifyContent: 'flex-start',
                    alignItems: 'center',
                    gap: 10,
                    textAlign: 'left',
                    borderColor: selected ? '#facc15' : undefined,
                    background: selected
                      ? 'linear-gradient(180deg, rgba(202,138,4,0.28), rgba(24,21,18,0.95))'
                      : undefined,
                  }}
                  onClick={(e) => {
                    onSelectSquad(sq.id, e.shiftKey)
                    onFocusPosition(getSquadWorldPosition(sq, state.provinces))
                  }}
                >
                  <GameIcon id={squadIconId(sq, tpl)} size={38} rounded={4} />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong
                        style={{
                          fontSize: 12,
                          color: '#fef08a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {sq.name}
                      </strong>
                      <span style={{ fontSize: 10, fontWeight: 700, color: statusColor, flexShrink: 0 }}>
                        {sq.status === 'moving' && sq.movement
                          ? `→ ${state.provinces[sq.movement.toProvinceId]?.name} ${Math.round(sq.movement.progress * 100)}%`
                          : sq.status}
                      </span>
                    </div>

                    <div style={{ fontSize: 10.5, color: '#cbd5e1' }}>
                      {provName}
                      {!isSupplied && (
                        <span style={{ color: '#f87171', marginLeft: 6 }}>⚠ Cut Off</span>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <div className="bar-track" style={{ height: 4 }}>
                        <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#22c55e' }} />
                      </div>
                      <div className="bar-track" style={{ height: 4 }}>
                        <div className="bar-fill" style={{ width: `${morPct}%`, background: '#38bdf8' }} />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 9.5, color: '#94a3b8' }}>
                      {ALL_UNIT_TYPE_LIST.filter((u) => sq.unitCounts[u] > 0).map((u) => (
                        <span key={u}>
                          {UNIT_TYPES[u].name.split(' ')[0]} ×{sq.unitCounts[u]}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
