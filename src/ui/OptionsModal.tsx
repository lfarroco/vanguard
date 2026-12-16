import { DEFAULT_GAME_SETTINGS } from '../game/settings'
import type { GameSettings } from '../game/types'

type OptionsModalProps = {
  settings: GameSettings
  onChange: (next: GameSettings) => void
  onClose: () => void
  inline?: boolean
}

type NumericSettingKey = Exclude<keyof GameSettings, 'tiltShift' | 'musicEnabled'>

type SliderRow = {
  key: NumericSettingKey
  label: string
  desc: string
  min: number
  max: number
  step: number
  format: (v: number) => string
}

const SLIDERS: SliderRow[] = [
  {
    key: 'recruitTimeMult',
    label: 'Recruitment Time',
    desc: 'Higher = slower unit training at Citadels.',
    min: 0.5,
    max: 2.5,
    step: 0.25,
    format: (v) => `${v.toFixed(2)}×`,
  },
  {
    key: 'resourceIncomeMult',
    label: 'Resource Income',
    desc: 'Scales Gold, Mana, and Manpower earned per day.',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'manpowerIncomeMult',
    label: 'Manpower Income',
    desc: 'Additional multiplier specifically for Manpower regeneration.',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'upkeepMult',
    label: 'Army Upkeep',
    desc: 'Scales daily Gold and Mana maintenance for active squads.',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'moraleRecoveryMult',
    label: 'Morale Recovery',
    desc: 'Controls how quickly resting squads recover morale after battle.',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'truceDays',
    label: 'Opening Truce (New Games)',
    desc: 'Days before Valoria and Ironhold can attack each other.',
    min: 0,
    max: 30,
    step: 5,
    format: (v) => (v === 0 ? 'None' : `${v} days`),
  },
]

export const OptionsModal = ({
  settings,
  onChange,
  onClose,
  inline = false,
}: OptionsModalProps) => {
  const body = (
    <div className="panel" style={{ width: inline ? 'min(460px, 92vw)' : 'min(440px, 92vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
      <div className="panel-header">
        <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
          ⚙ Balance & Options
        </div>
        <button className="btn" style={{ padding: '4px 9px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
        <div
          className="wc3-well"
          style={{
            padding: '8px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div>
            <strong style={{ fontSize: 12, color: '#fef08a' }}>Tilt-Shift Miniature Lens</strong>
            <div style={{ fontSize: 10.5, color: '#c4b8a1' }}>
              Softly blurs top &amp; bottom edges for a tabletop miniature look.
            </div>
          </div>
          <button
            className={`btn ${settings.tiltShift ? 'btn-active' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11.5, minWidth: 58, flexShrink: 0 }}
            onClick={() => onChange({ ...settings, tiltShift: !settings.tiltShift })}
          >
            {settings.tiltShift ? 'ON' : 'OFF'}
          </button>
        </div>

        <div
          className="wc3-well"
          style={{
            padding: '8px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div>
            <strong style={{ fontSize: 12, color: '#fef08a' }}>Theme Music</strong>
            <div style={{ fontSize: 10.5, color: '#c4b8a1' }}>
              Synthesized medieval title &amp; gameplay soundtracks.
            </div>
          </div>
          <button
            className={`btn ${settings.musicEnabled ? 'btn-active' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11.5, minWidth: 58, flexShrink: 0 }}
            onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
          >
            {settings.musicEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {SLIDERS.map((row) => {
          const val = settings[row.key]
          return (
            <div
              key={row.key}
              className="wc3-well"
              style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 12, color: '#fef08a' }}>{row.label}</strong>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
                  {row.format(val)}
                </span>
              </div>
              <div style={{ fontSize: 10.5, color: '#c4b8a1' }}>{row.desc}</div>
              <input
                type="range"
                min={row.min}
                max={row.max}
                step={row.step}
                value={val}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    [row.key]: Number(e.target.value),
                  })
                }
                style={{ width: '100%', accentColor: '#facc15', cursor: 'pointer' }}
              />
            </div>
          )
        })}

        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          <button
            className="btn"
            style={{ flex: 1, padding: '8px' }}
            onClick={() => onChange({ ...DEFAULT_GAME_SETTINGS })}
          >
            ↺ Reset Defaults
          </button>
          <button
            className="btn btn-gold"
            style={{ flex: 1, padding: '8px' }}
            onClick={onClose}
          >
            ✓ Done
          </button>
        </div>
      </div>
    </div>
  )

  if (inline) return body

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>{body}</div>
    </div>
  )
}
