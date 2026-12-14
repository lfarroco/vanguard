import { useState } from 'react'
import { computeTemplateEditCost } from '../game/simulation'
import type { FormationRow, FormationTemplate, GameState, UnitTypeId } from '../game/types'
import {
  computeTemplateStats,
  FORMATION_COLS,
  FORMATION_ROWS,
  makeSlots,
  UNIT_TYPE_LIST,
  UNIT_TYPES,
} from '../game/units'
import { GameIcon, templateIconId } from './GameIcon'

type TemplateModalProps = {
  state: GameState
  onSaveTemplate: (template: FormationTemplate) => void
  onDeleteTemplate: (templateId: string) => void
  onClose: () => void
}

const ROW_LABELS: Record<FormationRow, { title: string; subtitle: string }> = {
  front: { title: 'Frontline', subtitle: '+10% Footmen / Paladins' },
  flank: { title: 'Flanks', subtitle: '+10% Knights / Gryphons' },
  back: { title: 'Backline', subtitle: '+10% Archers / Mages / Siege' },
}

const ICONS = ['🛡', '♞', '✦', '🏹', '✚', '⚙', '🦅', '⚔']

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
    () =>
      playerTemplates[0] ?? {
        id: `${state.playerFactionId}-tpl-${Date.now()}`,
        factionId: state.playerFactionId,
        name: 'New Formation',
        icon: '⚔',
        slots: makeSlots({ 'front-1': 'footmen' }),
      },
  )

  const [selectedBrush, setSelectedBrush] = useState<UnitTypeId | null>('footmen')

  const stats = computeTemplateStats(draft)
  const player = state.factions[state.playerFactionId]
  const editCost = computeTemplateEditCost(state.templates[draft.id], draft)
  const canAffordEdit = player.gold >= editCost.gold && player.mana >= editCost.mana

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
    <div className="panel left-drawer">
      <div className="panel-header">
        <div>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
            ❖ Formation Designer
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
            Matching row roles grant +10% synergy.
          </div>
        </div>
        <button className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', flex: 1 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn btn-gold" style={{ padding: '4px 9px', fontSize: 11 }} onClick={handleCreateNew}>
            + New
          </button>
          {playerTemplates.map((tpl) => {
            const active = tpl.id === draft.id
            return (
              <button
                key={tpl.id}
                className={`btn ${active ? 'btn-active' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => handleSelectExisting(tpl)}
              >
                <GameIcon id={templateIconId(tpl)} size={20} /> {tpl.name}
              </button>
            )
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            style={{
              flex: 1,
              padding: '5px 8px',
              borderRadius: 6,
              border: '1px solid rgba(212,175,55,0.4)',
              background: '#0f172a',
              color: '#f8fafc',
              fontWeight: 600,
              fontSize: 12,
            }}
          />
          <div style={{ display: 'flex', gap: 2 }}>
            {ICONS.slice(0, 5).map((ic) => (
              <button
                key={ic}
                className={`btn ${draft.icon === ic ? 'btn-active' : ''}`}
                style={{ padding: '4px 6px', fontSize: 11 }}
                onClick={() => setDraft((prev) => ({ ...prev, icon: ic }))}
              >
                {ic}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 5 }}>
            Select Regiment Brush:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 5 }}>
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
                    padding: '5px 7px',
                    gap: 1,
                  }}
                  onClick={() => setSelectedBrush(uId)}
                >
                  <div style={{ fontWeight: 700, fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <GameIcon id={uId} size={28} /> {def.name}
                  </div>
                  <div style={{ fontSize: 9.5, opacity: 0.85 }}>
                    ⚔{def.meleeAttack} ✦{def.arcaneAttack} 🛡{def.defense} · {def.goldCost}g
                  </div>
                </button>
              )
            })}
            <button
              className={`btn ${selectedBrush === null ? 'btn-danger' : ''}`}
              style={{ padding: '5px 7px', fontSize: 11 }}
              onClick={() => setSelectedBrush(null)}
            >
              ✕ Eraser
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {FORMATION_ROWS.map((row) => (
            <div
              key={row}
              style={{
                padding: 7,
                borderRadius: 6,
                background: 'rgba(15,23,42,0.72)',
                border: '1px solid rgba(148,163,184,0.18)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 10.5 }}>
                <strong style={{ color: '#fef08a' }}>{ROW_LABELS[row].title}</strong>
                <span style={{ color: '#94a3b8' }}>{ROW_LABELS[row].subtitle}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${FORMATION_COLS}, 1fr)`, gap: 6 }}>
                {Array.from({ length: FORMATION_COLS }, (_, col) => {
                  const slot = draft.slots.find((s) => s.row === row && s.col === col)
                  const unit = slot?.unitType ? UNIT_TYPES[slot.unitType] : null
                  const hasSynergy = unit && unit.role === row
                  return (
                    <button
                      key={col}
                      className="btn"
                      style={{
                        height: 60,
                        flexDirection: 'column',
                        gap: 2,
                        padding: 3,
                        borderColor: unit ? unit.color : 'rgba(148,163,184,0.22)',
                        background: unit ? 'rgba(30,41,59,0.92)' : 'rgba(15,23,42,0.45)',
                      }}
                      onClick={() => handleToggleSlot(row, col)}
                    >
                      {unit ? (
                        <>
                          <GameIcon id={unit.id} size={32} />
                          <span style={{ fontSize: 9.5 }}>{unit.name.split(' ')[0]}</span>
                          {hasSynergy && (
                            <span style={{ fontSize: 8.5, color: '#4ade80' }}>+10%</span>
                          )}
                        </>
                      ) : (
                        <span style={{ fontSize: 10, color: '#64748b' }}>Empty</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            padding: 9,
            borderRadius: 6,
            background: 'rgba(15,23,42,0.78)',
            border: '1px solid rgba(212,175,55,0.25)',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '4px 12px',
            fontSize: 11,
          }}
        >
          <StatRow label="Strength" value={String(stats.maxHp)} />
          <StatRow label="Max Morale" value={String(stats.maxOrg)} color="#4ade80" />
          <StatRow label="Melee" value={String(stats.meleeAttack)} />
          <StatRow label="Arcane" value={String(stats.arcaneAttack)} color="#c084fc" />
          <StatRow label="Defense" value={String(stats.defense)} />
          <StatRow label="Breakthrough" value={String(stats.breakthrough)} color="#facc15" />
          <StatRow label="Speed" value={`${stats.speed.toFixed(2)}×`} />
          <StatRow label="Siege" value={String(stats.siegePower)} />
          <StatRow label="Gold" value={`${stats.goldCost}g`} color="#facc15" />
          <StatRow label="Mana" value={`${stats.manaCost}✦`} color="#c084fc" />
          <StatRow label="Manpower" value={`${stats.manpowerCost}`} color="#38bdf8" />
          <StatRow label="Train" value={`${stats.trainTicks}t`} />
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-gold"
            style={{ flex: 1 }}
            disabled={stats.unitCount === 0 || !canAffordEdit}
            onClick={handleSave}
          >
            ✓ Save{editCost.gold > 0 || editCost.mana > 0 ? ` (${editCost.gold}g · ${editCost.mana}✦)` : ''}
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
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const StatRow = ({ label, value, color }: { label: string; value: string; color?: string }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
    <span style={{ color: '#94a3b8' }}>{label}</span>
    <strong style={{ color: color ?? '#f8fafc', fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
  </div>
)
