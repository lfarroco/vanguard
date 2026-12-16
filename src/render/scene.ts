import * as THREE from 'three'
import { computeVisibleProvinces, getSquadWorldPosition } from '../game/simulation'
import type { GameState, MapMode, Province, Squad, Vec2 } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'
import {
  blendColors,
  buildArcaneSpire,
  buildBattleMesh,
  buildCitadel,
  buildCottage,
  buildGuildhall,
  buildHill,
  buildLavaFissure,
  buildMarshPool,
  buildMountain,
  buildProvinceRoads,
  buildSquadMesh,
  buildTree,
  buildWarTableBackdrop,
  buildWatchtower,
  createBorderRibbon,
  createProvinceExtrusion,
  createSeededRng,
  getDominantUnit,
  pointInsidePolygon,
  type BattleVisual,
  type ProvinceVisual,
  type SquadVisual,
} from './meshBuilders'

export type SelectionBoxRect = {
  x1: number
  y1: number
  x2: number
  y2: number
}

export type OverlayAnchorTarget =
  | { kind: 'province'; id: string; el: HTMLElement }
  | { kind: 'squadGroup'; squadIds: string[]; el: HTMLElement }
  | { kind: 'battle'; id: string; el: HTMLElement }

export type OverlayRegistry = {
  setTarget: (key: string, target: OverlayAnchorTarget | null) => void
}

export type SceneCallbacks = {
  onSelectProvince: (provinceId: string | null) => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectSquadsInBox: (squadIds: string[], additive: boolean) => void
  onSelectBattle: (battleId: string) => void
  onOrderMove: (targetProvinceId: string) => void
  onHoverProvince: (provinceId: string | null) => void
  onLongPressProvince: (provinceId: string) => void
  onSelectionBoxChange: (rect: SelectionBoxRect | null) => void
}

export type SceneController = {
  syncState: (
    state: GameState,
    selectedProvinceId: string | null,
    selectedSquadIds: string[],
    selectedBattleId: string | null,
    mapMode: MapMode,
    spectatorMode?: boolean,
  ) => void
  overlayRegistry: OverlayRegistry
  focusPosition: (pos: Vec2) => void
  dispose: () => void
}


export const createSceneController = (
  container: HTMLElement,
  initialState: GameState,
  callbacks: SceneCallbacks,
): SceneController => {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#100b08')
  scene.fog = new THREE.FogExp2('#100b08', 0.0115)

  const camera = new THREE.PerspectiveCamera(
    44,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.5,
    180,
  )

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(container.clientWidth, container.clientHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.28
  container.appendChild(renderer.domElement)

  const hemiLight = new THREE.HemisphereLight('#fff7e8', '#5c4636', 1.22)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight('#fff2db', 1.95)
  sunLight.position.set(19, 29, 17)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.left = -28
  sunLight.shadow.camera.right = 28
  sunLight.shadow.camera.top = 22
  sunLight.shadow.camera.bottom = -22
  sunLight.shadow.camera.near = 5
  sunLight.shadow.camera.far = 80
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  const rimLight = new THREE.DirectionalLight('#fde4be', 0.62)
  rimLight.position.set(-18, 14, -16)
  scene.add(rimLight)

  const warTable = buildWarTableBackdrop(scene)

  const provinceVisuals: Record<string, ProvinceVisual> = {}
  const provinceMeshes: THREE.Mesh[] = []

  const propRng = createSeededRng(4242)
  for (const prov of Object.values(initialState.provinces)) {
    const group = new THREE.Group()
    const geo = createProvinceExtrusion(prov)
    const ownerColor = initialState.factions[prov.ownerId].color
    const isEastern = prov.center.x > 0
    const mat = new THREE.MeshStandardMaterial({
      color: blendColors(ownerColor, '#1e293b', 0.18),
      flatShading: true,
      roughness: 0.84,
      metalness: 0.05,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData = { provinceId: prov.id }
    group.add(mesh)
    provinceMeshes.push(mesh)

    const borderGeo = createBorderRibbon(prov)
    const borderMat = new THREE.MeshBasicMaterial({
      color: prov.ownerId === 'valoria' ? '#38bdf8' : '#ef4444',
      transparent: true,
      opacity: 0.88,
    })
    const borderMesh = new THREE.Mesh(borderGeo, borderMat)
    group.add(borderMesh)

    let flagMaterial: THREE.MeshStandardMaterial | null = null
    const topY = prov.elevation + 0.06

    if (prov.terrain === 'citadel' || prov.isCapital) {
      const citadel = buildCitadel(ownerColor, prov.isCapital, isEastern)
      citadel.group.position.set(prov.center.x, topY, prov.center.z)
      group.add(citadel.group)
      flagMaterial = citadel.flagMaterial
    } else if (prov.terrain === 'forest') {
      for (let t = 0; t < 8; t++) {
        const angle = (t / 8) * Math.PI * 2 + propRng() * 0.6
        const dist = 0.55 + propRng() * 1.35
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const tree = buildTree(0.75 + propRng() * 0.45, propRng, isEastern)
          tree.position.set(candidate.x, topY, candidate.z)
          group.add(tree)
        }
      }
    } else if (prov.terrain === 'peaks') {
      const centerPeak = buildMountain(1.55, isEastern)
      centerPeak.position.set(prov.center.x, topY - 0.08, prov.center.z)
      group.add(centerPeak)
      for (let m = 0; m < 5; m++) {
        const angle = (m / 5) * Math.PI * 2 + 0.2
        const dist = 0.72 + propRng() * 0.75
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const peak = buildMountain(1.0 + propRng() * 0.45, isEastern && m % 2 === 0)
          peak.position.set(candidate.x, topY - 0.06, candidate.z)
          group.add(peak)
        }
      }
    } else if (prov.terrain === 'mountains') {
      for (let m = 0; m < 4; m++) {
        const angle = (m / 4) * Math.PI * 2 + 0.3
        const dist = 0.45 + propRng() * 0.9
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const peak = buildMountain(0.78 + propRng() * 0.45, isEastern && m === 0)
          peak.position.set(candidate.x, topY - 0.05, candidate.z)
          group.add(peak)
        }
      }
    } else if (prov.terrain === 'hills') {
      for (let h = 0; h < 3; h++) {
        const angle = (h / 3) * Math.PI * 2
        const dist = 0.78
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const hill = buildHill(0.88 + propRng() * 0.35, isEastern)
          hill.position.set(candidate.x, topY, candidate.z)
          group.add(hill)
        }
      }
    } else if (prov.terrain === 'marsh') {
      for (let p = 0; p < 3; p++) {
        const angle = p * 2.1 + propRng()
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 0.9,
          z: prov.center.z + Math.sin(angle) * 0.9,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          if (isEastern && p === 0) {
            const lava = buildLavaFissure(1.1)
            lava.position.set(candidate.x, topY, candidate.z)
            lava.rotation.y = propRng() * Math.PI
            group.add(lava)
          } else {
            const pool = buildMarshPool(0.85 + propRng() * 0.35)
            pool.position.set(candidate.x, topY, candidate.z)
            group.add(pool)
          }
        }
      }
    } else if (prov.terrain === 'plains') {
      for (let c = 0; c < 2; c++) {
        const angle = c * 2.8 + 0.4
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 0.85,
          z: prov.center.z + Math.sin(angle) * 0.85,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const cottage = buildCottage(0.95)
          cottage.position.set(candidate.x, topY, candidate.z)
          cottage.rotation.y = propRng() * Math.PI
          group.add(cottage)
        }
      }
      for (let t = 0; t < 2; t++) {
        const angle = t * 3.1 + 1.5
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 1.2,
          z: prov.center.z + Math.sin(angle) * 1.2,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const tree = buildTree(0.68, propRng, isEastern)
          tree.position.set(candidate.x, topY, candidate.z)
          group.add(tree)
        }
      }
    }

    scene.add(group)
    provinceVisuals[prov.id] = {
      group,
      mesh,
      material: mat,
      borderMesh,
      borderMaterial: borderMat,
      flagMaterial,
      fortMesh: null,
      marketMesh: null,
      spireMesh: null,
    }
  }

  scene.add(buildProvinceRoads(initialState.provinces, initialState.roadEdges))

  const squadVisuals: Record<string, SquadVisual> = {}
  const battleVisuals: Record<string, BattleVisual> = {}
  const movementLinesGroup = new THREE.Group()
  scene.add(movementLinesGroup)

  let currentState = initialState
  let currentSelectedProv: string | null = null
  let currentSelectedSquads: string[] = []
  let currentSelectedBattle: string | null = null
  let currentMapMode: MapMode = 'political'
  let currentSpectatorMode = false
  let hoveredProvId: string | null = null

  const cameraTarget = new THREE.Vector3(-17, 0, 1)
  let cameraDistance = 26
  let cameraAzimuth = 0
  let cameraPolar = 0.88

  const updateCameraTransform = () => {
    const x = cameraTarget.x + Math.sin(cameraAzimuth) * Math.sin(cameraPolar) * cameraDistance
    const y = Math.cos(cameraPolar) * cameraDistance
    const z = cameraTarget.z + Math.cos(cameraAzimuth) * Math.sin(cameraPolar) * cameraDistance
    camera.position.set(x, y, z)
    camera.lookAt(cameraTarget)
  }
  updateCameraTransform()

  const pressedKeys = new Set<string>()
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    pressedKeys.add(e.key.toLowerCase())
  }
  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys.delete(e.key.toLowerCase())
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  let isDragging = false
  let isBoxSelecting = false
  let dragButton = -1
  let dragStartX = 0
  let dragStartY = 0
  let lastPointerX = 0
  let lastPointerY = 0
  let movedDuringDrag = false

  const activeTouches = new Map<number, { x: number; y: number }>()
  let lastPinchDist = 0
  let touchMoved = false
  let touchLongPressed = false
  let longPressTimer: number | null = null
  const clearLongPress = () => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer)
      longPressTimer = null
    }
  }

  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()

  const getPointerNdc = (clientX: number, clientY: number) => {
    const rect = renderer.domElement.getBoundingClientRect()
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
  }

  const pickProvince = (clientX: number, clientY: number): string | null => {
    getPointerNdc(clientX, clientY)
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(provinceMeshes, false)
    if (hits.length === 0) return null
    return (hits[0].object.userData.provinceId as string) ?? null
  }

  const pickSquad = (clientX: number, clientY: number): string | null => {
    getPointerNdc(clientX, clientY)
    raycaster.setFromCamera(pointerNdc, camera)
    const groups = Object.entries(squadVisuals).map(([id, v]) => {
      v.group.userData.squadId = id
      return v.group
    })
    const hits = raycaster.intersectObjects(groups, true)
    if (hits.length === 0) return null
    let obj: THREE.Object3D | null = hits[0].object
    while (obj) {
      if (typeof obj.userData.squadId === 'string') return obj.userData.squadId
      obj = obj.parent
    }
    return null
  }

  const panCameraByPixels = (dx: number, dy: number) => {
    const panSpeed = cameraDistance * 0.00145
    const forwardX = -Math.sin(cameraAzimuth)
    const forwardZ = -Math.cos(cameraAzimuth)
    const rightX = Math.cos(cameraAzimuth)
    const rightZ = -Math.sin(cameraAzimuth)

    cameraTarget.x = THREE.MathUtils.clamp(
      cameraTarget.x - (rightX * dx - forwardX * dy) * panSpeed,
      -30,
      30,
    )
    cameraTarget.z = THREE.MathUtils.clamp(
      cameraTarget.z - (rightZ * dx - forwardZ * dy) * panSpeed,
      -20,
      20,
    )
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      if (e.target !== renderer.domElement) return
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (activeTouches.size === 1) {
        dragStartX = e.clientX
        dragStartY = e.clientY
        lastPointerX = e.clientX
        lastPointerY = e.clientY
        touchMoved = false
        touchLongPressed = false
        clearLongPress()
        const startX = e.clientX
        const startY = e.clientY
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null
          if (!touchMoved && activeTouches.size === 1) {
            const provId = pickProvince(startX, startY)
            if (provId) {
              touchLongPressed = true
              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                navigator.vibrate(25)
              }
              callbacks.onLongPressProvince(provId)
            }
          }
        }, 380)
      } else {
        clearLongPress()
        touchMoved = true
        const pts = Array.from(activeTouches.values())
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      }
      return
    }
    if (e.button === 0 && e.target === renderer.domElement) {
      isBoxSelecting = true
      dragStartX = e.clientX
      dragStartY = e.clientY
      movedDuringDrag = false
      return
    }
    if (e.button === 1 || e.button === 2) {
      isDragging = true
      dragButton = e.button
      dragStartX = e.clientX
      dragStartY = e.clientY
      lastPointerX = e.clientX
      lastPointerY = e.clientY
      movedDuringDrag = false
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      if (!activeTouches.has(e.pointerId)) return
      const prev = activeTouches.get(e.pointerId)!
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (activeTouches.size >= 2) {
        clearLongPress()
        touchMoved = true
        const pts = Array.from(activeTouches.values())
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        if (lastPinchDist > 0) {
          const delta = lastPinchDist - dist
          cameraDistance = THREE.MathUtils.clamp(cameraDistance + delta * 0.08, 10, 52)
        }
        lastPinchDist = dist
        return
      }
      const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
      if (totalDist > 8) {
        touchMoved = true
        clearLongPress()
      }
      if (touchMoved) {
        panCameraByPixels(e.clientX - prev.x, e.clientY - prev.y)
      }
      return
    }
    if (isBoxSelecting) {
      const dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
      if (dist > 8) {
        movedDuringDrag = true
        callbacks.onSelectionBoxChange({
          x1: dragStartX,
          y1: dragStartY,
          x2: e.clientX,
          y2: e.clientY,
        })
      }
      return
    }
    if (isDragging) {
      const dx = e.clientX - lastPointerX
      const dy = e.clientY - lastPointerY
      lastPointerX = e.clientX
      lastPointerY = e.clientY

      const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
      if (totalDist > 6) movedDuringDrag = true

      if (movedDuringDrag) {
        panCameraByPixels(dx, dy)
      }
      return
    }

    pendingHoverX = e.clientX
    pendingHoverY = e.clientY
    hoverDirty = true
  }

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      const wasActive = activeTouches.delete(e.pointerId)
      clearLongPress()
      if (activeTouches.size < 2) {
        lastPinchDist = 0
      }
      if (!wasActive || touchMoved || touchLongPressed) return
      const sqId = pickSquad(e.clientX, e.clientY)
      if (sqId) {
        callbacks.onSelectSquad(sqId, false)
        return
      }
      const provId = pickProvince(e.clientX, e.clientY)
      callbacks.onSelectProvince(provId)
      return
    }
    if (e.button === 0) {
      const wasBox = isBoxSelecting && movedDuringDrag
      isBoxSelecting = false
      callbacks.onSelectionBoxChange(null)

      if (wasBox) {
        const minX = Math.min(dragStartX, e.clientX)
        const maxX = Math.max(dragStartX, e.clientX)
        const minY = Math.min(dragStartY, e.clientY)
        const maxY = Math.max(dragStartY, e.clientY)
        const rect = renderer.domElement.getBoundingClientRect()
        const pickedIds: string[] = []
        for (const [id, vis] of Object.entries(squadVisuals)) {
          const sq = currentState.squads[id]
          if (!sq || sq.factionId !== currentState.playerFactionId) continue
          const screen = projectPoint(
            new THREE.Vector3(vis.group.position.x, vis.group.position.y + 0.5, vis.group.position.z),
            rect.width,
            rect.height,
          )
          const sx = screen.x + rect.left
          const sy = screen.y + rect.top
          if (screen.visible && sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
            pickedIds.push(id)
          }
        }
        if (pickedIds.length > 0) {
          callbacks.onSelectSquadsInBox(pickedIds, e.shiftKey)
        }
        return
      }

      if (e.target !== renderer.domElement) return
      const sqId = pickSquad(e.clientX, e.clientY)
      if (sqId) {
        callbacks.onSelectSquad(sqId, e.shiftKey)
        return
      }
      const provId = pickProvince(e.clientX, e.clientY)
      callbacks.onSelectProvince(provId)
      return
    }

    if (isDragging && e.button === dragButton) {
      isDragging = false
      if (e.button === 2 && !movedDuringDrag) {
        const provId = pickProvince(e.clientX, e.clientY)
        if (provId) {
          callbacks.onOrderMove(provId)
        }
      }
    }
  }

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    cameraDistance = THREE.MathUtils.clamp(cameraDistance + e.deltaY * 0.018, 10, 52)
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  renderer.domElement.addEventListener('contextmenu', onContextMenu)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false })

  let viewportW = Math.max(1, container.clientWidth)
  let viewportH = Math.max(1, container.clientHeight)
  let pendingHoverX = 0
  let pendingHoverY = 0
  let hoverDirty = false
  let cachedVisibleProvs = computeVisibleProvinces(
    initialState.playerFactionId,
    initialState.provinces,
    initialState.squads,
  )

  const onResize = () => {
    viewportW = Math.max(1, container.clientWidth)
    viewportH = Math.max(1, container.clientHeight)
    camera.aspect = viewportW / viewportH
    camera.updateProjectionMatrix()
    renderer.setSize(viewportW, viewportH)
    lastOverlayTransforms.clear()
  }
  window.addEventListener('resize', onResize)

  const hasMovableSelection = (): boolean =>
    currentSelectedSquads.some((id) => {
      const sq = currentState.squads[id]
      return sq && sq.factionId === currentState.playerFactionId && sq.status !== 'fighting' && sq.status !== 'retreating'
    })

  const updateProvinceHighlights = (visibleProvs = cachedVisibleProvs) => {
    const canOrder = hasMovableSelection()
    for (const prov of Object.values(currentState.provinces)) {
      const vis = provinceVisuals[prov.id]
      if (!vis) continue
      const isVisible = visibleProvs.has(prov.id)
      const ownerColor = currentState.factions[prov.ownerId].color
      const glowBorderColor =
        prov.ownerId === 'valoria'
          ? '#38bdf8'
          : prov.ownerId === 'ironhold'
            ? '#ef4444'
            : '#475569'
      const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
      const isFrontline =
        prov.ownerId !== 'neutral' &&
        prov.neighbors.some(
          (nId) => currentState.provinces[nId]?.ownerId !== prov.ownerId,
        )
      const isEastern = prov.center.x > 4

      const terrainRegional = isEastern
        ? blendColors(terrainColor, '#4a3d3f', 0.35)
        : new THREE.Color(terrainColor)

      const base = TERRAIN_MODIFIERS[prov.terrain].isImpassable
        ? new THREE.Color('#64748b')
        : currentMapMode === 'political'
          ? prov.ownerId === 'neutral' || !isVisible
            ? blendColors('#6b7f6e', terrainColor, 0.34)
            : blendColors(ownerColor, '#1e293b', 0.08)
          : terrainRegional

      if (!isVisible) {
        base.lerp(new THREE.Color('#18202c'), 0.5)
      }

      if (prov.id === currentSelectedProv) {
        base.lerp(new THREE.Color('#fef08a'), 0.24)
        vis.borderMaterial.color.set('#facc15')
        vis.borderMaterial.opacity = 1
      } else if (prov.id === hoveredProvId) {
        base.lerp(new THREE.Color('#ffffff'), 0.16)
        if (canOrder && isVisible) {
          vis.borderMaterial.color.set(
            prov.ownerId === currentState.playerFactionId ? '#4ade80' : '#f87171',
          )
        } else {
          vis.borderMaterial.color.set('#f8fafc')
        }
        vis.borderMaterial.opacity = 1
      } else if (!isVisible) {
        vis.borderMaterial.color.set('#1e293b')
        vis.borderMaterial.opacity = 0.28
      } else {
        vis.borderMaterial.color.set(glowBorderColor)
        vis.borderMaterial.opacity = isFrontline ? 0.92 : 0.45
      }

      vis.material.color.copy(base)
      if (vis.flagMaterial) {
        vis.flagMaterial.color.set(isVisible ? ownerColor : '#475569')
      }

      const topY = prov.elevation + 0.06
      if (prov.hasFort && !vis.fortMesh) {
        const fort = buildWatchtower()
        fort.position.set(prov.center.x - 0.72, topY, prov.center.z - 0.52)
        vis.group.add(fort)
        vis.fortMesh = fort
      }
      if (prov.hasMarket && !vis.marketMesh) {
        const market = buildGuildhall()
        market.position.set(prov.center.x + 0.68, topY, prov.center.z - 0.48)
        vis.group.add(market)
        vis.marketMesh = market
      }
      if (prov.hasSpire && !vis.spireMesh) {
        const spire = buildArcaneSpire()
        spire.position.set(prov.center.x - 0.55, topY, prov.center.z + 0.68)
        vis.group.add(spire)
        vis.spireMesh = spire
      }
    }
  }

  const sharedArrowConeGeo = new THREE.ConeGeometry(0.18, 0.42, 5)
  const sharedClashGeo = new THREE.OctahedronGeometry(0.22, 0)
  const arrowMaterials = new Map<string, THREE.MeshBasicMaterial>()
  const upAxis = new THREE.Vector3(0, 1, 0)
  const getArrowMaterial = (color: string): THREE.MeshBasicMaterial => {
    let mat = arrowMaterials.get(color)
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color })
      arrowMaterials.set(color, mat)
    }
    return mat
  }

  const addRouteSegment = (
    fromProv: Province,
    toProv: Province,
    color: string,
    dashed: boolean,
    showClashDiamond: boolean,
  ) => {
    const yFrom = fromProv.elevation + 0.25
    const yTo = toProv.elevation + 0.25
    const midX = (fromProv.center.x + toProv.center.x) * 0.5
    const midZ = (fromProv.center.z + toProv.center.z) * 0.5
    const midY = Math.max(yFrom, yTo) + 0.52

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(fromProv.center.x, yFrom, fromProv.center.z),
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(toProv.center.x, yTo, toProv.center.z),
    )

    const mat = getArrowMaterial(color)
    if (dashed) {
      const dashCount = 7
      for (let i = 0; i < dashCount; i++) {
        const t0 = i / dashCount
        const t1 = Math.min(0.88, t0 + 0.085)
        const p0 = curve.getPoint(t0)
        const p1 = curve.getPoint(t1)
        const seg = new THREE.LineCurve3(p0, p1)
        const tube = new THREE.Mesh(new THREE.TubeGeometry(seg, 2, 0.042, 4, false), mat)
        tube.userData.disposableGeo = true
        movementLinesGroup.add(tube)
      }
    } else {
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.048, 5, false)
      const tube = new THREE.Mesh(tubeGeo, mat)
      tube.userData.disposableGeo = true
      movementLinesGroup.add(tube)
    }

    const tipPos = curve.getPoint(0.9)
    const tipDir = curve.getTangent(0.9)
    const arrowCone = new THREE.Mesh(sharedArrowConeGeo, mat)
    arrowCone.position.copy(tipPos)
    arrowCone.quaternion.setFromUnitVectors(upAxis, tipDir.normalize())
    movementLinesGroup.add(arrowCone)

    if (showClashDiamond) {
      const halfwayPos = curve.getPoint(0.5)
      const clashMarker = new THREE.Mesh(sharedClashGeo, getArrowMaterial('#facc15'))
      clashMarker.position.copy(halfwayPos)
      movementLinesGroup.add(clashMarker)
    }
  }

  let lastRouteSignature = ''

  const rebuildMovementArrows = (visibleProvs: Set<string>) => {
    const sigParts: string[] = []
    for (const sq of Object.values(currentState.squads)) {
      if (!sq.movement) continue
      const fromId = sq.movement.fromProvinceId
      const toId = sq.movement.toProvinceId
      if (
        sq.factionId !== currentState.playerFactionId &&
        !visibleProvs.has(fromId) &&
        !visibleProvs.has(toId)
      ) {
        continue
      }
      const queued = sq.factionId === currentState.playerFactionId ? sq.movement.queuedPath.join(',') : ''
      sigParts.push(`${sq.id}:${sq.status}:${fromId}>${toId}:${sq.movement.isRetreat ? 1 : 0}:${queued}`)
    }
    const nextSig = sigParts.join('|')
    if (nextSig === lastRouteSignature) return
    lastRouteSignature = nextSig

    while (movementLinesGroup.children.length > 0) {
      const child = movementLinesGroup.children[0]
      movementLinesGroup.remove(child)
      if (child instanceof THREE.Mesh && child.userData.disposableGeo) {
        child.geometry.dispose()
      }
    }

    for (const sq of Object.values(currentState.squads)) {
      if (!sq.movement) continue
      const fromProv = currentState.provinces[sq.movement.fromProvinceId]
      const toProv = currentState.provinces[sq.movement.toProvinceId]
      if (!fromProv || !toProv) continue
      if (
        sq.factionId !== currentState.playerFactionId &&
        !visibleProvs.has(fromProv.id) &&
        !visibleProvs.has(toProv.id)
      ) {
        continue
      }

      const isAttack = toProv.ownerId !== sq.factionId && !sq.movement.isRetreat
      const lineColor = sq.movement.isRetreat
        ? '#94a3b8'
        : isAttack
          ? '#f97316'
          : '#38bdf8'

      addRouteSegment(fromProv, toProv, lineColor, !isAttack, isAttack && sq.status === 'moving')

      if (sq.factionId === currentState.playerFactionId) {
        let cursor = toProv
        for (const nextId of sq.movement.queuedPath) {
          const nextProv = currentState.provinces[nextId]
          if (!nextProv) break
          const segAttack = nextProv.ownerId !== sq.factionId
          const segColor = segAttack ? '#fb923c' : '#7dd3fc'
          addRouteSegment(cursor, nextProv, segColor, !segAttack, false)
          cursor = nextProv
        }
      }
    }
  }

  const computeSquadOffset = (sq: Squad, allSquads: Squad[]): Vec2 => {
    if (sq.movement) return { x: 0, z: 0 }
    const sameProv = allSquads.filter((s) => !s.movement && s.provinceId === sq.provinceId)
    if (sameProv.length <= 1) return { x: 0.42, z: 0.42 }
    const idx = sameProv.findIndex((s) => s.id === sq.id)
    const angle = (idx / sameProv.length) * Math.PI * 2 + 0.5
    return { x: Math.cos(angle) * 0.78, z: Math.sin(angle) * 0.78 }
  }

  const syncVisualEntities = () => {
    const visibleProvs = currentSpectatorMode
      ? new Set<string>(Object.keys(currentState.provinces))
      : computeVisibleProvinces(
          currentState.playerFactionId,
          currentState.provinces,
          currentState.squads,
        )
    const squadList = Object.values(currentState.squads)
    const activeSquadIds = new Set(squadList.map((s) => s.id))

    for (const id of Object.keys(squadVisuals)) {
      if (!activeSquadIds.has(id)) {
        scene.remove(squadVisuals[id].group)
        delete squadVisuals[id]
      }
    }

    for (const sq of squadList) {
      let vis = squadVisuals[sq.id]
      const faction = currentState.factions[sq.factionId]
      const dom = getDominantUnit(sq)
      if (!vis || vis.dominantUnit !== dom) {
        if (vis) scene.remove(vis.group)
        vis = buildSquadMesh(faction.color, faction.secondaryColor, dom)
        scene.add(vis.group)
        squadVisuals[sq.id] = vis
      }

      const pos = getSquadWorldPosition(sq, currentState.provinces)
      const offset = computeSquadOffset(sq, squadList)
      const fromProv = currentState.provinces[sq.movement?.fromProvinceId ?? sq.provinceId]
      const toProv = sq.movement ? currentState.provinces[sq.movement.toProvinceId] : fromProv
      const t = sq.movement ? sq.movement.progress : 0
      const elev =
        (fromProv?.elevation ?? 0.65) * (1 - t) + (toProv?.elevation ?? 0.65) * t + 0.08

      const targetX = pos.x + offset.x
      const targetZ = pos.z + offset.z
      vis.targetPosition.set(targetX, elev, targetZ)
      if (!vis.hasInitializedPos) {
        vis.group.position.set(targetX, elev, targetZ)
        vis.hasInitializedPos = true
      }

      if (sq.movement && fromProv && toProv) {
        const dx = toProv.center.x - fromProv.center.x
        const dz = toProv.center.z - fromProv.center.z
        const dir = sq.movement.isReversing ? -1 : 1
        vis.bodyGroup.rotation.y = Math.atan2(dx * dir, dz * dir)
      }

      const isSquadVisible =
        sq.factionId === currentState.playerFactionId ||
        visibleProvs.has(sq.provinceId) ||
        Boolean(sq.movement && visibleProvs.has(sq.movement.toProvinceId))
      vis.group.visible = isSquadVisible

      const isSelected = currentSelectedSquads.includes(sq.id)
      vis.ringMaterial.opacity = isSelected && isSquadVisible ? 0.95 : 0
      vis.ringMaterial.color.set(sq.factionId === currentState.playerFactionId ? '#facc15' : '#f87171')
    }

    const battleList = Object.values(currentState.battles)
    const activeBattleIds = new Set(battleList.map((b) => b.id))
    for (const id of Object.keys(battleVisuals)) {
      if (!activeBattleIds.has(id)) {
        scene.remove(battleVisuals[id].group)
        delete battleVisuals[id]
      }
    }

    for (const bat of battleList) {
      let vis = battleVisuals[bat.id]
      if (!vis) {
        vis = buildBattleMesh()
        scene.add(vis.group)
        battleVisuals[bat.id] = vis
      }
      const targetProv = currentState.provinces[bat.targetProvinceId]
      const y = (targetProv?.elevation ?? 0.8) + 0.16
      vis.group.position.set(bat.position.x, y, bat.position.z)
      vis.group.visible =
        visibleProvs.has(bat.targetProvinceId) ||
        bat.originProvinceIds.some((oId) => visibleProvs.has(oId))
    }

    cachedVisibleProvs = visibleProvs
    updateProvinceHighlights(visibleProvs)
    rebuildMovementArrows(visibleProvs)
  }

  const projVec = new THREE.Vector3()
  const projectPoint = (worldVec: THREE.Vector3, width: number, height: number): { x: number; y: number; visible: boolean } => {
    projVec.copy(worldVec).project(camera)
    const visible = projVec.z >= -1 && projVec.z <= 1
    return {
      x: (projVec.x * 0.5 + 0.5) * width,
      y: (-projVec.y * 0.5 + 0.5) * height,
      visible,
    }
  }

  const overlayTargets = new Map<string, OverlayAnchorTarget>()
  const lastOverlayTransforms = new Map<string, string>()

  const positionSingleOverlay = (key: string, target: OverlayAnchorTarget, w: number, h: number) => {
    let wx = 0
    let wy = 0
    let wz = 0
    let offsetY = 0
    let valid = true

    if (target.kind === 'province') {
      const prov = currentState.provinces[target.id]
      if (!prov) {
        valid = false
      } else {
        wx = prov.center.x
        wy = prov.elevation + 0.18
        wz = prov.center.z
        offsetY = 18
      }
    } else if (target.kind === 'squadGroup') {
      let sumX = 0
      let sumY = 0
      let sumZ = 0
      let count = 0
      for (const sqId of target.squadIds) {
        const vis = squadVisuals[sqId]
        if (!vis) continue
        sumX += vis.group.position.x
        sumY += vis.group.position.y + 1.48
        sumZ += vis.group.position.z
        count += 1
      }
      if (count === 0) {
        valid = false
      } else {
        wx = sumX / count
        wy = sumY / count
        wz = sumZ / count
        offsetY = -6
      }
    } else {
      const vis = battleVisuals[target.id]
      if (!vis) {
        valid = false
      } else {
        wx = vis.group.position.x
        wy = vis.group.position.y + 1.0
        wz = vis.group.position.z
      }
    }

    if (!valid) {
      if (lastOverlayTransforms.get(key) !== 'none') {
        target.el.style.display = 'none'
        lastOverlayTransforms.set(key, 'none')
      }
      return
    }

    projVec.set(wx, wy, wz).project(camera)
    if (projVec.z < -1 || projVec.z > 1) {
      if (lastOverlayTransforms.get(key) !== 'none') {
        target.el.style.display = 'none'
        lastOverlayTransforms.set(key, 'none')
      }
      return
    }

    const px = Math.round(((projVec.x * 0.5 + 0.5) * w) * 2) / 2
    const py = Math.round(((-projVec.y * 0.5 + 0.5) * h + offsetY) * 2) / 2
    const nextTransform = `translate3d(${px}px, ${py}px, 0)`
    if (lastOverlayTransforms.get(key) !== nextTransform) {
      if (lastOverlayTransforms.get(key) === 'none') {
        target.el.style.display = ''
      }
      target.el.style.transform = nextTransform
      lastOverlayTransforms.set(key, nextTransform)
    }
  }

  const updateOverlayDomPositions = () => {
    for (const [key, target] of overlayTargets.entries()) {
      positionSingleOverlay(key, target, viewportW, viewportH)
    }
  }

  let rafId = 0
  let lastTime = performance.now()
  let elapsed = 0

  const animate = (now: number) => {
    rafId = requestAnimationFrame(animate)
    const dt = Math.min(0.05, (now - lastTime) / 1000)
    lastTime = now
    elapsed += dt

    if (currentSpectatorMode) {
      cameraAzimuth = elapsed * 0.085
      cameraPolar = 1.02 + Math.sin(elapsed * 0.14) * 0.05
      cameraDistance = 30 + Math.sin(elapsed * 0.11) * 3.5
      cameraTarget.x = Math.sin(elapsed * 0.06) * 6.5
      cameraTarget.z = Math.cos(elapsed * 0.05) * 3.5
    } else {
      const panStep = cameraDistance * 0.72 * dt
      const forwardX = -Math.sin(cameraAzimuth)
      const forwardZ = -Math.cos(cameraAzimuth)
      const rightX = Math.cos(cameraAzimuth)
      const rightZ = -Math.sin(cameraAzimuth)

      if (pressedKeys.has('w') || pressedKeys.has('arrowup')) {
        cameraTarget.x += forwardX * panStep
        cameraTarget.z += forwardZ * panStep
      }
      if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) {
        cameraTarget.x -= forwardX * panStep
        cameraTarget.z -= forwardZ * panStep
      }
      if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) {
        cameraTarget.x -= rightX * panStep
        cameraTarget.z -= rightZ * panStep
      }
      if (pressedKeys.has('d') || pressedKeys.has('arrowright')) {
        cameraTarget.x += rightX * panStep
        cameraTarget.z += rightZ * panStep
      }
      if (pressedKeys.has('q')) cameraAzimuth -= 1.3 * dt
      if (pressedKeys.has('e')) cameraAzimuth += 1.3 * dt

      cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, -30, 30)
      cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, -20, 20)
    }
    updateCameraTransform()

    if (hoverDirty && !isDragging && !isBoxSelecting) {
      hoverDirty = false
      const provId = pickProvince(pendingHoverX, pendingHoverY)
      if (provId !== hoveredProvId) {
        hoveredProvId = provId
        callbacks.onHoverProvince(provId)
        updateProvinceHighlights()
      }
    }

    const lerpAlpha = 1 - Math.exp(-10 * dt)
    for (const [id, vis] of Object.entries(squadVisuals)) {
      const sq = currentState.squads[id]
      if (!sq) continue
      vis.group.position.lerp(vis.targetPosition, lerpAlpha)
      vis.pennant.rotation.y = Math.sin(elapsed * 4.5 + id.length) * 0.24
      if (sq.status === 'moving' || sq.status === 'retreating') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 8 + id.length)) * 0.13
      } else if (sq.status === 'fighting') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 15 + id.length)) * 0.11
        vis.bodyGroup.position.z = Math.sin(elapsed * 12 + id.length) * 0.11
      } else {
        vis.bodyGroup.position.y = Math.sin(elapsed * 2 + id.length) * 0.02
        vis.bodyGroup.position.z = 0
      }
    }

    for (const [id, vis] of Object.entries(battleVisuals)) {
      vis.ring.rotation.z = elapsed * 2.2
      vis.innerRing.rotation.z = -elapsed * 3.4
      const scale = id === currentSelectedBattle ? 1.25 : 1 + Math.sin(elapsed * 6) * 0.1
      vis.ring.scale.set(scale, scale, 1)

      vis.projectiles.forEach((bolt, idx) => {
        const cycle = (elapsed * 1.6 + idx * 0.25) % 1
        const dir = idx % 2 === 0 ? 1 : -1
        const x = (cycle - 0.5) * 1.6 * dir
        const y = 0.25 + Math.sin(cycle * Math.PI) * 0.95
        const z = (idx - 1.5) * 0.18
        bolt.position.set(x, y, z)
        bolt.rotation.x = elapsed * 8
        bolt.rotation.y = elapsed * 6
      })

      vis.sparks.forEach((sp, idx) => {
        const angle = elapsed * 3.8 + (idx / vis.sparks.length) * Math.PI * 2
        const r = 0.32 + Math.sin(elapsed * 5 + idx) * 0.16
        sp.position.set(Math.cos(angle) * r, 0.35 + ((elapsed * 1.4 + idx * 0.27) % 0.95), Math.sin(angle) * r)
        sp.rotation.y = elapsed * 5
      })
    }

    renderer.render(scene, camera)
    updateOverlayDomPositions()
  }

  syncVisualEntities()
  rafId = requestAnimationFrame(animate)

  const overlayRegistry: OverlayRegistry = {
    setTarget: (key, target) => {
      if (target) {
        const prev = overlayTargets.get(key)
        overlayTargets.set(key, target)
        if (!prev || prev.el !== target.el) {
          lastOverlayTransforms.delete(key)
        }
        positionSingleOverlay(key, target, viewportW, viewportH)
      } else {
        overlayTargets.delete(key)
        lastOverlayTransforms.delete(key)
      }
    },
  }

  return {
    syncState: (
      state,
      selectedProvinceId,
      selectedSquadIds,
      selectedBattleId,
      mapMode,
      spectatorMode = false,
    ) => {
      const leavingSpectator = currentSpectatorMode && !spectatorMode
      currentState = state
      currentSelectedProv = selectedProvinceId
      currentSelectedSquads = selectedSquadIds
      currentSelectedBattle = selectedBattleId
      currentMapMode = mapMode
      currentSpectatorMode = spectatorMode
      if (leavingSpectator) {
        cameraAzimuth = 0
        cameraPolar = 0.88
        cameraDistance = 26
      }
      syncVisualEntities()
      updateOverlayDomPositions()
    },
    overlayRegistry,
    focusPosition: (pos) => {
      cameraTarget.x = THREE.MathUtils.clamp(pos.x, -30, 30)
      cameraTarget.z = THREE.MathUtils.clamp(pos.z, -20, 20)
    },
    dispose: () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('pointermove', onPointerMove)
      clearLongPress()
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('contextmenu', onContextMenu)
      renderer.domElement.removeEventListener('wheel', onWheel)
      warTable.dispose()
      sharedArrowConeGeo.dispose()
      sharedClashGeo.dispose()
      for (const mat of arrowMaterials.values()) {
        mat.dispose()
      }
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    },
  }
}
