import { useState } from 'react'
import { MAP_DEFINITIONS } from '../game/mapGen'
import type { Difficulty, MapId } from '../game/types'
import { MapPreview } from './MapPreview'

type MatchConfigFormProps = {
  initialDifficulty: Difficulty
  initialMapId: MapId
  initialSeed: number
  completedMaps: MapId[]
  submitLabel: string
  onSubmit: (seed: number, difficulty: Difficulty, mapId: MapId) => void
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string; desc: string }> = [
  { id: 'skirmish', label: 'Skirmish', desc: 'Relaxed pace. Ironhold gets -20% income.' },
  { id: 'standard', label: 'Standard', desc: 'Balanced clash. Equal resources & active AI.' },
  { id: 'brutal', label: 'Brutal', desc: 'Relentless Ironhold offensive (+20% income).' },
]

export const MatchConfigForm = ({
  initialDifficulty,
  initialMapId,
  initialSeed,
  completedMaps,
  submitLabel,
  onSubmit,
}: MatchConfigFormProps) => {
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty)
  const [mapId, setMapId] = useState<MapId>(initialMapId)
  const [seed, setSeed] = useState<number>(initialSeed)

  return (
    <>
      <MapPreview mapId={mapId} seed={seed} />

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
        style={{ width: '100%', padding: '10px', fontSize: 13.5 }}
        onClick={() => onSubmit(seed, difficulty, mapId)}
      >
        {submitLabel}
      </button>
    </>
  )
}
