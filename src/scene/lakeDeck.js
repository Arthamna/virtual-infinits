import * as THREE from 'three'

/**
 * Lake deck on the left bank of the lake's front lobe, across the water from the Infinits Park sign:
 * a cast-concrete slab that runs from the lawn out over the bank, topped with pinkish-brown composite (WPC)
 * decking, with three bent steel-pipe arches over it (blue, yellow, blue; the yellow one a little taller).
 *
 * Deck-local frame: x along the shore, +z inland (toward the lake path), -z out over the water. y = 0 is lawn level.
 */

const DECK = {
    width: 4.2, // along the shore
    landEnd: 1.3, // +z: short landing on the lawn
    lakeEnd: -4.3, // -z: most of the deck juts out over the water
    topY: 0.16, // walking surface, a step up from the grass
    slabBottomY: -0.32,
    plankW: 0.14,
    plankGap: 0.007,
    plankT: 0.035
}

// pipe arches spanning across the deck. The legs stand square to the deck, but each arch's
// top bar is sloped: legs differ in height. Seen from the lake (viewer's left = deck +x) the blue bars run from
// upper-left to lower-right and the yellow one from upper-right to lower-left, so the bars cross each other.
// hPos / hNeg: height above the deck of the leg on the +x / -x side.
// t: 0 = land end, 1 = lake end
const ARCHES = [
    { t: 0.2, hPos: 4.3, hNeg: 3.5, color: 0x2a7fd6 },
    { t: 0.5, hPos: 3.9, hNeg: 4.5, color: 0xf2c21b },
    { t: 0.8, hPos: 4.3, hNeg: 3.5, color: 0x2a7fd6 }
]
const ARCH_HALF_SPAN = 1.95
const PIPE_R = 0.05
const BEND_R = 0.28

// same parametric outline as lake.js: shore point + outward (inland) normal at theta
function lakeShoreFrame({ lakeCenterX, lakeCenterZ, lakeHalfLenZ, lakeAmpX }, theta) {
    const s = Math.sin(theta)
    const c = Math.cos(theta)
    const x = lakeCenterX + lakeAmpX * c * (0.17 + 0.83 * s * s)
    const z = lakeCenterZ + lakeHalfLenZ * s * (0.78 + 0.22 * s * s)
    const dx = lakeAmpX * (-s * (0.17 + 0.83 * s * s) + c * (1.66 * s * c))
    const dz = lakeHalfLenZ * (0.78 + 0.66 * s * s) * c
    const n = Math.hypot(dz, -dx) || 1
    return { x, z, nx: dz / n, nz: -dx / n }
}

let cachedWoodMaps = null
function createWoodPlankMaps() {
    if (cachedWoodMaps) return cachedWoodMaps
    const w = 512
    const h = 128

    const colorCanvas = document.createElement('canvas')
    colorCanvas.width = w
    colorCanvas.height = h
    const cCtx = colorCanvas.getContext('2d')

    const bumpCanvas = document.createElement('canvas')
    bumpCanvas.width = w
    bumpCanvas.height = h
    const bCtx = bumpCanvas.getContext('2d')

    const roughCanvas = document.createElement('canvas')
    roughCanvas.width = w
    roughCanvas.height = h
    const rCtx = roughCanvas.getContext('2d')

    const cImg = cCtx.createImageData(w, h)
    const bImg = bCtx.createImageData(w, h)
    const rImg = rCtx.createImageData(w, h)
    const cData = cImg.data
    const bData = bImg.data
    const rData = rImg.data

    const hash2 = (x, y) => {
        const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
        return n - Math.floor(n)
    }
    const vNoise = (x, y) => {
        const ix = Math.floor(x)
        const iy = Math.floor(y)
        const fx = x - ix
        const fy = y - iy
        const ux = fx * fx * (3 - 2 * fx)
        const uy = fy * fy * (3 - 2 * fy)
        const a = hash2(ix, iy)
        const b = hash2(ix + 1, iy)
        const c = hash2(ix, iy + 1)
        const d = hash2(ix + 1, iy + 1)
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
    }

    // Two subtle timber knots along the board
    const knots = [
        { x: 148, y: 42, rx: 28, ry: 9 },
        { x: 382, y: 84, rx: 22, ry: 7 }
    ]

    for (let y = 0; y < h; y++) {
        // Subtle chamfer/darkening near plank edges
        const edgeDist = Math.min(y, h - 1 - y) / 10
        const edgeShade = Math.min(1, 0.72 + 0.28 * edgeDist)

        for (let x = 0; x < w; x++) {
            // Elongated wood-grain flow along X
            let warp =
                vNoise(x * 0.015, y * 0.09) * 5.2 +
                vNoise(x * 0.055, y * 0.22) * 1.8

            // Swirl grain around knots
            let knotDark = 0
            for (const k of knots) {
                const dx = (x - k.x) / k.rx
                const dy = (y - k.y) / k.ry
                const d2 = dx * dx + dy * dy
                if (d2 < 3.5) {
                    const influence = Math.exp(-d2 * 1.1)
                    warp += influence * 4.5 * Math.sign(dy || 1)
                    if (d2 < 1.0) knotDark = Math.max(knotDark, (1 - d2) * 0.45)
                }
            }

            const ringCoord = y * 0.34 + warp
            const ring = Math.sin(ringCoord) * 0.5 + 0.5
            const sharpRing = Math.pow(ring, 1.8)
            const fiber = vNoise(x * 0.12, y * 1.15)
            const pore = hash2(x * 0.9, y * 1.7) < 0.07 ? -18 : 0
            const weather = vNoise(x * 0.02 + 11.3, y * 0.04 + 5.7)

            // Warm weathered teak / cedar brown-terracotta palette
            const tone = (0.76 + 0.26 * sharpRing) * (0.88 + 0.22 * fiber) * (0.9 + 0.18 * weather) * (1 - knotDark) * edgeShade
            const r = Math.max(0, Math.min(255, 168 * tone + pore))
            const g = Math.max(0, Math.min(255, 114 * tone + pore * 0.8))
            const b = Math.max(0, Math.min(255, 86 * tone + pore * 0.7))

            // Matching height/bump (ridges on rings, recessed pores & edges)
            const hVal = Math.max(
                0,
                Math.min(255, (115 + sharpRing * 68 + (fiber - 0.5) * 44 + pore * 1.6 - knotDark * 60) * edgeShade)
            )
            // Matching roughness (higher in pores/weathered spots, slightly smoother on dense grain)
            const roughVal = Math.max(120, Math.min(245, 206 - sharpRing * 36 + (1 - weather) * 24 - pore * 0.9))

            const idx = (y * w + x) * 4
            cData[idx] = r
            cData[idx + 1] = g
            cData[idx + 2] = b
            cData[idx + 3] = 255

            bData[idx] = bData[idx + 1] = bData[idx + 2] = hVal
            bData[idx + 3] = 255

            rData[idx] = rData[idx + 1] = rData[idx + 2] = roughVal
            rData[idx + 3] = 255
        }
    }

    cCtx.putImageData(cImg, 0, 0)
    bCtx.putImageData(bImg, 0, 0)
    rCtx.putImageData(rImg, 0, 0)

    const wrap = (canvas, isColor) => {
        const tex = new THREE.CanvasTexture(canvas)
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping
        tex.anisotropy = 8
        tex.needsUpdate = true
        return tex
    }

    cachedWoodMaps = {
        map: wrap(colorCanvas, true),
        bumpMap: wrap(bumpCanvas, false),
        roughnessMap: wrap(roughCanvas, false)
    }
    return cachedWoodMaps
}

// inverted U in the deck's x/y plane: two vertical legs of different height, rounded shoulders, a sloped top bar
function createArchCurve(halfSpan, hNeg, hPos) {
    const r = BEND_R
    const p = (x, y) => new THREE.Vector3(x, y, 0)
    const cornerNeg = p(-halfSpan, hNeg)
    const cornerPos = p(halfSpan, hPos)
    const bar = cornerPos.clone().sub(cornerNeg).normalize()
    const barStart = cornerNeg.clone().addScaledVector(bar, r)
    const barEnd = cornerPos.clone().addScaledVector(bar, -r)
    const path = new THREE.CurvePath()
    path.add(new THREE.LineCurve3(p(-halfSpan, 0), p(-halfSpan, hNeg - r)))
    path.add(new THREE.QuadraticBezierCurve3(p(-halfSpan, hNeg - r), cornerNeg, barStart))
    path.add(new THREE.LineCurve3(barStart, barEnd))
    path.add(new THREE.QuadraticBezierCurve3(barEnd, cornerPos, p(halfSpan, hPos - r)))
    path.add(new THREE.LineCurve3(p(halfSpan, hPos - r), p(halfSpan, 0)))
    return path
}

/**
 * @param {object} opts
 * @param {object} opts.lakeParams lake.lakeParams
 * @param {THREE.Material} opts.concreteMat shared concrete material
 * @param {number} opts.theta where on the lake outline (lake.js parameter) the deck sits
 * @param {string} [opts.name]
 */
export function createLakeDeck({ lakeParams, concreteMat, theta, inlandOffset = 0, name = 'LakeDeck' }) {
    const shore = lakeShoreFrame(lakeParams, theta)
    const baseX = shore.x + shore.nx * inlandOffset
    const baseZ = shore.z + shore.nz * inlandOffset
    const yaw = Math.atan2(shore.nx, shore.nz) // deck +z -> inland normal

    const group = new THREE.Group()
    group.name = name
    group.position.set(baseX, 0, baseZ)
    group.rotation.y = yaw

    const walkable = new THREE.Group() // slab + decking
    const obstacles = new THREE.Group() // arches
    group.add(walkable, obstacles)

    const length = DECK.landEnd - DECK.lakeEnd
    const midZ = (DECK.landEnd + DECK.lakeEnd) / 2
    const boardsBottom = DECK.topY - DECK.plankT

    // cast-concrete slab; its lawn half is buried, the rest shows as a grey block over the bank
    const slabMat = concreteMat ?? new THREE.MeshStandardMaterial({ color: 0xbfc1c3, roughness: 0.9 })
    const slab = new THREE.Mesh(new THREE.BoxGeometry(DECK.width, boardsBottom - DECK.slabBottomY, length), slabMat)
    slab.position.set(0, (boardsBottom + DECK.slabBottomY) / 2, midZ)
    slab.castShadow = true
    slab.receiveShadow = true
    walkable.add(slab)

    // square piers under the overhang, down to the lake bed (two rows)
    const pierH = DECK.slabBottomY + 2.6
    for (const z of [DECK.lakeEnd + 0.45, (DECK.lakeEnd - 0.5) / 2]) {
        for (const x of [-1, 1]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.36, pierH, 0.36), slabMat)
            pier.position.set(x * (DECK.width / 2 - 0.45), DECK.slabBottomY - pierH / 2, z)
            pier.castShadow = true
            group.add(pier)
        }
    }

    // dark joist layer that shows through the plank gaps
    const under = new THREE.Mesh(
        new THREE.BoxGeometry(DECK.width - 0.04, 0.012, length - 0.04),
        new THREE.MeshStandardMaterial({ color: 0x3b2c27, roughness: 0.95 })
    )
    under.position.set(0, boardsBottom + 0.006, midZ)
    walkable.add(under)

    // Realistic wooden planks running along the shore (across the deck), with bump/roughness & per-board tint
    const wood = createWoodPlankMaps()
    const plankMat = new THREE.MeshStandardMaterial({
        map: wood.map,
        bumpMap: wood.bumpMap,
        bumpScale: 0.032,
        roughnessMap: wood.roughnessMap,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.02
    })
    const pitch = DECK.plankW + DECK.plankGap
    const count = Math.floor(length / pitch)
    const plankGeo = new THREE.BoxGeometry(DECK.width, DECK.plankT, DECK.plankW)
    const planks = new THREE.InstancedMesh(plankGeo, plankMat, count)
    const m = new THREE.Matrix4()
    const tint = new THREE.Color()
    const start = DECK.lakeEnd + (length - count * pitch) / 2 + pitch / 2
    for (let i = 0; i < count; i++) {
        m.makeTranslation(0, DECK.topY - DECK.plankT / 2, start + i * pitch)
        planks.setMatrixAt(i, m)
        const k = 0.93 + ((i * 7919) % 13) / 13 * 0.12
        planks.setColorAt(i, tint.setRGB(k, k * 0.985, k * 0.98))
    }
    planks.castShadow = true
    planks.receiveShadow = true
    walkable.add(planks)

    // fascia boards along the two long edges
    const fasciaMat = new THREE.MeshStandardMaterial({
        map: wood.map,
        bumpMap: wood.bumpMap,
        bumpScale: 0.026,
        roughnessMap: wood.roughnessMap,
        color: 0xd9b8a8,
        roughness: 0.84,
        metalness: 0.02
    })
    for (const x of [-1, 1]) {
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, length), fasciaMat)
        fascia.position.set(x * (DECK.width / 2 + 0.01), DECK.topY - 0.045, midZ)
        walkable.add(fascia)
    }

    // pipe arches, bolted to the deck through small base plates
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x5b6066, roughness: 0.5, metalness: 0.6 })
    const plateGeo = new THREE.BoxGeometry(0.2, 0.012, 0.2)
    for (const a of ARCHES) {
        const archZ = DECK.landEnd + (DECK.lakeEnd - DECK.landEnd) * a.t
        const pipeMat = new THREE.MeshStandardMaterial({ color: a.color, roughness: 0.38, metalness: 0.15 })
        const tube = new THREE.Mesh(new THREE.TubeGeometry(createArchCurve(ARCH_HALF_SPAN, a.hNeg, a.hPos), 96, PIPE_R, 14), pipeMat)
        tube.position.set(0, DECK.topY, archZ)
        tube.castShadow = true
        obstacles.add(tube)
        for (const x of [-ARCH_HALF_SPAN, ARCH_HALF_SPAN]) {
            const plate = new THREE.Mesh(plateGeo, plateMat)
            plate.position.set(x, DECK.topY + 0.006, archZ)
            group.add(plate)
        }
    }

    // footprint test in park (x, z); margin grows it (grass, tree canopies)
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const isBlocked = (x, z, margin = 0.1) => {
        const dx = x - baseX
        const dz = z - baseZ
        const lx = dx * c - dz * s
        const lz = dx * s + dz * c
        return Math.abs(lx) < DECK.width / 2 + margin && lz > DECK.lakeEnd - margin && lz < DECK.landEnd + margin
    }

    return { group, walkable, obstacles, isBlocked, position: new THREE.Vector3(baseX, 0, baseZ), yaw }
}
