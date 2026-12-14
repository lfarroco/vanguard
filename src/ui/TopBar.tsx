import type { GameState } from '../game/types'
import { Tooltip } from './Tooltip'

type TopBarProps = {
  state: GameState
  onTogglePause: () => void
  onSetSpeed: (speed: 1 | 2 | 3 | 5) => void
  onOpenTemplates: () => void
  onOpenRecruit: () => void
  onRestart: () => void
}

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
  onTogglePause,
  onSetSpeed,
  onOpenTemplates,
  onOpenRecruit,
  onRestart,
}: TopBarProps) => {
  const player = state.factions[state.playerFactionId]
  const enemy = state.factions.ironhold
  const ownedProvs = Object.values(state.provinces).filter(
    (p) => p.ownerId === state.playerFactionId,
  )
  const totalProvs = Object.keys(state.provinces).length
  const enemyProvCount = totalProvs - ownedProvs.length
  const playerShare = Math.round((ownedProvs.length / Math.max(1, totalProvs)) * 100)
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )
  const activeBattles = Object.keys(state.battles).length

  const goldIncome = ownedProvs.reduce((s, p) => s + p.goldIncome, 0)
  const manaIncome = ownedProvs.reduce((s, p) => s + p.manaIncome, 0)
  const manpowerIncome = ownedProvs.reduce((s, p) => s + p.manpowerIncome, 0)

  const speeds: Array<1 | 2 | 3 | 5> = [1, 2, 3, 5]

  return (
    <div className="panel top-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            background: player.color,
            border: `2px solid ${player.secondaryColor}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            color: '#fff',
            boxShadow: '0 0 12px rgba(59,130,246,0.45)',
          }}
        >
          {player.emblem}
        </div>
        <div>
          <div className="font-display" style={{ fontSize: 13, fontWeight: 700, color: '#fef08a' }}>
            {player.name}
          </div>
          <Tooltip
            title="War Balance"
            body={`${player.name} holds ${ownedProvs.length} provinces vs ${enemy.name}'s ${enemyProvCount}. Conquer all ${totalProvs} provinces to win.`}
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

        <Tooltip title="Formation Designer" body="Design and customize 3×3 squad templates with Footmen, Knights, Archers, Mages, Paladins, and Trebuchets.">
          <button className="btn btn-gold" onClick={onOpenTemplates}>
            ❖ Formations
          </button>
        </Tooltip>
        <Tooltip title="Recruitment & Queue" body="Train new squads from your templates and deploy them into any owned province.">
          <button className="btn" onClick={onOpenRecruit}>
            ✚ Recruit ({state.recruitmentQueue.filter((r) => r.factionId === state.playerFactionId).length})
          </button>
        </Tooltip>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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

        <Tooltip title="New Campaign" body="Generate a fresh realm and restart the war.">
          <button className="btn" onClick={onRestart}>
            ↻
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
