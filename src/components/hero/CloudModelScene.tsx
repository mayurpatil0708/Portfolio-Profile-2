import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  CLOUD_LAYERS,
  INSPECTION_POSES,
  RESTING_ROTATION,
  ROTATION_BOUNDS,
  type CloudLayerId,
} from './modelConfig'
import { CloudModelPoster } from './CloudModelPoster'

interface CloudModelSceneProps {
  isExploded: boolean
  selectedLayer: CloudLayerId | null
  onSelectLayer: (layer: CloudLayerId) => void
  resetSignal: number
  playIntro: boolean
  onIntroComplete?: () => void
  reducedMotion: boolean
  compact: boolean
}

function makeTrayPlateTexture(label: string, sublabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 384
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 512, 384)
  grad.addColorStop(0, 'rgba(116, 152, 186, 0.36)')
  grad.addColorStop(1, 'rgba(54, 78, 102, 0.24)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 384)

  ctx.strokeStyle = 'rgba(242, 240, 233, 0.22)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(18, 18, 476, 348)

  ctx.strokeStyle = 'rgba(242, 240, 233, 0.14)'
  ctx.beginPath()
  for (let x = 64; x < 512; x += 64) {
    ctx.moveTo(x, 28)
    ctx.lineTo(x, 38)
    ctx.moveTo(x, 346)
    ctx.lineTo(x, 356)
  }
  ctx.stroke()

  ctx.strokeStyle = 'rgba(255, 103, 71, 0.62)'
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

  ctx.fillStyle = 'rgba(242, 240, 233, 0.88)'
  ctx.font = '600 18px "IBM Plex Mono", ui-monospace, monospace'
  ctx.fillText(label, 34, 332)

  ctx.fillStyle = 'rgba(196, 193, 184, 0.78)'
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

  ctx.strokeStyle = 'rgba(242, 240, 233, 0.24)'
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
  // Contact shadow paired with soft steel-blue reflected pool under storage tray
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
  grad.addColorStop(0.24, 'rgba(255, 103, 71, 0.88)')
  grad.addColorStop(0.58, 'rgba(255, 103, 71, 0.24)')
  grad.addColorStop(1, 'rgba(255, 103, 71, 0)')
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
  graphiteMat: THREE.Material,
  plateMat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  underRibMat: THREE.Material,
): { group: THREE.Group; edges: THREE.LineSegments } {
  const group = new THREE.Group()
  const rim = 0.14

  const railFB = new THREE.BoxGeometry(width, height, rim)
  const railLR = new THREE.BoxGeometry(rim, height, depth - rim * 2)

  const front = new THREE.Mesh(railFB, graphiteMat)
  front.position.z = depth / 2 - rim / 2
  const back = new THREE.Mesh(railFB, graphiteMat)
  back.position.z = -depth / 2 + rim / 2
  const left = new THREE.Mesh(railLR, graphiteMat)
  left.position.x = -width / 2 + rim / 2
  const right = new THREE.Mesh(railLR, graphiteMat)
  right.position.x = width / 2 - rim / 2
  group.add(front, back, left, right)

  const plateGeo = new THREE.PlaneGeometry(width - rim * 2.02, depth - rim * 2.02)
  const plate = new THREE.Mesh(plateGeo, plateMat)
  plate.rotation.x = -Math.PI / 2
  plate.position.y = height * 0.2
  group.add(plate)

  const ribGeo = new THREE.BoxGeometry(width * 0.68, 0.025, 0.045)
  for (const rz of [-0.42, 0.42]) {
    const rib = new THREE.Mesh(ribGeo, underRibMat)
    rib.position.set(0, -height * 0.45, rz)
    group.add(rib)
  }

  const outerBox = new THREE.BoxGeometry(width, height, depth)
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(outerBox), edgeMat)
  outerBox.dispose()
  group.add(edges)

  return { group, edges }
}

export default function CloudModelScene({
  isExploded,
  selectedLayer,
  onSelectLayer,
  resetSignal,
  playIntro,
  onIntroComplete,
  reducedMotion,
  compact,
}: CloudModelSceneProps) {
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
  const selectedRef = useRef<CloudLayerId | null>(selectedLayer)
  const reducedRef = useRef(reducedMotion)
  const compactRef = useRef(compact)
  const onSelectRef = useRef(onSelectLayer)
  const onIntroDoneRef = useRef(onIntroComplete)

  explodedRef.current = isExploded
  selectedRef.current = selectedLayer
  reducedRef.current = reducedMotion
  compactRef.current = compact
  onSelectRef.current = onSelectLayer
  onIntroDoneRef.current = onIntroComplete

  const poseRef = useRef({
    yaw: RESTING_ROTATION.yaw as number,
    pitch: RESTING_ROTATION.pitch as number,
    targetYaw: RESTING_ROTATION.yaw as number,
    targetPitch: RESTING_ROTATION.pitch as number,
    velYaw: 0,
    velPitch: 0,
    explode: isExploded ? 1 : 0,
    introProgress: playIntro && !reducedMotion ? 0 : 1,
    signalT: playIntro && !reducedMotion ? 0 : 0.58,
    introSignaled: !playIntro || reducedMotion,
    introTraceDone: !playIntro || reducedMotion,
    userRotated: false,
    needsRender: true,
  })

  const kickRenderRef = useRef<() => void>(() => {})

  // Deliberate inspection pose when a layer is selected (unless user manually rotated)
  useEffect(() => {
    const p = poseRef.current
    if (selectedLayer) {
      const inspectPose = INSPECTION_POSES[selectedLayer]
      if (!p.userRotated) {
        p.targetYaw = inspectPose.yaw
        p.targetPitch = inspectPose.pitch
        if (reducedRef.current) {
          p.yaw = inspectPose.yaw
          p.pitch = inspectPose.pitch
        }
      }
    } else if (!p.userRotated) {
      p.targetYaw = RESTING_ROTATION.yaw
      p.targetPitch = RESTING_ROTATION.pitch
      if (reducedRef.current) {
        p.yaw = RESTING_ROTATION.yaw
        p.pitch = RESTING_ROTATION.pitch
      }
    }
    p.needsRender = true
    kickRenderRef.current()
  }, [selectedLayer])

  useEffect(() => {
    poseRef.current.needsRender = true
    kickRenderRef.current()
  }, [isExploded, reducedMotion, compact])

  useEffect(() => {
    if (resetSignal === 0) return
    const p = poseRef.current
    p.userRotated = false
    p.targetYaw = RESTING_ROTATION.yaw
    p.targetPitch = RESTING_ROTATION.pitch
    p.velYaw = 0
    p.velPitch = 0
    if (reducedRef.current) {
      p.yaw = RESTING_ROTATION.yaw
      p.pitch = RESTING_ROTATION.pitch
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
    renderer.toneMappingExposure = 1.14

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(20.5, 1, 0.1, 60)

    // Warm key light + controlled steel rim + dim-display fill
    const hemi = new THREE.HemisphereLight(0xf2efe4, 0x181a18, 1.05)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff3de, 2.55)
    keyLight.position.set(-4.8, 7.2, 6.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x95bbd9, 1.55)
    rimLight.position.set(5.6, 3.0, -5.0)
    scene.add(rimLight)

    const underFill = new THREE.DirectionalLight(0x5b635e, 0.62)
    underFill.position.set(1.5, -5.0, 3.2)
    scene.add(underFill)

    // Reflected pool illumination beneath storage tray
    const storageUnderLight = new THREE.PointLight(0x7ea0c0, 0.85, 2.8, 2.0)
    storageUnderLight.position.set(-0.2, -1.52, 0.1)
    scene.add(storageUnderLight)

    // Tightly localized vermilion light around active moving signal
    const signalLight = new THREE.PointLight(0xff6747, 1.65, 2.3, 2.0)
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

    const graphiteMat = new THREE.MeshStandardMaterial({
      color: 0x222521,
      roughness: 0.54,
      metalness: 0.36,
    })
    const heavyPlinthMat = new THREE.MeshStandardMaterial({
      color: 0x1b1d1a,
      roughness: 0.62,
      metalness: 0.32,
    })
    const darkModuleMat = new THREE.MeshStandardMaterial({
      color: 0x2c302b,
      roughness: 0.42,
      metalness: 0.48,
    })
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x8d938a,
      roughness: 0.32,
      metalness: 0.78,
    })
    const underRibMat = new THREE.MeshStandardMaterial({
      color: 0x3b4039,
      roughness: 0.48,
      metalness: 0.55,
    })
    const signalMatIngress = new THREE.MeshStandardMaterial({
      color: 0xff6747,
      emissive: 0xd93e1e,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.1,
    })
    const signalMatCompute = signalMatIngress.clone()
    const signalMatStorage = signalMatIngress.clone()
    const signalMatSpine = signalMatIngress.clone()

    // Ingress gets a thin pale-edged rim by default for clear silhouette layering
    const edgeMats: Record<CloudLayerId, THREE.LineBasicMaterial> = {
      ingress: new THREE.LineBasicMaterial({ color: 0xb9b7af, transparent: true, opacity: 0.9 }),
      compute: new THREE.LineBasicMaterial({ color: 0x7b8278, transparent: true, opacity: 0.88 }),
      storage: new THREE.LineBasicMaterial({ color: 0x70776d, transparent: true, opacity: 0.88 }),
    }

    const plateMat1 = new THREE.MeshStandardMaterial({
      map: texPlate1,
      transparent: true,
      opacity: 0.9,
      roughness: 0.26,
      metalness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const plateMat2 = new THREE.MeshStandardMaterial({
      map: texPlate2,
      transparent: true,
      opacity: 0.88,
      roughness: 0.28,
      metalness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const plateMat3 = new THREE.MeshStandardMaterial({
      map: texPlate3,
      transparent: true,
      opacity: 0.88,
      roughness: 0.28,
      metalness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })

    materialsToDispose.push(
      graphiteMat,
      heavyPlinthMat,
      darkModuleMat,
      steelMat,
      underRibMat,
      signalMatIngress,
      signalMatCompute,
      signalMatStorage,
      signalMatSpine,
      edgeMats.ingress,
      edgeMats.compute,
      edgeMats.storage,
      plateMat1,
      plateMat2,
      plateMat3,
    )

    // Restrained fading ground grid + subtle reflected shadow beneath Storage
    const gridPlaneGeo = new THREE.PlaneGeometry(6.8, 6.8)
    const gridMat = new THREE.MeshBasicMaterial({
      map: texGrid,
      transparent: true,
      opacity: 0.72,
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
      opacity: 0.92,
      depthWrite: false,
    })
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.y = -1.33
    root.add(shadowMesh)
    geometriesToDispose.push(gridPlaneGeo, shadowGeo)
    materialsToDispose.push(gridMat, shadowMat)

    // Central vertical spine & 4 corner connector pins (flushed strictly inside top/bottom trays)
    const spineGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.02, 24)
    const spineMesh = new THREE.Mesh(spineGeo, steelMat)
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
      const pin = new THREE.Mesh(pinGeo, steelMat)
      pin.position.set(px, 0, pz)
      root.add(pin)
      cornerPins.push(pin)
    }

    // ─── TRAY 1: INGRESS (Thin pale-edged plate + branching route) ───
    const ingressTray = createFramedTray(
      3.16,
      0.095,
      2.24,
      graphiteMat,
      plateMat1,
      edgeMats.ingress,
      underRibMat,
    )
    ingressTray.group.userData.layer = 'ingress'

    const gwGeo = new THREE.BoxGeometry(0.62, 0.14, 0.48)
    const gwMesh = new THREE.Mesh(gwGeo, darkModuleMat)
    gwMesh.position.set(0.42, 0.1, -0.08)
    gwMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(gwGeo), edgeMats.ingress))
    ingressTray.group.add(gwMesh)
    geometriesToDispose.push(gwGeo)

    const branchMat = new THREE.MeshStandardMaterial({
      color: 0x7ea0c0,
      roughness: 0.36,
      metalness: 0.35,
    })
    materialsToDispose.push(branchMat)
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
    ingressTray.group.add(new THREE.Mesh(ingressTubeGeo, signalMatIngress))
    geometriesToDispose.push(ingressTubeGeo)

    const ingressAnchor = new THREE.Object3D()
    ingressAnchor.position.set(0.46, 0.18, -0.08)
    ingressTray.group.add(ingressAnchor)
    root.add(ingressTray.group)

    // ─── TRAY 2: COMPUTE (Closely spaced graphite modules + bevel highlights + illuminated connector) ───
    const computeTray = createFramedTray(
      3.16,
      0.115,
      2.24,
      graphiteMat,
      plateMat2,
      edgeMats.compute,
      underRibMat,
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
      const modMesh = new THREE.Mesh(boxGeo, darkModuleMat)
      modMesh.position.set(...spec.pos)
      modMesh.userData.baseY = spec.pos[1]
      modMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMats.compute))
      for (const ox of [-0.14, 0, 0.14]) {
        const cap = new THREE.Mesh(pinCapGeo, steelMat)
        cap.position.set(ox, spec.size[1] / 2 + 0.02, 0)
        modMesh.add(cap)
      }
      computeTray.group.add(modMesh)
      computeModules.push(modMesh)
      geometriesToDispose.push(boxGeo)
    }

    // Illuminated vermilion connector spanning across the compute cluster
    const computeSignalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.16, -0.08),
      new THREE.Vector3(-0.04, 0.13, 0.2),
      new THREE.Vector3(-0.34, 0.12, -0.14),
      new THREE.Vector3(0.18, 0.03, 0.02),
      new THREE.Vector3(0.18, -0.08, -0.08),
    ])
    const computeTubeGeo = new THREE.TubeGeometry(computeSignalCurve, 30, 0.028, 10, false)
    computeTray.group.add(new THREE.Mesh(computeTubeGeo, signalMatCompute))
    geometriesToDispose.push(computeTubeGeo)

    const computeAnchor = new THREE.Object3D()
    computeAnchor.position.set(-0.06, 0.38, 0.2)
    computeTray.group.add(computeAnchor)
    root.add(computeTray.group)

    // ─── TRAY 3: STORAGE (Heavier lower tray + cylindrical volume) ───
    const storageTray = createFramedTray(
      3.28,
      0.22,
      2.36,
      heavyPlinthMat,
      plateMat3,
      edgeMats.storage,
      underRibMat,
    )
    storageTray.group.userData.layer = 'storage'

    const diskGroup = new THREE.Group()
    diskGroup.position.set(-0.22, 0.3, 0.08)
    const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.46, 32)
    const diskBody = new THREE.Mesh(cylGeo, darkModuleMat)
    const diskEdges = new THREE.LineSegments(new THREE.EdgesGeometry(cylGeo, 24), edgeMats.storage)
    diskGroup.add(diskBody, diskEdges)
    geometriesToDispose.push(cylGeo)

    const ringGeo = new THREE.TorusGeometry(0.51, 0.013, 8, 36)
    geometriesToDispose.push(ringGeo)
    for (const ry of [-0.12, 0, 0.12]) {
      const ring = new THREE.Mesh(ringGeo, steelMat)
      ring.rotation.x = Math.PI / 2
      ring.position.y = ry
      diskGroup.add(ring)
    }
    storageTray.group.add(diskGroup)

    const stateGeo = new THREE.BoxGeometry(0.42, 0.34, 0.42)
    const stateBox = new THREE.Mesh(stateGeo, darkModuleMat)
    stateBox.position.set(0.68, 0.24, 0.26)
    stateBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(stateGeo), edgeMats.storage))
    storageTray.group.add(stateBox)
    geometriesToDispose.push(stateGeo)

    const storageSignalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.34, -0.08),
      new THREE.Vector3(0.06, 0.27, 0.02),
      new THREE.Vector3(-0.18, 0.27, 0.08),
    ])
    const storageTubeGeo = new THREE.TubeGeometry(storageSignalCurve, 18, 0.028, 10, false)
    storageTray.group.add(new THREE.Mesh(storageTubeGeo, signalMatStorage))
    geometriesToDispose.push(storageTubeGeo)

    const termPadGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.04, 20)
    const termPad = new THREE.Mesh(termPadGeo, signalMatStorage)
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
      color: 0xff6747,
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
    function updateCameraFraming() {
      const rect = stage!.getBoundingClientRect()
      stageW = Math.max(200, Math.round(rect.width))
      stageH = Math.max(180, Math.round(rect.height))
      renderer.setSize(stageW, stageH, false)
      camera.aspect = stageW / stageH
      // Increase sculpture scale inside stage while keeping exploded clearance
      const isNarrowOrWide = compactRef.current || stageW / stageH > 1.4 || stageH < 380
      camera.fov = isNarrowOrWide ? 24 : 20.5
      const dist = isNarrowOrWide ? 13.0 : 12.1
      camera.position.set(0, 0.12, dist)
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
      for (const def of anchorDefs) {
        const btn = calloutRefs.current[def.id]
        const line = lineRefs.current[def.id]
        const dot = dotRefs.current[def.id]
        if (!btn || !line || !dot) continue

        const isSel = selectedRef.current === def.id
        if (showCompactOnly && !isSel) {
          btn.style.opacity = '0'
          btn.style.pointerEvents = 'none'
          line.style.opacity = '0'
          dot.style.opacity = '0'
          continue
        }

        def.obj.getWorldPosition(tmpVec)
        tmpVec.project(camera)

        const ax = (tmpVec.x * 0.5 + 0.5) * stageW
        const ay = (-tmpVec.y * 0.5 + 0.5) * stageH

        const padX = showCompactOnly ? 12 : 16
        const labelW = 148
        const rawEndX =
          def.side === 'right'
            ? Math.min(stageW - labelW - padX, Math.max(ax + 44, stageW * 0.72))
            : Math.max(padX + labelW, Math.min(ax - 44, stageW * 0.28))
        const endY = Math.max(36, Math.min(stageH - 36, ay + def.yBias))
        const elbowX = def.side === 'right' ? rawEndX - 16 : rawEndX + 16

        dot.setAttribute('cx', ax.toFixed(1))
        dot.setAttribute('cy', ay.toFixed(1))
        dot.style.opacity = '1'

        line.setAttribute(
          'points',
          `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${endY.toFixed(1)} ${rawEndX.toFixed(1)},${endY.toFixed(1)}`,
        )
        line.style.opacity = '1'

        btn.style.opacity = '1'
        btn.style.pointerEvents = 'auto'
        const tx = def.side === 'right' ? rawEndX + 8 : rawEndX - 8
        btn.style.transform =
          def.side === 'right'
            ? `translate3d(${tx.toFixed(1)}px, ${(endY - 14).toFixed(1)}px, 0)`
            : `translate3d(${tx.toFixed(1)}px, ${(endY - 14).toFixed(1)}px, 0) translateX(-100%)`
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

    let rafId = 0
    let isVisible = true
    let lastTime = 0

    function paint(now: number) {
      rafId = 0
      if (!isVisible || document.hidden) return

      const dt = lastTime === 0 ? 0.016 : Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now

      const p = poseRef.current
      const reduced = reducedRef.current
      const sel = selectedRef.current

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

      const targetExplode = explodedRef.current
        ? 1
        : sel
          ? INSPECTION_POSES[sel].separation
          : 0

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

      if (reduced) {
        p.yaw = p.targetYaw
        p.pitch = p.targetPitch
      } else {
        p.yaw += (p.targetYaw - p.yaw) * Math.min(1, dt * 10.5)
        p.pitch += (p.targetPitch - p.pitch) * Math.min(1, dt * 10.5)
      }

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

      // Choreographed 3-stage opening: upper plate lifts first, compute modules separate next, heavier storage settles last
      const phaseProgress = (start: number, end: number) => {
        const t = THREE.MathUtils.clamp((p.introProgress - start) / (end - start), 0, 1)
        return 1 - Math.pow(1 - t, 3)
      }
      const upperLift = phaseProgress(0.0, 0.48) * 0.22
      const computeSep = phaseProgress(0.24, 0.74)
      const computePulse = Math.sin(computeSep * Math.PI) * 0.1
      const storageSettle = phaseProgress(0.46, 1.0) * 0.22

      const baseSep = 0.98 + p.explode * 0.44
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

      edgeMats.ingress.color.setHex(sel === 'ingress' ? 0xff6747 : sel ? 0x4b5049 : 0xb9b7af)
      edgeMats.compute.color.setHex(sel === 'compute' ? 0xff6747 : sel ? 0x4b5049 : 0x7b8278)
      edgeMats.storage.color.setHex(sel === 'storage' ? 0xff6747 : sel ? 0x4b5049 : 0x70776d)

      signalMatIngress.emissiveIntensity = sel === 'ingress' ? 1.65 : sel ? 0.45 : 0.9
      signalMatCompute.emissiveIntensity = sel === 'compute' ? 1.65 : sel ? 0.45 : 0.9
      signalMatStorage.emissiveIntensity = sel === 'storage' ? 1.65 : sel ? 0.45 : 0.9
      signalMatSpine.emissiveIntensity = sel ? 1.2 : 0.9

      plateMat1.opacity = sel === 'ingress' ? 0.98 : sel ? 0.46 : 0.9
      plateMat2.opacity = sel === 'compute' ? 0.98 : sel ? 0.46 : 0.88
      plateMat3.opacity = sel === 'storage' ? 0.98 : sel ? 0.46 : 0.88

      const beadPos = sampleCombinedSignal(p.signalT, topY, botY)
      beadMesh.position.copy(beadPos)
      signalLight.position.copy(beadPos)

      root.updateMatrixWorld(true)
      renderer.render(scene, camera)
      updateProjectedAnnotations()

      const stillMoving =
        p.introProgress < 1 ||
        Math.abs(targetExplode - p.explode) > 0.001 ||
        Math.abs(p.targetYaw - p.yaw) > 0.0006 ||
        Math.abs(p.targetPitch - p.pitch) > 0.0006 ||
        Math.abs(p.velYaw) > 0.0002 ||
        Math.abs(p.velPitch) > 0.0002 ||
        pulseActive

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
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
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

    schedule()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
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
      poseRef.current.userRotated = true
      poseRef.current.targetYaw -= step
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      poseRef.current.userRotated = true
      poseRef.current.targetYaw += step
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      poseRef.current.userRotated = true
      poseRef.current.targetPitch -= step
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      poseRef.current.userRotated = true
      poseRef.current.targetPitch += step
    } else if (e.key === 'Home') {
      e.preventDefault()
      poseRef.current.userRotated = false
      poseRef.current.targetYaw = RESTING_ROTATION.yaw
      poseRef.current.targetPitch = RESTING_ROTATION.pitch
      poseRef.current.velYaw = 0
      poseRef.current.velPitch = 0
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
        aria-label="Conceptual cloud model with three interactive layers: Ingress, Compute, and Storage. Drag horizontally or use arrow keys to rotate; press Home to reset pose; press 1, 2, or 3 to inspect a layer."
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
                stroke={active ? '#FF6747' : 'rgba(242, 240, 233, 0.45)'}
                strokeWidth={active ? '1.5' : '1'}
              />
              <circle
                ref={(el) => {
                  dotRefs.current[layer.id] = el
                }}
                r={active ? '4' : '3'}
                fill={active ? '#FF6747' : '#F2F0E9'}
                stroke="#101110"
                strokeWidth="1.2"
              />
            </g>
          )
        })}
      </svg>

      {CLOUD_LAYERS.map((layer) => {
        const isActive = selectedLayer === layer.id
        const showDetail = isInspecting || isActive || hoveredLayer === layer.id
        return (
          <button
            key={layer.id}
            ref={(el) => {
              calloutRefs.current[layer.id] = el
            }}
            type="button"
            onClick={() => onSelectLayer(layer.id)}
            className={`absolute left-0 top-0 z-10 border px-2 py-1 text-left font-mono text-[10px] uppercase tracking-[0.09em] transition-colors duration-150 ${
              isActive
                ? 'border-[var(--vermilion)] bg-[var(--ink-black)] text-[var(--vermilion)]'
                : 'border-[var(--graphite-edge)] bg-[rgba(16,17,16,0.9)] text-[var(--warm-white)] hover:border-[var(--vermilion)]'
            }`}
            aria-pressed={isActive}
          >
            <span className="block leading-tight">
              <span className="mr-1.5 text-[var(--ash-muted)]">{layer.indexLabel}</span>
              {layer.label}
            </span>
            {showDetail && !compact && (
              <span className="mt-0.5 block max-w-[144px] text-[9px] normal-case tracking-normal text-[var(--ash-muted)]">
                {layer.shortRole}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
