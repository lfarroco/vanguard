import { useCallback, useEffect, useRef, useState } from 'react'
import { isSfxMuted, playSfx, setSfxMuted } from './audio/sfx'
import { createInitialGameState } from './game/mapGen'
import {
  advanceTick,
  buildProvinceUpgrade,
  cancelMoveOrder,
  deleteTemplate,
  getSquadWorldPosition,
  issueMoveOrder,
  queueRecruitment,
  saveTemplate,
  setFactionStance,
} from './game/simulation'
import type {
  Difficulty,
  FormationTemplate,
  GameState,
  MapMode,
  ProvinceUpgradeId,
  RealmStance,
} from './game/types'
import {
  createSceneController,
  type OverlayRegistry,
  type SceneController,
  type SelectionBoxRect,
} from './render/scene'
import { ArmyDock } from './ui/ArmyDock'
import { BattlePanel } from './ui/BattlePanel'
import { MapOverlays, type LootPopupItem } from './ui/MapOverlays'
import { ProvincePanel } from './ui/ProvincePanel'
import { RecruitModal } from './ui/RecruitModal'
import { SetupModal } from './ui/SetupModal'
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

export const App = () => {
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState(1042, 'standard'))
  const [selectedProvinceId, setSelectedProvinceId] = useState<string | null>(null)
  const [selectedSquadIds, setSelectedSquadIds] = useState<string[]>([])
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null)
  const [hoveredProvinceId, setHoveredProvinceId] = useState<string | null>(null)
  const [overlayRegistry, setOverlayRegistry] = useState<OverlayRegistry | null>(null)
  const [selectionBox, setSelectionBox] = useState<SelectionBoxRect | null>(null)
  const [lootPopups, setLootPopups] = useState<LootPopupItem[]>([])
  const [activeDrawer, setActiveDrawer] = useState<'templates' | 'recruit' | 'setup' | null>(null)
  const [recruitProvinceId, setRecruitProvinceId] = useState<string | null>(null)
  const [mapMode, setMapMode] = useState<MapMode>('political')
  const [muted, setMuted] = useState<boolean>(() => isSfxMuted())

  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<SceneController | null>(null)
  const selectedSquadsRef = useRef<string[]>(selectedSquadIds)
  const stateRef = useRef<GameState>(gameState)
  const lastEventIdRef = useRef<string>(gameState.events[0]?.id ?? '')
  const idleCycleIdxRef = useRef<number>(0)

  selectedSquadsRef.current = selectedSquadIds
  stateRef.current = gameState

  const handleSelectSquad = useCallback((squadId: string, additive: boolean) => {
    playSfx('click')
    setSelectedProvinceId(null)
    setSelectedSquadIds((prev) => {
      if (additive) {
        return prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
      }
      return [squadId]
    })
  }, [])

  const handleSelectSquadGroup = useCallback((squadIds: string[], additive: boolean) => {
    playSfx('click')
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
    if (provinceId) playSfx('click')
    setSelectedProvinceId(provinceId)
    if (provinceId) {
      setRecruitProvinceId(provinceId)
    } else {
      setSelectedSquadIds([])
    }
  }, [])

  const handleSelectBattle = useCallback((battleId: string) => {
    playSfx('click')
    setSelectedBattleId(battleId)
  }, [])

  const handleOrderMove = useCallback((targetProvinceId: string) => {
    const activeSquads = selectedSquadsRef.current
    if (activeSquads.length === 0) return
    playSfx('march')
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

  const mountScene = useCallback(
    (initial: GameState) => {
      const host = canvasHostRef.current
      if (!host) return
      controllerRef.current?.dispose()
      const controller = createSceneController(host, initial, {
        onSelectProvince: handleSelectProvince,
        onSelectSquad: handleSelectSquad,
        onSelectSquadsInBox: handleSelectSquadGroup,
        onSelectBattle: handleSelectBattle,
        onOrderMove: handleOrderMove,
        onHoverProvince: setHoveredProvinceId,
        onSelectionBoxChange: setSelectionBox,
      })
      controllerRef.current = controller
      setOverlayRegistry(controller.overlayRegistry)
    },
    [
      handleSelectProvince,
      handleSelectSquad,
      handleSelectSquadGroup,
      handleSelectBattle,
      handleOrderMove,
    ],
  )

  useEffect(() => {
    mountScene(stateRef.current)
    return () => {
      controllerRef.current?.dispose()
      controllerRef.current = null
    }
  }, [mountScene])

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
    const newest = gameState.events[0]
    if (!newest || newest.id === lastEventIdRef.current) return
    lastEventIdRef.current = newest.id
    if (newest.kind === 'combat') playSfx('clash')
    else if (newest.kind === 'conquest') playSfx('conquest')
    else if (newest.kind === 'retreat' || newest.kind === 'shatter') playSfx('retreat')

    if (newest.loot && newest.provinceId) {
      const popup: LootPopupItem = {
        id: newest.id,
        provinceId: newest.provinceId,
        reward: newest.loot,
      }
      setLootPopups((prev) => [...prev, popup])
      window.setTimeout(() => {
        setLootPopups((prev) => prev.filter((item) => item.id !== popup.id))
      }, 2800)
    }
  }, [gameState.events])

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
      } else if (e.key === 'Tab') {
        e.preventDefault()
        const s = stateRef.current
        const idle = Object.values(s.squads).filter(
          (sq) => sq.factionId === s.playerFactionId && sq.status === 'idle',
        )
        if (idle.length > 0) {
          const pick = idle[idleCycleIdxRef.current % idle.length]
          idleCycleIdxRef.current += 1
          playSfx('click')
          setSelectedProvinceId(null)
          setSelectedSquadIds([pick.id])
          controllerRef.current?.focusPosition(getSquadWorldPosition(pick, s.provinces))
        }
      } else if (e.key === 'Escape') {
        setActiveDrawer(null)
        setSelectedBattleId(null)
        setSelectedProvinceId(null)
        setSelectedSquadIds([])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSaveTemplate = (tpl: FormationTemplate) => {
    playSfx('build')
    setGameState((prev) => saveTemplate(prev, tpl))
  }

  const handleDeleteTemplate = (tplId: string) => {
    setGameState((prev) => deleteTemplate(prev, tplId))
  }

  const handleQueueRecruitment = (templateId: string, provinceId: string) => {
    playSfx('build')
    setGameState((prev) => queueRecruitment(prev, prev.playerFactionId, templateId, provinceId))
  }

  const handleBuildUpgrade = (provinceId: string, upgradeId: ProvinceUpgradeId) => {
    playSfx('build')
    setGameState((prev) =>
      buildProvinceUpgrade(prev, prev.playerFactionId, provinceId, upgradeId),
    )
  }

  const handleCycleStance = (stance: RealmStance) => {
    playSfx('click')
    setGameState((prev) => setFactionStance(prev, prev.playerFactionId, stance))
  }

  const handleToggleMute = () => {
    const next = !muted
    setMuted(next)
    setSfxMuted(next)
  }

  const handleStartCampaign = (seed: number, difficulty: Difficulty) => {
    const fresh = createInitialGameState(seed, difficulty)
    lastEventIdRef.current = fresh.events[0]?.id ?? ''
    setGameState(fresh)
    setSelectedProvinceId(null)
    setSelectedSquadIds([])
    setSelectedBattleId(null)
    setActiveDrawer(null)
    mountScene(fresh)
  }

  const hoveredProv = hoveredProvinceId ? gameState.provinces[hoveredProvinceId] : null
  const drawerOffset =
    activeDrawer === 'setup' ? 392 : activeDrawer !== null ? 432 : 12

  return (
    <div className="game-shell">
      <div ref={canvasHostRef} className="canvas-host" />

      {selectionBox && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(selectionBox.x1, selectionBox.x2),
            top: Math.min(selectionBox.y1, selectionBox.y2),
            width: Math.abs(selectionBox.x2 - selectionBox.x1),
            height: Math.abs(selectionBox.y2 - selectionBox.y1),
            border: '1.5px solid #facc15',
            background: 'rgba(250, 204, 21, 0.14)',
            pointerEvents: 'none',
            zIndex: 40,
          }}
        />
      )}

      <MapOverlays
        state={gameState}
        overlayRegistry={overlayRegistry}
        selectedSquadIds={selectedSquadIds}
        hoveredProvinceId={hoveredProvinceId}
        lootPopups={lootPopups}
        onSelectSquadGroup={handleSelectSquadGroup}
        onSelectBattle={handleSelectBattle}
      />

      <TopBar
        state={gameState}
        muted={muted}
        activeDrawer={activeDrawer}
        onToggleMute={handleToggleMute}
        onTogglePause={() => setGameState((prev) => ({ ...prev, paused: !prev.paused }))}
        onSetSpeed={(speed) => setGameState((prev) => ({ ...prev, speed }))}
        onCycleStance={handleCycleStance}
        onOpenTemplates={() =>
          setActiveDrawer((prev) => (prev === 'templates' ? null : 'templates'))
        }
        onOpenRecruit={() => {
          setRecruitProvinceId(selectedProvinceId)
          setActiveDrawer((prev) => (prev === 'recruit' ? null : 'recruit'))
        }}
        onOpenSetup={() => setActiveDrawer((prev) => (prev === 'setup' ? null : 'setup'))}
      />

      {selectedProvinceId && (
        <ProvincePanel
          state={gameState}
          provinceId={selectedProvinceId}
          leftOffset={drawerOffset}
          onClose={() => setSelectedProvinceId(null)}
          onSelectSquad={handleSelectSquad}
          onOpenRecruitForProvince={(provId) => {
            setRecruitProvinceId(provId)
            setActiveDrawer('recruit')
          }}
          onBuildUpgrade={handleBuildUpgrade}
        />
      )}

      {selectedSquadIds.length > 0 && (
        <SquadPanel
          state={gameState}
          selectedSquadIds={selectedSquadIds}
          leftOffset={drawerOffset}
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
        leftOffset={drawerOffset}
        onSelectSquad={handleSelectSquad}
        onSelectMultiple={(ids) => {
          playSfx('click')
          setSelectedProvinceId(null)
          setSelectedSquadIds(ids)
        }}
        onFocusPosition={(pos) => controllerRef.current?.focusPosition(pos)}
      />

      {activeDrawer === 'templates' && (
        <TemplateModal
          state={gameState}
          onSaveTemplate={handleSaveTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {activeDrawer === 'recruit' && (
        <RecruitModal
          state={gameState}
          initialProvinceId={recruitProvinceId}
          onQueueRecruitment={handleQueueRecruitment}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {activeDrawer === 'setup' && (
        <SetupModal
          currentDifficulty={gameState.difficulty}
          currentSeed={gameState.seed}
          onStartCampaign={handleStartCampaign}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {gameState.winnerFactionId && (
        <div className="modal-backdrop">
          <div className="panel" style={{ padding: 26, textAlign: 'center', maxWidth: 440 }}>
            <div className="font-display" style={{ fontSize: 24, color: '#fef08a', marginBottom: 6 }}>
              {gameState.winnerFactionId === gameState.playerFactionId ? 'Victory!' : 'Defeat'}
            </div>
            <div style={{ marginBottom: 16, color: '#cbd5e1' }}>
              {gameState.factions[gameState.winnerFactionId].name} has achieved total supremacy over the realm in {Math.floor((gameState.tick * 4) / 24) + 1} days!
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                marginBottom: 18,
                padding: 10,
                borderRadius: 6,
                background: 'rgba(15,23,42,0.75)',
                textAlign: 'left',
                fontSize: 12,
              }}
            >
              <div>Battles Won: <strong>{gameState.stats.battlesWon.valoria}</strong></div>
              <div>Enemy Wins: <strong>{gameState.stats.battlesWon.ironhold}</strong></div>
              <div>Provinces Taken: <strong>{gameState.stats.provincesConquered.valoria}</strong></div>
              <div>Squads Raised: <strong>{gameState.stats.squadsRaised.valoria}</strong></div>
              <div>Enemy Shattered: <strong>{gameState.stats.squadsShattered.ironhold}</strong></div>
              <div>Your Shattered: <strong>{gameState.stats.squadsShattered.valoria}</strong></div>
            </div>
            <button className="btn btn-gold" onClick={() => setActiveDrawer('setup')}>
              Begin New Campaign
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
