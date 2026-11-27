import * as THREE from 'three'
import { configureTexture } from './textures'

function createWpcDeckTexture() {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')

    ctx.fillStyle = '#a87266'
    ctx.fillRect(0, 0, size, size)

    const planks = 14
    const plankH = size / planks
    let seed = 31337
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0
        return seed / 4294967296
    }

    for (let i = 0; i < planks; i++) {
        const y = i * plankH
        const shade = Math.floor((rand() - 0.5) * 18)
        ctx.fillStyle = `rgb(${168 + shade}, ${116 + Math.floor(shade * 0.7)}, ${104 + Math.floor(shade * 0.6)})`
        ctx.fillRect(0, y, size, plankH - 2)

        // Subtle wood-plastic composite grain lines
        for (let g = 0; g < 18; g++) {
            const gy = y + rand() * (plankH - 3)
            ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 56, 48, 0.14)' : 'rgba(218, 172, 158, 0.12)'
            ctx.fillRect(0, gy, size, 1 + rand() * 1.4)
        }

        // Crisp dark plank groove seam
        ctx.fillStyle = 'rgba(58, 36, 32, 0.55)'
        ctx.fillRect(0, y + plankH - 2, size, 2)
    }

    return configureTexture(new THREE.CanvasTexture(canvas), { isColor: true, repeat: true, repeatX: 2, repeatY: 4 })
}

/**
 * Iconic lakeside portal arches ("tiang biru kuning"):
 * Low terracotta-brown WPC plank deck extending perpendicular toward the lake,
 * with 3 alternating slanted tubular portal frames (Blue -> Yellow -> Blue).
 */
export function createPullUpStation({
    x = 10.4,
    z = -53.8,
    yaw = 0.06,
    deckLength = 8.2, // along local X (jogging track -> lake)
    deckWidth = 4.8 // along local Z
} = {}) {
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    group.rotation.y = yaw

    // 1. Low-profile terracotta-brown WPC wooden plank deck flush with the grass
    const deckTex = createWpcDeckTexture()
    const deckMat = new THREE.MeshStandardMaterial({
        map: deckTex,
        bumpMap: deckTex,
        bumpScale: 0.018,
        roughness: 0.84,
        metalness: 0.03
    })
    const deckMesh = new THREE.Mesh(
        new THREE.BoxGeometry(deckLength, 0.10, deckWidth),
        deckMat
    )
    deckMesh.position.y = 0.015
    deckMesh.castShadow = true
    deckMesh.receiveShadow = true
    group.add(deckMesh)

    // 2. Three alternating slanted portal arches (Blue, Yellow, Blue) spanning across deckWidth
    const blueMat = new THREE.MeshStandardMaterial({
        color: 0x1674c8,
        roughness: 0.30,
        metalness: 0.38
    })
    const yellowMat = new THREE.MeshStandardMaterial({
        color: 0xf2c618,
        roughness: 0.30,
        metalness: 0.38
    })

    function makeSlantedPortalArch({ offsetX, span, leftH, rightH, mat, tubeR = 0.105 }) {
        const half = span / 2
        const cornerR = 0.32
        const dz = span
        const dy = rightH - leftH
        const topLen = Math.hypot(dz, dy)
        const uz = dz / topLen
        const uy = dy / topLen

        const path = new THREE.CurvePath()
        // Left vertical post (at +half along local Z) -> wait: when standing at +X looking toward lake (-X),
        // left is +Z and right is -Z.
        const zL = half
        const zR = -half

        // Left vertical post up to corner
        path.add(new THREE.LineCurve3(new THREE.Vector3(offsetX, 0.05, zL), new THREE.Vector3(offsetX, leftH - cornerR, zL)))
        // Left rounded elbow into slanted top bar
        path.add(
            new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(offsetX, leftH - cornerR, zL),
                new THREE.Vector3(offsetX, leftH, zL),
                new THREE.Vector3(offsetX, leftH + uy * cornerR, zL - uz * cornerR)
            )
        )
        // Slanted top crossbar
        path.add(
            new THREE.LineCurve3(
                new THREE.Vector3(offsetX, leftH + uy * cornerR, zL - uz * cornerR),
                new THREE.Vector3(offsetX, rightH - uy * cornerR, zR + uz * cornerR)
            )
        )
        // Right rounded elbow down into right vertical post
        path.add(
            new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(offsetX, rightH - uy * cornerR, zR + uz * cornerR),
                new THREE.Vector3(offsetX, rightH, zR),
                new THREE.Vector3(offsetX, rightH - cornerR, zR)
            )
        )
        // Right vertical post down to deck
        path.add(new THREE.LineCurve3(new THREE.Vector3(offsetX, rightH - cornerR, zR), new THREE.Vector3(offsetX, 0.05, zR)))

        const tubeGeo = new THREE.TubeGeometry(path, 48, tubeR, 14, false)
        const tubeMesh = new THREE.Mesh(tubeGeo, mat)
        tubeMesh.castShadow = true
        tubeMesh.receiveShadow = true
        return tubeMesh
    }

    const span = deckWidth - 0.72
    const lowH = 3.55
    const highH = 4.35

    // Front Blue arch (nearest jogging track, +X): slopes up from left to right
    group.add(makeSlantedPortalArch({ offsetX: 3.15, span, leftH: lowH, rightH: highH, mat: blueMat }))
    // Middle Yellow arch (center): slopes opposite (high on left, low on right)
    group.add(makeSlantedPortalArch({ offsetX: 0.0, span, leftH: highH, rightH: lowH, mat: yellowMat }))
    // Back Blue arch (nearest lake, -X): slopes up from left to right again
    group.add(makeSlantedPortalArch({ offsetX: -3.15, span, leftH: lowH, rightH: highH, mat: blueMat }))

    // Exclusion check in park local (x, z) so grass blades, bushes, and trees stay off the deck
    const halfL = deckLength / 2 + 0.45
    const halfW = deckWidth / 2 + 0.45
    const cosY = Math.cos(-yaw)
    const sinY = Math.sin(-yaw)
    const isBlocked = (px, pz, margin = 0) => {
        const dx = px - x
        const dz = pz - z
        const lx = dx * cosY - dz * sinY
        const lz = dx * sinY + dz * cosY
        return Math.abs(lx) <= halfL + margin && Math.abs(lz) <= halfW + margin
    }

    return { group, padMesh: deckMesh, isBlocked }
}
