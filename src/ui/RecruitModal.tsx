import { useEffect, useState } from 'react'
import type { GameState } from '../game/types'
import { computeTemplateStats, TERRAIN_MODIFIERS } from '../game/units'
import { GameIcon, templateIconId } from './GameIcon'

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

  useEffect(() => {
    if (initialProvinceId && ownedProvinces.some((p) => p.id === initialProvinceId)) {
      setSelectedProvId(initialProvinceId)
    }
  }, [initialProvinceId, ownedProvinces])

  const playerQueue = state.recruitmentQueue.filter(
    (r) => r.factionId === state.playerFactionId,
  )

  return (
    <div className="panel left-drawer">
      <div className="panel-header">
        <div>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
            ✚ Raise &amp; Deploy Squads
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
            Click any owned province on the map to set deployment target.
          </div>
        </div>
        <button className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 11, color: '#cbd5e1', fontWeight: 600, whiteSpace: 'nowrap' }}>
            Deploy At:
          </label>
          <select
            value={selectedProvId}
            onChange={(e) => setSelectedProvId(e.target.value)}
            style={{
              flex: 1,
              padding: '5px 8px',
              borderRadius: 6,
              background: '#0f172a',
              color: '#f8fafc',
              border: '1px solid rgba(212,175,55,0.4)',
              fontSize: 12,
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                  padding: '9px 10px',
                  borderRadius: 6,
                  background: 'rgba(15,23,42,0.82)',
                  border: '1px solid rgba(212,175,55,0.28)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#fef08a', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <GameIcon id={templateIconId(tpl)} size={20} /> {tpl.name}
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>{stats.trainTicks} ticks</span>
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                  HP {stats.maxHp} · Morale {stats.maxOrg} · ⚔{stats.meleeAttack} · ✦{stats.arcaneAttack}
                  {stats.canFly && <span style={{ color: '#38bdf8', marginLeft: 5 }}>🦅 Flying</span>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    <span style={{ color: '#facc15' }}>{stats.goldCost}g</span> ·{' '}
                    <span style={{ color: '#c084fc' }}>{stats.manaCost}✦</span> ·{' '}
                    <span style={{ color: '#38bdf8' }}>{stats.manpowerCost}mp</span>
                  </div>
                  <button
                    className="btn btn-gold"
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    disabled={!canAfford}
                    onClick={() => onQueueRecruitment(tpl.id, selectedProvId)}
                  >
                    Raise Squad
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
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
                      padding: '7px 9px',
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
                      <span style={{ color: '#facc15' }}>{order.ticksRemaining}t</span>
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
  )
}
