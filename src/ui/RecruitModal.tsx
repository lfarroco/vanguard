import { useState } from 'react'
import type { GameState } from '../game/types'
import { computeTemplateStats, TERRAIN_MODIFIERS } from '../game/units'

type RecruitModalProps = {
  state: GameState
  initialProvinceId: string | null
  onQueueRecruitment: (templateId: string, provinceId: string) => void
  onClose: () => void
}

export const RecruitModal = ({
  state,
  initialProvinceId,
  onQueueRecruitment,
  onClose,
}: RecruitModalProps) => {
  const player = state.factions[state.playerFactionId]
  const ownedProvinces = Object.values(state.provinces).filter(
    (p) => p.ownerId === state.playerFactionId && !TERRAIN_MODIFIERS[p.terrain].isImpassable,
  )
  const templates = Object.values(state.templates).filter(
    (t) => t.factionId === state.playerFactionId,
  )

  const defaultProv =
    ownedProvinces.find((p) => p.id === initialProvinceId)?.id ??
    ownedProvinces.find((p) => p.isCapital)?.id ??
    ownedProvinces[0]?.id ??
    ''

  const [selectedProvId, setSelectedProvId] = useState<string>(defaultProv)

  const playerQueue = state.recruitmentQueue.filter(
    (r) => r.factionId === state.playerFactionId,
  )

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel"
        style={{ width: 720, maxWidth: '94vw', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div>
            <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
              ✚ Raise &amp; Deploy Squads
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Treasury: {player.gold} Gold · {player.mana} Mana · {player.manpower} Manpower
            </div>
          </div>
          <button className="btn" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 600 }}>
              Deploy Province:
            </label>
            <select
              value={selectedProvId}
              onChange={(e) => setSelectedProvId(e.target.value)}
              style={{
                flex: 1,
                padding: '6px 10px',
                borderRadius: 6,
                background: '#0f172a',
                color: '#f8fafc',
                border: '1px solid rgba(212,175,55,0.4)',
              }}
            >
              {ownedProvinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isCapital ? '♛ ' : ''}
                  {p.name} ({p.terrain})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: 10 }}>
            {templates.map((tpl) => {
              const stats = computeTemplateStats(tpl)
              const canAfford =
                selectedProvId !== '' &&
                player.gold >= stats.goldCost &&
                player.mana >= stats.manaCost &&
                player.manpower >= stats.manpowerCost
              return (
                <div
                  key={tpl.id}
                  style={{
                    padding: 10,
                    borderRadius: 6,
                    background: 'rgba(15,23,42,0.8)',
                    border: '1px solid rgba(212,175,55,0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontWeight: 700, color: '#fef08a' }}>
                    {tpl.icon} {tpl.name}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                    HP {stats.maxHp} · Morale {stats.maxOrg} · ⚔{stats.meleeAttack} · ✦{stats.arcaneAttack}
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    Cost: <span style={{ color: '#facc15' }}>{stats.goldCost}g</span> ·{' '}
                    <span style={{ color: '#c084fc' }}>{stats.manaCost}✦</span> ·{' '}
                    <span style={{ color: '#38bdf8' }}>{stats.manpowerCost}mp</span>
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b' }}>
                    Trains in {stats.trainTicks} ticks
                  </div>
                  <button
                    className="btn btn-gold"
                    disabled={!canAfford}
                    onClick={() => onQueueRecruitment(tpl.id, selectedProvId)}
                  >
                    Raise Squad
                  </button>
                </div>
              )
            })}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
              Active Training Queue ({playerQueue.length})
            </div>
            {playerQueue.length === 0 ? (
              <div style={{ fontSize: 11, color: '#64748b' }}>No squads currently in training.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {playerQueue.map((order) => {
                  const tpl = state.templates[order.templateId]
                  const prov = state.provinces[order.provinceId]
                  const pct = Math.round(
                    ((order.totalTicks - order.ticksRemaining) / Math.max(1, order.totalTicks)) * 100,
                  )
                  return (
                    <div
                      key={order.id}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 6,
                        background: 'rgba(30,41,59,0.75)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                        <span>
                          {tpl?.icon} {tpl?.name} → {prov?.name}
                        </span>
                        <span style={{ color: '#facc15' }}>{order.ticksRemaining} ticks left</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${pct}%`, background: '#38bdf8' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
