import { useState } from 'react'
import { MAP_DEFINITIONS } from '../game/mapGen'
import type { Difficulty, GameSettings, GameState, MapId } from '../game/types'
import { OptionsModal } from './OptionsModal'

type TitleScreenProps = {
  savedCampaign: GameState | null
  completedMaps: MapId[]
  settings: GameSettings
  demoTick: number
  onContinue: () => void
  onStartNewGame: (seed: number, difficulty: Difficulty, mapId: MapId) => void
  onChangeSettings: (next: GameSettings) => void
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string; desc: string }> = [
  { id: 'skirmish', label: 'Skirmish', desc: 'Relaxed pace. Ironhold gets -20% income.' },
  { id: 'standard', label: 'Standard', desc: 'Balanced clash. Equal resources & active AI.' },
  { id: 'brutal', label: 'Brutal', desc: 'Relentless Ironhold offensive (+20% income).' },
]

export const TitleScreen = ({
  savedCampaign,
  completedMaps,
  settings,
  demoTick,
  onContinue,
  onStartNewGame,
  onChangeSettings,
}: TitleScreenProps) => {
  const [view, setView] = useState<'main' | 'new' | 'options'>('main')
  const [difficulty, setDifficulty] = useState<Difficulty>('standard')
  const [mapId, setMapId] = useState<MapId>('crownreach')
  const [seed, setSeed] = useState<number>(MAP_DEFINITIONS[0].defaultSeed)

  const savedDay = savedCampaign ? Math.floor((savedCampaign.tick * 4) / 24) + 1 : 1
  const demoDay = Math.floor((demoTick * 4) / 24) + 1

  return (
    <div className="title-overlay">
      <div className="title-vignette" />

      {view === 'options' ? (
        <div style={{ position: 'relative', zIndex: 2 }}>
          <OptionsModal
            settings={settings}
            onChange={onChangeSettings}
            onClose={() => setView('main')}
            inline
          />
        </div>
      ) : view === 'new' ? (
        <div
          className="panel title-card"
          style={{ width: 'min(450px, 92vw)', maxHeight: '88vh', display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 2 }}
        >
          <div className="panel-header">
            <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
              ⚔ New Campaign
            </div>
            <button className="btn" style={{ padding: '4px 9px' }} onClick={() => setView('main')}>
              ← Back
            </button>
          </div>
          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <div>
              <div style={{ fontSize: 11, color: '#c4b8a1', marginBottom: 5 }}>Select Realm Map</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {MAP_DEFINITIONS.map((m) => {
                  const won = completedMaps.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      className={`btn ${mapId === m.id ? 'btn-active' : ''}`}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        padding: '8px 10px',
                        gap: 2,
                        textAlign: 'left',
                      }}
                      onClick={() => {
                        setMapId(m.id)
                        setSeed(m.defaultSeed)
                      }}
                    >
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 12.5 }}>
                          {won && (
                            <span
                              style={{ color: mapId === m.id ? '#78350f' : '#facc15', marginRight: 5 }}
                              title="Conquered"
                            >
                              ♛
                            </span>
                          )}
                          {m.name}
                        </strong>
                        <span style={{ fontSize: 10, opacity: 0.8 }}>{m.subtitle}</span>
                      </div>
                      <span style={{ fontSize: 10.5, opacity: 0.85 }}>{m.desc}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: '#c4b8a1', marginBottom: 5 }}>Difficulty</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    className={`btn ${difficulty === d.id ? 'btn-active' : ''}`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      padding: '7px 10px',
                      gap: 2,
                      textAlign: 'left',
                    }}
                    onClick={() => setDifficulty(d.id)}
                  >
                    <strong style={{ fontSize: 12 }}>{d.label}</strong>
                    <span style={{ fontSize: 10.5, opacity: 0.85 }}>{d.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: '#c4b8a1', marginBottom: 5 }}>Realm Map Seed</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value) || 1042)}
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    borderRadius: 5,
                    background: '#14110e',
                    color: '#f8fafc',
                    border: '1px solid #8a6d3b',
                  }}
                />
                <button
                  className="btn"
                  onClick={() => setSeed(Math.floor(Math.random() * 9000) + 1000)}
                >
                  🎲 Random
                </button>
              </div>
            </div>

            <button
              className="btn btn-gold"
              style={{ width: '100%', padding: '10px', fontSize: 14 }}
              onClick={() => onStartNewGame(seed, difficulty, mapId)}
            >
              ⚔ Begin Campaign
            </button>
          </div>
        </div>
      ) : (
        <div className="title-hero">
          <div className="title-emblem">♛</div>
          <h1 className="font-display title-heading">CROWN &amp; VANGUARD</h1>
          <div className="title-subtitle">Medieval Fantasy Grand Strategy</div>

          <div className="panel title-menu-box">
            {savedCampaign && (
              <button
                className="btn btn-gold title-menu-btn"
                onClick={onContinue}
              >
                <span>▶ Continue Campaign</span>
                <span style={{ fontSize: 11, opacity: 0.85, fontWeight: 600 }}>
                  Day {savedDay} · {savedCampaign.difficulty.toUpperCase()}
                </span>
              </button>
            )}
            <button
              className={`btn ${savedCampaign ? '' : 'btn-gold'} title-menu-btn`}
              onClick={() => setView('new')}
            >
              ⚔ New Game
            </button>
            <button
              className="btn title-menu-btn"
              onClick={() => setView('options')}
            >
              ⚙ Options &amp; Balance
            </button>
          </div>

          <div className="title-demo-pill">
            Live Skirmish Simulation · Valoria vs Ironhold · Day {demoDay}
          </div>
        </div>
      )}
    </div>
  )
}
