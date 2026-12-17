import type { Difficulty, MapId } from '../game/types'
import { MatchConfigForm } from './MatchConfigForm'

type SetupModalProps = {
  currentDifficulty: Difficulty
  currentMapId: MapId
  currentSeed: number
  completedMaps: MapId[]
  onStartCampaign: (seed: number, difficulty: Difficulty, mapId: MapId) => void
  onOpenOptions: () => void
  onOpenHelp: () => void
  onReturnToTitle: () => void
  onClose: () => void
}

export const SetupModal = ({
  currentDifficulty,
  currentMapId,
  currentSeed,
  completedMaps,
  onStartCampaign,
  onOpenOptions,
  onOpenHelp,
  onReturnToTitle,
  onClose,
}: SetupModalProps) => (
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
        <MatchConfigForm
          initialDifficulty={currentDifficulty}
          initialMapId={currentMapId}
          initialSeed={currentSeed}
          completedMaps={completedMaps}
          submitLabel="⚔ Launch Match"
          onSubmit={onStartCampaign}
        />

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn"
            style={{ flex: 1, padding: '7px' }}
            onClick={onOpenHelp}
          >
            📖 How to Play
          </button>
          <button
            className="btn"
            style={{ flex: 1, padding: '7px' }}
            onClick={onOpenOptions}
          >
            ⚙ Options
          </button>
          <button
            className="btn"
            style={{ flex: 1, padding: '7px' }}
            onClick={onReturnToTitle}
          >
            ♛ Title
          </button>
        </div>
      </div>
    </div>
  </div>
)
