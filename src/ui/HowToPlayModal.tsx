type HowToPlayModalProps = {
  onClose: () => void
  inline?: boolean
}

type GuideSection = {
  title: string
  bullets: string[]
}

const SECTIONS: GuideSection[] = [
  {
    title: 'Controls & Navigation',
    bullets: [
      'Click or tap any owned province or unit nameplate to open its radial action ring.',
      'Select a unit → March → tap a destination province (or right-click on desktop) to move or attack.',
      'Tap a stacked nameplate to fan it out into individual sub-nameplates and pick a single group.',
      'Hover (desktop) or hold-tap (mobile) any province or unit to inspect full stats, income, and roster.',
    ],
  },
  {
    title: 'Halfway Combat, Fortifying & Sieges',
    bullets: [
      'Battles erupt when an attacker reaches 50% of its march into a defended province.',
      'Attacking from 2+ adjacent provinces grants a Flanking bonus; rough terrain and Forts favor defenders.',
      'Defeated armies lose 20% HP on retreat and recover morale slowly while shaken. Encircled retreats shatter!',
      'Use Fortify to entrench stationed troops (infantry and archers gain the highest defense bonus).',
      'Fortified Citadels and Watchtower Forts must be besieged before capture; Trebuchets breach walls faster.',
    ],
  },
  {
    title: 'Groups & 1–3★ Veterancy',
    bullets: [
      'Recruit individual units at your Capital or captured Citadels, then bundle up to 6 into a Group (+ New Grp / + Gather).',
      'Units earn XP in combat and automatically level up in-place: ★ (+8%, earns a unique name), ★★ (+16%, eligible to lead a Group), and ★★★ (+25%).',
      'The strongest ★★+ veteran automatically leads and names its Company. Tap Roster on any Group to drag or split units.',
    ],
  },
  {
    title: 'Economy, Supply & Neutral Camps',
    bullets: [
      'During the opening truce, clear Bandit, Ogre, and Golem camps for Gold, Mana, Manpower, and XP. Camps regenerate if not defeated!',
      'Build Guildhalls (+Gold & Manpower), Arcane Spires (+Mana & faster Morale recovery), and Watchtower Forts.',
      'Avoid overcrowding beyond a province’s Supply Limit (☠ attrition) and keep supply lines linked to a Citadel.',
      'Slaying the Elder Dragon in the central Citadel grants the permanent Dragonbane combat bonus (+15% Attack & Breakthrough).',
    ],
  },
  {
    title: 'Victory Conditions',
    bullets: [
      'Capture the enemy Capital after the truce ends, or control 85% of all passable provinces.',
      'Winning a realm map awards a permanent ♛ Crown icon in the map selector.',
    ],
  },
]

export const HowToPlayModal = ({ onClose, inline = false }: HowToPlayModalProps) => {
  const body = (
    <div
      className="panel"
      style={{
        width: 'min(480px, 92vw)',
        maxHeight: '86vh',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div className="panel-header">
        <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: '#fef08a' }}>
          📖 How to Play
        </div>
        <button className="btn" style={{ padding: '4px 9px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
        {SECTIONS.map((sec) => (
          <div
            key={sec.title}
            className="wc3-well"
            style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 5 }}
          >
            <strong className="font-display" style={{ fontSize: 12.5, color: '#fef08a' }}>
              {sec.title}
            </strong>
            <ul
              style={{
                margin: 0,
                paddingLeft: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                fontSize: 11.5,
                lineHeight: 1.4,
                color: '#e2d9c8',
              }}
            >
              {sec.bullets.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}

        <button className="btn btn-gold" style={{ width: '100%', padding: '9px' }} onClick={onClose}>
          ✓ Got It
        </button>
      </div>
    </div>
  )

  if (inline) return body

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>{body}</div>
    </div>
  )
}
