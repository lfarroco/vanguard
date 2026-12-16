import { useState } from 'react'
import type { FactionId, Squad } from '../game/types'
import { formatStars, MAX_GROUP_SIZE, MIN_LEADER_STARS, pickGroupLeader } from '../game/units'
import { GameIcon, squadIconId } from './GameIcon'

type SquadRosterPanelProps = {
  provinceId: string | null
  squads: Squad[]
  playerFactionId: FactionId
  onSelectSquad: (squadId: string, additive: boolean) => void
  onFormGroup: (provinceId: string) => void
  onJoinGroup: (soloSquadId: string, targetGroupId: string) => void
  onGatherIntoGroup: (groupId: string) => void
  onDetachMember: (groupId: string, memberId: string) => void
  onTransferMember: (fromGroupId: string, memberId: string, toGroupId: string) => void
}

export const SquadRosterPanel = ({
  provinceId,
  squads,
  playerFactionId,
  onSelectSquad,
  onFormGroup,
  onJoinGroup,
  onGatherIntoGroup,
  onDetachMember,
  onTransferMember,
}: SquadRosterPanelProps) => {
  const [dragPayload, setDragPayload] = useState<{
    kind: 'solo' | 'member'
    squadId: string
    memberId?: string
  } | null>(null)
  const [dropZoneId, setDropZoneId] = useState<string | null>(null)

  if (squads.length === 0) return null

  const friendlyFree = squads.filter((s) => s.factionId === playerFactionId && !s.isGroup)
  const friendlyGroups = squads.filter((s) => s.factionId === playerFactionId && s.isGroup)
  const otherSquads = squads.filter((s) => s.factionId !== playerFactionId)
  const hasFriendly = friendlyFree.length > 0 || friendlyGroups.length > 0

  const handleDropOnFree = () => {
    if (dragPayload && dragPayload.kind === 'member' && dragPayload.memberId) {
      onDetachMember(dragPayload.squadId, dragPayload.memberId)
    }
    setDragPayload(null)
    setDropZoneId(null)
  }

  const handleDropOnGroup = (targetGroupId: string) => {
    if (!dragPayload) return
    if (dragPayload.kind === 'solo') {
      onJoinGroup(dragPayload.squadId, targetGroupId)
    } else if (
      dragPayload.kind === 'member' &&
      dragPayload.memberId &&
      dragPayload.squadId !== targetGroupId
    ) {
      onTransferMember(dragPayload.squadId, dragPayload.memberId, targetGroupId)
    }
    setDragPayload(null)
    setDropZoneId(null)
  }

  const movableFree = friendlyFree.filter(
    (s) => s.status !== 'fighting' && s.status !== 'retreating',
  )
  const canFormNewGroup =
    provinceId !== null &&
    (movableFree.length >= 2 ||
      movableFree.some((s) => (s.members[0]?.stars ?? 0) >= MIN_LEADER_STARS))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
        Squads
        {hasFriendly && (
          <span style={{ fontSize: 9.5, color: '#94a3b8', fontWeight: 500, marginLeft: 5 }}>
            (drag units to group)
          </span>
        )}
      </div>

      {hasFriendly && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDropZoneId('free')
          }}
          onDragLeave={() => setDropZoneId((z) => (z === 'free' ? null : z))}
          onDrop={(e) => {
            e.preventDefault()
            handleDropOnFree()
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            padding: '5px 6px',
            borderRadius: 4,
            background: dropZoneId === 'free' ? 'rgba(250, 204, 21, 0.14)' : 'rgba(15, 14, 12, 0.65)',
            border: `1px dashed ${dropZoneId === 'free' ? '#facc15' : '#574a35'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
            <span style={{ fontSize: 9.5, color: '#c4b8a1', fontWeight: 700, letterSpacing: '0.04em' }}>
              == Free units ==
            </span>
            {canFormNewGroup && provinceId && (
              <button
                className="btn btn-gold"
                style={{ padding: '1px 6px', fontSize: 9 }}
                onClick={() => onFormGroup(provinceId)}
              >
                + New Group
              </button>
            )}
          </div>
          {friendlyFree.length === 0 ? (
            <div style={{ fontSize: 9.5, color: '#64748b', textAlign: 'center', padding: '2px 0' }}>
              Drop a unit here to detach
            </div>
          ) : (
            friendlyFree.map((sq) => {
              const m = sq.members[0]
              const canMove = sq.status !== 'fighting' && sq.status !== 'retreating'
              const firstOpenGroup = canMove
                ? friendlyGroups.find(
                    (g) =>
                      g.provinceId === sq.provinceId &&
                      g.status !== 'fighting' &&
                      g.status !== 'retreating' &&
                      g.members.length + sq.members.length <= MAX_GROUP_SIZE,
                  )
                : undefined
              return (
                <div
                  key={sq.id}
                  draggable={canMove}
                  onDragStart={() => setDragPayload({ kind: 'solo', squadId: sq.id })}
                  onDragEnd={() => {
                    setDragPayload(null)
                    setDropZoneId(null)
                  }}
                  onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 5,
                    padding: '3px 6px',
                    borderRadius: 3,
                    background: '#1e1b17',
                    border: '1px solid #4d402c',
                    cursor: canMove ? 'grab' : 'pointer',
                    fontSize: 10.5,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <GameIcon id={squadIconId(sq)} size={16} />
                    <span style={{ color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sq.name}
                    </span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    {firstOpenGroup && (
                      <button
                        className="btn"
                        style={{ padding: '1px 5px', fontSize: 9, borderColor: '#c9a24b', color: '#fef08a' }}
                        onClick={(e) => {
                          e.stopPropagation()
                          onJoinGroup(sq.id, firstOpenGroup.id)
                        }}
                      >
                        + Grp
                      </button>
                    )}
                    <span style={{ fontSize: 9.5, color: m && m.stars > 0 ? '#facc15' : '#94a3b8' }}>
                      {m ? (m.stars >= 3 ? '★★★' : `${formatStars(m.stars)} ${m.xp}/${m.maxXp}`) : ''}
                    </span>
                  </span>
                </div>
              )
            })
          )}
        </div>
      )}

      {friendlyGroups.map((grp) => {
        const leader = pickGroupLeader(grp.members)
        const sortedMembers = [...grp.members].sort((a, b) => {
          if (a.id === leader?.id) return -1
          if (b.id === leader?.id) return 1
          if (b.stars !== a.stars) return b.stars - a.stars
          return b.xp - a.xp
        })
        const canAccept =
          grp.status !== 'fighting' &&
          grp.status !== 'retreating' &&
          grp.members.length < MAX_GROUP_SIZE
        const isOver = dropZoneId === grp.id
        const hasMovableFreeInSameProv = friendlyFree.some(
          (f) =>
            f.provinceId === grp.provinceId &&
            f.status !== 'fighting' &&
            f.status !== 'retreating',
        )
        return (
          <div
            key={grp.id}
            onDragOver={(e) => {
              if (!canAccept) return
              e.preventDefault()
              setDropZoneId(grp.id)
            }}
            onDragLeave={() => setDropZoneId((z) => (z === grp.id ? null : z))}
            onDrop={(e) => {
              e.preventDefault()
              handleDropOnGroup(grp.id)
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
              padding: '5px 6px',
              borderRadius: 4,
              background: isOver ? 'rgba(250, 204, 21, 0.16)' : 'rgba(26, 22, 16, 0.9)',
              border: `1.5px solid ${isOver ? '#facc15' : '#8a6d3b'}`,
            }}
          >
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                className="btn"
                style={{
                  flex: 1,
                  justifyContent: 'space-between',
                  padding: '3px 6px',
                  fontSize: 10.5,
                  borderColor: '#c9a24b',
                  background: 'rgba(180, 130, 30, 0.2)',
                }}
                onClick={(e) => onSelectSquad(grp.id, e.shiftKey)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fef08a', fontWeight: 700, minWidth: 0 }}>
                  <GameIcon id={leader ? leader.unitType : squadIconId(grp)} size={16} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {leader ? `${leader.name} ${formatStars(leader.stars)}` : grp.name}
                  </span>
                </span>
                <span style={{ color: '#facc15', fontSize: 9.5, flexShrink: 0 }}>
                  {grp.members.length}/{MAX_GROUP_SIZE}
                </span>
              </button>
              {canAccept && hasMovableFreeInSameProv && (
                <button
                  className="btn btn-gold"
                  style={{ padding: '3px 6px', fontSize: 9.5, flexShrink: 0 }}
                  onClick={(e) => {
                    e.stopPropagation()
                    onGatherIntoGroup(grp.id)
                  }}
                >
                  + All
                </button>
              )}
            </div>

            {sortedMembers.map((m) => {
              const isLeader = leader?.id === m.id
              const canDrag =
                grp.status !== 'fighting' &&
                grp.status !== 'retreating' &&
                grp.members.length > 1
              return (
                <div
                  key={m.id}
                  draggable={canDrag}
                  onDragStart={() =>
                    setDragPayload({ kind: 'member', squadId: grp.id, memberId: m.id })
                  }
                  onDragEnd={() => {
                    setDragPayload(null)
                    setDropZoneId(null)
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 5,
                    marginLeft: 8,
                    padding: '2px 6px',
                    borderRadius: 3,
                    background: isLeader ? 'rgba(180, 130, 30, 0.14)' : '#171512',
                    border: `1px solid ${isLeader ? '#9c7a3c' : '#3f3628'}`,
                    cursor: canDrag ? 'grab' : 'default',
                    fontSize: 10,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <GameIcon id={m.unitType} size={15} />
                    <span style={{ color: isLeader ? '#fef08a' : '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {isLeader ? `♛ ${m.name}` : m.name}
                    </span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    <span style={{ fontSize: 9, color: m.stars > 0 ? '#facc15' : '#94a3b8' }}>
                      {m.stars >= 3 ? '★★★' : `${formatStars(m.stars)} ${m.xp}/${m.maxXp}`}
                    </span>
                    {canDrag && (
                      <button
                        className="btn"
                        style={{ padding: '0px 5px', fontSize: 10, lineHeight: 1.2 }}
                        onClick={() => onDetachMember(grp.id, m.id)}
                        title="Detach to Free units"
                      >
                        −
                      </button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        )
      })}

      {otherSquads.map((sq) => (
        <button
          key={sq.id}
          className="btn"
          style={{ justifyContent: 'space-between', padding: '4px 7px', fontSize: 10.5 }}
          onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <GameIcon id={squadIconId(sq)} size={16} /> {sq.isGroup ? '♛ ' : ''}{sq.name}
          </span>
          <span style={{ color: '#38bdf8' }}>{Math.round(sq.org)}/{sq.maxOrg}</span>
        </button>
      ))}
    </div>
  )
}
