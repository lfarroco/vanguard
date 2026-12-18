import { useCallback, useEffect, useRef, useState } from 'react'
import { setMusicEnabled, setMusicTrack, unlockMusicAudio } from './audio/music'
import { isSfxMuted, playRecruitSfx, playSfx, setSfxMuted } from './audio/sfx'
import { computeAlerts, type GameAlert } from './game/alerts'
import { createInitialGameState } from './game/mapGen'
import {
  loadCompletedMaps,
  loadGameSettings,
  loadSavedCampaign,
  markMapCompleted,
  saveCampaign,
  saveGameSettings,
} from './game/settings'
import {
  advanceTick,
  buildProvinceUpgrade,
  cancelMoveOrder,
  createDemoGameState,
  detachMemberFromGroup,
  formGroupFromFreeUnits,
  gatherFreeUnitsIntoGroup,
  getSquadWorldPosition,
  issueMoveOrder,
  joinGroup,
  queueRecruitment,
  toggleFortifyOrder,
  transferMemberBetweenGroups,
} from './game/simulation'
import type {
  Difficulty,
  GameSettings,
  GameState,
  MapId,
  MapMode,
  ProvinceUpgradeId,
  UnitTypeId,
} from './game/types'
import {
  createSceneController,
  type OverlayRegistry,
  type SceneController,
  type SelectionBoxRect,
} from './render/scene'
import { AlertBanners } from './ui/AlertBanners'
import { BattlePanel } from './ui/BattlePanel'
import { EntityTooltip, type InspectedEntity } from './ui/EntityTooltip'
import { GroupsBar } from './ui/GroupsBar'
import { HowToPlayModal } from './ui/HowToPlayModal'
import { MapOverlays, type LootPopupItem, type PromotionPopupItem } from './ui/MapOverlays'
import { OptionsModal } from './ui/OptionsModal'
import { RadialMenu } from './ui/RadialMenu'
import { SetupModal } from './ui/SetupModal'
import { SquadRosterPanel } from './ui/SquadRosterPanel'
import { TitleScreen } from './ui/TitleScreen'
import { TopBar } from './ui/TopBar'

const SPEED_MS: Record<1 | 2 | 3 | 5, number> = {
  1: 650,
  2: 360,
  3: 200,
  5: 100,
}

export const App = () => {
  const [screen, setScreen] = useState<'title' | 'game'>('title')
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings())
  const [savedCampaign, setSavedCampaign] = useState<GameState | null>(() => loadSavedCampaign())
  const [completedMaps, setCompletedMaps] = useState<MapId[]>(() => loadCompletedMaps())
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [gameState, setGameState] = useState<GameState>(() => createDemoGameState(2048))
  const [selectedProvinceId, setSelectedProvinceId] = useState<string | null>(null)
  const [selectedSquadIds, setSelectedSquadIds] = useState<string[]>([])
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null)
  const [hoveredProvinceId, setHoveredProvinceId] = useState<string | null>(null)
  const [hoveredSquadIds, setHoveredSquadIds] = useState<string[] | null>(null)
  const [pinnedInspect, setPinnedInspect] = useState<InspectedEntity | null>(null)
  const [rosterProvinceId, setRosterProvinceId] = useState<string | null>(null)
  const [overlayRegistry, setOverlayRegistry] = useState<OverlayRegistry | null>(null)
  const [selectionBox, setSelectionBox] = useState<SelectionBoxRect | null>(null)
  const [lootPopups, setLootPopups] = useState<LootPopupItem[]>([])
  const [promotionPopups, setPromotionPopups] = useState<PromotionPopupItem[]>([])
  const [setupOpen, setSetupOpen] = useState(false)
  const [victoryDismissed, setVictoryDismissed] = useState(false)
  const [mapMode, setMapMode] = useState<MapMode>('political')
  const [muted, setMuted] = useState<boolean>(() => isSfxMuted())
  const [marchOrderArmed, setMarchOrderArmed] = useState(false)
  const [playerActionSeq, setPlayerActionSeq] = useState(0)

  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<SceneController | null>(null)
  const selectedSquadsRef = useRef<string[]>(selectedSquadIds)
  const marchOrderArmedRef = useRef<boolean>(marchOrderArmed)
  const stateRef = useRef<GameState>(gameState)
  const lastEventIdRef = useRef<string>(gameState.events[0]?.id ?? '')
  const lastWinnerRef = useRef<string | null>(gameState.winnerFactionId)
  const idleCycleIdxRef = useRef<number>(0)
  const cachedAlertsRef = useRef<GameAlert[]>([])
  const lastAlertKeyRef = useRef<string>('')

  const alertBucket =
    gameState.paused || gameState.speed <= 2 ? gameState.tick : Math.floor(gameState.tick / 6)
  const alertKey = `${gameState.paused ? 'p' : 'r'}:${gameState.speed}:${alertBucket}:${playerActionSeq}:${gameState.seed}:${Object.keys(gameState.battles).length}:${gameState.recruitmentQueue.length}`
  if (alertKey !== lastAlertKeyRef.current) {
    lastAlertKeyRef.current = alertKey
    cachedAlertsRef.current = computeAlerts(gameState)
  }
  const alerts = cachedAlertsRef.current

  selectedSquadsRef.current = selectedSquadIds
  marchOrderArmedRef.current = marchOrderArmed
  stateRef.current = gameState

  const dispatchArmedMarch = useCallback((targetProvinceId: string | undefined): boolean => {
    if (!targetProvinceId || !marchOrderArmedRef.current || selectedSquadsRef.current.length === 0) {
      return false
    }
    const squadsToMove = [...selectedSquadsRef.current]
    setMarchOrderArmed(false)
    setSelectedSquadIds([])
    setSelectedProvinceId(null)
    playSfx('march')
    setGameState((prev) => {
      let next = prev
      for (const sqId of squadsToMove) {
        const sq = next.squads[sqId]
        if (!sq || sq.factionId !== next.playerFactionId) continue
        next = issueMoveOrder(next, sqId, targetProvinceId)
      }
      return next
    })
    setPlayerActionSeq((n) => n + 1)
    return true
  }, [])

  const handleSelectSquad = useCallback(
    (squadId: string, additive: boolean) => {
      setPinnedInspect(null)
      const clickedProvId = stateRef.current.squads[squadId]?.provinceId
      if (dispatchArmedMarch(clickedProvId)) return
      playSfx('select_unit')
      setSelectedProvinceId(null)
      setSelectedSquadIds((prev) => {
        if (additive) {
          return prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
        }
        return [squadId]
      })
    },
    [dispatchArmedMarch],
  )

  const handleSelectSquadGroup = useCallback(
    (squadIds: string[], additive: boolean) => {
      setPinnedInspect(null)
      const clickedProvId =
        squadIds.length > 0 ? stateRef.current.squads[squadIds[0]]?.provinceId : undefined
      if (dispatchArmedMarch(clickedProvId)) return
      playSfx('select_unit')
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
    },
    [dispatchArmedMarch],
  )

  const handleSelectProvince = useCallback(
    (provinceId: string | null) => {
      setPinnedInspect(null)
      if (dispatchArmedMarch(provinceId ?? undefined)) return
      if (provinceId) playSfx('click')
      setMarchOrderArmed(false)
      setSelectedProvinceId(provinceId)
      setSelectedSquadIds([])
    },
    [dispatchArmedMarch],
  )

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
    setPlayerActionSeq((n) => n + 1)
  }, [])

  const handleToggleFortify = useCallback((squadIds: string[]) => {
    if (squadIds.length === 0) return
    playSfx('fortify')
    setGameState((prev) => {
      let next = prev
      for (const sqId of squadIds) {
        const sq = next.squads[sqId]
        if (!sq || sq.factionId !== next.playerFactionId) continue
        next = toggleFortifyOrder(next, sqId)
      }
      return next
    })
    setPlayerActionSeq((n) => n + 1)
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
        onLongPressProvince: (provId) =>
          setPinnedInspect({ kind: 'province', provinceId: provId, pinned: true }),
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
      screen === 'title' ? null : selectedProvinceId,
      screen === 'title' ? [] : selectedSquadIds,
      screen === 'title' ? null : selectedBattleId,
      mapMode,
      screen === 'title',
    )
  }, [gameState, selectedProvinceId, selectedSquadIds, selectedBattleId, mapMode, screen])

  useEffect(() => {
    setSelectedSquadIds((prev) => {
      const next = prev.filter((id) => Boolean(gameState.squads[id]))
      return next.length === prev.length ? prev : next
    })
    if (selectedBattleId && !gameState.battles[selectedBattleId]) {
      setSelectedBattleId(null)
    }
  }, [gameState.squads, gameState.battles, selectedBattleId])

  useEffect(() => {
    setMusicEnabled(settings.musicEnabled)
  }, [settings.musicEnabled])

  useEffect(() => {
    setMusicTrack(screen === 'title' ? 'title' : 'game')
  }, [screen])

  useEffect(() => {
    const unlock = () => unlockMusicAudio()
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      setMusicTrack('none')
    }
  }, [])

  useEffect(() => {
    if (screen === 'title') return
    const freshEvents: typeof gameState.events = []
    for (const evt of gameState.events) {
      if (evt.id === lastEventIdRef.current) break
      freshEvents.push(evt)
    }
    if (freshEvents.length === 0) return
    lastEventIdRef.current = freshEvents[0].id

    for (const evt of freshEvents.reverse()) {
      const involvesPlayer =
        evt.factionId === gameState.playerFactionId ||
        evt.previousOwnerId === gameState.playerFactionId

      if (evt.kind === 'truce_end') playSfx('warhorn')
      else if (evt.kind === 'promote' && evt.factionId === gameState.playerFactionId) {
        playSfx('promote')
      } else if (evt.kind === 'combat' && involvesPlayer) {
        playSfx('clash')
      } else if (evt.kind === 'conquest') {
        if (evt.factionId === gameState.playerFactionId) {
          playSfx('conquest')
        } else if (evt.previousOwnerId === gameState.playerFactionId) {
          playSfx('loss')
        }
      } else if ((evt.kind === 'retreat' || evt.kind === 'shatter') && involvesPlayer) {
        playSfx('retreat')
      } else if (evt.kind === 'recruit' && evt.factionId === gameState.playerFactionId) {
        playSfx('deploy')
      } else if (
        evt.kind === 'build' &&
        evt.factionId === gameState.playerFactionId &&
        evt.text.includes('completed')
      ) {
        playSfx('build')
      }

      if (evt.loot && evt.provinceId && evt.factionId === gameState.playerFactionId) {
        const popup: LootPopupItem = {
          id: evt.id,
          provinceId: evt.provinceId,
          reward: evt.loot,
        }
        setLootPopups((prev) => [...prev, popup])
        window.setTimeout(() => {
          setLootPopups((prev) => prev.filter((item) => item.id !== popup.id))
        }, 2800)
      }

      if (
        evt.kind === 'promote' &&
        evt.provinceId &&
        evt.promotedName &&
        evt.promotedStars &&
        evt.factionId === gameState.playerFactionId
      ) {
        const promo: PromotionPopupItem = {
          id: evt.id,
          provinceId: evt.provinceId,
          squadId: evt.promotedSquadId,
          name: evt.promotedName,
          stars: evt.promotedStars,
        }
        setPromotionPopups((prev) => [...prev, promo])
        window.setTimeout(() => {
          setPromotionPopups((prev) => prev.filter((item) => item.id !== promo.id))
        }, 3000)
      }
    }
  }, [gameState.events, gameState.playerFactionId, screen])

  useEffect(() => {
    if (screen !== 'game') return
    if (gameState.winnerFactionId && gameState.winnerFactionId !== lastWinnerRef.current) {
      lastWinnerRef.current = gameState.winnerFactionId
      playSfx(
        gameState.winnerFactionId === gameState.playerFactionId ? 'victory' : 'defeat',
      )
    } else if (!gameState.winnerFactionId) {
      lastWinnerRef.current = null
    }
    if (gameState.winnerFactionId === gameState.playerFactionId) {
      setCompletedMaps(markMapCompleted(gameState.mapId))
    }
    if (gameState.tick > 0 && (gameState.paused || gameState.tick % 12 === 0)) {
      saveCampaign(gameState)
      setSavedCampaign(gameState)
    }
  }, [gameState, screen])

  useEffect(() => {
    if (screen === 'title' && gameState.winnerFactionId) {
      const nextSeed = ((gameState.seed + 137) % 8999) + 1000
      const freshDemo = createDemoGameState(nextSeed)
      setGameState(freshDemo)
      mountScene(freshDemo)
      return
    }
    if (gameState.paused || gameState.winnerFactionId) return
    const timer = window.setInterval(() => {
      setGameState((prev) => (prev.paused ? prev : advanceTick(prev)))
    }, screen === 'title' ? 280 : SPEED_MS[gameState.speed])
    return () => window.clearInterval(timer)
  }, [gameState.paused, gameState.speed, gameState.winnerFactionId, gameState.seed, screen, mountScene])

  useEffect(() => {
    if (screen === 'title') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'Space') {
        e.preventDefault()
        playSfx('click')
        setGameState((prev) => ({ ...prev, paused: !prev.paused }))
      } else if (e.key === '1') {
        playSfx('click')
        setGameState((prev) => ({ ...prev, speed: 1 }))
      } else if (e.key === '2') {
        playSfx('click')
        setGameState((prev) => ({ ...prev, speed: 2 }))
      } else if (e.key === '3') {
        playSfx('click')
        setGameState((prev) => ({ ...prev, speed: 3 }))
      } else if (e.key === '4') {
        playSfx('click')
        setGameState((prev) => ({ ...prev, speed: 5 }))
      } else if (e.key.toLowerCase() === 'm') {
        playSfx('page')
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
          playSfx('select_unit')
          setSelectedProvinceId(null)
          setSelectedSquadIds([pick.id])
          controllerRef.current?.focusPosition(getSquadWorldPosition(pick, s.provinces))
        }
      } else if (e.key === 'Escape') {
        setSetupOpen(false)
        setOptionsOpen(false)
        setHelpOpen(false)
        setRosterProvinceId(null)
        setPinnedInspect(null)
        setSelectedBattleId(null)
        setSelectedProvinceId(null)
        setSelectedSquadIds([])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen])

  const handleFormGroup = (provinceId: string) => {
    playSfx('group')
    const cur = stateRef.current
    const next = formGroupFromFreeUnits(cur, cur.playerFactionId, provinceId)
    if (next === cur) return
    setGameState(next)
    if (!selectedProvinceId) {
      const createdId = Object.keys(next.squads).find((id) => !cur.squads[id])
      if (createdId) setSelectedSquadIds([createdId])
    }
    setPlayerActionSeq((n) => n + 1)
  }

  const handleJoinGroup = (soloSquadId: string, targetGroupId: string) => {
    playSfx('group')
    setGameState((prev) => joinGroup(prev, soloSquadId, targetGroupId))
    if (!selectedProvinceId) {
      setSelectedSquadIds((prev) => {
        if (prev.length > 1) {
          const remaining = prev.filter((id) => id !== soloSquadId)
          return remaining.includes(targetGroupId) ? remaining : [...remaining, targetGroupId]
        }
        return [targetGroupId]
      })
    }
    setPlayerActionSeq((n) => n + 1)
  }

  const handleGatherIntoGroup = (groupId: string) => {
    playSfx('group')
    setGameState((prev) => gatherFreeUnitsIntoGroup(prev, groupId))
    setPlayerActionSeq((n) => n + 1)
  }

  const handleDetachMember = (groupId: string, memberId: string) => {
    playSfx('click')
    setGameState((prev) => detachMemberFromGroup(prev, groupId, memberId))
    setPlayerActionSeq((n) => n + 1)
  }

  const handleTransferMember = (fromGroupId: string, memberId: string, toGroupId: string) => {
    playSfx('group')
    setGameState((prev) => transferMemberBetweenGroups(prev, fromGroupId, memberId, toGroupId))
    setPlayerActionSeq((n) => n + 1)
  }

  const handleQueueRecruitment = (unitType: UnitTypeId, provinceId: string) => {
    playRecruitSfx(unitType)
    setGameState((prev) => queueRecruitment(prev, prev.playerFactionId, unitType, provinceId))
    setPlayerActionSeq((n) => n + 1)
  }

  const handleBuildUpgrade = (provinceId: string, upgradeId: ProvinceUpgradeId) => {
    playSfx('build')
    setGameState((prev) =>
      buildProvinceUpgrade(prev, prev.playerFactionId, provinceId, upgradeId),
    )
    setPlayerActionSeq((n) => n + 1)
  }

  const handleClickAlert = useCallback((alert: GameAlert) => {
    playSfx('click')
    const s = stateRef.current
    if (alert.id === 'idle' && alert.squadIds && alert.squadIds.length > 0) {
      const pickId = alert.squadIds[idleCycleIdxRef.current % alert.squadIds.length]
      idleCycleIdxRef.current += 1
      const sq = s.squads[pickId]
      if (sq) {
        setSelectedProvinceId(null)
        setSelectedSquadIds([sq.id])
        controllerRef.current?.focusPosition(getSquadWorldPosition(sq, s.provinces))
      }
      return
    }
    if (alert.battleId && s.battles[alert.battleId]) {
      setSelectedBattleId(alert.battleId)
      controllerRef.current?.focusPosition(s.battles[alert.battleId].position)
      return
    }
    if (alert.squadIds && alert.squadIds.length > 0) {
      const firstSq = s.squads[alert.squadIds[0]]
      setSelectedProvinceId(null)
      setSelectedSquadIds(alert.squadIds)
      if (firstSq) {
        controllerRef.current?.focusPosition(getSquadWorldPosition(firstSq, s.provinces))
      }
      return
    }
    if (alert.provinceId && s.provinces[alert.provinceId]) {
      setSelectedSquadIds([])
      setSelectedProvinceId(alert.provinceId)
      controllerRef.current?.focusPosition(s.provinces[alert.provinceId].center)
    }
  }, [])

  const handleToggleMute = () => {
    const next = !muted
    setMuted(next)
    setSfxMuted(next)
  }

  const handleChangeSettings = (next: GameSettings) => {
    setSettings(next)
    saveGameSettings(next)
    if (screen === 'game') {
      setGameState((prev) => ({ ...prev, settings: next }))
    }
  }

  const handleStartCampaign = (
    seed: number,
    difficulty: Difficulty,
    mapId: MapId = 'crownreach',
  ) => {
    playSfx('conquest')
    const fresh = createInitialGameState(seed, difficulty, undefined, settings, mapId)
    lastEventIdRef.current = fresh.events[0]?.id ?? ''
    lastWinnerRef.current = null
    setGameState(fresh)
    saveCampaign(fresh)
    setSavedCampaign(fresh)
    setSelectedProvinceId(null)
    setSelectedSquadIds([])
    setSelectedBattleId(null)
    setSetupOpen(false)
    setRosterProvinceId(null)
    setPinnedInspect(null)
    setOptionsOpen(false)
    setVictoryDismissed(false)
    setScreen('game')
    mountScene(fresh)
  }

  const handleContinueCampaign = () => {
    if (!savedCampaign) return
    playSfx('click')
    const resumed: GameState = {
      ...savedCampaign,
      constructionQueue: savedCampaign.constructionQueue ?? [],
      paused: true,
      settings,
    }
    lastEventIdRef.current = resumed.events[0]?.id ?? ''
    lastWinnerRef.current = resumed.winnerFactionId
    setGameState(resumed)
    setSelectedProvinceId(null)
    setSelectedSquadIds([])
    setSelectedBattleId(null)
    setSetupOpen(false)
    setRosterProvinceId(null)
    setPinnedInspect(null)
    setOptionsOpen(false)
    setVictoryDismissed(false)
    setScreen('game')
    mountScene(resumed)
  }

  const handleReturnToTitle = () => {
    playSfx('click')
    saveCampaign(gameState)
    setSavedCampaign({ ...gameState, paused: true })
    setSetupOpen(false)
    setRosterProvinceId(null)
    setPinnedInspect(null)
    setOptionsOpen(false)
    setSelectedProvinceId(null)
    setSelectedSquadIds([])
    setSelectedBattleId(null)
    setMarchOrderArmed(false)
    const demo = createDemoGameState(Math.floor(Math.random() * 8000) + 1000)
    setGameState(demo)
    setScreen('title')
    mountScene(demo)
  }

  return (
    <div className="game-shell">
      <div ref={canvasHostRef} className="canvas-host" />
      {settings.tiltShift && <div className="tilt-shift-overlay" />}

      {screen === 'title' ? (
        <TitleScreen
          savedCampaign={savedCampaign}
          completedMaps={completedMaps}
          settings={settings}
          onContinue={handleContinueCampaign}
          onStartNewGame={handleStartCampaign}
          onChangeSettings={handleChangeSettings}
        />
      ) : (
        <>

      {selectionBox && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(selectionBox.x1, selectionBox.x2),
            top: Math.min(selectionBox.y1, selectionBox.y2),
            width: Math.abs(selectionBox.x2 - selectionBox.x1),
            height: Math.abs(selectionBox.y2 - selectionBox.y1),
            border: '1.5px solid #4ade80',
            background: 'rgba(74, 222, 128, 0.14)',
            pointerEvents: 'none',
            zIndex: 40,
          }}
        />
      )}

      <MapOverlays
        state={gameState}
        overlayRegistry={overlayRegistry}
        selectedProvinceId={selectedProvinceId}
        selectedSquadIds={selectedSquadIds}
        marchOrderArmed={marchOrderArmed}
        hoveredProvinceId={hoveredProvinceId}
        lootPopups={lootPopups}
        promotionPopups={promotionPopups}
        onSelectSquadGroup={handleSelectSquadGroup}
        onSelectBattle={handleSelectBattle}
        onHoverSquads={setHoveredSquadIds}
        onLongPressSquads={(ids) =>
          setPinnedInspect({ kind: 'squads', squadIds: ids, pinned: true })
        }
      />

      <RadialMenu
        state={gameState}
        overlayRegistry={overlayRegistry}
        selectedProvinceId={selectedProvinceId}
        selectedSquadIds={selectedSquadIds}
        marchOrderArmed={marchOrderArmed}
        onToggleMarchMode={() => {
          playSfx('click')
          setMarchOrderArmed((prev) => !prev)
        }}
        onToggleFortify={handleToggleFortify}
        onCancelMove={(ids) => {
          playSfx('halt')
          setGameState((prev) => ids.reduce((s, id) => cancelMoveOrder(s, id), prev))
          setPlayerActionSeq((n) => n + 1)
        }}
        onSelectBattle={handleSelectBattle}
        onFormGroup={handleFormGroup}
        onJoinGroup={handleJoinGroup}
        onGatherIntoGroup={handleGatherIntoGroup}
        onBuildUpgrade={handleBuildUpgrade}
        onQueueRecruitment={handleQueueRecruitment}
        onOpenRoster={(provId) => {
          playSfx('page')
          setRosterProvinceId(provId)
        }}
      />

      <TopBar
        state={gameState}
        mapMode={mapMode}
        muted={muted}
        setupOpen={setupOpen}
        onToggleMapMode={() => {
          playSfx('page')
          setMapMode((prev) => (prev === 'political' ? 'terrain' : 'political'))
        }}
        onToggleMute={handleToggleMute}
        onTogglePause={() => {
          playSfx('click')
          setGameState((prev) => ({ ...prev, paused: !prev.paused }))
        }}
        onSetSpeed={(speed) => {
          playSfx('click')
          setGameState((prev) => ({ ...prev, speed }))
        }}
        onOpenSetup={() => {
          playSfx('page')
          setSetupOpen((prev) => !prev)
        }}
      />

      <AlertBanners alerts={alerts} onClickAlert={handleClickAlert} />

      <EntityTooltip
        state={gameState}
        entity={
          pinnedInspect ??
          (hoveredSquadIds && hoveredSquadIds.length > 0
            ? { kind: 'squads', squadIds: hoveredSquadIds }
            : hoveredProvinceId
              ? { kind: 'province', provinceId: hoveredProvinceId }
              : null)
        }
        onDismiss={() => setPinnedInspect(null)}
      />

      <GroupsBar
        state={gameState}
        selectedSquadIds={selectedSquadIds}
        onSelectSquad={handleSelectSquad}
        onFocusPosition={(pos) => controllerRef.current?.focusPosition(pos)}
      />

      {selectedBattleId && (
        <BattlePanel
          state={gameState}
          battleId={selectedBattleId}
          onClose={() => setSelectedBattleId(null)}
        />
      )}

      {rosterProvinceId && (
        <div className="modal-backdrop" onClick={() => setRosterProvinceId(null)}>
          <div
            className="panel"
            style={{ width: 'min(360px, 92vw)', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header">
              <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: '#fef08a' }}>
                {gameState.provinces[rosterProvinceId]?.name} · Unit Roster
              </div>
              <button className="btn" style={{ padding: '3px 8px' }} onClick={() => setRosterProvinceId(null)}>
                ✕
              </button>
            </div>
            <div style={{ padding: 10, overflowY: 'auto' }}>
              <SquadRosterPanel
                provinceId={rosterProvinceId}
                squads={Object.values(gameState.squads).filter(
                  (s) => s.provinceId === rosterProvinceId,
                )}
                playerFactionId={gameState.playerFactionId}
                onSelectSquad={(id, additive) => {
                  handleSelectSquad(id, additive)
                  setRosterProvinceId(null)
                }}
                onFormGroup={handleFormGroup}
                onJoinGroup={handleJoinGroup}
                onGatherIntoGroup={handleGatherIntoGroup}
                onDetachMember={handleDetachMember}
                onTransferMember={handleTransferMember}
              />
            </div>
          </div>
        </div>
      )}

      <button
        className={`btn mobile-pause-toggle ${gameState.paused ? 'btn-gold' : 'btn-active'}`}
        onClick={() => {
          playSfx('click')
          setGameState((prev) => ({ ...prev, paused: !prev.paused }))
        }}
        aria-label={gameState.paused ? 'Play' : 'Pause'}
      >
        {gameState.paused ? '▶ Play' : '⏸ Pause'}
      </button>

      {setupOpen && (
        <SetupModal
          currentDifficulty={gameState.difficulty}
          currentMapId={gameState.mapId}
          currentSeed={gameState.seed}
          completedMaps={completedMaps}
          onStartCampaign={handleStartCampaign}
          onOpenOptions={() => {
            playSfx('page')
            setSetupOpen(false)
            setOptionsOpen(true)
          }}
          onOpenHelp={() => {
            playSfx('page')
            setSetupOpen(false)
            setHelpOpen(true)
          }}
          onReturnToTitle={handleReturnToTitle}
          onClose={() => setSetupOpen(false)}
        />
      )}

      {optionsOpen && (
        <OptionsModal
          settings={settings}
          onChange={handleChangeSettings}
          onClose={() => setOptionsOpen(false)}
        />
      )}

      {helpOpen && <HowToPlayModal onClose={() => setHelpOpen(false)} />}

      {gameState.winnerFactionId && !victoryDismissed && (
        <div className="modal-backdrop">
          <div className="panel" style={{ padding: 26, textAlign: 'center', maxWidth: 440 }}>
            <div className="font-display" style={{ fontSize: 24, color: '#fef08a', marginBottom: 6 }}>
              {gameState.winnerFactionId === gameState.playerFactionId ? 'Victory!' : 'Defeat'}
            </div>
            <div style={{ marginBottom: 16, color: '#d6cbb8' }}>
              {gameState.factions[gameState.winnerFactionId].name} has achieved supremacy over the realm in {Math.floor((gameState.tick * 4) / 24) + 1} days!
            </div>
            <div
              className="wc3-well"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                marginBottom: 18,
                padding: 10,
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
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button
                className="btn btn-gold"
                onClick={() => {
                  setVictoryDismissed(true)
                  setSetupOpen(true)
                }}
              >
                Begin New Match
              </button>
              <button className="btn" onClick={() => setVictoryDismissed(true)}>
                Inspect Map
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
