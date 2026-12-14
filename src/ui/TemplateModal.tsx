import { useState } from 'react'
import type { FormationRow, FormationTemplate, GameState, UnitTypeId } from '../game/types'
import {
  computeTemplateStats,
  FORMATION_COLS,
  FORMATION_ROWS,
  makeSlots,
  UNIT_TYPE_LIST,
  UNIT_TYPES,
} from '../game/units'

type TemplateModalProps = {
  state: GameState
  onSaveTemplate: (template: FormationTemplate) => void
  onDeleteTemplate: (templateId: string) => void
  onClose: () => void
}

const ROW_LABELS: Record<FormationRow, { title: string; subtitle: string }> = {
  front: { title: 'Frontline', subtitle: '+10% Footmen / Paladins' },
  flank: { title: 'Flanks', subtitle: '+10% Knights' },
  back: { title: 'Backline & Arcane', subtitle: '+10% Archers / Mages / Siege' },
}

const ICONS = ['🛡', '♞', '✦', '🏹', '✚', '⚙', '⚔', '♛']

export const TemplateModal = ({
  state,
  onSaveTemplate,
  onDeleteTemplate,
  onClose,
}: TemplateModalProps) => {
  const playerTemplates = Object.values(state.templates).filter(
    (t) => t.factionId === state.playerFactionId,
  )

  const [draft, setDraft] = useState<FormationTemplate>(
    () => playerTemplates[0] ?? {
      id: `${state.playerFactionId}-tpl-${Date.now()}`,
      factionId: state.playerFactionId,
      name: 'New Formation',
      icon: '⚔',
      slots: makeSlots({ 'front-1': 'footmen' }),
    },
  )

  const [selectedBrush, setSelectedBrush] = useState<UnitTypeId | null>('footmen')

  const stats = computeTemplateStats(draft)

  const handleSelectExisting = (tpl: FormationTemplate) => {
    setDraft({
      ...tpl,
      slots: tpl.slots.map((s) => ({ ...s })),
    })
  }

  const handleCreateNew = () => {
    setDraft({
      id: `${state.playerFactionId}-tpl-${Date.now()}`,
      factionId: state.playerFactionId,
      name: `Formation ${playerTemplates.length + 1}`,
      icon: '⚔',
      slots: makeSlots({
        'front-0': 'footmen',
        'front-2': 'footmen',
        'flank-1': 'knights',
        'back-1': 'mages',
      }),
    })
  }

  const handleToggleSlot = (row: FormationRow, col: number) => {
    setDraft((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) => {
        if (slot.row !== row || slot.col !== col) return slot
        const nextUnit = slot.unitType === selectedBrush ? null : selectedBrush
        return { ...slot, unitType: nextUnit }
      }),
    }))
  }

  const handleSave = () => {
    if (stats.unitCount === 0) return
    onSaveTemplate(draft)
  }

  const isSaved = Boolean(state.templates[draft.id])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="panel"
        style={{ width: 920, maxWidth: '96vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div>
            <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: '#fef08a' }}>
              ❖ Formation Designer
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Assemble medieval fantasy regiments into custom squad templates. Matching row roles grant +10% synergy.
            </div>
          </div>
          <button className="btn" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(160px, 195px) minmax(300px, 1fr) minmax(200px, 235px)',
            gap: 12,
            padding: 14,
            overflow: 'auto',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="btn btn-gold" onClick={handleCreateNew}>
              + New Formation
            </button>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Your Templates</div>
            {playerTemplates.map((tpl) => {
              const s = computeTemplateStats(tpl)
              const active = tpl.id === draft.id
              return (
                <button
                  key={tpl.id}
                  className={`btn ${active ? 'btn-active' : ''}`}
                  style={{
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '8px 10px',
                    textAlign: 'left',
                  }}
                  onClick={() => handleSelectExisting(tpl)}
                >
                  <span>
                    {tpl.icon} {tpl.name}
                  </span>
                  <span style={{ fontSize: 10, opacity: 0.8 }}>{s.unitCount}u</span>
                </button>
              )
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid rgba(212,175,55,0.4)',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontWeight: 600,
                }}
              />
              <div style={{ display: 'flex', gap: 3 }}>
                {ICONS.map((ic) => (
                  <button
                    key={ic}
                    className={`btn ${draft.icon === ic ? 'btn-active' : ''}`}
                    style={{ padding: '5px 7px' }}
                    onClick={() => setDraft((prev) => ({ ...prev, icon: ic }))}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
                1. Choose Regiment Brush (click a grid slot below to place or clear):
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {UNIT_TYPE_LIST.map((uId) => {
                  const def = UNIT_TYPES[uId]
                  const selected = selectedBrush === uId
                  return (
                    <button
                      key={uId}
                      className={`btn ${selected ? 'btn-active' : ''}`}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        padding: '7px 9px',
                        gap: 2,
                      }}
                      onClick={() => setSelectedBrush(uId)}
                    >
                      <div style={{ fontWeight: 700 }}>
                        {def.icon} {def.name}
                      </div>
                      <div style={{ fontSize: 10, opacity: 0.85 }}>
                        ⚔{def.meleeAttack} ✦{def.arcaneAttack} 🛡{def.defense} · {def.goldCost}g
                      </div>
                    </button>
                  )
                })}
                <button
                  className={`btn ${selectedBrush === null ? 'btn-danger' : ''}`}
                  style={{ gridColumn: 'span 3', padding: '5px' }}
                  onClick={() => setSelectedBrush(null)}
                >
                  ✕ Eraser (Clear Slot)
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {FORMATION_ROWS.map((row) => (
                <div
                  key={row}
                  style={{
                    padding: 8,
                    borderRadius: 6,
                    background: 'rgba(15,23,42,0.72)',
                    border: '1px solid rgba(148,163,184,0.18)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11 }}>
                    <strong style={{ color: '#fef08a' }}>{ROW_LABELS[row].title}</strong>
                    <span style={{ color: '#94a3b8' }}>{ROW_LABELS[row].subtitle}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${FORMATION_COLS}, 1fr)`, gap: 8 }}>
                    {Array.from({ length: FORMATION_COLS }, (_, col) => {
                      const slot = draft.slots.find((s) => s.row === row && s.col === col)
                      const unit = slot?.unitType ? UNIT_TYPES[slot.unitType] : null
                      const hasSynergy = unit && unit.role === row
                      return (
                        <button
                          key={col}
                          className="btn"
                          style={{
                            height: 54,
                            flexDirection: 'column',
                            gap: 2,
                            borderColor: unit ? unit.color : 'rgba(148,163,184,0.22)',
                            background: unit ? 'rgba(30,41,59,0.92)' : 'rgba(15,23,42,0.45)',
                          }}
                          onClick={() => handleToggleSlot(row, col)}
                        >
                          {unit ? (
                            <>
                              <span style={{ fontSize: 15 }}>{unit.icon}</span>
                              <span style={{ fontSize: 11 }}>{unit.name}</span>
                              {hasSynergy && (
                                <span style={{ fontSize: 9, color: '#4ade80' }}>+10% Synergy</span>
                              )}
                            </>
                          ) : (
                            <span style={{ fontSize: 11, color: '#64748b' }}>Empty Slot</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 10,
              padding: 10,
              borderRadius: 6,
              background: 'rgba(15,23,42,0.75)',
              border: '1px solid rgba(212,175,55,0.22)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div className="font-display" style={{ fontSize: 14, color: '#fef08a' }}>
                Formation Stats
              </div>
              <StatRow label="Regiments" value={`${stats.unitCount} / 9`} />
              <StatRow label="Total Strength (HP)" value={String(stats.maxHp)} />
              <StatRow label="Max Organization" value={String(stats.maxOrg)} color="#4ade80" />
              <StatRow label="Melee Attack" value={String(stats.meleeAttack)} />
              <StatRow label="Arcane Attack" value={String(stats.arcaneAttack)} color="#c084fc" />
              <StatRow label="Defense" value={String(stats.defense)} />
              <StatRow label="Breakthrough" value={String(stats.breakthrough)} color="#facc15" />
              <StatRow label="March Speed" value={`${stats.speed.toFixed(2)}×`} />
              <StatRow label="Siege Power" value={String(stats.siegePower)} />
              <div style={{ borderTop: '1px solid rgba(148,163,184,0.2)', margin: '4px 0' }} />
              <StatRow label="Gold Cost" value={`${stats.goldCost}g`} color="#facc15" />
              <StatRow label="Mana Cost" value={`${stats.manaCost}✦`} color="#c084fc" />
              <StatRow label="Manpower" value={`${stats.manpowerCost}`} color="#38bdf8" />
              <StatRow label="Training Time" value={`${stats.trainTicks} ticks`} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                className="btn btn-gold"
                disabled={stats.unitCount === 0}
                onClick={handleSave}
              >
                ✓ Save Formation
              </button>
              {isSaved && playerTemplates.length > 1 && (
                <button
                  className="btn btn-danger"
                  onClick={() => {
                    onDeleteTemplate(draft.id)
                    const fallback = playerTemplates.find((t) => t.id !== draft.id)
                    if (fallback) handleSelectExisting(fallback)
                  }}
                >
                  Delete Formation
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const StatRow = ({ label, value, color }: { label: string; value: string; color?: string }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
    <span style={{ color: '#94a3b8' }}>{label}</span>
    <strong style={{ color: color ?? '#f8fafc', fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
  </div>
)
