import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ChunkLOD, clusterDecimate } from './lod'

// a mirrored transform turns the faces inside out: swap two corners of every triangle
function flipWinding(g) {
    if (g.index) {
        const a = g.index.array
        for (let i = 0; i < a.length; i += 3) {
            const t = a[i + 1]
            a[i + 1] = a[i + 2]
            a[i + 2] = t
        }
        g.index.needsUpdate = true
        return
    }
    for (const attr of Object.values(g.attributes)) {
        const s = attr.itemSize
        const a = attr.array
        for (let v = 0; v < attr.count; v += 3) {
            for (let k = 0; k < s; k++) {
                const i1 = (v + 1) * s + k
                const i2 = (v + 2) * s + k
                const t = a[i1]
                a[i1] = a[i2]
                a[i2] = t
            }
        }
        attr.needsUpdate = true
    }
}

// Merges the static meshes under `root` into one mesh per material, to cut draw calls.
//
// On integrated GPUs (Intel through ANGLE/D3D11) every draw call costs GPU time, and props built from
// hundreds of small boxes and tubes (railings, sign letters, monuments) were the largest share of them.
// The original meshes stay in the scene but hidden: Raycaster ignores `visible`, so walk-mode collision
// and ground rays keep testing the small original meshes. The merged copies only render.
//
// Skipped: instanced, skinned and morphed meshes, multi-material meshes, and anything under an object
// with userData.noMerge (parts that move or change visibility at runtime).
// With `lodAbove`, a merged mesh with more triangles than that also gets two simplified levels
// (vertex clustering, see lod.js) shown from `lodDistances` park units away.
export function mergeStaticMeshes(root, { minMeshes = 2, lodAbove = Infinity, lodDistances = [12, 35] } = {}) {
    root.updateMatrixWorld(true)
    const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const buckets = new Map()

    const visit = (obj, hiddenByParent) => {
        if (obj.userData.noMerge) return
        const hidden = hiddenByParent || !obj.visible
        if (
            obj.isMesh &&
            !hidden &&
            !obj.isInstancedMesh &&
            !obj.isSkinnedMesh &&
            !obj.morphTargetInfluences &&
            !Array.isArray(obj.material) &&
            obj.geometry.attributes.position
        ) {
            const g = obj.geometry
            const attrs = Object.keys(g.attributes).sort().join(',')
            const key = [
                obj.material.uuid,
                attrs,
                g.index ? 'i' : 'n',
                obj.castShadow,
                obj.receiveShadow,
                obj.customDepthMaterial?.uuid ?? '',
                obj.renderOrder
            ].join('|')
            if (!buckets.has(key)) buckets.set(key, [])
            buckets.get(key).push(obj)
        }
        for (const child of obj.children) visit(child, hidden)
    }
    visit(root, false)

    const merged = new THREE.Group()
    merged.name = `${root.name || 'group'}_merged`
    const m = new THREE.Matrix4()
    let removedCalls = 0
    for (const meshes of buckets.values()) {
        if (meshes.length < minMeshes) continue
        const geos = meshes.map((o) => {
            const g = o.geometry.clone()
            g.morphAttributes = {}
            g.clearGroups()
            m.multiplyMatrices(toRoot, o.matrixWorld)
            g.applyMatrix4(m)
            if (m.determinant() < 0) flipWinding(g)
            return g
        })
        let geometry
        try {
            geometry = mergeGeometries(geos, false)
        } catch {
            geometry = null
        }
        geos.forEach((g) => g.dispose())
        if (!geometry) continue
        const first = meshes[0]
        const mesh = new THREE.Mesh(geometry, first.material)
        mesh.castShadow = first.castShadow
        mesh.receiveShadow = first.receiveShadow
        mesh.renderOrder = first.renderOrder
        if (first.customDepthMaterial) mesh.customDepthMaterial = first.customDepthMaterial
        Object.assign(mesh.userData, first.userData)
        mesh.raycast = () => {} // the hidden originals answer rays
        const tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3
        if (tris > lodAbove) {
            merged.add(withLod(mesh, lodDistances))
        } else {
            merged.add(mesh)
        }
        for (const o of meshes) o.visible = false
        removedCalls += meshes.length - 1
    }
    if (merged.children.length) root.add(merged)
    return { merged, removedCalls }
}

function withLod(mesh, [fineFrom, lowFrom]) {
    const g = mesh.geometry
    g.computeBoundingBox()
    const dim = g.boundingBox.getSize(new THREE.Vector3())
    const size = Math.max(dim.x, dim.y, dim.z)
    const lod = new ChunkLOD()
    lod.cellBox.copy(g.boundingBox)
    lod.shadowLevel = 0
    lod.addLevel(mesh, 0)
    for (const [cell, distance] of [
        [size / 160, fineFrom],
        [size / 60, lowFrom]
    ]) {
        const level = mesh.clone()
        level.geometry = clusterDecimate(g, cell)
        level.raycast = () => {}
        lod.addLevel(level, distance)
    }
    return lod
}
