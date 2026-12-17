import { useEffect, useState } from 'react'
import { playSfx } from '../audio/sfx'
import { MAP_DEFINITIONS } from '../game/mapGen'
import type { Difficulty, GameSettings, GameState, MapId } from '../game/types'
import { HowToPlayModal } from './HowToPlayModal'
import { MatchConfigForm } from './MatchConfigForm'
import { OptionsModal } from './OptionsModal'

type TitleScreenProps = {
  savedCampaign: GameState | null
  completedMaps: MapId[]
  settings: GameSettings
  onContinue: () => void
  onStartNewGame: (seed: number, difficulty: Difficulty, mapId: MapId) => void
  onChangeSettings: (next: GameSettings) => void
}

export const TitleScreen = ({
  savedCampaign,
  completedMaps,
  settings,
  onContinue,
  onStartNewGame,
  onChangeSettings,
}: TitleScreenProps) => {
  const [view, setView] = useState<'main' | 'new' | 'options' | 'help'>('main')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const canFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)
  const savedDay = savedCampaign ? Math.floor((savedCampaign.tick * 4) / 24) + 1 : 1

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const handleToggleFullscreen = () => {
    if (!canFullscreen) return
    playSfx('click')
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void document.documentElement.requestFullscreen()
    }
  }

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
      ) : view === 'help' ? (
        <div style={{ position: 'relative', zIndex: 2 }}>
          <HowToPlayModal onClose={() => setView('main')} inline />
        </div>
      ) : view === 'new' ? (
        <div
          className="panel title-card"
          style={{ width: 'min(450px, 92vw)', maxHeight: '88vh', display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 2 }}
        >
          <div className="panel-header">
            <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
              ⚔ New Match
            </div>
            <button
              className="btn"
              style={{ padding: '4px 9px' }}
              onClick={() => {
                playSfx('click')
                setView('main')
              }}
            >
              ← Back
            </button>
          </div>
          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <MatchConfigForm
              initialDifficulty="standard"
              initialMapId="crownreach"
              initialSeed={MAP_DEFINITIONS[0].defaultSeed}
              completedMaps={completedMaps}
              submitLabel="⚔ Begin Match"
              onSubmit={onStartNewGame}
            />
          </div>
        </div>
      ) : (
        <div className="title-hero">
          <div className="title-emblem">♛</div>
          <h1 className="font-display title-heading">CROWN &amp; VANGUARD</h1>

          <div className="panel title-menu-box">
            {savedCampaign && (
              <button
                className="btn btn-gold title-menu-btn"
                onClick={onContinue}
              >
                <span>▶ Continue Match</span>
                <span style={{ fontSize: 11, opacity: 0.85, fontWeight: 600 }}>
                  Day {savedDay} · {savedCampaign.difficulty.toUpperCase()}
                </span>
              </button>
            )}
            <button
              className={`btn ${savedCampaign ? '' : 'btn-gold'} title-menu-btn`}
              onClick={() => {
                playSfx('page')
                setView('new')
              }}
            >
              ⚔ New Match
            </button>
            <button
              className="btn title-menu-btn"
              onClick={() => {
                playSfx('page')
                setView('options')
              }}
            >
              ⚙ Options &amp; Balance
            </button>
            <button
              className="btn title-menu-btn"
              onClick={() => {
                playSfx('page')
                setView('help')
              }}
            >
              📖 How to Play
            </button>
            {canFullscreen && (
              <button
                className="btn title-menu-btn"
                onClick={handleToggleFullscreen}
              >
                {isFullscreen ? '⛶ Exit Fullscreen' : '⛶ Go Fullscreen'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
