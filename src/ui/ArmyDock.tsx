import { getSquadWorldPosition } from '../game/simulation'
import type { GameState, Vec2 } from '../game/types'
import { Tooltip } from './Tooltip'

type ArmyDockProps = {
  state: GameState
  selectedSquadIds: string[]
  leftOffset?: number
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectMultiple: (squadIds: string[]) => void
  onFocusPosition: (pos: Vec2) => void
}

export const ArmyDock = ({
  state,
  selectedSquadIds,
  leftOffset = 12,
  onSelectSquad,
  onSelectMultiple,
  onFocusPosition,
}: ArmyDockProps) => {
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )
  const idleIds = playerSquads.filter((s) => s.status === 'idle').map((s) => s.id)

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        bottom: 12,
        left: leftOffset,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 10px',
        maxWidth: `calc(100vw - ${leftOffset + 332}px)`,
        overflowX: 'auto',
        zIndex: 24,
        transition: 'left 0.18s ease-out',
      }}
    >
      <Tooltip placement="top" title="Select Idle Squads" body="Quickly select all your idle squads to issue coordinated frontline orders.">
        <button
          className="btn"
          style={{ padding: '6px 9px', fontSize: 11, flexShrink: 0 }}
          disabled={idleIds.length === 0}
          onClick={() => onSelectMultiple(idleIds)}
        >
          ★ Idle ({idleIds.length})
        </button>
      </Tooltip>

      {playerSquads.map((sq) => {
        const tpl = state.templates[sq.templateId]
        const selected = selectedSquadIds.includes(sq.id)
        const orgPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
        const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
        const statusColor =
          sq.status === 'fighting'
            ? '#ef4444'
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
              minWidth: 108,
              padding: '5px 8px',
              flexDirection: 'column',
              alignItems: 'stretch',
              gap: 3,
              flexShrink: 0,
              borderColor: selected ? '#facc15' : 'rgba(148,163,184,0.28)',
              background: selected
                ? 'linear-gradient(180deg, rgba(234,179,8,0.25), rgba(15,23,42,0.92))'
                : 'rgba(15,23,42,0.85)',
            }}
            onClick={(e) => {
              onSelectSquad(sq.id, e.shiftKey)
              onFocusPosition(getSquadWorldPosition(sq, state.provinces))
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: 78,
                }}
              >
                {tpl?.icon ?? '⚔'} {sq.name.replace(/^\d+\w+\s+/, '')}
              </span>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: statusColor,
                  flexShrink: 0,
                }}
              />
            </div>
            <div className="bar-track" style={{ height: 3 }}>
              <div className="bar-fill" style={{ width: `${orgPct}%`, background: '#22c55e' }} />
            </div>
            <div className="bar-track" style={{ height: 3 }}>
              <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#f59e0b' }} />
            </div>
          </button>
        )
      })}
    </div>
  )
}
