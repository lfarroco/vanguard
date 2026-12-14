import type { GameState, Vec2 } from '../game/types'
import { GameIcon } from './GameIcon'

type LogDrawerProps = {
  state: GameState
  onFocusPosition: (pos: Vec2) => void
  onClose: () => void
}

export const LogDrawer = ({ state, onFocusPosition, onClose }: LogDrawerProps) => {
  return (
    <div className="panel left-drawer" style={{ width: 360 }}>
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GameIcon id="formations" size={22} />
          <div>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
              Chronicle
            </div>
            <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
              Click any event with a location to focus the camera.
            </div>
          </div>
        </div>
        <button className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', flex: 1 }}>
        {state.events.map((ev) => {
          const hasProv = Boolean(ev.provinceId && state.provinces[ev.provinceId])
          const color =
            ev.kind === 'conquest'
              ? '#4ade80'
              : ev.kind === 'combat'
                ? '#fca5a5'
                : ev.kind === 'shatter'
                  ? '#f87171'
                  : '#e8e0cf'
          return (
            <div
              key={ev.id}
              className="wc3-well"
              style={{
                padding: '6px 9px',
                fontSize: 11.5,
                lineHeight: 1.4,
                color,
                cursor: hasProv ? 'pointer' : 'default',
              }}
              onClick={() => {
                if (ev.provinceId && state.provinces[ev.provinceId]) {
                  onFocusPosition(state.provinces[ev.provinceId].center)
                }
              }}
            >
              <span style={{ color: '#c9a24b', fontWeight: 700, marginRight: 6 }}>
                [T{ev.tick}]
              </span>
              {ev.text}
            </div>
          )
        })}
      </div>
    </div>
  )
}
