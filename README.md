# ♛ Crown & Vanguard

A lightweight, real-time-with-pause medieval fantasy grand strategy game built for desktop and mobile web browsers — blending **Hearts of Iron IV / Europa Universalis IV** maneuver warfare with **Warcraft III** fantasy flavor on a low-poly 3D wooden war-table.

**Play live:** https://lfarroco.github.io/vanguard/

---

## Features

### Halfway Combat & Tactical Maneuver
- **50% Halfway Clashes**: When a marching army reaches 50% progress into a defended province, multi-tick combat erupts between the two borders — giving you time to reinforce, counter-attack, or flank.
- **Multi-Front Flanking**: Attacking a province from 2 or more adjacent borders grants a Flanking combat bonus.
- **Punishing Retreats & Encirclement**: Defeated armies lose **20% HP** on retreat, gain bonus retreat speed to regroup, and suffer slower **shaken morale recovery** below 35% morale. If an army's retreat path is cut off or conquered, it **shatters**.
- **Fortify & Sieges**: Order stationed units to **Fortify** for entrenchment defense bonuses (favoring infantry and archers over cavalry and mages). Fortified Citadels and Watchtower Forts must be besieged before capture; **Trebuchets** accelerate breaches.

### Units, Groups & 1–3★ Auto-Veterancy
- **7 Recruitable Fantasy Units**: Footmen, Archers, Knights, Arcane Mages, Paladins, Trebuchets, and flying **Gryphon Riders** (which ignore off-road penalties and fly over impassable mountain peaks).
- **Automatic Veterancy (`★ → ★★ → ★★★`)**: Units gain XP in combat and automatically level up in-place:
  - `★` (80 XP): `+8%` combat stats and earns a unique veteran name.
  - `★★` (180 XP): `+16%` combat stats and becomes eligible to lead and name a Group.
  - `★★★` (320 XP): `+25%` combat stats.
- **Unlimited Groups**: Bundle up to 6 units per Group (`+ New Grp` / `+ Gather` / `Roster` drag-and-drop). The strongest `★★+` veteran automatically leads and names the Company.

### Economy, Supply & Neutral Camps
- **Opening Truce & Creep Camps**: Matches open with a configurable truce (default 15 days) where both Valoria and Ironhold expand into **Bandit, Ogre, and Golem camps** for Gold, Mana, Manpower, and XP. Neutral camps regenerate between fights to prevent chip-damage exploits.
- **Dragonbane Objective**: Slaying the **Elder Dragon** guarding the central Citadel grants a permanent `+15%` Attack & Breakthrough bonus.
- **Province Upgrades**: Construct **Watchtower Forts**, **Guildhalls** (+Gold & Manpower), and **Arcane Spires** (+Mana & +50% Morale recovery).
- **Supply Lines & Overcrowding Attrition**: Provinces have per-terrain Supply Limits (Plains 5, Woodlands/Highlands 4, Mountains/Fenlands 3, Citadels 6). Overcrowded stacks suffer daily attrition (`☠`), and units cut off from a Citadel suffer a `-25%` combat penalty.
- **Fog of War**: Controlled provinces and stationed squads reveal their immediate neighbors.

### 3 Selectable Realm Maps & Victory Crowns
Each map is mirror-symmetric with distinct strategic terrain, live SVG minimap preview, and persistent **♛ Victory Crowns** saved in `localStorage`:
1. **Crownreach Heartland** (*Balanced · Classic*) — Open plains and woodlands converging on the Dragon-guarded Citadel of Crownreach.
2. **Twin Peaks Divide** (*Mountain Passes · Chokepoints*) — An alpine spine of impassable peaks splits the realm into northern and southern passes, favoring forts and flying flanks.
3. **Shattered Fenlands** (*High Mana · Open Flanks*) — Wide plains and arcane marshes with no central peaks for fast cavalry raids and multi-front wars.

**Victory Conditions:** Capture the enemy Capital after the truce ends, or control **85%** of all passable provinces.

### Presentation, Audio & Customization
- **Live AI-vs-AI Title Screen**: Opens on a pre-warmed Valoria AI vs Ironhold AI war orbiting the 3D war-table, with **Continue Match** (autosave), **New Match**, **Options & Balance**, **How to Play**, and **Fullscreen**.
- **Balance & Visual Options**: Live sliders for Recruitment Time, Resource Income, Manpower Income, Army Upkeep, Morale Recovery, Opening Truce, plus toggles for **Tilt-Shift Miniature Lens** and **Theme Music**.
- **Zero-Asset Web Audio Engine**: Synthesized medieval sound effects (march drums, clashes, promotion fanfare, truce-end war horn, conquest/loss triads) and two 128-step orchestral MIDI-style themes (Title Overture & Gameplay Exploration).

---

## Controls

| Action | Desktop | Mobile / Touch |
|---|---|---|
| **Pan Camera** | `WASD` / Arrow keys / Middle or Right-drag | 1-finger drag |
| **Zoom / Rotate** | Mouse wheel / `Q` & `E` | 2-finger pinch |
| **Select & Radial Menu** | Left-click province or nameplate | Tap province or nameplate |
| **Fan Out Stack** | Click multi-squad nameplate → click sub-nameplate | Tap multi-squad nameplate → tap sub-nameplate |
| **March / Attack** | Right-click target province (or radial **March** → click) | Radial **March** → tap target province |
| **Inspect Info Tooltip** | Hover any province or unit nameplate | Hold-tap (~380ms) any province or nameplate |
| **Pause / Speed** | `Space` · `1` `2` `3` `4` | Lower-right **▶ Play / ⏸ Pause** + Top bar |
| **Map Mode / Cycle Idle** | `M` (Political/Terrain) · `Tab` (Idle squad) | Top bar **Political / Terrain** · Alert banners |

---

## Architecture

The simulation engine is completely pure and deterministic (functional TypeScript with zero DOM or Three.js dependencies), making it fast to unit-test and playtest headlessly:

```text
src/
├── audio/
│   ├── music.ts           # 128-step Web Audio orchestral Title & Gameplay themes
│   └── sfx.ts             # Synthesized SFX (march, clash, promote, warhorn, conquest)
├── game/
│   ├── types.ts           # Immutable game state, unit, map, and settings types
│   ├── units.ts           # Unit stats, camp tiers, terrain modifiers, 1–3★ scaling
│   ├── settings.ts        # Balance settings, autosave, and victory crown persistence
│   ├── mapGen.ts          # Mirror-symmetric Voronoi map & Royal Road generator (3 maps)
│   ├── pathing.ts         # Shortest-path routing, camp avoidance, supply & Fog of War BFS
│   ├── groups.ts          # Group formation, gathering, splitting, and auto-veterancy XP
│   ├── combat.ts          # Multi-tick combat resolution, flanking, forecasts, retreats
│   ├── simulation.ts      # Pure tick engine, orders, sieges, victory checks, AI demo
│   ├── ai.ts              # Strategic AI (expansion, grouping, builds, capital defense)
│   ├── alerts.ts          # EU4-style severity alert banner engine
│   └── *.test.ts          # 32 Vitest unit, balance, and edge-case tests
├── render/
│   ├── meshBuilders.ts    # Low-poly 3D castles, trees, units, and wooden war-table
│   └── scene.ts           # Three.js WebGL scene, camera controller, zero-lag overlay sync
└── ui/
    ├── TitleScreen.tsx    # Live AI-vs-AI title overlay (Continue, New Match, Options, Help)
    ├── MatchConfigForm.tsx# Shared map selector, crowns, difficulty, seed, minimap preview
    ├── MapPreview.tsx     # Live SVG Voronoi minimap renderer
    ├── RadialMenu.tsx     # World-anchored Civ-VI-style radial action ring
    ├── MapOverlays.tsx    # Expandable sub-nameplates, loot/promotion bursts, battle pins
    ├── EntityTooltip.tsx  # Hover (desktop) / hold-tap (mobile) province & squad inspector
    ├── SquadRosterPanel.tsx# Drag-and-drop & 1-click Free Units / Groups organizer
    ├── GroupsBar.tsx      # Scrollable bottom bar of active Companies
    ├── TopBar.tsx         # Resources, clock, speed, map mode, mute, fullscreen
    ├── AlertBanners.tsx   # Red / yellow / green EU4-style alert pennants
    ├── BattlePanel.tsx    # Live tactical battle breakdown modal
    ├── OptionsModal.tsx   # Balance sliders, Tilt-Shift toggle, Theme Music toggle
    ├── HowToPlayModal.tsx # Built-in gameplay guide
    └── SetupModal.tsx     # In-game Match Setup & menu modal
```

---

## Development

**Tech Stack:** React 19, TypeScript, Vite, Three.js, Vitest, Web Audio API.

```bash
npm install
npm run dev      # Start local Vite dev server
npm test         # Run all 32 Vitest unit, balance & edge-case tests
npm run build    # Type-check (tsc) and build production bundle
npm run preview  # Preview production build locally
```

### Deployment
Pushing to `main` automatically builds and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
