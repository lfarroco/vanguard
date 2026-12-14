import { useCallback, useEffect, useRef, useState } from 'react'
import { createInitialGameState } from './game/mapGen'
import {
  advanceTick,
  cancelMoveOrder,
  deleteTemplate,
  issueMoveOrder,
  queueRecruitment,
  saveTemplate,
} from './game/simulation'
import type { FormationTemplate, GameState, MapMode } from './game/types'
import {
  createSceneController,
  type ProjectedOverlayData,
  type SceneController,
} from './render/scene'
import { ArmyDock } from './ui/ArmyDock'
import { BattlePanel } from './ui/BattlePanel'
import { MapOverlays } from './ui/MapOverlays'
import { ProvincePanel } from './ui/ProvincePanel'
import { RecruitModal } from './ui/RecruitModal'
import { SquadPanel } from './ui/SquadPanel'
import { TemplateModal } from './ui/TemplateModal'
import { Tooltip } from './ui/Tooltip'
import { TopBar } from './ui/TopBar'

const SPEED_MS: Record<1 | 2 | 3 | 5, number> = {
  1: 650,
  2: 360,
  3: 200,
  5: 100,
}

const EMPTY_PROJECTED: ProjectedOverlayData = {
  provinces: {},
  squads: {},
  battles: {},
}

export const App = () => {
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState(1042))
  const [selectedProvinceId, setSelectedProvinceId] = useState<string | null>(null)
  const [selectedSquadIds, setSelectedSquadIds] = useState<string[]>([])
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null)
  const [hoveredProvinceId, setHoveredProvinceId] = useState<string | null>(null)
  const [projected, setProjected] = useState<ProjectedOverlayData>(EMPTY_PROJECTED)
  const [showTemplates, setShowTemplates] = useState(false)
  const [recruitProvinceId, setRecruitProvinceId] = useState<string | null>(null)
  const [showRecruit, setShowRecruit] = useState(false)
  const [mapMode, setMapMode] = useState<MapMode>('political')

  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<SceneController | null>(null)
  const selectedSquadsRef = useRef<string[]>(selectedSquadIds)
  const stateRef = useRef<GameState>(gameState)

  selectedSquadsRef.current = selectedSquadIds
  stateRef.current = gameState

  const handleSelectSquad = useCallback((squadId: string, additive: boolean) => {
    setSelectedProvinceId(null)
    setSelectedSquadIds((prev) => {
      if (additive) {
        return prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
      }
      return [squadId]
    })
  }, [])

  const handleSelectSquadGroup = useCallback((squadIds: string[], additive: boolean) => {
    setSelectedProvinceId(null)
    setSelectedSquadIds((prev) => {
      if (additive) {
        const next = new Set(prev)
        const allIncluded = squadIds.every((id) => next.has(id))
        for (const id of squadIds) {
          if (allIncluded) next.delete(id)
          else next.add(id)
        }
        return Array.from(next)
      }
      return squadIds
    })
  }, [])

  const handleSelectProvince = useCallback((provinceId: string | null) => {
    setSelectedProvinceId(provinceId)
    if (!provinceId) {
      setSelectedSquadIds([])
    }
  }, [])

  const handleSelectBattle = useCallback((battleId: string) => {
    setSelectedBattleId(battleId)
  }, [])

  const handleOrderMove = useCallback((targetProvinceId: string) => {
    const activeSquads = selectedSquadsRef.current
    if (activeSquads.length === 0) return
    setGameState((prev) => {
      let next = prev
      for (const sqId of activeSquads) {
        const sq = next.squads[sqId]
        if (!sq || sq.factionId !== next.playerFactionId) continue
        next = issueMoveOrder(next, sqId, targetProvinceId)
      }
      return next
    })
  }, [])

  useEffect(() => {
    const host = canvasHostRef.current
    if (!host) return

    const controller = createSceneController(host, stateRef.current, {
      onSelectProvince: handleSelectProvince,
      onSelectSquad: handleSelectSquad,
      onSelectBattle: handleSelectBattle,
      onOrderMove: handleOrderMove,
      onHoverProvince: setHoveredProvinceId,
      onProjectedUpdate: setProjected,
    })
    controllerRef.current = controller

    return () => {
      controller.dispose()
      controllerRef.current = null
    }
  }, [handleSelectProvince, handleSelectSquad, handleSelectBattle, handleOrderMove])

  useEffect(() => {
    controllerRef.current?.syncState(
      gameState,
      selectedProvinceId,
      selectedSquadIds,
      selectedBattleId,
      mapMode,
    )
  }, [gameState, selectedProvinceId, selectedSquadIds, selectedBattleId, mapMode])

  useEffect(() => {
    setSelectedSquadIds((prev) => prev.filter((id) => Boolean(gameState.squads[id])))
    if (selectedBattleId && !gameState.battles[selectedBattleId]) {
      setSelectedBattleId(null)
    }
  }, [gameState.squads, gameState.battles, selectedBattleId])

  useEffect(() => {
    if (gameState.paused || gameState.winnerFactionId) return
    const timer = window.setInterval(() => {
      setGameState((prev) => (prev.paused ? prev : advanceTick(prev)))
    }, SPEED_MS[gameState.speed])
    return () => window.clearInterval(timer)
  }, [gameState.paused, gameState.speed, gameState.winnerFactionId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'Space') {
        e.preventDefault()
        setGameState((prev) => ({ ...prev, paused: !prev.paused }))
      } else if (e.key === '1') {
        setGameState((prev) => ({ ...prev, speed: 1 }))
      } else if (e.key === '2') {
        setGameState((prev) => ({ ...prev, speed: 2 }))
      } else if (e.key === '3') {
        setGameState((prev) => ({ ...prev, speed: 3 }))
      } else if (e.key === '4') {
        setGameState((prev) => ({ ...prev, speed: 5 }))
      } else if (e.key.toLowerCase() === 'm') {
        setMapMode((prev) => (prev === 'political' ? 'terrain' : 'political'))
      } else if (e.key === 'Escape') {
        setShowTemplates(false)
        setShowRecruit(false)
        setSelectedBattleId(null)
        setSelectedProvinceId(null)
        setSelectedSquadIds([])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSaveTemplate = (tpl: FormationTemplate) => {
    setGameState((prev) => saveTemplate(prev, tpl))
  }

  const handleDeleteTemplate = (tplId: string) => {
    setGameState((prev) => deleteTemplate(prev, tplId))
  }

  const handleQueueRecruitment = (templateId: string, provinceId: string) => {
    setGameState((prev) => queueRecruitment(prev, prev.playerFactionId, templateId, provinceId))
  }

  const handleRestart = () => {
    const fresh = createInitialGameState(Math.floor(Math.random() * 9000) + 1000)
    setGameState(fresh)
    setSelectedProvinceId(null)
    setSelectedSquadIds([])
    setSelectedBattleId(null)
    const host = canvasHostRef.current
    if (host && controllerRef.current) {
      controllerRef.current.dispose()
      controllerRef.current = createSceneController(host, fresh, {
        onSelectProvince: handleSelectProvince,
        onSelectSquad: handleSelectSquad,
        onSelectBattle: handleSelectBattle,
        onOrderMove: handleOrderMove,
        onHoverProvince: setHoveredProvinceId,
        onProjectedUpdate: setProjected,
      })
    }
  }

  const hoveredProv = hoveredProvinceId ? gameState.provinces[hoveredProvinceId] : null

  return (
    <div className="game-shell">
      <div ref={canvasHostRef} className="canvas-host" />

      <MapOverlays
        state={gameState}
        projected={projected}
        selectedSquadIds={selectedSquadIds}
        onSelectSquadGroup={handleSelectSquadGroup}
        onSelectBattle={handleSelectBattle}
      />

      <TopBar
        state={gameState}
        onTogglePause={() => setGameState((prev) => ({ ...prev, paused: !prev.paused }))}
        onSetSpeed={(speed) => setGameState((prev) => ({ ...prev, speed }))}
        onOpenTemplates={() => setShowTemplates(true)}
        onOpenRecruit={() => {
          setRecruitProvinceId(selectedProvinceId)
          setShowRecruit(true)
        }}
        onRestart={handleRestart}
      />

      {selectedProvinceId && (
        <ProvincePanel
          state={gameState}
          provinceId={selectedProvinceId}
          onClose={() => setSelectedProvinceId(null)}
          onSelectSquad={handleSelectSquad}
          onOpenRecruitForProvince={(provId) => {
            setRecruitProvinceId(provId)
            setShowRecruit(true)
          }}
        />
      )}

      {selectedSquadIds.length > 0 && (
        <SquadPanel
          state={gameState}
          selectedSquadIds={selectedSquadIds}
          onSelectSingleSquad={(sqId) => setSelectedSquadIds([sqId])}
          onCancelMove={(sqId) => setGameState((prev) => cancelMoveOrder(prev, sqId))}
          onSelectBattle={handleSelectBattle}
          onClearSelection={() => setSelectedSquadIds([])}
        />
      )}

      {selectedBattleId && (
        <BattlePanel
          state={gameState}
          battleId={selectedBattleId}
          onClose={() => setSelectedBattleId(null)}
        />
      )}

      <div className="panel map-mode-bar">
        <Tooltip placement="top" title="Political Map Mode" body="Uniform faction colors for clear realm borders (Hotkey: M).">
          <button
            className={`btn ${mapMode === 'political' ? 'btn-active' : ''}`}
            style={{ padding: '4px 10px', fontSize: 11 }}
            onClick={() => setMapMode('political')}
          >
            ⚑ Political
          </button>
        </Tooltip>
        <Tooltip placement="top" title="Terrain Map Mode" body="Pure biome colors with faction borders to inspect defense & speed modifiers (Hotkey: M).">
          <button
            className={`btn ${mapMode === 'terrain' ? 'btn-active' : ''}`}
            style={{ padding: '4px 10px', fontSize: 11 }}
            onClick={() => setMapMode('terrain')}
          >
            ⛰ Terrain
          </button>
        </Tooltip>
      </div>

      <div className="panel event-feed">
        <div className="panel-header" style={{ padding: '6px 10px' }}>
          <span className="font-display" style={{ fontSize: 12, color: '#fef08a' }}>
            Chronicle
          </span>
          {hoveredProv && (
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {hoveredProv.name} ({hoveredProv.terrain})
            </span>
          )}
        </div>
        <div style={{ padding: '6px 10px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {gameState.events.slice(0, 8).map((ev) => (
            <div
              key={ev.id}
              style={{
                fontSize: 11,
                color:
                  ev.kind === 'conquest'
                    ? '#4ade80'
                    : ev.kind === 'combat'
                      ? '#fca5a5'
                      : ev.kind === 'shatter'
                        ? '#f87171'
                        : '#cbd5e1',
                cursor: ev.provinceId ? 'pointer' : 'default',
              }}
              onClick={() => {
                if (ev.provinceId && gameState.provinces[ev.provinceId]) {
                  controllerRef.current?.focusPosition(gameState.provinces[ev.provinceId].center)
                }
              }}
            >
              <span style={{ color: '#64748b', marginRight: 5 }}>[T{ev.tick}]</span>
              {ev.text}
            </div>
          ))}
        </div>
      </div>

      <ArmyDock
        state={gameState}
        selectedSquadIds={selectedSquadIds}
        onSelectSquad={handleSelectSquad}
        onSelectMultiple={(ids) => {
          setSelectedProvinceId(null)
          setSelectedSquadIds(ids)
        }}
        onFocusPosition={(pos) => controllerRef.current?.focusPosition(pos)}
      />

      {showTemplates && (
        <TemplateModal
          state={gameState}
          onSaveTemplate={handleSaveTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {showRecruit && (
        <RecruitModal
          state={gameState}
          initialProvinceId={recruitProvinceId}
          onQueueRecruitment={handleQueueRecruitment}
          onClose={() => setShowRecruit(false)}
        />
      )}

      {gameState.winnerFactionId && (
        <div className="modal-backdrop">
          <div className="panel" style={{ padding: 28, textAlign: 'center', maxWidth: 420 }}>
            <div className="font-display" style={{ fontSize: 24, color: '#fef08a', marginBottom: 8 }}>
              {gameState.winnerFactionId === gameState.playerFactionId ? 'Victory!' : 'Defeat'}
            </div>
            <div style={{ marginBottom: 18, color: '#cbd5e1' }}>
              {gameState.factions[gameState.winnerFactionId].name} has achieved supremacy over the realm!
            </div>
            <button className="btn btn-gold" onClick={handleRestart}>
              Begin New Campaign
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
