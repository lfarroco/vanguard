import { useState } from 'react'
import type { Difficulty } from '../game/types'

type SetupModalProps = {
  currentDifficulty: Difficulty
  currentSeed: number
  onStartCampaign: (seed: number, difficulty: Difficulty) => void
  onClose: () => void
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string; desc: string }> = [
  { id: 'skirmish', label: 'Skirmish', desc: 'Relaxed 15-min match. Ironhold gets -20% income and smaller armies.' },
  { id: 'standard', label: 'Standard', desc: 'Balanced 20-min clash. Equal resources and active AI commanders.' },
  { id: 'brutal', label: 'Brutal', desc: 'Relentless Ironhold offensive (+30% income, larger legions).' },
]

export const SetupModal = ({
  currentDifficulty,
  currentSeed,
  onStartCampaign,
  onClose,
}: SetupModalProps) => {
  const [difficulty, setDifficulty] = useState<Difficulty>(currentDifficulty)
  const [seed, setSeed] = useState<number>(currentSeed)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel"
        style={{ width: 460, maxWidth: '94vw', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
            ♛ New Campaign Setup
          </div>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            onClick={() => onStartCampaign(seed, difficulty)}
          >
            ⚔ Launch Campaign
          </button>
        </div>
      </div>
    </div>
  )
}
