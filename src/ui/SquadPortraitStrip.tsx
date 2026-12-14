import { getSquadWorldPosition } from '../game/simulation'
import type { GameState, Vec2 } from '../game/types'
import { Tooltip } from './Tooltip'

type SquadPortraitStripProps = {
  state: GameState
  selectedSquadIds: string[]
  leftOffset: number
  onSelectSquad: (squadId: string, additive: boolean) => void
  onFocusPosition: (pos: Vec2) => void
}

export const SquadPortraitStrip = ({
  state,
  selectedSquadIds,
  leftOffset,
  onSelectSquad,
  onFocusPosition,
}: SquadPortraitStripProps) => {
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )

  return (
    <div className="wc3-portrait-strip" style={{ left: leftOffset }}>
      {playerSquads.map((sq) => {
        const tpl = state.templates[sq.templateId]
        const selected = selectedSquadIds.includes(sq.id)
        const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
        const morPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
        const statusColor =
          sq.status === 'fighting'
            ? '#ef4444'
            : sq.status === 'moving'
              ? '#38bdf8'
              : sq.status === 'retreating'
                ? '#94a3b8'
                : '#4ade80'
        const provName = state.provinces[sq.provinceId]?.name ?? ''

        return (
          <Tooltip
            key={sq.id}
            title={sq.name}
            body={`${provName} · HP ${Math.round(sq.hp)}/${sq.maxHp} · Morale ${Math.round(sq.org)}/${sq.maxOrg} · Status: ${sq.status}`}
          >
            <button
              className={`wc3-hero-card ${selected ? 'selected' : ''}`}
              onClick={(e) => {
                onSelectSquad(sq.id, e.shiftKey)
                onFocusPosition(getSquadWorldPosition(sq, state.provinces))
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: 48,
                  height: 36,
                  borderRadius: 2,
                  background: 'radial-gradient(circle at 50% 35%, #2a3e59 0%, #10151d 85%)',
                  border: '1px solid #5c4b2c',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                }}
              >
                <span>{tpl?.icon ?? '⚔'}</span>
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: statusColor,
                    border: '1px solid #090d12',
                  }}
                />
              </div>
              <div className="bar-track" style={{ height: 4 }}>
                <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#22c55e' }} />
              </div>
              <div className="bar-track" style={{ height: 4 }}>
                <div className="bar-fill" style={{ width: `${morPct}%`, background: '#38bdf8' }} />
              </div>
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
