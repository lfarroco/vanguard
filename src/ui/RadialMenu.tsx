import { useEffect, useState } from 'react'
import {
  canRecruitInProvince,
  computeVisibleProvinces,
} from '../game/simulation'
import type { GameState, ProvinceUpgradeId, UnitTypeId } from '../game/types'
import {
  MAX_GROUP_SIZE,
  MIN_LEADER_STARS,
  TERRAIN_MODIFIERS,
  UNIT_TYPE_LIST,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from '../game/units'
import type { OverlayRegistry } from '../render/scene'
import { GameIcon, type GameIconId } from './GameIcon'

type RadialAction = {
  key: string
  label: string
  sublabel?: string
  icon: GameIconId
  active?: boolean
  danger?: boolean
  gold?: boolean
  disabled?: boolean
  onClick: () => void
}

type RadialMenuProps = {
  state: GameState
  overlayRegistry: OverlayRegistry | null
  selectedProvinceId: string | null
  selectedSquadIds: string[]
  marchOrderArmed: boolean
  onToggleMarchMode: () => void
  onToggleFortify: (squadIds: string[]) => void
  onCancelMove: (squadIds: string[]) => void
  onSelectBattle: (battleId: string) => void
  onFormGroup: (provinceId: string) => void
  onJoinGroup: (soloSquadId: string, targetGroupId: string) => void
  onGatherIntoGroup: (groupId: string) => void
  onBuildUpgrade: (provinceId: string, upgradeId: ProvinceUpgradeId) => void
  onQueueRecruitment: (unitType: UnitTypeId, provinceId: string) => void
  onOpenInspector: () => void
}

export const RadialMenu = ({
  state,
  overlayRegistry,
  selectedProvinceId,
  selectedSquadIds,
  marchOrderArmed,
  onToggleMarchMode,
  onToggleFortify,
  onCancelMove,
  onSelectBattle,
  onFormGroup,
  onJoinGroup,
  onGatherIntoGroup,
  onBuildUpgrade,
  onQueueRecruitment,
  onOpenInspector,
}: RadialMenuProps) => {
  const [subMenu, setSubMenu] = useState<'main' | 'recruit'>('main')

  const squadSelectionKey = selectedSquadIds.join(',')

  useEffect(() => {
    setSubMenu('main')
  }, [selectedProvinceId, squadSelectionKey])

  const player = state.factions[state.playerFactionId]
  const selectedSquads = selectedSquadIds
    .map((id) => state.squads[id])
    .filter((s) => s && s.factionId === state.playerFactionId)

  const selectedProv = selectedProvinceId ? state.provinces[selectedProvinceId] : null
  const isPlayerProv =
    selectedProv !== null &&
    selectedProv.ownerId === state.playerFactionId &&
    !TERRAIN_MODIFIERS[selectedProv.terrain].isImpassable

  let anchorTarget:
    | { kind: 'province'; id: string }
    | { kind: 'squadGroup'; squadIds: string[] }
    | null = null
  const actions: RadialAction[] = []

  if (selectedSquads.length > 0) {
    anchorTarget = { kind: 'squadGroup', squadIds: selectedSquads.map((s) => s.id) }
    const primary = selectedSquads[0]
    const movableIds = selectedSquads
      .filter((s) => s.status !== 'fighting' && s.status !== 'retreating')
      .map((s) => s.id)
    const movingIds = selectedSquads
      .filter((s) => s.status === 'moving' || s.status === 'sieging')
      .map((s) => s.id)
    const activeBattleId = selectedSquads.find((s) => s.battleId)?.battleId ?? null

    if (movableIds.length > 0) {
      actions.push({
        key: 'march',
        label: marchOrderArmed ? 'Tap Tile' : 'March',
        icon: 'war',
        active: marchOrderArmed,
        gold: !marchOrderArmed,
        onClick: onToggleMarchMode,
      })

      const allFortifying = selectedSquads.every((s) => s.status === 'fortifying')
      actions.push({
        key: 'fortify',
        label: allFortifying ? 'Unfortify' : 'Fortify',
        icon: 'stance_bulwark',
        active: allFortifying,
        onClick: () => onToggleFortify(movableIds),
      })
    }

    if (movingIds.length > 0) {
      actions.push({
        key: 'halt',
        label: 'Halt',
        icon: 'stance_balanced',
        onClick: () => onCancelMove(movingIds),
      })
    }

    if (activeBattleId) {
      actions.push({
        key: 'battle',
        label: 'Battle',
        icon: 'battle',
        danger: true,
        onClick: () => onSelectBattle(activeBattleId),
      })
    }

    if (movableIds.length > 0) {
      const sharedProvId = selectedSquads.every((s) => s.provinceId === primary.provinceId)
        ? primary.provinceId
        : null

      if (sharedProvId) {
        const freeInProv = Object.values(state.squads).filter(
          (s) =>
            s.factionId === state.playerFactionId &&
            !s.isGroup &&
            s.provinceId === sharedProvId &&
            s.status !== 'fighting' &&
            s.status !== 'retreating',
        )
        const selectedOpenGroup = selectedSquads.find(
          (s) =>
            s.isGroup &&
            s.status !== 'fighting' &&
            s.status !== 'retreating' &&
            s.members.length < MAX_GROUP_SIZE,
        )

        if (selectedOpenGroup && freeInProv.length > 0) {
          const absorbable = Math.min(
            freeInProv.length,
            MAX_GROUP_SIZE - selectedOpenGroup.members.length,
          )
          if (absorbable > 0) {
            actions.push({
              key: 'gather',
              label: '+ Gather',
              sublabel: `+${absorbable}`,
              icon: 'formations',
              gold: true,
              onClick: () => onGatherIntoGroup(selectedOpenGroup.id),
            })
          }
        }

        const hasSelectedFree = selectedSquads.some((s) => !s.isGroup)
        const canFormNewGroup =
          hasSelectedFree &&
          (freeInProv.length >= 2 ||
            freeInProv.some((s) => (s.members[0]?.stars ?? 0) >= MIN_LEADER_STARS))
        if (canFormNewGroup) {
          actions.push({
            key: 'form-group',
            label: '+ New Grp',
            sublabel: `${Math.min(MAX_GROUP_SIZE, freeInProv.length)}u`,
            icon: 'paladins',
            gold: true,
            onClick: () => onFormGroup(sharedProvId),
          })
        }

        if (selectedSquads.length === 1 && !primary.isGroup) {
          const joinTarget = Object.values(state.squads).find(
            (g) =>
              g.id !== primary.id &&
              g.factionId === state.playerFactionId &&
              g.isGroup &&
              g.provinceId === sharedProvId &&
              g.status !== 'fighting' &&
              g.status !== 'retreating' &&
              g.members.length + primary.members.length <= MAX_GROUP_SIZE,
          )
          if (joinTarget) {
            actions.push({
              key: 'join',
              label: 'Join Grp',
              sublabel: `${joinTarget.members.length}/${MAX_GROUP_SIZE}`,
              icon: 'formations',
              gold: true,
              onClick: () => onJoinGroup(primary.id, joinTarget.id),
            })
          }
        }
      }
    }

    actions.push({
      key: 'inspect',
      label: 'Info',
      icon: 'manpower',
      onClick: onOpenInspector,
    })
  } else if (selectedProv && isPlayerProv) {
    anchorTarget = { kind: 'province', id: selectedProv.id }

    if (subMenu === 'recruit' && canRecruitInProvince(selectedProv)) {
      for (const uId of UNIT_TYPE_LIST) {
        const def = UNIT_TYPES[uId]
        const canAfford =
          player.gold >= def.goldCost &&
          player.mana >= def.manaCost &&
          player.manpower >= def.manpowerCost
        actions.push({
          key: `rec-${uId}`,
          label: def.name.split(' ')[0],
          sublabel: `${def.goldCost}g${def.manaCost > 0 ? `·${def.manaCost}✦` : ''}`,
          icon: uId,
          disabled: !canAfford,
          onClick: () => onQueueRecruitment(uId, selectedProv.id),
        })
      }
    } else {
      if (canRecruitInProvince(selectedProv)) {
        actions.push({
          key: 'open-recruit',
          label: 'Recruit',
          icon: 'recruit',
          gold: true,
          onClick: () => setSubMenu('recruit'),
        })
      }

      for (const uId of ['fort', 'market', 'spire'] as ProvinceUpgradeId[]) {
        const def = UPGRADE_DEFINITIONS[uId]
        const built =
          (uId === 'fort' && selectedProv.hasFort) ||
          (uId === 'market' && selectedProv.hasMarket) ||
          (uId === 'spire' && selectedProv.hasSpire)
        const canAfford = !built && player.gold >= def.goldCost && player.mana >= def.manaCost
        actions.push({
          key: `upg-${uId}`,
          label: uId === 'fort' ? 'Fort' : uId === 'market' ? 'Guildhall' : 'Spire',
          sublabel: built ? 'Built' : `${def.goldCost}g`,
          icon: uId,
          active: built,
          disabled: !canAfford,
          onClick: () => onBuildUpgrade(selectedProv.id, uId),
        })
      }

      actions.push({
        key: 'inspect',
        label: 'Info',
        icon: 'castle',
        onClick: onOpenInspector,
      })
    }
  } else if (selectedProv) {
    const visible = computeVisibleProvinces(state.playerFactionId, state.provinces, state.squads)
    if (visible.has(selectedProv.id)) {
      anchorTarget = { kind: 'province', id: selectedProv.id }
      actions.push({
        key: 'inspect',
        label: 'Info',
        icon: 'terrain',
        onClick: onOpenInspector,
      })
    }
  }

  if (!anchorTarget || actions.length === 0) {
    return null
  }

  const hasExpandedSubStack =
    selectedSquads.length > 0 &&
    Object.values(state.squads).filter(
      (s) =>
        s.factionId === state.playerFactionId &&
        s.provinceId === selectedSquads[0].provinceId &&
        !s.movement === !selectedSquads[0].movement,
    ).length > 1
  const radius = hasExpandedSubStack ? 96 : actions.length >= 6 ? 84 : 68
  const startAngle = -Math.PI / 2

  return (
    <div
      className="overlay-anchor radial-anchor"
      ref={(el) => {
        if (!overlayRegistry) return
        if (!el) {
          overlayRegistry.setTarget('radial-menu', null)
        } else if (anchorTarget.kind === 'province') {
          overlayRegistry.setTarget('radial-menu', {
            kind: 'province',
            id: anchorTarget.id,
            el,
          })
        } else {
          overlayRegistry.setTarget('radial-menu', {
            kind: 'squadGroup',
            squadIds: anchorTarget.squadIds,
            el,
          })
        }
      }}
    >
      <div className="radial-ring">
        {marchOrderArmed ? (
          <button
            className="radial-center-back radial-march-cancel"
            onClick={(e) => {
              e.stopPropagation()
              onToggleMarchMode()
            }}
          >
            ✕ Cancel March
          </button>
        ) : (
          <>
            <div
              className="radial-halo"
              style={{ width: radius * 2, height: radius * 2 }}
            />
            {subMenu === 'recruit' && (
              <button
                className="radial-center-back"
                onClick={(e) => {
                  e.stopPropagation()
                  setSubMenu('main')
                }}
              >
                ← Back
              </button>
            )}
            {actions.map((act, idx) => {
              const angle = startAngle + (idx / actions.length) * Math.PI * 2
              const x = Math.round(Math.cos(angle) * radius)
              const y = Math.round(Math.sin(angle) * radius)
              return (
                <button
                  key={act.key}
                  className={`radial-btn ${act.active ? 'active' : ''} ${act.gold ? 'gold' : ''} ${act.danger ? 'danger' : ''}`}
                  style={{
                    transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
                  }}
                  disabled={act.disabled}
                  onClick={(e) => {
                    e.stopPropagation()
                    act.onClick()
                  }}
                >
                  <GameIcon id={act.icon} size={22} rounded={99} />
                  <span className="radial-label">{act.label}</span>
                  {act.sublabel && <span className="radial-sublabel">{act.sublabel}</span>}
                </button>
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}
