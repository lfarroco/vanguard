import { useState } from 'react'
import { MAP_DEFINITIONS } from '../game/mapGen'
import type { Difficulty, MapId } from '../game/types'
import { MapPreview } from './MapPreview'

type SetupModalProps = {
  currentDifficulty: Difficulty
  currentMapId: MapId
  currentSeed: number
  completedMaps: MapId[]
  onStartCampaign: (seed: number, difficulty: Difficulty, mapId: MapId) => void
  onOpenOptions: () => void
  onReturnToTitle: () => void
  onClose: () => void
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string; desc: string }> = [
  { id: 'skirmish', label: 'Skirmish', desc: 'Relaxed 15-min match. Ironhold gets -20% income and smaller armies.' },
  { id: 'standard', label: 'Standard', desc: 'Balanced 20-min clash. Equal resources and active AI commanders.' },
  { id: 'brutal', label: 'Brutal', desc: 'Relentless Ironhold offensive (+20% income, larger legions).' },
]

export const SetupModal = ({
  currentDifficulty,
  currentMapId,
  currentSeed,
  completedMaps,
  onStartCampaign,
  onOpenOptions,
  onReturnToTitle,
  onClose,
}: SetupModalProps) => {
  const [difficulty, setDifficulty] = useState<Difficulty>(currentDifficulty)
  const [mapId, setMapId] = useState<MapId>(currentMapId)
  const [seed, setSeed] = useState<number>(currentSeed)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel"
        style={{ width: 'min(420px, 92vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
      <div className="panel-header">
        <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
          ♛ Match Setup
        </div>
        <button className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
        <MapPreview mapId={mapId} seed={seed} />

        <div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>Select Realm Map</div>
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
                    padding: '7px 10px',
                    gap: 2,
                    textAlign: 'left',
                  }}
                  onClick={() => {
                    setMapId(m.id)
                    setSeed(m.defaultSeed)
                  }}
                >
                  <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12 }}>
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
                    <span style={{ fontSize: 9.5, opacity: 0.8 }}>{m.subtitle}</span>
                  </div>
                  <span style={{ fontSize: 10.5, opacity: 0.85 }}>{m.desc}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>Difficulty</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                className={`btn ${difficulty === d.id ? 'btn-active' : ''}`}
                style={{
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: '8px 10px',
                  gap: 2,
                  textAlign: 'left',
                }}
                onClick={() => setDifficulty(d.id)}
              >
                <strong style={{ fontSize: 12.5 }}>{d.label}</strong>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{d.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>Realm Map Seed</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1042)}
              style={{
                flex: 1,
                padding: '6px 10px',
                borderRadius: 6,
                background: '#0f172a',
                color: '#f8fafc',
                border: '1px solid rgba(212,175,55,0.4)',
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
          style={{ width: '100%', padding: '9px' }}
          onClick={() => onStartCampaign(seed, difficulty, mapId)}
        >
          ⚔ Launch Match
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn"
            style={{ flex: 1, padding: '7px' }}
            onClick={onOpenOptions}
          >
            ⚙ Balance Options
          </button>
          <button
            className="btn"
            style={{ flex: 1, padding: '7px' }}
            onClick={onReturnToTitle}
          >
            ♛ Title Screen
          </button>
        </div>
      </div>
    </div>
    </div>
  )
}
