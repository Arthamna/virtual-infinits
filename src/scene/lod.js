import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Level-of-detail and spatial chunking for instanced props (trees, bushes, grass, lamps).
//
// One big InstancedMesh spread over the whole park is never frustum culled and always draws every
// instance at full detail. chunkInstances() splits the instances into square cells; each cell is a
// ChunkLOD whose levels are InstancedMeshes with simpler geometry further away, and nothing past
// cullDistance. Distances are in the park's local units, measured from the camera to the nearest
// point of the cell's footprint, so a big cell never shows low detail right next to the camera.

const _camPos = new THREE.Vector3()
const _inverse = new THREE.Matrix4()

export class ChunkLOD extends THREE.LOD {
    // when not null, every chunk shows its shadow level instead of the distance level.
    // script.js sets it for the one frame that re-renders the static shadow map, so far trees still cast shadows
    static forceShadowLevel = false

    constructor() {
        super()
        this.shadowLevel = 0
        // footprint of the instances, in this object's local space (park units)
        this.cellBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3())
    }

    update(camera) {
        const levels = this.levels
        if (levels.length === 0) return
        let idx = 0
        if (ChunkLOD.forceShadowLevel) {
            idx = this.shadowLevel
        } else {
            _camPos.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inverse.copy(this.matrixWorld).invert())
            const d = this.cellBox.distanceToPoint(_camPos)
            while (idx < levels.length - 1 && d >= levels[idx + 1].distance) idx++
        }
        for (let i = 0; i < levels.length; i++) levels[i].object.visible = i === idx
        this._currentLevel = idx
    }

    // collision rays (walk controls) recurse into the children: only the full-detail level answers them
    raycast() {}
}

// Vertex clustering: snap every vertex to a grid of `cell` size, merge vertices that share a grid cell,
// drop triangles that collapse. O(n), keeps the silhouette, removes twigs thinner than a cell.
export function clusterDecimate(geometry, cell) {
    const pos = geometry.attributes.position
    const index = geometry.index ? geometry.index.array : null
    const triCount = (index ? index.length : pos.count) / 3
    const keyToNew = new Map()
    const remap = new Int32Array(pos.count)
    const sums = []
    for (let i = 0; i < pos.count; i++) {
        const kx = Math.floor(pos.getX(i) / cell)
        const ky = Math.floor(pos.getY(i) / cell)
        const kz = Math.floor(pos.getZ(i) / cell)
        const key = `${kx},${ky},${kz}`
        let n = keyToNew.get(key)
        if (n === undefined) {
            n = keyToNew.size
            keyToNew.set(key, n)
            sums.push({ src: i, x: 0, y: 0, z: 0, c: 0 })
        }
        const s = sums[n]
        s.x += pos.getX(i)
        s.y += pos.getY(i)
        s.z += pos.getZ(i)
        s.c++
        remap[i] = n
    }

    // merged vertices sit at the average of their cell
    const avg = new Float32Array(sums.length * 3)
    sums.forEach((s, n) => {
        avg[n * 3] = s.x / s.c
        avg[n * 3 + 1] = s.y / s.c
        avg[n * 3 + 2] = s.z / s.c
    })

    const newIndex = []
    const seen = new Set()
    for (let t = 0; t < triCount; t++) {
        const a = remap[index ? index[t * 3] : t * 3]
        const b = remap[index ? index[t * 3 + 1] : t * 3 + 1]
        const c = remap[index ? index[t * 3 + 2] : t * 3 + 2]
        if (a === b || b === c || a === c) continue
        // drop exact duplicates created by the merge (both windings kept for double sided cards)
        const key = a < b ? (a < c ? `${a},${b},${c}` : `${c},${a},${b}`) : b < c ? `${b},${c},${a}` : `${c},${a},${b}`
        if (seen.has(key)) continue
        seen.add(key)
        newIndex.push(a, b, c)
    }

    const out = new THREE.BufferGeometry()
    for (const name of Object.keys(geometry.attributes)) {
        const src = geometry.attributes[name]
        const arr = new src.array.constructor(sums.length * src.itemSize)
        for (let n = 0; n < sums.length; n++) {
            for (let k = 0; k < src.itemSize; k++) arr[n * src.itemSize + k] = src.array[sums[n].src * src.itemSize + k]
        }
        out.setAttribute(name, new THREE.BufferAttribute(arr, src.itemSize, src.normalized))
    }
    const p = out.attributes.position // setXYZ also handles quantized (normalized integer) positions
    for (let n = 0; n < sums.length; n++) p.setXYZ(n, avg[n * 3], avg[n * 3 + 1], avg[n * 3 + 2])
    out.setIndex(newIndex)
    out.computeBoundingSphere()
    out.computeBoundingBox()
    return out
}

// Leaf cards: keep one block of `blockTris` triangles in every `keepEvery` and grow the kept cards
// around their centre, so the canopy keeps its coverage with a fraction of the triangles.
export function thinCards(geometry, keepEvery, blockTris = 2, grow = Math.sqrt(keepEvery) * 0.85) {
    const src = geometry.index ? geometry.toNonIndexed() : geometry
    const pos = src.attributes.position
    const triCount = pos.count / 3
    const blocks = Math.ceil(triCount / blockTris)
    const keptVerts = []
    for (let b = 0; b < blocks; b += keepEvery) {
        const first = b * blockTris * 3
        const last = Math.min(triCount, (b + 1) * blockTris) * 3
        for (let v = first; v < last; v++) keptVerts.push(v)
    }
    const out = new THREE.BufferGeometry()
    for (const name of Object.keys(src.attributes)) {
        const a = src.attributes[name]
        const arr = new a.array.constructor(keptVerts.length * a.itemSize)
        keptVerts.forEach((v, i) => {
            for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.array[v * a.itemSize + k]
        })
        out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized))
    }
    const p = out.attributes.position
    const blockVerts = blockTris * 3
    const c = new THREE.Vector3()
    const v = new THREE.Vector3()
    for (let start = 0; start < p.count; start += blockVerts) {
        const end = Math.min(p.count, start + blockVerts)
        c.set(0, 0, 0)
        for (let i = start; i < end; i++) c.add(v.fromBufferAttribute(p, i))
        c.divideScalar(end - start)
        for (let i = start; i < end; i++) {
            v.fromBufferAttribute(p, i).sub(c).multiplyScalar(grow).add(c)
            p.setXYZ(i, v.x, v.y, v.z)
        }
    }
    out.computeBoundingSphere()
    out.computeBoundingBox()
    return out
}

const lodCache = new WeakMap()

// start distance (park units) of each level that lodGeometries() returns
export const LOD_DISTANCES = { tree: [0, 6, 18, 45], bush: [0, 5, 14, 30], small: [0, 4, 12, 24] }

export function lodLevels(geometry, isLeaf, distances) {
    return lodGeometries(geometry, { isLeaf }).map((g, i) => ({ geometry: g, distance: distances[i] }))
}

// simplified versions of a model part, cached per source geometry.
// bark is clustered on a grid relative to the part's own size, leaf cards are thinned.
export function lodGeometries(geometry, { isLeaf }) {
    let cached = lodCache.get(geometry)
    if (cached) return cached
    const tris = triangleCount(geometry)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const dim = geometry.boundingBox.getSize(new THREE.Vector3())
    const size = Math.max(dim.x, dim.y, dim.z)
    // four levels: full, fine, mid, low
    if (tris < 1500) {
        cached = [geometry, geometry, geometry, geometry]
    } else if (isLeaf) {
        // modest growth only: strongly enlarged cards read as dark flakes against the sky
        cached = [geometry, thinCards(geometry, 2, 2, 1.15), thinCards(geometry, 3, 2, 1.3), thinCards(geometry, 6, 2, 1.55)]
    } else {
        // bark has one simplified level: coarser clustering erases thin twigs and turns hanging
        // strands into dark cell-sized shards, which cost more in looks than the triangles saved
        const fine = clusterDecimate(geometry, size / 160)
        cached = [geometry, fine, fine, fine]
    }
    lodCache.set(geometry, cached)
    return cached
}

function triangleCount(g) {
    return (g.index ? g.index.count : g.attributes.position.count) / 3
}

// Splits instances into cells of `cellSize`. `levels` lists the geometry and the start distance of each
// detail level, e.g. [{ geometry: full, distance: 0 }, { geometry: mid, distance: 30 }]; past
// `cullDistance` the cell is hidden. Returns a Group of ChunkLODs.
export function chunkInstances({
    material,
    levels,
    matrices,
    colors = null,
    cellSize = 24,
    cullDistance = Infinity,
    castShadow = false,
    receiveShadow = false,
    customDepthMaterial = null,
    userData = {},
    shadowLevel = 1,
    name = ''
}) {
    const group = new THREE.Group()
    group.name = name
    if (!matrices.length) return group

    const cells = new Map()
    const p = new THREE.Vector3()
    matrices.forEach((m, i) => {
        p.setFromMatrixPosition(m)
        const key = `${Math.floor(p.x / cellSize)},${Math.floor(p.z / cellSize)}`
        let cell = cells.get(key)
        if (!cell) cells.set(key, (cell = { ids: [], center: new THREE.Vector3(), box: new THREE.Box3() }))
        cell.ids.push(i)
        cell.center.add(p)
        cell.box.expandByPoint(p)
    })

    // a level whose geometry equals the previous one adds nothing
    const uniqueLevels = levels.filter((l, i) => i === 0 || l.geometry !== levels[i - 1].geometry)
    const local = new THREE.Matrix4()
    const toCell = new THREE.Matrix4()
    const color = new THREE.Color()

    for (const cell of cells.values()) {
        cell.center.divideScalar(cell.ids.length)
        cell.center.y = 0
        toCell.makeTranslation(-cell.center.x, 0, -cell.center.z)

        const lod = new ChunkLOD()
        lod.position.copy(cell.center)
        // footprint from ground to canopy height, relative to the cell centre
        lod.cellBox.min.set(cell.box.min.x - cell.center.x, 0, cell.box.min.z - cell.center.z)
        lod.cellBox.max.set(cell.box.max.x - cell.center.x, 12, cell.box.max.z - cell.center.z)
        lod.shadowLevel = Math.min(shadowLevel, uniqueLevels.length - 1)
        uniqueLevels.forEach(({ geometry, distance }, levelIndex) => {
            const inst = new THREE.InstancedMesh(geometry, material, cell.ids.length)
            if (levelIndex > 0) inst.raycast = () => {}
            cell.ids.forEach((id, k) => {
                inst.setMatrixAt(k, local.multiplyMatrices(toCell, matrices[id]))
                if (colors) inst.setColorAt(k, colors[id] instanceof THREE.Color ? colors[id] : color.set(colors[id]))
            })
            inst.instanceMatrix.needsUpdate = true
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true
            inst.castShadow = castShadow
            inst.receiveShadow = receiveShadow
            if (customDepthMaterial) inst.customDepthMaterial = customDepthMaterial
            Object.assign(inst.userData, userData)
            inst.computeBoundingSphere()
            lod.addLevel(inst, distance)
        })
        if (Number.isFinite(cullDistance)) lod.addLevel(new THREE.Object3D(), cullDistance)
        group.add(lod)
    }
    group.userData.triangles = levels.map((l) => triangleCount(l.geometry))
    return group
}

// matrices (and colors) of an existing InstancedMesh, for re-chunking one built elsewhere
export function readInstances(inst) {
    const matrices = []
    const colors = inst.instanceColor ? [] : null
    for (let i = 0; i < inst.count; i++) {
        const m = new THREE.Matrix4()
        inst.getMatrixAt(i, m)
        matrices.push(m)
        if (colors) {
            const c = new THREE.Color()
            inst.getColorAt(i, c)
            colors.push(c)
        }
    }
    return { matrices, colors }
}

// replaces an InstancedMesh in its parent with a chunked, distance-culled copy
export function rechunk(inst, options = {}) {
    const { matrices, colors } = readInstances(inst)
    const levels = options.levels ?? [{ geometry: inst.geometry, distance: 0 }]
    const chunked = chunkInstances({
        material: inst.material,
        levels,
        matrices,
        colors,
        castShadow: inst.castShadow,
        receiveShadow: inst.receiveShadow,
        customDepthMaterial: inst.customDepthMaterial ?? null,
        userData: inst.userData,
        ...options
    })
    const parent = inst.parent
    if (parent) {
        parent.add(chunked)
        parent.remove(inst)
    }
    inst.dispose()
    return chunked
}

// Model parts ({ geometry, material, matrix }) that share a material are baked into one geometry,
// so a model costs one draw call per material. Parts whose attributes differ stay separate.
export function mergePartsByMaterial(parts) {
    const buckets = new Map()
    for (const part of parts) {
        const g = part.geometry
        const key = `${part.material.uuid}|${Object.keys(g.attributes).sort().join(',')}|${Object.keys(g.morphAttributes).length}`
        if (!buckets.has(key)) buckets.set(key, [])
        buckets.get(key).push(part)
    }
    const out = []
    for (const list of buckets.values()) {
        if (list.length === 1 || list[0].geometry.morphAttributes.position) {
            out.push(...list)
            continue
        }
        const geos = list.map(({ geometry, matrix }) => {
            const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix)
            g.morphAttributes = {}
            g.clearGroups()
            return g
        })
        const merged = mergeGeometries(geos, false)
        geos.forEach((g) => g.dispose())
        if (merged) out.push({ geometry: merged, material: list[0].material, matrix: new THREE.Matrix4() })
        else out.push(...list)
    }
    return out
}
