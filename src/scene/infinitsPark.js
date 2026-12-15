import * as THREE from 'three'
import {
    createPavingTexture,
    createBrickPlazaTexture,
    createConcreteTexture,
    createGrassTexture,
    createPavingPBRMaps
} from './textures'
import { createInfinitsSignage, createTeknoSainsTotem } from './signage'
import { createParkPlaza } from './plaza'
import { createPlazaRailings } from './railings'
import { createParkLake } from './lake'
import { createParkPaths } from './paths'
import { createParkGrass } from './grass'
import { createPathLamps, createPlazaLampPosts } from './lamps'
import { createBackdrop } from './backdrop'
import { createVegetation } from './vegetation'
import { createMonuments, isOnMonument } from './monument'
import { createRealisticParkTrees } from './trees'
import { createParkAmphitheater } from './amphitheater'
import { createStoneSeating } from './stoneSeating'
import { createLakeDeck } from './lakeDeck'
import { createSwans } from './swans'
import { mergeStaticMeshes } from './mergeStatic'

export function createInfinitsParkScene() {
    const group = new THREE.Group()
    const innerParkGroup = new THREE.Group()
    innerParkGroup.position.y = 0.18
    group.add(innerParkGroup)

    const concreteTex = createConcreteTexture()
    const concreteMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        bumpMap: concreteTex,
        bumpScale: 0.028,
        roughnessMap: concreteTex,
        color: 0xc2c6cc,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.42
    })
    concreteMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace(
                "#include <common>",
                "#include <common>\nvarying float vConcY;\nvarying float vConcUp;"
            )
            .replace(
                "#include <worldpos_vertex>",
                `#include <worldpos_vertex>
                vConcY = (modelMatrix * vec4(transformed, 1.0)).y;
                vConcUp = normalize(mat3(modelMatrix) * objectNormal).y;`
            )
        shader.fragmentShader = shader.fragmentShader
            .replace(
                "#include <common>",
                "#include <common>\nvarying float vConcY;\nvarying float vConcUp;"
            )
            .replace(
                "#include <color_fragment>",
                `#include <color_fragment>
                float contactAo = mix(0.76, 1.0, smoothstep(0.12, 0.55, vConcY));
                float skyBounce = mix(0.92, 1.06, clamp(vConcUp * 0.5 + 0.5, 0.0, 1.0));
                diffuseColor.rgb *= contactAo * skyBounce;`
            )
    }

    const grassTex = createGrassTexture()
    grassTex.repeat.set(0.32, 0.32)
    // standard instead of physical: the ground used no physical feature, and it covers most of the screen
    const grassMat = new THREE.MeshStandardMaterial({
        map: grassTex,
        bumpMap: grassTex,
        bumpScale: 0.18,
        color: 0xc4d4bc,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.0
    })
    // Break up tile repetition with macro world-space soil, dry thatch, and damp moss patches
    grassMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                '#include <common>\nvarying vec3 vGroundWorldPos;'
            )
            .replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>
                vGroundWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
            )
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>
                varying vec3 vGroundWorldPos;
                float gHash(vec2 p) {
                    p = fract(p * vec2(123.34, 456.21));
                    p += dot(p, p + 45.32);
                    return fract(p.x * p.y);
                }
                float gNoise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x),
                        mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }`
            )
            .replace(
                '#include <map_fragment>',
                `#include <map_fragment>
                vec2 gPos = vGroundWorldPos.xz;
                float nMacro = gNoise(gPos * 0.065) * 0.6 + gNoise(gPos * 0.19) * 0.4;
                float nDetail = gNoise(gPos * 0.65);
                float nFine = gNoise(gPos * 2.4);
                float nMicro = gNoise(gPos * 6.5);

                // Deep dark forest turf patches
                float soilMask = smoothstep(0.52, 0.84, nMacro) * (0.60 + 0.40 * nDetail);
                // Olive / mossy turf patches
                float dryMask = smoothstep(0.50, 0.78, gNoise(gPos * 0.11 + vec2(14.3, -8.7)));
                // Deep shaded dark moss patches
                float dampMask = smoothstep(0.22, 0.52, 1.0 - nMacro);

                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.20, 0.08), soilMask * 0.68);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.28, 0.12), dryMask * 0.38);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.12, 0.045), dampMask * 0.48);
                diffuseColor.rgb *= (0.74 + 0.38 * nDetail) * (0.80 + 0.40 * nFine) * (0.86 + 0.28 * nMicro);`
            )
    }

    const walkwayPBR = createPavingPBRMaps(5, 2, false)
    const walkwayMat = new THREE.MeshStandardMaterial({
        map: createPavingTexture(5, 2, true),
        normalMap: walkwayPBR.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        aoMap: walkwayPBR.aoMap,
        aoMapIntensity: 0.8,
        roughnessMap: walkwayPBR.roughnessMap,
        roughness: 0.85,
        metalness: 0.03
    })
    const redPavingPBR = createPavingPBRMaps(10, 4, true)
    const redPavingMat = new THREE.MeshStandardMaterial({
        map: createBrickPlazaTexture(10, 4),
        normalMap: redPavingPBR.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        aoMap: redPavingPBR.aoMap,
        aoMapIntensity: 0.8,
        roughnessMap: redPavingPBR.roughnessMap,
        roughness: 0.82,
        metalness: 0.03
    })

    const plaza = createParkPlaza({ concreteMat, walkwayMat, redPavingMat })
    innerParkGroup.add(plaza.group)

    const railingsGroup = createPlazaRailings(plaza.railingConfig)
    innerParkGroup.add(railingsGroup)

    const signage = createInfinitsSignage()
    signage.position.set(-0.2, 2.13, -2.35)
    innerParkGroup.add(signage)

    const totem = createTeknoSainsTotem()
    totem.position.set(10.1, 0.48, -1.6)
    innerParkGroup.add(totem)

    const lake = createParkLake(grassTex)
    innerParkGroup.add(lake.group)

    const perimW = 3.5
    const pInnerMinX = -63.0
    const pInnerMaxX = 43.5
    const pInnerMinZ = -131.5
    const pInnerMaxZ = plaza.apronFrontZ + 4.5
    const innerCornerR = 8.0
    const perimeterBounds = {
        perimW,
        perimH: 0.28,
        pInnerMinX,
        pInnerMaxX,
        pInnerMinZ,
        pInnerMaxZ,
        pOuterMinX: pInnerMinX - perimW,
        pOuterMaxX: pInnerMaxX + perimW,
        pOuterMinZ: pInnerMinZ - perimW,
        pOuterMaxZ: pInnerMaxZ + perimW,
        innerCornerR,
        outerCornerR: innerCornerR + perimW
    }

    const backdrop = createBackdrop(perimeterBounds)
    group.add(backdrop.group)

    const paths = createParkPaths({
        walkwayMat,
        lakeParams: lake.lakeParams,
        ...plaza.pathParams,
        perimeterBounds
    })
    innerParkGroup.add(paths.group)

    const lamps = createPathLamps({ leftEdge: paths.leftEdge, rightEdge: paths.rightEdge, curbW: 0.16 })
    innerParkGroup.add(lamps.group)

    // the four double-arm lamp posts on the plaza (y = plaza deck height)
    const lampPosts = createPlazaLampPosts([
        { x: -23.5, y: 0.48, z: -3.9, yaw: Math.PI / 2 },
        { x: -8.7, y: 0.48, z: -2.6, yaw: Math.PI / 2 },
        { x: 8.7, y: 0.48, z: -2.4, yaw: Math.PI / 2 },
        { x: 33.6, y: 0.48, z: -0.8, yaw: Math.PI / 2 }
    ])
    innerParkGroup.add(lampPosts.group)

    const amphitheater = createParkAmphitheater({
        centerX: -36.8,
        centerZ: -43.5,
        facingAngle: -0.56,
        arcHalf: 0.86,
        scale: 1.22
    })
    innerParkGroup.add(amphitheater.group)

    // concrete picnic tables and cube stools on a brick pad, on the lawn between the plaza and the lake
    // (right of the lake tip, just past the brick path that leaves the plaza)
    const stoneSeating = createStoneSeating([{ x: 26.2, z: -7.2 }])
    innerParkGroup.add(stoneSeating.group)

    // Dock 1 (right bank, kept on the lawn at the old pull-up station spot without jutting past the lake) and Dock 2 (north tip)
    const lakeDecks = [
        createLakeDeck({ lakeParams: lake.lakeParams, concreteMat, theta: 0.012 * Math.PI, inlandOffset: 5.2, name: 'Dock_1' }),
        createLakeDeck({ lakeParams: lake.lakeParams, concreteMat, theta: 1.48 * Math.PI, name: 'Dock_2' })
    ]
    const lakeDeck = {
        decks: lakeDecks,
        walkable: lakeDecks.map((d) => d.walkable),
        obstacles: lakeDecks.map((d) => d.obstacles),
        isBlocked: (x, z, margin) => lakeDecks.some((d) => d.isBlocked(x, z, margin))
    }
    for (const d of lakeDecks) innerParkGroup.add(d.group)

    // a few swans paddling around the lake (same water height as lake.js)
    const swans = createSwans({ waterY: lake.lakeWater.position.y })
    innerParkGroup.add(swans.group)

    // static props built from many small parts: one draw call per material (see mergeStatic.js)
    for (const prop of [
        plaza.group,
        railingsGroup,
        signage,
        totem,
        lampPosts.group,
        amphitheater.group,
        stoneSeating.group,
        ...lakeDecks.map((d) => d.group)
    ]) {
        mergeStaticMeshes(prop)
    }

    const grass = createParkGrass({
        grassMat,
        lakeCutoutPath: lake.lakeCutoutPath,
        lakeParams: lake.lakeParams,
        curveSamples: paths.curveSamples,
        pathHalfWidth: plaza.pathParams.rampWidth / 2 + 0.16,
        plazaGroup: plaza.group,
        perimeterBounds,
        extraBlocked: (x, z) =>
            amphitheater.isBlocked(x, z) ||
            stoneSeating.isBlocked(x, z) ||
            lakeDeck.isBlocked(x, z) ||
            isOnMonument(x, z)
    })
    innerParkGroup.add(grass.group)

    // Blender models: kananatas (far-left corner), kiriatas (far-right corner), fasor (right lawn)
    const monument = createMonuments()
    innerParkGroup.add(monument)

    // Keep the front view of Monument_Kiriatas (Panasonic rock), InfinITS Park sign/plaza, and Fasor (Alat Gym 1) clear of trees,
    // and prevent tree trunks from overlapping any bollard path lamp along the jogging track.
    const isInFrontOfKiriatas = (x, z) => x > 22.0 && x < 41.0 && z > -106.0 && z < -92.0
    const isInFrontOfSign = (x, z) => x > -22.0 && x < 22.0 && z > -14.0
    const isInFrontOfFasor = (x, z) => x > 26.0 && x < 41.5 && z > -57.5 && z < -46.0
    const isNearLamp = (x, z, r = 2.6) => {
        const r2 = r * r
        return lamps.positions.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r2)
    }

    const vegetation = createVegetation({
        isBlocked: (x, z) =>
            grass.isBlocked(x, z) ||
            amphitheater.isBlocked(x, z, 1.5) ||
            isOnMonument(x, z, 2.5) ||
            isInFrontOfKiriatas(x, z) ||
            isInFrontOfSign(x, z) ||
            isInFrontOfFasor(x, z) ||
            stoneSeating.isBlocked(x, z, 2.5) ||
            lakeDeck.isBlocked(x, z, 2.5),
        lampPositions: lamps.positions,
        pathEdges: [paths.leftEdge, paths.rightEdge],
        perimeterBounds
    })
    innerParkGroup.add(vegetation)

    const realisticTrees = createRealisticParkTrees({
        isBlocked: (x, z) =>
            grass.isBlocked(x, z) ||
            amphitheater.isBlocked(x, z, 2.0) ||
            isOnMonument(x, z, 2.5) ||
            isInFrontOfKiriatas(x, z) ||
            isInFrontOfSign(x, z) ||
            isInFrontOfFasor(x, z) ||
            isNearLamp(x, z, 2.6) ||
            stoneSeating.isBlocked(x, z, 2.5) ||
            lakeDeck.isBlocked(x, z, 2.5),
        perimeterBounds
    })
    innerParkGroup.add(realisticTrees.group)


    let lampRgbActive = false

    // clickable objects in web mode, each linked to a location id in PARK_LOCATIONS (script.js)
    const monumentByName = (n) => monument.children.find((c) => c.name === n)
    const hotspots = [
        { id: 'plaza', objects: [signage, totem] },
        // the lake is clickable but does not glow (its water shader has no emissive to brighten)
        { id: 'lake', objects: [lake.lakeWater, lake.simpleWater, swans.group], glow: false },
        { id: 'dock-1', objects: [lakeDecks[0].group] },
        { id: 'dock-2', objects: [lakeDecks[1].group] },
        { id: 'amphitheater', objects: [amphitheater.group] },
        { id: 'playground', objects: [monumentByName('Playground')] },
        { id: 'gym', objects: [monumentByName('Fasor')] },
        { id: 'gym-2', objects: [monumentByName('Fasor_North')] },
        { id: 'seating', objects: [stoneSeating.group] },
        { id: 'monument-left', objects: [monumentByName('Monument_Kananatas')] },
        { id: 'monument-right', objects: [monumentByName('Monument_Kiriatas')] }
    ].map((h) => ({ ...h, objects: h.objects.filter(Boolean) }))

    return {
        group,
        monument,
        vegetation,
        trees: realisticTrees.group,
        lakeDeck,
        hotspots,
        walk: {
            walkables: [
                plaza.group,
                paths.walkwayMesh,
                grass.groundMesh,
                ...lake.walkables,
                amphitheater.group,
                stoneSeating.pads,
                ...lakeDeck.walkable,
                ...(monument.playgroundGroup ? [monument.playgroundGroup] : [])
            ],
            waterMesh: lake.lakeWater,
            // ground that sounds like grass under footsteps: the lawn and the grassy / earth lake bank
            grassSurfaces: [grass.groundMesh, lake.walkables[0], lake.walkables[1]],
            obstacles: [
                railingsGroup,
                signage,
                totem,
                lamps.group,
                lampPosts.group,
                stoneSeating.furniture,
                ...lakeDeck.obstacles,
                ...(monument.playgroundGroup ? [monument.playgroundGroup] : [])
            ],
            start: new THREE.Vector3(-2.5, 0, 5.2),
            startDir: new THREE.Vector3(0.12, 0, -1).normalize()
        },
        update(elapsed = 0) {
            grass.grassWindUniforms.uTime.value = elapsed
            lake.update(elapsed)
            swans.update(elapsed)
            realisticTrees.update(elapsed)
            lamps.update(elapsed, lampRgbActive)
            lampPosts.update(elapsed, lampRgbActive)
        },
        setWind(strength) {
            grass.grassWindUniforms.uWind.value = strength
            lake.setWind(strength)
        },
        setSun(dir, color) {
            lake.setSun(dir, color)
            realisticTrees.setSun(dir, color)
        },
        setLampGlow(v, rgbActive = false) {
            lampRgbActive = rgbActive
            lamps.setGlow(v)
            lampPosts.setGlow(v)
        },
        setAtmosphere(horizonColor, zenithColor, daylight) {
            lake.setAtmosphere(horizonColor, zenithColor, daylight)
        },
        setSimpleWater(on) {
            lake.lakeWater.visible = !on
            lake.simpleWater.visible = on
        }
    }
}
