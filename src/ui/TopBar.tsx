import { useEffect, useState } from 'react'
import { computeFactionUpkeep } from '../game/simulation'
import type { GameState, RealmStance } from '../game/types'
import { STANCE_DEFINITIONS, TERRAIN_MODIFIERS } from '../game/units'
import { GameIcon, stanceIconId } from './GameIcon'
import { Tooltip } from './Tooltip'

type TopBarProps = {
  state: GameState
  muted: boolean
  activeDrawer: 'templates' | 'forces' | 'log' | 'setup' | null
  onToggleMute: () => void
  onTogglePause: () => void
  onSetSpeed: (speed: 1 | 2 | 3 | 5) => void
  onCycleStance: (next: RealmStance) => void
  onOpenTemplates: () => void
  onOpenForces: () => void
  onOpenLog: () => void
  onOpenSetup: () => void
}

const STANCE_ORDER: RealmStance[] = ['balanced', 'vanguard', 'bulwark', 'arcane']

export const TopBar = ({
  state,
  muted,
  activeDrawer,
  onToggleMute,
  onTogglePause,
  onSetSpeed,
  onCycleStance,
  onOpenTemplates,
  onOpenForces,
  onOpenLog,
  onOpenSetup,
}: TopBarProps) => {
  const player = state.factions[state.playerFactionId]
  const enemy = state.factions.ironhold
  const passableProvs = Object.values(state.provinces).filter(
    (p) => !TERRAIN_MODIFIERS[p.terrain].isImpassable,
  )
  const ownedProvs = passableProvs.filter((p) => p.ownerId === state.playerFactionId)
  const enemyProvCount = passableProvs.filter((p) => p.ownerId === 'ironhold').length
  const totalHours = state.tick * 4
  const day = Math.floor(totalHours / 24) + 1
  const hour = totalHours % 24
  const isDaytime = hour >= 6 && hour < 18

  const truceTicksLeft = Math.max(0, state.truceEndTick - state.tick)
  const truceDaysLeft = Math.ceil((truceTicksLeft * 4) / 24)
  const inTruce = truceTicksLeft > 0

  const stanceDef = STANCE_DEFINITIONS[player.stance]
  const nextStance =
    STANCE_ORDER[(STANCE_ORDER.indexOf(player.stance) + 1) % STANCE_ORDER.length]

  const upkeep = computeFactionUpkeep(state.playerFactionId, state)
  const grossGold = ownedProvs.reduce((s, p) => s + p.goldIncome + (p.hasMarket ? 6 : 0), 0)
  const grossMana = Math.round(
    ownedProvs.reduce((s, p) => s + p.manaIncome + (p.hasSpire ? 6 : 0), 0) *
      stanceDef.manaIncomeMult,
  )
  const goldIncome = grossGold - upkeep.gold
  const manaIncome = grossMana - upkeep.mana
  const manpowerIncome = ownedProvs.reduce(
    (s, p) => s + p.manpowerIncome + (p.hasMarket ? 3 : 0),
    0,
  )
  const playerSquadCount = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  ).length

  const speeds: Array<1 | 2 | 3 | 5> = [1, 2, 3, 5]
  const [isFullscreen, setIsFullscreen] = useState(false)
  const canFullscreen =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function'

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const handleToggleFullscreen = () => {
    if (!canFullscreen) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void document.documentElement.requestFullscreen()
    }
  }

  return (
    <>
      <div className="wc3-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Tooltip title="Campaign Menu" body="Choose difficulty, map seed, or restart the campaign.">
            <button
              className={`btn wc3-top-btn ${activeDrawer === 'setup' ? 'btn-active' : ''}`}
              onClick={onOpenSetup}
            >
              Menu
            </button>
          </Tooltip>

          <Tooltip title="Formation Designer" body="Design and customize 3×3 medieval squad templates.">
            <button
              className={`btn wc3-top-btn ${activeDrawer === 'templates' ? 'btn-active' : ''}`}
              onClick={onOpenTemplates}
            >
              <GameIcon id="formations" size={18} /> Formations
            </button>
          </Tooltip>

          <Tooltip title="Active Forces" body="Open a list of all your squads to inspect, select, or jump to them.">
            <button
              className={`btn wc3-top-btn ${activeDrawer === 'forces' ? 'btn-active' : ''}`}
              onClick={onOpenForces}
            >
              <GameIcon id="manpower" size={18} /> Forces ({playerSquadCount})
            </button>
          </Tooltip>

          <Tooltip title="Chronicle Log" body="View recent battles, camp bounties, conquests, and retreats.">
            <button
              className={`btn wc3-top-btn ${activeDrawer === 'log' ? 'btn-active' : ''}`}
              onClick={onOpenLog}
            >
              Log
            </button>
          </Tooltip>

          <Tooltip
            title={`War Stance: ${stanceDef.name}`}
            body={`${stanceDef.summary} Click to cycle to ${STANCE_DEFINITIONS[nextStance].name}.`}
          >
            <button
              className={`btn wc3-top-btn ${player.stance !== 'balanced' ? 'btn-active' : ''}`}
              onClick={() => onCycleStance(nextStance)}
            >
              <GameIcon id={stanceIconId(player.stance)} size={18} /> {stanceDef.name}
            </button>
          </Tooltip>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {player.hasDragonbane && (
            <Tooltip title="Dragonbane Blessing" body="Elder Dragon slain! All squads gain +15% Attack and +15% Breakthrough.">
              <div className="resource-pill" style={{ borderColor: '#f59e0b', padding: '2px 5px' }}>
                <GameIcon id="dragon" size={20} />
              </div>
            </Tooltip>
          )}
          <Tooltip
            title="Royal Treasury"
            body={`Income +${grossGold}g · Army Upkeep -${upkeep.gold}g = Net ${goldIncome >= 0 ? '+' : ''}${goldIncome}g every 6 ticks.`}
          >
            <div className="resource-pill">
              <GameIcon id="gold" size={22} />
              <strong style={{ color: '#fef08a' }}>{player.gold}</strong>
              <span style={{ color: goldIncome >= 0 ? '#4ade80' : '#f87171', fontSize: 10 }}>
                {goldIncome >= 0 ? `+${goldIncome}` : goldIncome}
              </span>
            </div>
          </Tooltip>

          <Tooltip
            title="Arcane Mana"
            body={`Income +${grossMana}✦ · Army/Stance Upkeep -${upkeep.mana}✦ = Net ${manaIncome >= 0 ? '+' : ''}${manaIncome}✦ every 6 ticks.`}
          >
            <div className="resource-pill">
              <GameIcon id="mana" size={22} />
              <strong style={{ color: '#e9d5ff' }}>{player.mana}</strong>
              <span style={{ color: manaIncome >= 0 ? '#c084fc' : '#f87171', fontSize: 10 }}>
                {manaIncome >= 0 ? `+${manaIncome}` : manaIncome}
              </span>
            </div>
          </Tooltip>

          <Tooltip title="Manpower Reserve" body={`+${manpowerIncome} Manpower every 6 ticks.`}>
            <div className="resource-pill">
              <GameIcon id="manpower" size={22} />
              <strong style={{ color: '#e0f2fe' }}>{player.manpower}</strong>
              <span style={{ color: '#38bdf8', fontSize: 10 }}>+{manpowerIncome}</span>
            </div>
          </Tooltip>

          <Tooltip
            title="Realm Territories"
            body={`${player.name}: ${ownedProvs.length} provinces vs ${enemy.name}: ${enemyProvCount} provinces.`}
          >
            <div className="resource-pill">
              <span style={{ color: '#60a5fa', fontWeight: 800 }}>{ownedProvs.length}</span>
              <span style={{ color: '#94a3b8' }}>:</span>
              <span style={{ color: '#f87171', fontWeight: 800 }}>{enemyProvCount}</span>
            </div>
          </Tooltip>

          <button
            className={`btn wc3-top-btn icon-only ${state.paused ? 'btn-active' : ''}`}
            onClick={onTogglePause}
          >
            {state.paused ? '▶' : '❚❚'}
          </button>

          <div style={{ display: 'flex', gap: 2 }}>
            {speeds.map((sp) => (
              <button
                key={sp}
                className={`btn wc3-top-btn icon-only ${state.speed === sp ? 'btn-active' : ''}`}
                onClick={() => onSetSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>

          <button className="btn wc3-top-btn icon-only" onClick={onToggleMute}>
            {muted ? '🔇' : '🔊'}
          </button>

          {canFullscreen && (
            <Tooltip title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'} body="Toggle fullscreen view.">
              <button
                className={`btn wc3-top-btn icon-only ${isFullscreen ? 'btn-active' : ''}`}
                onClick={handleToggleFullscreen}
              >
                ⛶
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      <Tooltip
        title={inTruce ? 'Buildup Truce Active' : 'Total War'}
        body={
          inTruce
            ? `Day ${day}, ${String(hour).padStart(2, '0')}:00. Truce ends in ${truceDaysLeft} days. Clear Neutral Camps for loot and seize Control Points!`
            : `Day ${day}, ${String(hour).padStart(2, '0')}:00. Full war! Capture Obsidian Gate or 72% of the realm to win.`
        }
      >
        <div className="wc3-clock-medallion">
          <GameIcon id={isDaytime ? 'sun' : 'moon'} size={28} rounded={99} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}>
            <span className="font-display" style={{ fontSize: 11.5, fontWeight: 700, color: '#fef08a' }}>
              Day {day} · {String(hour).padStart(2, '0')}:00
            </span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                color: inTruce ? '#7dd3fc' : '#f87171',
                letterSpacing: '0.04em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <GameIcon id={inTruce ? 'truce' : 'war'} size={15} rounded={2} />
              {inTruce ? `TRUCE · ${truceDaysLeft}D` : 'AT WAR'}
            </span>
          </div>
        </div>
      </Tooltip>
    </>
  )
}
