import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { CameraPresetId, CloudLayerId, CloudModelProps } from '../../types/portfolio'
import {
  CAMERA_PRESETS,
  CLOUD_LAYERS,
  INSPECTION_POSES,
  RESTING_ROTATION,
  ROTATION_BOUNDS,
} from './modelConfig'
import { CloudModelPoster } from './CloudModelPoster'

const MIN_ZOOM = 0.65
const MAX_ZOOM = 1.75

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
}

function isLightThemeActive(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.dataset.theme === 'light'
}

function makeTrayPlateTexture(label: string, sublabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 384
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 512, 384)
  grad.addColorStop(0, 'rgba(28, 39, 52, 0.92)')
  grad.addColorStop(0.55, 'rgba(46, 66, 86, 0.86)')
  grad.addColorStop(1, 'rgba(22, 30, 39, 0.92)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 384)

  ctx.strokeStyle = 'rgba(242, 240, 233, 0.28)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(18, 18, 476, 348)

  ctx.strokeStyle = 'rgba(242, 240, 233, 0.16)'
  ctx.beginPath()
  for (let x = 64; x < 512; x += 64) {
    ctx.moveTo(x, 28)
    ctx.lineTo(x, 38)
    ctx.moveTo(x, 346)
    ctx.lineTo(x, 356)
  }
  ctx.stroke()

  ctx.strokeStyle = 'rgba(255, 101, 66, 0.72)'
  ctx.lineWidth = 1.5
  const corners: [number, number][] = [
    [32, 32],
    [480, 32],
    [32, 352],
    [480, 352],
  ]
  for (const [cx, cy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx - 7, cy)
    ctx.lineTo(cx + 7, cy)
    ctx.moveTo(cx, cy - 7)
    ctx.lineTo(cx, cy + 7)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(242, 241, 237, 0.94)'
  ctx.font = '600 18px "IBM Plex Mono", ui-monospace, monospace'
  ctx.fillText(label, 34, 332)

  ctx.fillStyle = 'rgba(189, 202, 214, 0.85)'
  ctx.font = '400 13px "IBM Plex Mono", ui-monospace, monospace'
  ctx.fillText(sublabel, 34, 308)

  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function makeGroundGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)'
  ctx.lineWidth = 1
  const step = 32
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createRadialGradient(256, 256, 24, 256, 256, 245)
  mask.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
  mask.addColorStop(0.58, 'rgba(255, 255, 255, 0.36)')
  mask.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 512, 512)

  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122)
  grad.addColorStop(0, 'rgba(5, 6, 5, 0.88)')
  grad.addColorStop(0.45, 'rgba(18, 24, 30, 0.56)')
  grad.addColorStop(0.72, 'rgba(104, 137, 168, 0.16)')
  grad.addColorStop(1, 'rgba(16, 17, 16, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function makeGlowSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60)
  grad.addColorStop(0, 'rgba(255, 224, 210, 1)')
  grad.addColorStop(0.24, 'rgba(255, 101, 66, 0.88)')
  grad.addColorStop(0.58, 'rgba(255, 101, 66, 0.24)')
  grad.addColorStop(1, 'rgba(255, 101, 66, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createFramedTray(
  width: number,
  height: number,
  depth: number,
  frameMat: THREE.Material,
  plateMat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  underRibMat: THREE.Material,
  geometriesToDispose: THREE.BufferGeometry[],
): { group: THREE.Group; edges: THREE.LineSegments } {
  const group = new THREE.Group()
  const rim = 0.14

  const railFB = new THREE.BoxGeometry(width, height, rim)
  const railLR = new THREE.BoxGeometry(rim, height, depth - rim * 2)
  geometriesToDispose.push(railFB, railLR)

  const front = new THREE.Mesh(railFB, frameMat)
  front.position.z = depth / 2 - rim / 2
  const back = new THREE.Mesh(railFB, frameMat)
  back.position.z = -depth / 2 + rim / 2
  const left = new THREE.Mesh(railLR, frameMat)
  left.position.x = -width / 2 + rim / 2
  const right = new THREE.Mesh(railLR, frameMat)
  right.position.x = width / 2 - rim / 2
  group.add(front, back, left, right)

  const plateGeo = new THREE.PlaneGeometry(width - rim * 2.02, depth - rim * 2.02)
  geometriesToDispose.push(plateGeo)
  const plate = new THREE.Mesh(plateGeo, plateMat)
  plate.rotation.x = -Math.PI / 2
  plate.position.y = height * 0.2
  group.add(plate)

  const ribGeo = new THREE.BoxGeometry(width * 0.68, 0.025, 0.045)
  geometriesToDispose.push(ribGeo)
  for (const rz of [-0.42, 0.42]) {
    const rib = new THREE.Mesh(ribGeo, underRibMat)
    rib.position.set(0, -height * 0.45, rz)
    group.add(rib)
  }

  const outerBox = new THREE.BoxGeometry(width, height, depth)
  const edgesGeo = new THREE.EdgesGeometry(outerBox)
  outerBox.dispose()
  geometriesToDispose.push(edgesGeo)
  const edges = new THREE.LineSegments(edgesGeo, edgeMat)
  group.add(edges)

  return { group, edges }
}

export function CloudModelScene({
  isExploded,
  isIsolated,
  cameraPreset,
  zoomFactor,
  onZoomChange,
  selectedLayer,
  onSelectLayer,
  resetSignal,
  playIntro,
  onIntroComplete,
  reducedMotion,
  compact,
}: CloudModelProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const svgOverlayRef = useRef<SVGSVGElement>(null)
  const calloutRefs = useRef<Record<CloudLayerId, HTMLButtonElement | null>>({
    ingress: null,
    compute: null,
    storage: null,
  })
  const lineRefs = useRef<Record<CloudLayerId, SVGPolylineElement | null>>({
    ingress: null,
    compute: null,
    storage: null,
  })
  const dotRefs = useRef<Record<CloudLayerId, SVGCircleElement | null>>({
    ingress: null,
    compute: null,
    storage: null,
  })

  const [webglFailed, setWebglFailed] = useState(false)
  const [hoveredLayer, setHoveredLayer] = useState<CloudLayerId | null>(null)
  const [isInspecting, setIsInspecting] = useState(false)

  const explodedRef = useRef(isExploded)
  const isolatedRef = useRef(isIsolated)
  const presetRef = useRef<CameraPresetId>(cameraPreset)
  const zoomPropRef = useRef(clampZoom(zoomFactor))
  const selectedRef = useRef<CloudLayerId | null>(selectedLayer)
  const reducedRef = useRef(reducedMotion)
  const compactRef = useRef(compact)
  const onSelectRef = useRef(onSelectLayer)
  const onZoomChangeRef = useRef(onZoomChange)
  const onIntroDoneRef = useRef(onIntroComplete)

  explodedRef.current = isExploded
  isolatedRef.current = isIsolated
  presetRef.current = cameraPreset
  zoomPropRef.current = clampZoom(zoomFactor)
  selectedRef.current = selectedLayer
  reducedRef.current = reducedMotion
  compactRef.current = compact
  onSelectRef.current = onSelectLayer
  onZoomChangeRef.current = onZoomChange
  onIntroDoneRef.current = onIntroComplete

  const initialPreset = CAMERA_PRESETS[cameraPreset] ?? RESTING_ROTATION
  const initialZoom = clampZoom(zoomFactor)

  const poseRef = useRef({
    yaw: initialPreset.yaw as number,
    pitch: initialPreset.pitch as number,
    targetYaw: initialPreset.yaw as number,
    targetPitch: initialPreset.pitch as number,
    velYaw: 0,
    velPitch: 0,
    zoom: initialZoom,
    targetZoom: initialZoom,
    explode: isExploded ? 1 : (CAMERA_PRESETS[cameraPreset]?.separation ?? 0),
    isoOpacity: {
      ingress: 1,
      compute: 1,
      storage: 1,
    } as Record<CloudLayerId, number>,
    introProgress: playIntro && !reducedMotion ? 0 : 1,
    signalT: playIntro && !reducedMotion ? 0 : 0.58,
    introSignaled: !playIntro || reducedMotion,
    introTraceDone: !playIntro || reducedMotion,
    userRotated: false,
    needsRender: true,
  })

  const kickRenderRef = useRef<() => void>(() => {})

  // Sync cameraPreset changes cleanly
  useEffect(() => {
    const p = poseRef.current
    const preset = CAMERA_PRESETS[cameraPreset] ?? RESTING_ROTATION
    p.userRotated = false
    p.targetYaw = preset.yaw
    p.targetPitch = preset.pitch
    p.velYaw = 0
    p.velPitch = 0
    if (reducedRef.current) {
      p.yaw = preset.yaw
      p.pitch = preset.pitch
    }
    p.needsRender = true
    kickRenderRef.current()
  }, [cameraPreset])

  // Deliberate inspection pose when a layer is selected (in isometric mode unless user manually rotated)
  useEffect(() => {
    const p = poseRef.current
    if (selectedLayer) {
      if (!p.userRotated && presetRef.current === 'isometric') {
        const inspectPose = INSPECTION_POSES[selectedLayer]
        p.targetYaw = inspectPose.yaw
        p.targetPitch = inspectPose.pitch
        if (reducedRef.current) {
          p.yaw = inspectPose.yaw
          p.pitch = inspectPose.pitch
        }
      }
    } else if (!p.userRotated) {
      const preset = CAMERA_PRESETS[presetRef.current] ?? RESTING_ROTATION
      p.targetYaw = preset.yaw
      p.targetPitch = preset.pitch
      if (reducedRef.current) {
        p.yaw = preset.yaw
        p.pitch = preset.pitch
      }
    }
    p.needsRender = true
    kickRenderRef.current()
  }, [selectedLayer])

  // Sync zoomFactor prop changes smoothly
  useEffect(() => {
    const p = poseRef.current
    const nextZoom = clampZoom(zoomFactor)
    p.targetZoom = nextZoom
    if (reducedRef.current) {
      p.zoom = nextZoom
    }
    p.needsRender = true
    kickRenderRef.current()
  }, [zoomFactor])

  useEffect(() => {
    poseRef.current.needsRender = true
    kickRenderRef.current()
  }, [isExploded, isIsolated, reducedMotion, compact])

  useEffect(() => {
    if (resetSignal === 0) return
    const p = poseRef.current
    const preset = CAMERA_PRESETS[presetRef.current] ?? RESTING_ROTATION
    p.userRotated = false
    p.targetYaw = preset.yaw
    p.targetPitch = preset.pitch
    p.velYaw = 0
    p.velPitch = 0
    p.targetZoom = clampZoom(zoomPropRef.current)
    if (reducedRef.current) {
      p.yaw = preset.yaw
      p.pitch = preset.pitch
      p.zoom = p.targetZoom
    }
    p.needsRender = true
    kickRenderRef.current()
  }, [resetSignal])

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglFailed(true)
      return
    }

    const gl = renderer.getContext()
    if (!gl) {
      setWebglFailed(true)
      renderer.dispose()
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.16

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(20.5, 1, 0.1, 60)

    const hemi = new THREE.HemisphereLight(0xf2efe4, 0x1b1e22, 1.15)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.65)
    keyLight.position.set(-4.8, 7.2, 6.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x8db8dc, 1.7)
    rimLight.position.set(5.6, 3.0, -5.0)
    scene.add(rimLight)

    const underFill = new THREE.DirectionalLight(0x636c73, 0.7)
    underFill.position.set(1.5, -5.0, 3.2)
    scene.add(underFill)

    const storageUnderLight = new THREE.PointLight(0x7ea0c0, 0.9, 2.8, 2.0)
    storageUnderLight.position.set(-0.2, -1.52, 0.1)
    scene.add(storageUnderLight)

    const signalLight = new THREE.PointLight(0xff6542, 1.75, 2.4, 2.0)
    scene.add(signalLight)

    const root = new THREE.Group()
    scene.add(root)

    const texturesToDispose: THREE.Texture[] = []
    const materialsToDispose: THREE.Material[] = []
    const geometriesToDispose: THREE.BufferGeometry[] = []

    const texGrid = makeGroundGridTexture()
    const texShadow = makeContactShadowTexture()
    const texGlow = makeGlowSpriteTexture()
    const texPlate1 = makeTrayPlateTexture('01 // INGRESS', 'EDGE · ALB')
    const texPlate2 = makeTrayPlateTexture('02 // COMPUTE', 'EKS · NODES')
    const texPlate3 = makeTrayPlateTexture('03 // STORAGE', 'RDS · BOUNDARY')
    texturesToDispose.push(texGrid, texShadow, texGlow, texPlate1, texPlate2, texPlate3)

    // Physical-look materials with specular/clearcoat/metalness contrast per tray
    const makeLayerMaterialBundle = (
      layer: CloudLayerId,
      plateTex: THREE.CanvasTexture,
      frameHex: number,
      edgeHex: number,
    ) => {
      const frameMat = new THREE.MeshPhysicalMaterial({
        color: frameHex,
        roughness: 0.36,
        metalness: 0.54,
        clearcoat: 0.32,
        clearcoatRoughness: 0.28,
      })
      const moduleMat = new THREE.MeshPhysicalMaterial({
        color: 0x2c3136,
        roughness: 0.34,
        metalness: 0.58,
        clearcoat: 0.42,
        clearcoatRoughness: 0.22,
      })
      const metalMat = new THREE.MeshPhysicalMaterial({
        color: 0x9aa2aa,
        roughness: 0.24,
        metalness: 0.86,
        clearcoat: 0.2,
      })
      const ribMat = new THREE.MeshStandardMaterial({
        color: 0x3b4044,
        roughness: 0.44,
        metalness: 0.58,
      })
      const plateMat = new THREE.MeshPhysicalMaterial({
        map: plateTex,
        transparent: true,
        opacity: layer === 'ingress' ? 0.92 : 0.9,
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 0.65,
        clearcoatRoughness: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeHex,
        transparent: true,
        opacity: 0.9,
      })
      const signalMat = new THREE.MeshStandardMaterial({
        color: 0xff6542,
        emissive: 0xd93e1e,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 1,
      })
      materialsToDispose.push(frameMat, moduleMat, metalMat, ribMat, plateMat, edgeMat, signalMat)
      return { frameMat, moduleMat, metalMat, ribMat, plateMat, edgeMat, signalMat }
    }

    const ingressMats = makeLayerMaterialBundle('ingress', texPlate1, 0x23272b, 0xc2c0b8)
    const computeMats = makeLayerMaterialBundle('compute', texPlate2, 0x202428, 0x7e8791)
    const storageMats = makeLayerMaterialBundle('storage', texPlate3, 0x191c1f, 0x717982)

    const spineSteelMat = new THREE.MeshPhysicalMaterial({
      color: 0x9aa2aa,
      roughness: 0.24,
      metalness: 0.86,
      clearcoat: 0.22,
    })
    const signalMatSpine = new THREE.MeshStandardMaterial({
      color: 0xff6542,
      emissive: 0xd93e1e,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 1,
    })
    const branchMat = new THREE.MeshStandardMaterial({
      color: 0x779fcc,
      roughness: 0.34,
      metalness: 0.38,
      transparent: true,
      opacity: 1,
    })
    materialsToDispose.push(spineSteelMat, signalMatSpine, branchMat)

    // Restrained fading ground grid + contact shadow beneath Storage
    const gridPlaneGeo = new THREE.PlaneGeometry(6.8, 6.8)
    const gridMat = new THREE.MeshBasicMaterial({
      map: texGrid,
      color: isLightThemeActive() ? 0x4b5560 : 0xd8d6cf,
      transparent: true,
      opacity: isLightThemeActive() ? 0.36 : 0.62,
      depthWrite: false,
    })
    const gridMesh = new THREE.Mesh(gridPlaneGeo, gridMat)
    gridMesh.rotation.x = -Math.PI / 2
    gridMesh.position.y = -1.35
    root.add(gridMesh)

    const shadowGeo = new THREE.PlaneGeometry(4.6, 3.6)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: texShadow,
      transparent: true,
      opacity: isLightThemeActive() ? 0.34 : 0.9,
      depthWrite: false,
    })
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.y = -1.33
    root.add(shadowMesh)
    geometriesToDispose.push(gridPlaneGeo, shadowGeo)
    materialsToDispose.push(gridMat, shadowMat)

    const applyThemeSurfaceTone = () => {
      const light = isLightThemeActive()
      gridMat.color.setHex(light ? 0x4b5560 : 0xd8d6cf)
      gridMat.opacity = light ? 0.36 : 0.62
      shadowMat.opacity = light ? 0.34 : 0.9
    }

    const themeObserver = new MutationObserver(() => {
      applyThemeSurfaceTone()
      poseRef.current.needsRender = true
      schedule()
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    // Central vertical spine & 4 corner connector pins
    const spineGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.02, 24)
    const spineMesh = new THREE.Mesh(spineGeo, spineSteelMat)
    root.add(spineMesh)
    geometriesToDispose.push(spineGeo)

    const pinGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.98, 14)
    geometriesToDispose.push(pinGeo)
    const pinPositions: [number, number][] = [
      [-1.34, -0.88],
      [1.34, -0.88],
      [-1.34, 0.88],
      [1.34, 0.88],
    ]
    const cornerPins: THREE.Mesh[] = []
    for (const [px, pz] of pinPositions) {
      const pin = new THREE.Mesh(pinGeo, spineSteelMat)
      pin.position.set(px, 0, pz)
      root.add(pin)
      cornerPins.push(pin)
    }

    // ─── TRAY 1: INGRESS ───
    const ingressTray = createFramedTray(
      3.16,
      0.095,
      2.24,
      ingressMats.frameMat,
      ingressMats.plateMat,
      ingressMats.edgeMat,
      ingressMats.ribMat,
      geometriesToDispose,
    )
    ingressTray.group.userData.layer = 'ingress'

    const gwGeo = new THREE.BoxGeometry(0.62, 0.14, 0.48)
    const gwEdgesGeo = new THREE.EdgesGeometry(gwGeo)
    const gwMesh = new THREE.Mesh(gwGeo, ingressMats.moduleMat)
    gwMesh.position.set(0.42, 0.1, -0.08)
    gwMesh.add(new THREE.LineSegments(gwEdgesGeo, ingressMats.edgeMat))
    ingressTray.group.add(gwMesh)
    geometriesToDispose.push(gwGeo, gwEdgesGeo)

    const branchCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 0.06, -0.08),
      new THREE.Vector3(-0.2, 0.06, -0.42),
      new THREE.Vector3(-0.88, 0.06, -0.42),
    ])
    const branchCurve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 0.06, -0.08),
      new THREE.Vector3(-0.18, 0.06, 0.38),
      new THREE.Vector3(-0.85, 0.06, 0.38),
    ])
    const branchGeo1 = new THREE.TubeGeometry(branchCurve1, 18, 0.022, 8, false)
    const branchGeo2 = new THREE.TubeGeometry(branchCurve2, 18, 0.022, 8, false)
    ingressTray.group.add(new THREE.Mesh(branchGeo1, branchMat), new THREE.Mesh(branchGeo2, branchMat))
    geometriesToDispose.push(branchGeo1, branchGeo2)

    const ingressSignalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.26, 0.56, -0.56),
      new THREE.Vector3(1.52, 0.22, -0.24),
      new THREE.Vector3(0.75, 0.11, -0.08),
      new THREE.Vector3(0.18, 0.09, -0.08),
      new THREE.Vector3(0.18, 0.0, -0.08),
    ])
    const ingressTubeGeo = new THREE.TubeGeometry(ingressSignalCurve, 34, 0.028, 10, false)
    ingressTray.group.add(new THREE.Mesh(ingressTubeGeo, ingressMats.signalMat))
    geometriesToDispose.push(ingressTubeGeo)

    const ingressAnchor = new THREE.Object3D()
    ingressAnchor.position.set(0.46, 0.18, -0.08)
    ingressTray.group.add(ingressAnchor)
    root.add(ingressTray.group)

    // ─── TRAY 2: COMPUTE ───
    const computeTray = createFramedTray(
      3.16,
      0.115,
      2.24,
      computeMats.frameMat,
      computeMats.plateMat,
      computeMats.edgeMat,
      computeMats.ribMat,
      geometriesToDispose,
    )
    computeTray.group.userData.layer = 'compute'

    const computeSpecs: Array<{ pos: [number, number, number]; size: [number, number, number] }> = [
      { pos: [-0.46, 0.19, -0.2], size: [0.54, 0.28, 0.48] },
      { pos: [-0.04, 0.23, 0.22], size: [0.6, 0.36, 0.5] },
      { pos: [0.52, 0.17, -0.14], size: [0.48, 0.24, 0.46] },
    ]
    const pinCapGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8)
    geometriesToDispose.push(pinCapGeo)

    const computeModules: THREE.Mesh[] = []
    for (const spec of computeSpecs) {
      const boxGeo = new THREE.BoxGeometry(...spec.size)
      const boxEdgesGeo = new THREE.EdgesGeometry(boxGeo)
      const modMesh = new THREE.Mesh(boxGeo, computeMats.moduleMat)
      modMesh.position.set(...spec.pos)
      modMesh.userData.baseY = spec.pos[1]
      modMesh.add(new THREE.LineSegments(boxEdgesGeo, computeMats.edgeMat))
      for (const ox of [-0.14, 0, 0.14]) {
        const cap = new THREE.Mesh(pinCapGeo, computeMats.metalMat)
        cap.position.set(ox, spec.size[1] / 2 + 0.02, 0)
        modMesh.add(cap)
      }
      computeTray.group.add(modMesh)
      computeModules.push(modMesh)
      geometriesToDispose.push(boxGeo, boxEdgesGeo)
    }

    const computeSignalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.16, -0.08),
      new THREE.Vector3(-0.04, 0.13, 0.2),
      new THREE.Vector3(-0.34, 0.12, -0.14),
      new THREE.Vector3(0.18, 0.03, 0.02),
      new THREE.Vector3(0.18, -0.08, -0.08),
    ])
    const computeTubeGeo = new THREE.TubeGeometry(computeSignalCurve, 30, 0.028, 10, false)
    computeTray.group.add(new THREE.Mesh(computeTubeGeo, computeMats.signalMat))
    geometriesToDispose.push(computeTubeGeo)

    const computeAnchor = new THREE.Object3D()
    computeAnchor.position.set(-0.06, 0.38, 0.2)
    computeTray.group.add(computeAnchor)
    root.add(computeTray.group)

    // ─── TRAY 3: STORAGE ───
    const storageTray = createFramedTray(
      3.28,
      0.22,
      2.36,
      storageMats.frameMat,
      storageMats.plateMat,
      storageMats.edgeMat,
      storageMats.ribMat,
      geometriesToDispose,
    )
    storageTray.group.userData.layer = 'storage'

    const diskGroup = new THREE.Group()
    diskGroup.position.set(-0.22, 0.3, 0.08)
    const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.46, 32)
    const cylEdgesGeo = new THREE.EdgesGeometry(cylGeo, 24)
    const diskBody = new THREE.Mesh(cylGeo, storageMats.moduleMat)
    const diskEdges = new THREE.LineSegments(cylEdgesGeo, storageMats.edgeMat)
    diskGroup.add(diskBody, diskEdges)
    geometriesToDispose.push(cylGeo, cylEdgesGeo)

    const ringGeo = new THREE.TorusGeometry(0.51, 0.013, 8, 36)
    geometriesToDispose.push(ringGeo)
    for (const ry of [-0.12, 0, 0.12]) {
      const ring = new THREE.Mesh(ringGeo, storageMats.metalMat)
      ring.rotation.x = Math.PI / 2
      ring.position.y = ry
      diskGroup.add(ring)
    }
    storageTray.group.add(diskGroup)

    const stateGeo = new THREE.BoxGeometry(0.42, 0.34, 0.42)
    const stateEdgesGeo = new THREE.EdgesGeometry(stateGeo)
    const stateBox = new THREE.Mesh(stateGeo, storageMats.moduleMat)
    stateBox.position.set(0.68, 0.24, 0.26)
    stateBox.add(new THREE.LineSegments(stateEdgesGeo, storageMats.edgeMat))
    storageTray.group.add(stateBox)
    geometriesToDispose.push(stateGeo, stateEdgesGeo)

    const storageSignalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.34, -0.08),
      new THREE.Vector3(0.06, 0.27, 0.02),
      new THREE.Vector3(-0.18, 0.27, 0.08),
    ])
    const storageTubeGeo = new THREE.TubeGeometry(storageSignalCurve, 18, 0.028, 10, false)
    storageTray.group.add(new THREE.Mesh(storageTubeGeo, storageMats.signalMat))
    geometriesToDispose.push(storageTubeGeo)

    const termPadGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.04, 20)
    const termPad = new THREE.Mesh(termPadGeo, storageMats.signalMat)
    termPad.position.set(-0.22, 0.54, 0.08)
    storageTray.group.add(termPad)
    geometriesToDispose.push(termPadGeo)

    const storageAnchor = new THREE.Object3D()
    storageAnchor.position.set(-0.22, 0.48, 0.08)
    storageTray.group.add(storageAnchor)
    root.add(storageTray.group)

    // Dynamic vertical spine conduit segments
    const riserGeo = new THREE.CylinderGeometry(0.027, 0.027, 1, 10)
    const riserUpper = new THREE.Mesh(riserGeo, signalMatSpine)
    const riserLower = new THREE.Mesh(riserGeo, signalMatSpine)
    riserUpper.position.set(0.18, 0.5, -0.08)
    riserLower.position.set(0.18, -0.5, -0.08)
    root.add(riserUpper, riserLower)
    geometriesToDispose.push(riserGeo)

    // Glowing signal bead
    const beadGeo = new THREE.SphereGeometry(0.058, 16, 16)
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xf2f0e9 })
    const beadMesh = new THREE.Mesh(beadGeo, beadMat)
    const glowSpriteMat = new THREE.SpriteMaterial({
      map: texGlow,
      color: 0xff6542,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const glowSprite = new THREE.Sprite(glowSpriteMat)
    glowSprite.scale.set(0.48, 0.48, 0.48)
    beadMesh.add(glowSprite)
    root.add(beadMesh)
    geometriesToDispose.push(beadGeo)
    materialsToDispose.push(beadMat, glowSpriteMat)

    const raycaster = new THREE.Raycaster()
    const pointerNDC = new THREE.Vector2()
    const pickables: THREE.Object3D[] = [ingressTray.group, computeTray.group, storageTray.group]

    function findLayerFromHit(obj: THREE.Object3D | null): CloudLayerId | null {
      let cur: THREE.Object3D | null = obj
      while (cur) {
        if (cur.userData?.layer) return cur.userData.layer as CloudLayerId
        cur = cur.parent
      }
      return null
    }

    let stageW = 640
    let stageH = 520
    let baseCameraDist = 12.1

    function updateCameraFraming() {
      const rect = stage!.getBoundingClientRect()
      stageW = Math.max(200, Math.round(rect.width))
      stageH = Math.max(180, Math.round(rect.height))
      renderer.setSize(stageW, stageH, false)
      camera.aspect = stageW / stageH
      const isNarrowOrWide = compactRef.current || stageW / stageH > 1.4 || stageH < 380
      camera.fov = isNarrowOrWide ? 24 : 20.5
      baseCameraDist = isNarrowOrWide ? 13.0 : 12.1
      camera.position.set(0, 0.12, baseCameraDist / poseRef.current.zoom)
      camera.lookAt(0, -0.02, 0)
      camera.updateProjectionMatrix()
      poseRef.current.needsRender = true
    }

    const ro = new ResizeObserver(() => {
      updateCameraFraming()
      schedule()
    })
    ro.observe(stage)
    updateCameraFraming()

    const tmpVec = new THREE.Vector3()
    const anchorDefs: Array<{
      id: CloudLayerId
      obj: THREE.Object3D
      side: 'left' | 'right'
      yBias: number
    }> = [
      { id: 'ingress', obj: ingressAnchor, side: 'right', yBias: -22 },
      { id: 'compute', obj: computeAnchor, side: 'left', yBias: 0 },
      { id: 'storage', obj: storageAnchor, side: 'right', yBias: 20 },
    ]

    function updateProjectedAnnotations() {
      const showCompactOnly = compactRef.current
      const isolatedActive = isolatedRef.current && selectedRef.current !== null

      for (const def of anchorDefs) {
        const btn = calloutRefs.current[def.id]
        const line = lineRefs.current[def.id]
        const dot = dotRefs.current[def.id]
        if (!btn || !line || !dot) continue

        const isSel = selectedRef.current === def.id
        if (showCompactOnly && !isSel) {
          btn.style.opacity = '0'
          btn.style.pointerEvents = 'none'
          btn.tabIndex = -1
          btn.setAttribute('aria-hidden', 'true')
          line.style.opacity = '0'
          dot.style.opacity = '0'
          continue
        }

        def.obj.getWorldPosition(tmpVec)
        tmpVec.project(camera)

        const ax = (tmpVec.x * 0.5 + 0.5) * stageW
        const ay = (-tmpVec.y * 0.5 + 0.5) * stageH

        const padX = showCompactOnly ? 12 : 16
        const labelW = 152
        const rawEndX =
          def.side === 'right'
            ? Math.min(stageW - labelW - padX, Math.max(ax + 44, stageW * 0.72))
            : Math.max(padX + labelW, Math.min(ax - 44, stageW * 0.28))
        const endY = Math.max(36, Math.min(stageH - 36, ay + def.yBias))
        const elbowX = def.side === 'right' ? rawEndX - 16 : rawEndX + 16

        const dimFactor = isolatedActive && !isSel ? '0.28' : '1'

        dot.setAttribute('cx', ax.toFixed(1))
        dot.setAttribute('cy', ay.toFixed(1))
        dot.style.opacity = dimFactor

        line.setAttribute(
          'points',
          `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${endY.toFixed(1)} ${rawEndX.toFixed(1)},${endY.toFixed(1)}`,
        )
        line.style.opacity = dimFactor

        btn.style.opacity = dimFactor
        btn.style.pointerEvents = 'auto'
        btn.removeAttribute('tabindex')
        btn.removeAttribute('aria-hidden')
        const tx = def.side === 'right' ? rawEndX + 8 : rawEndX - 8
        btn.style.transform =
          def.side === 'right'
            ? `translate3d(${tx.toFixed(1)}px, ${(endY - 22).toFixed(1)}px, 0)`
            : `translate3d(${tx.toFixed(1)}px, ${(endY - 22).toFixed(1)}px, 0) translateX(-100%)`
      }
    }

    function sampleCombinedSignal(t: number, topY: number, botY: number): THREE.Vector3 {
      if (t < 0.34) {
        return ingressSignalCurve.getPointAt(t / 0.34).add(new THREE.Vector3(0, topY, 0))
      }
      if (t < 0.5) {
        const k = (t - 0.34) / 0.16
        return new THREE.Vector3(0.18, THREE.MathUtils.lerp(topY, 0.16, k), -0.08)
      }
      if (t < 0.72) {
        return computeSignalCurve.getPointAt((t - 0.5) / 0.22)
      }
      if (t < 0.86) {
        const k = (t - 0.72) / 0.14
        return new THREE.Vector3(0.18, THREE.MathUtils.lerp(-0.08, botY + 0.34, k), -0.08)
      }
      return storageSignalCurve.getPointAt((t - 0.86) / 0.14).add(new THREE.Vector3(0, botY, 0))
    }

    function applyLayerVisualState(
      layer: CloudLayerId,
      trayGroup: THREE.Group,
      mats: ReturnType<typeof makeLayerMaterialBundle>,
      baseEdgeHex: number,
      basePlateOpacity: number,
      opacityVal: number,
      sel: CloudLayerId | null,
      isolated: boolean,
    ) {
      const isSelected = sel === layer
      const isDimmed = isolated && sel !== null && !isSelected
      const needsTransparency = opacityVal < 0.99

      for (const m of [mats.frameMat, mats.moduleMat, mats.metalMat, mats.ribMat]) {
        m.transparent = needsTransparency
        m.opacity = opacityVal
        m.depthWrite = !needsTransparency
      }

      if (layer === 'ingress') {
        branchMat.transparent = needsTransparency
        branchMat.opacity = isDimmed ? opacityVal : 1
      }

      mats.edgeMat.color.setHex(isSelected ? 0xff6542 : sel ? 0x52585e : baseEdgeHex)
      mats.edgeMat.opacity = isDimmed ? 0.18 : isSelected ? 1 : 0.88

      mats.signalMat.emissiveIntensity = isSelected ? 1.75 : isDimmed ? 0.14 : sel ? 0.48 : 0.95
      mats.signalMat.opacity = isDimmed ? 0.24 : 1

      mats.plateMat.opacity = isSelected ? 0.98 : isDimmed ? 0.15 : sel ? 0.5 : basePlateOpacity

      const targetScale = isSelected && isolated ? 1.025 : isDimmed ? 0.94 : 1
      trayGroup.scale.setScalar(targetScale)
      trayGroup.position.z = isDimmed ? -0.18 : isSelected && isolated ? 0.08 : 0
    }

    let rafId = 0
    let isVisible = true
    let lastTime = 0

    const dragState = {
      active: false,
      pointerId: -1,
      pointerType: 'mouse',
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
      touchDecided: false,
      inspecting: false,
      pinchDist: 0,
    }
    const activeTouches = new Map<number, { x: number; y: number }>()

    function paint(now: number) {
      rafId = 0
      if (!isVisible || document.hidden) return

      const dt = lastTime === 0 ? 0.016 : Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now

      const p = poseRef.current
      const reduced = reducedRef.current
      const sel = selectedRef.current
      const isolated = isolatedRef.current
      const presetSpec = CAMERA_PRESETS[presetRef.current]

      if (p.introProgress < 1) {
        if (reduced) {
          p.introProgress = 1
          p.signalT = 0.58
        } else {
          p.introProgress = Math.min(1, p.introProgress + dt / 0.72)
        }
      }
      if (p.introProgress >= 1 && !p.introSignaled) {
        p.introSignaled = true
        onIntroDoneRef.current?.()
      }

      const presetSep = presetSpec?.separation ?? 0
      const targetExplode = explodedRef.current
        ? 1
        : Math.max(sel ? INSPECTION_POSES[sel].separation : 0, presetSep)

      if (reduced) {
        p.explode = targetExplode
      } else {
        p.explode += (targetExplode - p.explode) * Math.min(1, dt * 8.5)
        if (Math.abs(targetExplode - p.explode) < 0.001) p.explode = targetExplode
      }

      if (!dragState.active) {
        p.targetYaw += p.velYaw
        p.targetPitch += p.velPitch
        p.velYaw *= 0.9
        p.velPitch *= 0.9
        if (Math.abs(p.velYaw) < 0.0002) p.velYaw = 0
        if (Math.abs(p.velPitch) < 0.0002) p.velPitch = 0
      }

      p.targetYaw = THREE.MathUtils.clamp(p.targetYaw, ROTATION_BOUNDS.minYaw, ROTATION_BOUNDS.maxYaw)
      p.targetPitch = THREE.MathUtils.clamp(
        p.targetPitch,
        ROTATION_BOUNDS.minPitch,
        ROTATION_BOUNDS.maxPitch,
      )
      p.targetZoom = clampZoom(p.targetZoom)

      if (reduced) {
        p.yaw = p.targetYaw
        p.pitch = p.targetPitch
        p.zoom = p.targetZoom
      } else {
        p.yaw += (p.targetYaw - p.yaw) * Math.min(1, dt * 10.5)
        p.pitch += (p.targetPitch - p.pitch) * Math.min(1, dt * 10.5)
        p.zoom += (p.targetZoom - p.zoom) * Math.min(1, dt * 11)
        if (Math.abs(p.targetZoom - p.zoom) < 0.001) p.zoom = p.targetZoom
      }

      camera.position.set(0, 0.12, baseCameraDist / p.zoom)
      camera.lookAt(0, -0.02, 0)

      let pulseActive = false
      if (!reduced) {
        if (!p.introTraceDone) {
          if (p.introProgress >= 0.58) {
            p.signalT = Math.min(1, p.signalT + dt * 1.85)
            if (p.signalT >= 1) {
              p.introTraceDone = true
              p.signalT = 0.58
            }
          }
          pulseActive = true
        } else if (sel !== null || dragState.inspecting) {
          p.signalT = (p.signalT + dt * 0.24) % 1
          pulseActive = true
        }
      }

      const phaseProgress = (start: number, end: number) => {
        const t = THREE.MathUtils.clamp((p.introProgress - start) / (end - start), 0, 1)
        return 1 - Math.pow(1 - t, 3)
      }
      const upperLift = phaseProgress(0.0, 0.48) * 0.22
      const computeSep = phaseProgress(0.24, 0.74)
      const computePulse = Math.sin(computeSep * Math.PI) * 0.1
      const storageSettle = phaseProgress(0.46, 1.0) * 0.22

      const baseSep = 0.98 + p.explode * 0.48
      const topY = baseSep + upperLift
      const botY = -(baseSep + storageSettle)

      ingressTray.group.position.y = topY
      computeTray.group.position.y = 0
      computeModules.forEach((mod, idx) => {
        const baseY = (mod.userData.baseY as number) ?? 0.2
        mod.position.y = baseY + computePulse * (1 + idx * 0.25)
      })
      storageTray.group.position.y = botY

      const avgSpan = (topY + Math.abs(botY)) / 2
      const spanRatio = avgSpan / 0.98
      spineMesh.scale.y = spanRatio
      spineMesh.position.y = (topY + botY) / 2
      for (const pin of cornerPins) {
        pin.scale.y = spanRatio
        pin.position.y = (topY + botY) / 2
      }

      const upperLen = Math.max(0.1, topY - 0.16)
      riserUpper.scale.y = upperLen
      riserUpper.position.y = 0.16 + upperLen / 2

      const lowerLen = Math.max(0.1, Math.abs(botY) - 0.42)
      riserLower.scale.y = lowerLen
      riserLower.position.y = -0.08 - lowerLen / 2

      gridMesh.position.y = botY - 0.27
      shadowMesh.position.y = botY - 0.25
      storageUnderLight.position.y = botY - 0.22

      root.rotation.order = 'XYZ'
      root.rotation.x = p.pitch
      root.rotation.y = p.yaw
      root.position.y = 0

      // Smooth isolation fade per layer
      let isoMoving = false
      for (const layerId of ['ingress', 'compute', 'storage'] as CloudLayerId[]) {
        const targetOp = isolated && sel !== null && sel !== layerId ? 0.2 : 1
        if (reduced) {
          p.isoOpacity[layerId] = targetOp
        } else {
          p.isoOpacity[layerId] += (targetOp - p.isoOpacity[layerId]) * Math.min(1, dt * 10)
          if (Math.abs(targetOp - p.isoOpacity[layerId]) < 0.005) {
            p.isoOpacity[layerId] = targetOp
          } else {
            isoMoving = true
          }
        }
      }

      applyLayerVisualState(
        'ingress',
        ingressTray.group,
        ingressMats,
        0xc2c0b8,
        0.92,
        p.isoOpacity.ingress,
        sel,
        isolated,
      )
      applyLayerVisualState(
        'compute',
        computeTray.group,
        computeMats,
        0x7e8791,
        0.9,
        p.isoOpacity.compute,
        sel,
        isolated,
      )
      applyLayerVisualState(
        'storage',
        storageTray.group,
        storageMats,
        0x717982,
        0.9,
        p.isoOpacity.storage,
        sel,
        isolated,
      )

      signalMatSpine.emissiveIntensity = isolated && sel ? 0.55 : sel ? 1.2 : 0.95
      signalMatSpine.opacity = isolated && sel ? 0.65 : 1

      const beadPos = sampleCombinedSignal(p.signalT, topY, botY)
      beadMesh.position.copy(beadPos)
      signalLight.position.copy(beadPos)

      root.updateMatrixWorld(true)
      renderer.render(scene, camera)
      updateProjectedAnnotations()

      const stillMoving =
        !reduced &&
        (p.introProgress < 1 ||
          isoMoving ||
          Math.abs(targetExplode - p.explode) > 0.001 ||
          Math.abs(p.targetYaw - p.yaw) > 0.0006 ||
          Math.abs(p.targetPitch - p.pitch) > 0.0006 ||
          Math.abs(p.targetZoom - p.zoom) > 0.001 ||
          Math.abs(p.velYaw) > 0.0002 ||
          Math.abs(p.velPitch) > 0.0002 ||
          pulseActive)

      if (stillMoving) {
        schedule()
      }
    }

    function schedule() {
      if (!rafId && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(paint)
      }
    }

    kickRenderRef.current = schedule

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting
        if (isVisible) {
          lastTime = 0
          schedule()
        } else if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      },
      { threshold: 0.05 },
    )
    io.observe(stage)

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else {
        lastTime = 0
        schedule()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    const getTwoTouchDistance = () => {
      const pts = Array.from(activeTouches.values())
      if (pts.length < 2) return 0
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return

      if (e.pointerType === 'touch') {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (activeTouches.size === 2) {
          dragState.active = false
          dragState.pointerId = -1
          dragState.pinchDist = getTwoTouchDistance()
          setIsInspecting(true)
          dragState.inspecting = true
          schedule()
          return
        }
      }

      dragState.pointerId = e.pointerId
      dragState.pointerType = e.pointerType
      dragState.startX = e.clientX
      dragState.startY = e.clientY
      dragState.lastX = e.clientX
      dragState.lastY = e.clientY
      dragState.moved = false
      dragState.touchDecided = e.pointerType !== 'touch'
      dragState.active = e.pointerType !== 'touch'
      if (e.pointerType !== 'touch') {
        try {
          canvas.setPointerCapture(e.pointerId)
        } catch {
          // Ignore
        }
      }
      setIsInspecting(true)
      dragState.inspecting = true
      schedule()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && activeTouches.has(e.pointerId)) {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (activeTouches.size === 2) {
          const newDist = getTwoTouchDistance()
          if (dragState.pinchDist > 8 && newDist > 8) {
            const scale = newDist / dragState.pinchDist
            const nextZoom = clampZoom(poseRef.current.targetZoom * scale)
            poseRef.current.targetZoom = nextZoom
            if (reducedRef.current) poseRef.current.zoom = nextZoom
            onZoomChangeRef.current?.(Number(nextZoom.toFixed(2)))
          }
          dragState.pinchDist = newDist
          schedule()
          return
        }
      }

      if (dragState.pointerId !== e.pointerId) {
        if (e.pointerType === 'mouse') {
          const rect = canvas.getBoundingClientRect()
          pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
          pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
          raycaster.setFromCamera(pointerNDC, camera)
          const hits = raycaster.intersectObjects(pickables, true)
          const hitLayer = hits.length > 0 ? findLayerFromHit(hits[0].object) : null
          setHoveredLayer(hitLayer)
          canvas.style.cursor = hitLayer ? 'pointer' : 'grab'
        }
        return
      }

      const totalDx = e.clientX - dragState.startX
      const totalDy = e.clientY - dragState.startY

      if (!dragState.touchDecided) {
        if (Math.hypot(totalDx, totalDy) < 7) return
        if (Math.abs(totalDx) >= Math.abs(totalDy)) {
          dragState.touchDecided = true
          dragState.active = true
          try {
            canvas.setPointerCapture(e.pointerId)
          } catch {
            // Ignore
          }
        } else {
          dragState.pointerId = -1
          dragState.active = false
          return
        }
      }

      if (!dragState.active) return
      const dx = e.clientX - dragState.lastX
      const dy = e.clientY - dragState.lastY
      dragState.lastX = e.clientX
      dragState.lastY = e.clientY
      if (Math.hypot(totalDx, totalDy) > 4) {
        dragState.moved = true
        poseRef.current.userRotated = true
      }

      const yawDelta = dx * 0.0085
      const pitchDelta = dragState.pointerType === 'touch' ? 0 : dy * 0.0065

      poseRef.current.targetYaw += yawDelta
      poseRef.current.targetPitch += pitchDelta
      poseRef.current.velYaw = yawDelta * 0.45
      poseRef.current.velPitch = pitchDelta * 0.45
      schedule()
    }

    const endPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouches.delete(e.pointerId)
        if (activeTouches.size < 2) {
          dragState.pinchDist = 0
        }
      }

      if (dragState.pointerId === e.pointerId) {
        if (!dragState.moved && e.type === 'pointerup') {
          const rect = canvas.getBoundingClientRect()
          pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
          pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
          raycaster.setFromCamera(pointerNDC, camera)
          const hits = raycaster.intersectObjects(pickables, true)
          if (hits.length > 0) {
            const hitLayer = findLayerFromHit(hits[0].object)
            if (hitLayer) onSelectRef.current(hitLayer)
          }
        }
        dragState.active = false
        dragState.pointerId = -1
        try {
          if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId)
          }
        } catch {
          // Ignore
        }
        schedule()
      }
    }

    // Prevent browser native page pinch during two-finger pinch on the 3D canvas
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault()
      }
    }

    // Trackpad pinch-to-zoom (ctrlKey wheel) without hijacking normal scroll
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const delta = -e.deltaY * 0.0045
      const nextZoom = clampZoom(poseRef.current.targetZoom + delta)
      poseRef.current.targetZoom = nextZoom
      if (reducedRef.current) poseRef.current.zoom = nextZoom
      onZoomChangeRef.current?.(Number(nextZoom.toFixed(2)))
      schedule()
    }

    const onPointerEnter = () => {
      dragState.inspecting = true
      setIsInspecting(true)
      schedule()
    }
    const onPointerLeave = () => {
      dragState.inspecting = false
      setIsInspecting(false)
      setHoveredLayer(null)
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', endPointer)
    canvas.addEventListener('pointercancel', endPointer)
    canvas.addEventListener('lostpointercapture', endPointer)
    canvas.addEventListener('pointerenter', onPointerEnter)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('touchmove', onTouchMove, { passive: false })
    canvas.addEventListener('wheel', onWheel, { passive: false })

    schedule()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      themeObserver.disconnect()
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', endPointer)
      canvas.removeEventListener('pointercancel', endPointer)
      canvas.removeEventListener('lostpointercapture', endPointer)
      canvas.removeEventListener('pointerenter', onPointerEnter)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('touchmove', onTouchMove)
      canvas.removeEventListener('wheel', onWheel)

      scene.traverse((obj) => {
        if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
          obj.geometry.dispose()
        }
      })
      for (const g of geometriesToDispose) g.dispose()
      for (const m of materialsToDispose) m.dispose()
      for (const t of texturesToDispose) t.dispose()
      renderer.dispose()
    }
  }, [])

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const step = 0.14
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      e.stopPropagation()
      poseRef.current.userRotated = true
      poseRef.current.targetYaw -= step
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      poseRef.current.userRotated = true
      poseRef.current.targetYaw += step
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      poseRef.current.userRotated = true
      poseRef.current.targetPitch -= step
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      poseRef.current.userRotated = true
      poseRef.current.targetPitch += step
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      const next = clampZoom(poseRef.current.targetZoom + 0.15)
      poseRef.current.targetZoom = next
      if (reducedRef.current) poseRef.current.zoom = next
      onZoomChange?.(Number(next.toFixed(2)))
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      const next = clampZoom(poseRef.current.targetZoom - 0.15)
      poseRef.current.targetZoom = next
      if (reducedRef.current) poseRef.current.zoom = next
      onZoomChange?.(Number(next.toFixed(2)))
    } else if (e.key === 'Home') {
      e.preventDefault()
      const preset = CAMERA_PRESETS[cameraPreset] ?? RESTING_ROTATION
      poseRef.current.userRotated = false
      poseRef.current.targetYaw = preset.yaw
      poseRef.current.targetPitch = preset.pitch
      poseRef.current.velYaw = 0
      poseRef.current.velPitch = 0
      poseRef.current.targetZoom = 1
      if (reducedRef.current) poseRef.current.zoom = 1
      onZoomChange?.(1)
    } else if (e.key === '1') {
      e.preventDefault()
      onSelectLayer('ingress')
    } else if (e.key === '2') {
      e.preventDefault()
      onSelectLayer('compute')
    } else if (e.key === '3') {
      e.preventDefault()
      onSelectLayer('storage')
    } else {
      return
    }
    kickRenderRef.current()
  }

  if (webglFailed) {
    return (
      <CloudModelPoster
        isExploded={isExploded}
        isIsolated={isIsolated}
        cameraPreset={cameraPreset}
        zoomFactor={zoomFactor}
        selectedLayer={selectedLayer}
        onSelectLayer={onSelectLayer}
        compact={compact}
      />
    )
  }

  return (
    <div ref={stageRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="Conceptual cloud model with three interactive layers: Ingress, Compute, and Storage. Drag or use arrow keys to rotate, pinch or press +/- to zoom, press Home to reset pose, and press 1, 2, or 3 to inspect a layer."
        onKeyDown={handleCanvasKeyDown}
        onFocus={() => setIsInspecting(true)}
        onBlur={() => setIsInspecting(false)}
        className="h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
      />

      <svg
        ref={svgOverlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {CLOUD_LAYERS.map((layer) => {
          const active = selectedLayer === layer.id || hoveredLayer === layer.id
          return (
            <g key={layer.id}>
              <polyline
                ref={(el) => {
                  lineRefs.current[layer.id] = el
                }}
                fill="none"
                stroke={active ? 'var(--accent-signal)' : 'var(--text-secondary)'}
                strokeOpacity={active ? '1' : '0.55'}
                strokeWidth={active ? '1.6' : '1.1'}
              />
              <circle
                ref={(el) => {
                  dotRefs.current[layer.id] = el
                }}
                r={active ? '4' : '3'}
                fill={active ? 'var(--accent-signal)' : 'var(--text-primary)'}
                stroke="var(--bg-primary)"
                strokeWidth="1.2"
              />
            </g>
          )
        })}
      </svg>

      {CLOUD_LAYERS.map((layer) => {
        const isActive = selectedLayer === layer.id
        const isCompactHidden = compact && !isActive
        const showDetail = isInspecting || isActive || hoveredLayer === layer.id
        return (
          <button
            key={layer.id}
            ref={(el) => {
              calloutRefs.current[layer.id] = el
            }}
            type="button"
            tabIndex={isCompactHidden ? -1 : undefined}
            aria-hidden={isCompactHidden ? 'true' : undefined}
            onClick={() => onSelectLayer(layer.id)}
            className={`absolute left-0 top-0 z-10 inline-flex min-h-[44px] flex-col justify-center border px-2.5 py-1.5 text-left font-mono text-[10px] uppercase tracking-[0.09em] backdrop-blur-sm transition-colors duration-150 ${
              isCompactHidden ? 'pointer-events-none opacity-0 ' : ''
            }${
              isActive
                ? 'border-[var(--accent-signal)] bg-[var(--bg-surface)] text-[var(--accent-signal-ink,var(--accent-signal))]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 text-[var(--text-primary)] hover:border-[var(--accent-signal)]'
            }`}
            aria-pressed={isActive}
          >
            <span className="block leading-tight">
              <span className="mr-1.5 text-[var(--text-secondary)]">{layer.indexLabel}</span>
              {layer.label}
            </span>
            {showDetail && !compact && (
              <span className="mt-0.5 block max-w-[144px] text-[9px] normal-case tracking-normal text-[var(--text-secondary)]">
                {layer.shortRole}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default CloudModelScene
