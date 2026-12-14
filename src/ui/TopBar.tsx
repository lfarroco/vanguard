import type { GameState, RealmStance } from '../game/types'
import { STANCE_DEFINITIONS, TERRAIN_MODIFIERS } from '../game/units'
import { FactionShield } from './FactionFlag'
import { Tooltip } from './Tooltip'

type TopBarProps = {
  state: GameState
  muted: boolean
  activeDrawer: 'templates' | 'recruit' | 'setup' | null
  onToggleMute: () => void
  onTogglePause: () => void
  onSetSpeed: (speed: 1 | 2 | 3 | 5) => void
  onCycleStance: (next: RealmStance) => void
  onOpenTemplates: () => void
  onOpenRecruit: () => void
  onOpenSetup: () => void
}

const STANCE_ORDER: RealmStance[] = ['balanced', 'vanguard', 'bulwark', 'arcane']

const formatDate = (tick: number): string => {
  const totalHours = tick * 4
  const day = Math.floor(totalHours / 24) + 1
  const hour = totalHours % 24
  const year = 1042 + Math.floor((day - 1) / 365)
  const dayOfYear = ((day - 1) % 365) + 1
  return `Y${year} · Day ${dayOfYear} · ${String(hour).padStart(2, '0')}:00`
}

export const TopBar = ({
  state,
  muted,
  activeDrawer,
  onToggleMute,
  onTogglePause,
  onSetSpeed,
  onCycleStance,
  onOpenTemplates,
  onOpenRecruit,
  onOpenSetup,
}: TopBarProps) => {
  const player = state.factions[state.playerFactionId]
  const enemy = state.factions.ironhold
  const passableProvs = Object.values(state.provinces).filter(
    (p) => !TERRAIN_MODIFIERS[p.terrain].isImpassable,
  )
  const ownedProvs = passableProvs.filter((p) => p.ownerId === state.playerFactionId)
  const enemyProvs = passableProvs.filter((p) => p.ownerId === 'ironhold')
  const enemyProvCount = enemyProvs.length
  const totalControlled = Math.max(1, ownedProvs.length + enemyProvCount)
  const playerShare = Math.round((ownedProvs.length / totalControlled) * 100)
  const truceTicksLeft = Math.max(0, state.truceEndTick - state.tick)
  const truceDaysLeft = Math.ceil((truceTicksLeft * 4) / 24)
  const inTruce = truceTicksLeft > 0
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )
  const activeBattles = Object.keys(state.battles).length

  const stanceDef = STANCE_DEFINITIONS[player.stance]
  const nextStance =
    STANCE_ORDER[(STANCE_ORDER.indexOf(player.stance) + 1) % STANCE_ORDER.length]

  const goldIncome = ownedProvs.reduce((s, p) => s + p.goldIncome + (p.hasMarket ? 6 : 0), 0)
  const manaIncome = Math.round(
    ownedProvs.reduce((s, p) => s + p.manaIncome + (p.hasSpire ? 6 : 0), 0) *
      stanceDef.manaIncomeMult,
  )
  const manpowerIncome = ownedProvs.reduce((s, p) => s + p.manpowerIncome + (p.hasMarket ? 6 : 0), 0)

  const speeds: Array<1 | 2 | 3 | 5> = [1, 2, 3, 5]

  return (
    <div className="panel top-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <FactionShield factionId={player.id} size={32} />
        <div>
          <div className="font-display" style={{ fontSize: 13, fontWeight: 700, color: '#fef08a' }}>
            {player.name}
          </div>
          <Tooltip
            title="War Balance"
            body={`${player.name} holds ${ownedProvs.length} provinces vs ${enemy.name}'s ${enemyProvCount}. Capture the enemy Capital Castle or control 72% of the realm to win.`}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#60a5fa' }}>{ownedProvs.length}</span>
              <div
                style={{
                  width: 82,
                  height: 6,
                  borderRadius: 999,
                  overflow: 'hidden',
                  display: 'flex',
                  background: enemy.color,
                  border: '1px solid rgba(255,255,255,0.18)',
                }}
              >
                <div style={{ width: `${playerShare}%`, background: player.color, transition: 'width 0.25s' }} />
              </div>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#f87171' }}>{enemyProvCount}</span>
              <span style={{ fontSize: 10, color: '#94a3b8' }}>
                · {playerSquads.length} Sq{activeBattles > 0 ? ` · ${activeBattles} ⚔` : ''}
              </span>
            </div>
          </Tooltip>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <Tooltip title="Royal Treasury" body={`+${goldIncome} Gold every 6 ticks from your ${ownedProvs.length} provinces. Used to raise squads.`}>
          <div className="resource-pill">
            <span style={{ color: '#facc15' }}>●</span>
            <strong style={{ color: '#fef08a' }}>{player.gold}</strong>
            <span style={{ color: '#4ade80', fontSize: 11 }}>+{goldIncome}</span>
          </div>
        </Tooltip>
        <Tooltip title="Arcane Mana" body={`+${manaIncome} Mana every 6 ticks. Required to train Arcane Mages, Paladins, and enchanted siege engines.`}>
          <div className="resource-pill">
            <span style={{ color: '#c084fc' }}>✦</span>
            <strong style={{ color: '#e9d5ff' }}>{player.mana}</strong>
            <span style={{ color: '#c084fc', fontSize: 11 }}>+{manaIncome}</span>
          </div>
        </Tooltip>
        <Tooltip title="Manpower Reserve" body={`+${manpowerIncome} Manpower every 6 ticks. Used to raise new squads and reinforce damaged ones while idle.`}>
          <div className="resource-pill">
            <span style={{ color: '#38bdf8' }}>⚔</span>
            <strong style={{ color: '#e0f2fe' }}>{player.manpower}</strong>
            <span style={{ color: '#38bdf8', fontSize: 11 }}>+{manpowerIncome}</span>
          </div>
        </Tooltip>

        <Tooltip
          title={`War Stance: ${stanceDef.name}`}
          body={`${stanceDef.summary} Click to switch to ${STANCE_DEFINITIONS[nextStance].name}.`}
        >
          <button
            className={`btn ${player.stance !== 'balanced' ? 'btn-active' : ''}`}
            onClick={() => onCycleStance(nextStance)}
          >
            {stanceDef.icon} {stanceDef.name}
          </button>
        </Tooltip>

        <Tooltip title="Formation Designer" body="Design and customize 3×3 squad templates with Footmen, Knights, Archers, Mages, Paladins, Trebuchets, and flying Gryphon Riders.">
          <button
            className={`btn ${activeDrawer === 'templates' ? 'btn-active' : 'btn-gold'}`}
            onClick={onOpenTemplates}
          >
            ❖ Formations
          </button>
        </Tooltip>
        <Tooltip title="Recruitment & Queue" body="Train new squads from your templates and deploy them into any owned province.">
          <button
            className={`btn ${activeDrawer === 'recruit' ? 'btn-active' : ''}`}
            onClick={onOpenRecruit}
          >
            ✚ Recruit ({state.recruitmentQueue.filter((r) => r.factionId === state.playerFactionId).length})
          </button>
        </Tooltip>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Tooltip
          title={inTruce ? 'Buildup Truce Active' : 'Total War'}
          body={
            inTruce
              ? `Valoria and Ironhold cannot attack each other for ${truceDaysLeft} more days (${truceTicksLeft} ticks). Clear Neutral Creep Camps for loot, seize Control Points, and raise your army!`
              : 'The truce has ended! Invade Ironhold territory and capture Obsidian Gate to win.'
          }
        >
          <div
            style={{
              padding: '5px 9px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 700,
              border: inTruce
                ? '1px solid rgba(56,189,248,0.55)'
                : '1px solid rgba(239,68,68,0.7)',
              background: inTruce ? 'rgba(14,116,144,0.35)' : 'rgba(153,27,27,0.55)',
              color: inTruce ? '#bae6fd' : '#fecaca',
              whiteSpace: 'nowrap',
            }}
          >
            {inTruce ? `🕊 Truce · ${truceDaysLeft}d` : '⚔ AT WAR'}
          </div>
        </Tooltip>

        <div
          style={{
            padding: '5px 10px',
            borderRadius: 6,
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(212,175,55,0.28)',
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 600,
            color: state.paused ? '#f87171' : '#f8fafc',
            minWidth: 152,
            textAlign: 'center',
          }}
        >
          {formatDate(state.tick)}
        </div>

        <Tooltip title="Pause / Resume" body="Toggle simulation clock (Hotkey: Space).">
          <button
            className={`btn ${state.paused ? 'btn-gold' : ''}`}
            onClick={onTogglePause}
          >
            {state.paused ? '▶ Play' : '❚❚ Pause'}
          </button>
        </Tooltip>

        <div style={{ display: 'flex', gap: 3 }}>
          {speeds.map((sp, i) => (
            <Tooltip key={sp} title={`Speed ${sp}x`} body={`Run simulation at ${sp}× speed (Hotkey: ${i + 1}).`}>
              <button
                className={`btn ${state.speed === sp ? 'btn-active' : ''}`}
                style={{ padding: '5px 8px', minWidth: 30 }}
                onClick={() => onSetSpeed(sp)}
              >
                {sp}x
              </button>
            </Tooltip>
          ))}
        </div>

        <Tooltip title={muted ? 'Unmute Audio' : 'Mute Audio'} body="Toggle synthesized tabletop sound effects.">
          <button className="btn" style={{ padding: '5px 8px' }} onClick={onToggleMute}>
            {muted ? '🔇' : '🔊'}
          </button>
        </Tooltip>

        <Tooltip title="New Campaign Setup" body="Choose difficulty, map seed, or restart the war.">
          <button
            className={`btn ${activeDrawer === 'setup' ? 'btn-active' : ''}`}
            onClick={onOpenSetup}
          >
            ↻
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
