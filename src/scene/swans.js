import * as THREE from 'three'
import { mergeStaticMeshes } from './mergeStatic'

/**
 * A few white swans paddling slowly around the lake. Each swan is built from simple primitives (ellipsoid body,
 * raised wings and tail, S-curved tube neck, head, orange beak with a black knob) and follows its own smooth,
 * closed loop inside one of the lake's lobes, turning to face where it is going and bobbing gently on the water.
 *
 * Swan-local frame: +z forward, y up, y = 0 at the waterline. Sizes in metres (body ~1.1 m long).
 */

// TubeGeometry with a radius that varies along the curve: each ring is scaled about its centre point
function createTaperedTube(curve, radiusAt, tubularSegments = 64, radialSegments = 16) {
    const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false)
    const pos = geo.attributes.position
    const c = new THREE.Vector3()
    const v = new THREE.Vector3()
    for (let i = 0; i <= tubularSegments; i++) {
        const t = i / tubularSegments
        curve.getPointAt(t, c)
        const r = radiusAt(t)
        for (let j = 0; j <= radialSegments; j++) {
            const k = i * (radialSegments + 1) + j
            v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c)
            pos.setXYZ(k, v.x, v.y, v.z)
        }
    }
    pos.needsUpdate = true
    geo.computeBoundingSphere()
    return geo
}

function buildSwanTemplate() {
    const white = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.5 })
    const shade = new THREE.MeshStandardMaterial({ color: 0xdfdbd1, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.5 })
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xe06a14, roughness: 0.55, metalness: 0.0 })
    const black = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.7, metalness: 0.0 }) // matte bare skin

    const swan = new THREE.Group()
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
        const m = new THREE.Mesh(geo, mat)
        m.position.set(x, y, z)
        m.scale.set(sx, sy, sz)
        m.rotation.x = rx
        m.castShadow = true
        swan.add(m)
        return m
    }

    const sphere = new THREE.SphereGeometry(1, 24, 16)

    // body: a long ellipsoid floating with its lower third under the water
    add(sphere, white, 0, 0.07, 0, 0.23, 0.18, 0.54)
    // folded wings, raised a little toward the back
    add(sphere, shade, 0.1, 0.14, -0.07, 0.11, 0.09, 0.39, -0.12)
    add(sphere, shade, -0.1, 0.14, -0.07, 0.11, 0.09, 0.39, -0.12)
    // short tail, tipped up
    add(sphere, white, 0, 0.16, -0.47, 0.085, 0.045, 0.13, 0.45)

    // S-curved neck as one smooth tapered tube: it starts inside the body with a wide flare (so the chest blends
    // into the neck) and ends inside the head, slightly thickening there so the head sits on it without a step
    const neckCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0.28),
        new THREE.Vector3(0, 0.16, 0.44),
        new THREE.Vector3(0, 0.34, 0.5),
        new THREE.Vector3(0, 0.5, 0.45),
        new THREE.Vector3(0, 0.62, 0.41),
        new THREE.Vector3(0, 0.7, 0.44),
        new THREE.Vector3(0, 0.735, 0.5)
    ])
    const neckRadius = (t) => 0.037 + 0.078 * Math.exp(-t / 0.09) + 0.015 * THREE.MathUtils.smoothstep(t, 0.75, 1)
    add(createTaperedTube(neckCurve, neckRadius, 96, 18), white, 0, 0, 0)

    // head: an egg shape lying along the end of the neck, longer toward the beak
    add(sphere, white, 0, 0.732, 0.528, 0.05, 0.053, 0.088)
    // beak angled slightly down, its base sunk into the head
    const beak = add(new THREE.ConeGeometry(0.033, 0.105, 16), beakMat, 0, 0.72, 0.64, 1, 1, 1, Math.PI / 2 + 0.22)
    beak.scale.set(1.15, 1, 0.6) // broad and flat rather than needle-like
    // black bare skin at the base of the beak: an ellipsoid mostly buried in the head, so only a patch that
    // blends into the face shows around the beak base (no separate knob)
    add(sphere, black, 0, 0.729, 0.59, 0.034, 0.03, 0.044)
    // eyes on the surface of the head, each with a small highlight
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.15, metalness: 0.0 })
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff })
    for (const side of [-1, 1]) {
        add(sphere, eyeMat, side * 0.045, 0.75, 0.56, 0.013, 0.013, 0.013)
        add(sphere, glint, side * 0.056, 0.755, 0.565, 0.0035, 0.0035, 0.0035)
    }

    return swan
}

// each swan swims a slow figure-of-eight / oval inside a lobe of the lake (park coordinates, metres)
const DEFAULT_SWANS = [
    // a pair in the front lobe, the second trailing the first
    { cx: -6, cz: -24, rx: 9, rz: 6, period: 150, phase: 0.0, scale: 1.0 },
    { cx: -6, cz: -24, rx: 9, rz: 6, period: 150, phase: 0.06, scale: 0.92 },
    // one drifting through the narrow waist between the lobes
    { cx: -5.5, cz: -52, rx: 3, rz: 9, period: 130, phase: 0.4, scale: 1.0 },
    // a pair in the back lobe
    { cx: -4, cz: -84, rx: 10, rz: 7, period: 170, phase: 0.55, scale: 1.05 },
    { cx: -4, cz: -84, rx: 10, rz: 7, period: 170, phase: 0.62, scale: 0.95 }
]

/**
 * @param {object} [opts]
 * @param {number} [opts.waterY] water surface height (lake.js puts the water at y = -0.72)
 * @param {Array} [opts.swans] swim loops; see DEFAULT_SWANS
 */
export function createSwans({ waterY = -0.72, swans = DEFAULT_SWANS } = {}) {
    const group = new THREE.Group()
    group.name = 'Swans'
    const template = buildSwanTemplate()

    const birds = swans.map((cfg, i) => {
        const bird = template.clone()
        bird.scale.setScalar(cfg.scale)
        group.add(bird)
        mergeStaticMeshes(bird) // each swan moves as one piece
        return { bird, cfg, seed: i * 1.37 }
    })

    // position on the loop at phase u (0..1): a gentle figure-of-eight
    const loopAt = (cfg, u, out) => {
        const a = u * Math.PI * 2
        out.set(cfg.cx + cfg.rx * Math.sin(a), 0, cfg.cz + cfg.rz * Math.sin(a) * Math.cos(a) * 1.6)
        return out
    }
    const p = new THREE.Vector3()
    const ahead = new THREE.Vector3()

    const update = (elapsed = 0) => {
        for (const { bird, cfg, seed } of birds) {
            const u = elapsed / cfg.period + cfg.phase
            loopAt(cfg, u, p)
            loopAt(cfg, u + 0.004, ahead)
            bird.position.set(p.x, waterY + Math.sin(elapsed * 1.3 + seed) * 0.015, p.z)
            bird.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z) + Math.sin(elapsed * 0.7 + seed) * 0.06
            bird.rotation.z = Math.sin(elapsed * 1.1 + seed * 2) * 0.025 // slight roll on the ripples
        }
    }
    update(0)

    return { group, update }
}
