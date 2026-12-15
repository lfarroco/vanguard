import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { estimateCombatOutcome } from '../src/game/combat'
import { createInitialGameState } from '../src/game/mapGen'
import {
  advanceTick,
  buildProvinceUpgrade,
  cancelMoveOrder,
  canRecruitInProvince,
  computeAttritionRate,
  computeFactionUpkeep,
  computeSuppliedProvinces,
  detachMemberFromGroup,
  getProvinceSupplyLimit,
  hasRoadBetween,
  isBlockedByTruce,
  isTruceActive,
  issueMoveOrder,
  joinGroup,
  promoteUnitToHero,
  queueRecruitment,
  setFactionStance,
  toggleFortifyOrder,
} from '../src/game/simulation'
import type { Difficulty, GameState, ProvinceUpgradeId, RealmStance, UnitTypeId } from '../src/game/types'
import { TERRAIN_MODIFIERS, UNIT_TYPE_LIST, UNIT_TYPES } from '../src/game/units'

const STATE_PATH =
  process.env.GAME_STATE_FILE ??
  '/Users/momo/.gemini/antigravity/brain/6ceb0842-f020-419c-a201-0c5e74a96318/scratch/cli-session.json'

const saveState = (state: GameState) => {
  mkdirSync(dirname(STATE_PATH), { recursive: true })
  writeFileSync(STATE_PATH, JSON.stringify(state), 'utf8')
}

const loadState = (): GameState => {
  if (!existsSync(STATE_PATH)) {
    const fresh = createInitialGameState(1042, 'standard')
    saveState(fresh)
    return fresh
  }
  return JSON.parse(readFileSync(STATE_PATH, 'utf8')) as GameState
}

const getSupplied = (state: GameState) => ({
  valoria: computeSuppliedProvinces('valoria', state.provinces),
  ironhold: computeSuppliedProvinces('ironhold', state.provinces),
  neutral: new Set<string>(Object.keys(state.provinces)),
})

const printStatus = (state: GameState) => {
  const v = state.factions.valoria
  const provs = Object.values(state.provinces)
  const vProvs = provs.filter((p) => p.ownerId === 'valoria')
  const iProvs = provs.filter((p) => p.ownerId === 'ironhold')
  const truceLeft = Math.max(0, state.truceEndTick - state.tick)
  const day = Math.floor((state.tick * 4) / 24) + 1
  const upkeep = computeFactionUpkeep('valoria', state)
  const goldInc = vProvs.reduce((s, p) => s + p.goldIncome + (p.hasMarket ? 6 : 0), 0) - upkeep.gold
  const manaInc = vProvs.reduce((s, p) => s + p.manaIncome + (p.hasSpire ? 6 : 0), 0) - upkeep.mana
  const mpInc = vProvs.reduce((s, p) => s + p.manpowerIncome + (p.hasMarket ? 6 : 0), 0)

  console.log(
    `[Tick ${state.tick} | Day ${day}] Phase: ${truceLeft > 0 ? `TRUCE (${truceLeft}t / ${Math.ceil((truceLeft * 4) / 24)}d left)` : 'AT WAR'} | Winner: ${state.winnerFactionId ?? 'none'}${v.hasDragonbane ? ' | DRAGONBANE(+15%)' : ''}`,
  )
  console.log(
    `Valoria: ${vProvs.length} provs vs Ironhold: ${iProvs.length} provs | Stance: ${v.stance} | Gold: ${v.gold} (${goldInc >= 0 ? '+' : ''}${goldInc}, upk -${upkeep.gold}) | Mana: ${v.mana} (${manaInc >= 0 ? '+' : ''}${manaInc}, upk -${upkeep.mana}) | MP: ${v.manpower} (+${mpInc})`,
  )
  const queue = state.recruitmentQueue.filter((r) => r.factionId === 'valoria')
  if (queue.length > 0) {
    console.log(
      `Training: ${queue.map((q) => `${UNIT_TYPES[q.unitType]?.name}@${state.provinces[q.provinceId]?.name}(${q.ticksRemaining}t)`).join(', ')}`,
    )
  }
  const bats = Object.values(state.battles)
  if (bats.length > 0) {
    console.log(
      `Active Battles: ${bats.map((b) => `${state.provinces[b.targetProvinceId]?.name} [${b.attackerFactionId} vs ${b.defenderFactionId} prog=${b.progress}% t=${b.ticksElapsed}]`).join(' | ')}`,
    )
  }
  console.log('Recent Events:')
  for (const ev of state.events.slice(0, 6)) {
    console.log(`  [T${ev.tick}] ${ev.text}`)
  }
}

const printForces = (state: GameState) => {
  const supplied = getSupplied(state)
  const squads = Object.values(state.squads).filter((s) => s.factionId === 'valoria')
  console.log(`=== VALORIA FORCES (${squads.length}) ===`)
  for (const sq of squads) {
    const prov = state.provinces[sq.provinceId]
    const stackCount = squads.filter((s) => s.provinceId === sq.provinceId).length
    const supplyLimit = prov ? getProvinceSupplyLimit(prov) : 5
    const overSupply = computeAttritionRate(stackCount, supplyLimit) > 0
    const sup = !supplied.valoria.has(sq.provinceId)
      ? 'CUT-OFF'
      : overSupply
        ? `OVER-SUPPLY ${stackCount}/${supplyLimit}`
        : 'sup'
    const mv = sq.movement
      ? ` -> ${state.provinces[sq.movement.toProvinceId]?.name}(${Math.round(sq.movement.progress * 100)}%)`
      : sq.status === 'fortifying'
        ? ` (entrench=${Math.round(sq.entrenchProgress ?? 0)}%)`
        : ''
    const tag = sq.isGroup ? `[GRP ${sq.members.length}/6]` : '[SOLO]'
    const membersStr = sq.members
      .map((m) => (m.isHero ? `♛${m.name}(${m.unitType})` : `${m.id}:${m.unitType}(${m.xp}/${m.maxXp}xp)`))
      .join(', ')
    console.log(
      `  ${sq.id.padEnd(6)} ${tag} ${sq.name.padEnd(20)} @ ${prov?.id}(${prov?.name}) | HP ${Math.round(sq.hp)}/${sq.maxHp} Mor ${Math.round(sq.org)}/${sq.maxOrg} | ${sq.status}${mv} [${sup}]`,
    )
    console.log(`         Members: ${membersStr}`)
  }
  console.log('Units:')
  for (const u of UNIT_TYPE_LIST) {
    const def = UNIT_TYPES[u]
    console.log(
      `  ${u.padEnd(12)} ${def.name.padEnd(14)} cost=${def.goldCost}g/${def.manaCost}m/${def.manpowerCost}mp train=${def.trainTicks}t hp=${def.maxHp} mor=${def.maxOrg} fly=${def.canFly}`,
    )
  }
}

const printMap = (state: GameState) => {
  const supplied = getSupplied(state)
  const vProvs = Object.values(state.provinces).filter((p) => p.ownerId === 'valoria')
  console.log(`=== VALORIA PROVINCES (${vProvs.length}) ===`)
  for (const p of vProvs) {
    const upg = [p.hasFort ? 'Fort' : '', p.hasMarket ? 'Market' : '', p.hasSpire ? 'Spire' : '']
      .filter(Boolean)
      .join(',')
    const sqs = Object.values(state.squads).filter((s) => s.provinceId === p.id && s.factionId === 'valoria')
    console.log(
      `  ${p.id.padEnd(7)} ${p.name.padEnd(14)} [${p.terrain}] upg=[${upg || 'none'}] squads=${sqs.map((s) => s.id).join(',') || 'none'}`,
    )
    for (const nId of p.neighbors) {
      const n = state.provinces[nId]
      if (!n || n.ownerId === 'valoria') continue
      const road = hasRoadBetween(p.id, n.id, state.roadEdges) ? 'ROAD' : 'off-road'
      const defs = Object.values(state.squads).filter((s) => s.provinceId === n.id && s.factionId !== 'valoria')
      const camp = n.campReward
        ? `Camp:${n.campReward.tier}(+${n.campReward.gold}g/+${n.campReward.mana}m/+${n.campReward.manpower}mp)`
        : defs.length > 0
          ? `Def:${defs.map((d) => `${d.name}(${Math.round(d.hp)}hp)`).join(',')}`
          : 'UNDEFENDED'
      const fc =
        sqs.length > 0 && defs.length > 0
          ? estimateCombatOutcome(
              sqs.map((s) => s.id),
              n.id,
              state,
              supplied,
            )?.forecast ?? ''
          : ''
      console.log(
        `     -> ${n.id.padEnd(7)} ${n.name.padEnd(14)} owner=${n.ownerId.padEnd(8)} [${n.terrain}] ${road.padEnd(8)} ${camp} ${fc ? `[Forecast:${fc}]` : ''}`,
      )
    }
  }
}

const [, , cmd, ...args] = process.argv

if (cmd === 'new') {
  const seed = Number(args[0]) || 1042
  const diff = (args[1] as Difficulty) || 'standard'
  const truce = args[2] !== undefined ? Number(args[2]) : undefined
  const fresh = createInitialGameState(seed, diff, truce)
  saveState(fresh)
  console.log(`Started new campaign (seed=${seed}, difficulty=${diff}, truce=${fresh.truceEndTick}t)`)
  printStatus(fresh)
} else if (cmd === 'status') {
  printStatus(loadState())
} else if (cmd === 'forces') {
  printForces(loadState())
} else if (cmd === 'map') {
  printMap(loadState())
} else if (cmd === 'move') {
  const [sqId, provId] = args
  let state = loadState()
  const target = state.provinces[provId]
  if (target && isBlockedByTruce('valoria', target.ownerId, isTruceActive(state))) {
    console.log(`BLOCKED: Truce active (${state.truceEndTick - state.tick} ticks left) — cannot invade ${target.name} yet!`)
  } else {
    const before = state.squads[sqId]?.status
    state = issueMoveOrder(state, sqId, provId)
    saveState(state)
    const sq = state.squads[sqId]
    const fc = estimateCombatOutcome([sqId], provId, state, getSupplied(state))
    console.log(
      `Move ${sqId} -> ${provId} (${target?.name}): status ${before} -> ${sq?.status}${fc ? ` | Forecast: ${fc.forecast} (${fc.ratio}x)` : ''}`,
    )
  }
} else if (cmd === 'halt') {
  const [sqId] = args
  let state = loadState()
  state = cancelMoveOrder(state, sqId)
  saveState(state)
  console.log(`Halted ${sqId}: status=${state.squads[sqId]?.status}`)
} else if (cmd === 'fortify') {
  const [sqId] = args
  let state = loadState()
  state = toggleFortifyOrder(state, sqId)
  saveState(state)
  console.log(`Fortify ${sqId}: status=${state.squads[sqId]?.status} entrench=${state.squads[sqId]?.entrenchProgress ?? 0}%`)
} else if (cmd === 'join') {
  const [soloId, groupId] = args
  let state = loadState()
  state = joinGroup(state, soloId, groupId)
  saveState(state)
  console.log(`Joined ${soloId} -> ${groupId}: members=${state.squads[groupId]?.members.length ?? 0}`)
} else if (cmd === 'detach') {
  const [groupId, memberId] = args
  let state = loadState()
  state = detachMemberFromGroup(state, groupId, memberId)
  saveState(state)
  console.log(`Detached ${memberId} from ${groupId}: remaining=${state.squads[groupId]?.members.length ?? 0}`)
} else if (cmd === 'promote') {
  const [sqId, memberId] = args
  let state = loadState()
  state = promoteUnitToHero(state, sqId, memberId)
  saveState(state)
  const groups = Object.values(state.squads).filter((s) => s.factionId === 'valoria' && s.isGroup)
  console.log(`Promoted ${memberId} from ${sqId}. Valoria Hero Groups (${groups.length}): ${groups.map((g) => `${g.id}:${g.name}`).join(', ')}`)
} else if (cmd === 'upgrade') {
  const [provId, upg] = args
  let state = loadState()
  state = buildProvinceUpgrade(state, 'valoria', provId, upg as ProvinceUpgradeId)
  saveState(state)
  console.log(`Built ${upg} in ${provId}. Gold now: ${state.factions.valoria.gold}`)
} else if (cmd === 'recruit') {
  const [unitType, provId] = args
  let state = loadState()
  const prov = state.provinces[provId]
  if (prov && !canRecruitInProvince(prov)) {
    console.log(`BLOCKED: ${prov.name} is not a Citadel or Control Point!`)
  } else {
    state = queueRecruitment(state, 'valoria', unitType as UnitTypeId, provId)
    saveState(state)
    console.log(`Queued ${unitType} in ${provId}. Queue len: ${state.recruitmentQueue.filter((r) => r.factionId === 'valoria').length}, Gold: ${state.factions.valoria.gold}`)
  }
} else if (cmd === 'stance') {
  let state = loadState()
  state = setFactionStance(state, 'valoria', args[0] as RealmStance)
  saveState(state)
  console.log(`Stance set to ${state.factions.valoria.stance}`)
} else if (cmd === 'tick') {
  const count = Math.min(200, Math.max(1, Number(args[0]) || 12))
  let state = loadState()
  const startEventId = state.events[0]?.id
  for (let i = 0; i < count; i++) {
    state = advanceTick(state)
    if (state.winnerFactionId) break
  }
  saveState(state)
  console.log(`Advanced to tick ${state.tick}.`)
  const newEvents = []
  for (const ev of state.events) {
    if (ev.id === startEventId) break
    newEvents.push(ev)
  }
  if (newEvents.length > 0) {
    console.log('New Events:')
    for (const ev of newEvents.reverse()) {
      console.log(`  [T${ev.tick}] ${ev.text}`)
    }
  }
  printStatus(state)
} else {
  console.log('Commands: new [seed] [diff] [truce] | status | map | forces | move <sq> <prov> | halt <sq> | fortify <sq> | recruit <unit> <prov> | join <solo> <group> | detach <group> <member> | promote <sq> <member> | upgrade <prov> <fort|market|spire> | stance <balanced|vanguard|bulwark|arcane> | tick [N]')
}
