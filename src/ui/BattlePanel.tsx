import type { CombatPhase, GameState } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'

type BattlePanelProps = {
  state: GameState
  battleId: string
  onClose: () => void
}

const PHASE_LABELS: Record<CombatPhase, string> = {
  skirmish: '🏹 Ranged Skirmish',
  charge: '♞ Vanguard Charge',
  arcane: '✦ Arcane Volley',
  melee: '⚔ Steel Melee',
}

export const BattlePanel = ({ state, battleId, onClose }: BattlePanelProps) => {
  const battle = state.battles[battleId]
  if (!battle) return null

  const targetProv = state.provinces[battle.targetProvinceId]
  const terrain = TERRAIN_MODIFIERS[targetProv.terrain]
  const atkFaction = state.factions[battle.attackerFactionId]
  const defFaction = state.factions[battle.defenderFactionId]

  const atkSquads = battle.attackerSquadIds.map((id) => state.squads[id]).filter(Boolean)
  const defSquads = battle.defenderSquadIds.map((id) => state.squads[id]).filter(Boolean)

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        top: 72,
        right: 12,
        width: 390,
        zIndex: 28,
      }}
    >
      <div className="panel-header">
        <div>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fca5a5' }}>
            ⚔ Clash at {targetProv.name}
          </div>
          <div style={{ fontSize: 11, color: '#cbd5e1' }}>
            {terrain.label} (Def +{Math.round((terrain.defenseBonus + (targetProv.hasFort ? 0.2 : 0)) * 100)}%) · Tick {battle.ticksElapsed}
            {battle.originProvinceIds.length > 1 && (
              <span style={{ color: '#facc15', fontWeight: 700, marginLeft: 6 }}>
                ⚡ Flanking +{Math.min(60, (battle.originProvinceIds.length - 1) * 25)}%
              </span>
            )}
          </div>
        </div>
        <button className="btn" style={{ padding: '3px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 10px',
            borderRadius: 6,
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(250,204,21,0.3)',
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Attacker Die</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: atkFaction.color }}>
              🎲 {battle.attackerRoll}
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Current Phase</div>
            <div style={{ fontWeight: 700, color: '#fef08a' }}>{PHASE_LABELS[battle.phase]}</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Defender Die</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: defFaction.color }}>
              🎲 {battle.defenderRoll}
            </div>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
            <span style={{ color: atkFaction.color, fontWeight: 700 }}>
              {atkFaction.emblem} {atkFaction.name} ({battle.progress}%)
            </span>
            <span style={{ color: defFaction.color, fontWeight: 700 }}>
              ({100 - battle.progress}%) {defFaction.name} {defFaction.emblem}
            </span>
          </div>
          <div
            style={{
              height: 10,
              borderRadius: 999,
              overflow: 'hidden',
              display: 'flex',
              background: '#0f172a',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <div style={{ width: `${battle.progress}%`, background: atkFaction.color, transition: 'width 0.2s' }} />
            <div style={{ flex: 1, background: defFaction.color }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
              Attackers ({atkSquads.length})
            </div>
            {atkSquads.map((sq) => (
              <div
                key={sq.id}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'rgba(30,41,59,0.75)',
                  borderLeft: `3px solid ${atkFaction.color}`,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>{sq.name}</div>
                <div className="bar-track" style={{ height: 5, marginBottom: 3 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${(sq.org / Math.max(1, sq.maxOrg)) * 100}%`, background: '#22c55e' }}
                  />
                </div>
                <div className="bar-track" style={{ height: 5 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${(sq.hp / Math.max(1, sq.maxHp)) * 100}%`, background: '#f59e0b' }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
              Defenders ({defSquads.length})
            </div>
            {defSquads.map((sq) => (
              <div
                key={sq.id}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'rgba(30,41,59,0.75)',
                  borderLeft: `3px solid ${defFaction.color}`,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>{sq.name}</div>
                <div className="bar-track" style={{ height: 5, marginBottom: 3 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${(sq.org / Math.max(1, sq.maxOrg)) * 100}%`, background: '#22c55e' }}
                  />
                </div>
                <div className="bar-track" style={{ height: 5 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${(sq.hp / Math.max(1, sq.maxHp)) * 100}%`, background: '#f59e0b' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {battle.log.length > 0 && (
          <div
            style={{
              maxHeight: 96,
              overflowY: 'auto',
              padding: '6px 8px',
              borderRadius: 6,
              background: 'rgba(15,23,42,0.75)',
              fontSize: 10.5,
              color: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            {[...battle.log].reverse().slice(0, 5).map((entry, idx) => (
              <div key={`${entry.tick}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  T{entry.tick} [{entry.phase}] 🎲{entry.attackerRoll}v{entry.defenderRoll}
                </span>
                <span>
                  Atk -{entry.attackerOrgLoss}m · Def -{entry.defenderOrgLoss}m
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
