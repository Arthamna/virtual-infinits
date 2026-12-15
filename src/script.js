import './main.css'
import * as THREE from 'three'
import * as TWEEN from '@tweenjs/tween.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createInfinitsParkScene } from './scene/infinitsPark'
import { createWalkControls } from './walkControls'
import { setMaxTextureAnisotropy } from './scene/textures'
import { createParkUI } from './ui'
import { ChunkLOD } from './scene/lod'
import { createParkAudio } from './audio'

const PARK_LOCATIONS = [
    {
        id: 'default',
        label: 'Default',
        title: 'InfinITS Park — Panorama Utama',
        desc: 'Tampilan keseluruhan taman, plaza, dan danau tengah · Drag untuk putar · Scroll untuk zoom',
        cam: [20, 22, 24],
        target: [0, 1.5, -26]
    },
    {
        id: 'plaza',
        label: 'Plaza & Sign',
        title: 'Plaza & Papan Nama InfinITS',
        desc: 'Gerbang masuk utama menghadap langsung ke papan nama InfinITS Park & totem Tekno Sains',
        cam: [-6.5, 3.2, 10.5],
        target: [1.2, 2.2, -2.2]
    },
    {
        id: 'lake',
        label: 'Danau',
        title: 'Danau Tengah & Angsa',
        desc: 'Area danau dengan pantulan langit, kawanan angsa, dan jalur tepi danau',
        cam: [18, 7.5, -24],
        target: [-5.5, -0.5, -52]
    },
    {
        id: 'dock-1',
        label: 'Dock 1',
        title: 'Dock 1 — Tepi Timur Danau',
        desc: 'Anjungan kayu tepi danau di sisi timur dengan lengkungan pipa biru-kuning',
        cam: [18.5, 4.8, -45.5],
        target: [8.5, 1.2, -53.8]
    },
    {
        id: 'dock-2',
        label: 'Dock 2',
        title: 'Dock 2 — Tepi Utara Danau',
        desc: 'Anjungan kayu tepi danau di ujung utara menghadap bentangan danau',
        cam: [-17.5, 4.4, -93.5],
        target: [-9.2, 0.8, -104.5]
    },
    {
        id: 'amphitheater',
        label: 'Amfiteater',
        title: 'Amfiteater Terbuka',
        desc: 'Tribun beton melengkung yang menghadap ke jalur jogging dan danau',
        cam: [-24.5, 6.2, -31.5],
        target: [-36.5, 1.0, -43.5]
    },
    {
        id: 'playground',
        label: 'Playground',
        title: 'Area Bermain Anak',
        desc: 'Wahana jungle gym dan perosotan di sisi barat danau',
        cam: [-15.5, 4.8, -69.5],
        target: [-27.6, 1.5, -61.9]
    },
    {
        id: 'gym',
        label: 'Alat Gym 1',
        title: 'Area Alat Gym Outdoor 1',
        desc: 'Lima alat fitnes di atas pad paving oktagonal di sisi timur taman',
        cam: [37.5, 6.0, -49.0],
        target: [29.8, 1.0, -60.0]
    },
    {
        id: 'gym-2',
        label: 'Alat Gym 2',
        title: 'Area Alat Gym Outdoor 2',
        desc: 'Area alat fitnes kedua di sisi utara danau di sebelah Dock 2',
        cam: [9.5, 6.0, -99.5],
        target: [2.6, 1.0, -111.8]
    },
    {
        id: 'seating',
        label: 'Area Duduk',
        title: 'Meja & Bangku Batu',
        desc: 'Area duduk beton dengan meja piknik di antara plaza dan danau',
        cam: [33.5, 4.2, 1.4],
        target: [26.2, 0.6, -7.2]
    },
    {
        id: 'monument-left',
        label: 'Batu Barat',
        title: 'Taman Batu Barat',
        desc: 'Monumen batu taman di sudut barat laut',
        cam: [-21.5, 6.5, -96.5],
        target: [-33.0, 2.0, -109.5]
    },
    {
        id: 'monument-right',
        label: 'Batu Timur',
        title: 'Taman Batu Timur',
        desc: 'Monumen batu dan tiang bendera di sudut timur laut',
        cam: [19.5, 6.5, -96.0],
        target: [31.5, 2.0, -109.0]
    }
]

const TIME_PRESETS = [
    { id: 'morning', label: 'Pagi', hour: 8.2 },
    { id: 'noon', label: 'Siang', hour: 12.2 },
    { id: 'dusk', label: 'Senja', hour: 17.45 }
]

// Loading progress: every GLTFLoader / AudioLoader in the project uses THREE.DefaultLoadingManager.
// Downloads fill the bar to 90 %, compiling shaders + the first render fill the last 10 %.
const loadState = { loaded: 0, total: 0, done: false, settleTimer: null }
THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
    loadState.loaded = loaded
    loadState.total = total
    parkUI.setLoadProgress(total ? (0.9 * loaded) / total : 0)
}
THREE.DefaultLoadingManager.onLoad = () => {
    // a loaded .glb can queue its own textures right after, so wait briefly before calling it finished
    clearTimeout(loadState.settleTimer)
    loadState.settleTimer = setTimeout(() => {
        if (loadState.loaded >= loadState.total) finishLoading()
    }, 400)
}

const audio = createParkAudio()

const parkUI = createParkUI({
    locations: PARK_LOCATIONS,
    timePresets: TIME_PRESETS,
    onSelectLocation: (loc) => focusLocation(loc, 1150),
    onChangeMode: (mode, opts) => setViewMode(mode, opts),
    onSelectTime: (hour) => {
        simplify.normalHour = hour
        timeOfDay.hour = hour
        applyTimeOfDay(hour)
        updateEnvironment()
    },
    onToggleSimplify: (on) => setSimplifyMode(on),
    initialVolume: audio.volume,
    onChangeAmbienceVolume: (v) => audio.setAmbienceVolume(v),
    onChangeSfxVolume: (v) => audio.setSfxVolume(v)
})

const container = parkUI.viewportFrame
const getViewportSize = () => ({
    width: Math.max(1, container.clientWidth),
    height: Math.max(1, container.clientHeight)
})

const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(0x80acd6, 0.0022)

// adaptive resolution may drop below 1 on weak integrated GPUs; it climbs back when FPS allows
const MIN_DPR = 0.75
const MAX_DPR = 1.5
let currentDpr = Math.min(window.devicePixelRatio, MAX_DPR)
const initSize = getViewportSize()
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(currentDpr)
renderer.setSize(initSize.width, initSize.height)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.84
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
// the scene is static apart from grass sway, so redraw the shadow map only when the sun or the trees change
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
setMaxTextureAnisotropy(renderer.capabilities.getMaxAnisotropy())
container.appendChild(renderer.domElement)

const PARK_SCALE = 1.6

const camera = new THREE.PerspectiveCamera(44, initSize.width / initSize.height, 0.5, 5000)
camera.position.set(6 * PARK_SCALE, 5.5 * PARK_SCALE, 17 * PARK_SCALE)
scene.add(camera)

// set by applyTimeOfDay(); the sun rises on the left (-x) and sets on the right (+x) of the start view
const sunPosition = new THREE.Vector3()

const sky = new Sky()
sky.scale.setScalar(4500)
scene.add(sky)

const skyUniforms = sky.material.uniforms
skyUniforms['mieCoefficient'].value = 0.0008
// tight sun corona + visible sun disc so it reads as an actual sun rather than a wide glare
skyUniforms['mieDirectionalG'].value = 0.94
skyUniforms['showSunDisc'].value = 1
// Reinhard sky roll-off to tame the wide glare on the right while keeping a crisp sun disc
sky.material.fragmentShader = sky.material.fragmentShader.replace(
    'gl_FragColor = vec4( texColor, 1.0 );',
    `float skyLum = dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) );
    float compressedLum = skyLum / ( 1.0 + skyLum * 0.95 );
    texColor *= compressedLum / max( skyLum, 0.0001 );
    float horizonFade = smoothstep( 0.0, 0.22, max( normalize( vWorldPosition ).y, 0.0 ) );
    texColor *= mix( 0.58, 1.0, horizonFade );
    gl_FragColor = vec4( texColor, 1.0 );`
)
// smaller, denser puffs read more like cumulus than the default streaky layer
skyUniforms['cloudScale'].value = 0.00035
skyUniforms['cloudCoverage'].value = 0.45
skyUniforms['cloudDensity'].value = 0.8
skyUniforms['cloudElevation'].value = 0.45

const pmremGenerator = new THREE.PMREMGenerator(renderer)
let envRenderTarget = null
function updateEnvironment() {
    envRenderTarget?.dispose()
    envRenderTarget = pmremGenerator.fromScene(sky, 0.02)
    scene.environment = envRenderTarget.texture
}
scene.environmentIntensity = 0.88

const hemiLight = new THREE.HemisphereLight(0xf5c89a, 0x4d5e3a, 0.75)
hemiLight.position.set(0, 30, 0)
scene.add(hemiLight)

const sunLight = new THREE.DirectionalLight(0xffa860, 1.15)
sunLight.target.position.set(0, 0, -56 * PARK_SCALE)
scene.add(sunLight.target)
sunLight.castShadow = true
sunLight.shadow.mapSize.set(2048, 2048)
sunLight.shadow.camera.near = 15
sunLight.shadow.camera.far = 185 * PARK_SCALE
sunLight.shadow.camera.left = -44 * PARK_SCALE
sunLight.shadow.camera.right = 44 * PARK_SCALE
sunLight.shadow.camera.top = 62 * PARK_SCALE
sunLight.shadow.camera.bottom = -62 * PARK_SCALE
sunLight.shadow.bias = -0.0003
sunLight.shadow.normalBias = 0.014
sunLight.shadow.radius = 2.4
scene.add(sunLight)

const skyFillLight = new THREE.DirectionalLight(0x6b82c4, 0.36)
scene.add(skyFillLight)

const park = createInfinitsParkScene()
park.group.scale.setScalar(PARK_SCALE)
scene.add(park.group)

// Local lights (sign uplights, monument area lights): toggle intensity instead of .visible so Three.js
// never recompiles every scene shader mid-flight when the camera crosses LOCAL_LIGHT_RADIUS.
const LOCAL_LIGHT_RADIUS = 45 // world units
const LOCAL_LIGHT_HYSTERESIS = 6
const localLightZones = (() => {
    park.group.updateMatrixWorld(true)
    const inner = park.group.children[0]
    const zones = new Map()
    park.group.traverse((o) => {
        if (!(o.isSpotLight || o.isRectAreaLight || o.isPointLight) || !o.visible) return
        let top = o
        while (top.parent && top.parent !== inner && top.parent !== park.group) top = top.parent
        if (!zones.has(top)) zones.set(top, { lights: [], center: new THREE.Vector3(), on: true })
        const z = zones.get(top)
        z.lights.push({ light: o, intensity: o.intensity })
        z.center.add(o.getWorldPosition(new THREE.Vector3()))
    })
    for (const z of zones.values()) z.center.divideScalar(z.lights.length)
    return [...zones.values()]
})()
function updateLocalLights() {
    for (const z of localLightZones) {
        const d = camera.position.distanceTo(z.center)
        const on = z.on ? d < LOCAL_LIGHT_RADIUS + LOCAL_LIGHT_HYSTERESIS : d < LOCAL_LIGHT_RADIUS
        if (on !== z.on) {
            z.on = on
            for (const entry of z.lights) entry.light.intensity = on ? entry.intensity : 0
        }
    }
}

const lowSunColor = new THREE.Color(0xff7a3d)
const highSunColor = new THREE.Color(0xfff2e0)
const lowSkyColor = new THREE.Color(0xf29f6d)
const highSkyColor = new THREE.Color(0xd2e2f2)

const timeOfDay = { hour: parkUI.initialHour }
const simplify = { on: false, normalHour: timeOfDay.hour }
const dayFogColor = new THREE.Color(0xd99b76)

// hour 6..18: sun arc, light colour/intensity, sky haze and wind all follow the time of day
function applyTimeOfDay(hour) {
    sky.visible = true
    scene.background = null
    scene.fog.color.copy(dayFogColor)
    scene.environmentIntensity = 0.88
    sunLight.castShadow = !simplify.on

    const angle = ((hour - 6) / 12) * Math.PI
    sunPosition.set(-60 * Math.cos(angle), 2 + 55 * Math.sin(angle), 4 + 10 * Math.sin(angle))
    const high = THREE.MathUtils.smoothstep(sunPosition.y / 57, 0.05, 0.7) // 0 = sun at horizon, 1 = midday

    skyUniforms['sunPosition'].value.copy(sunPosition)
    skyUniforms['turbidity'].value = THREE.MathUtils.lerp(7.5, 2.2, high)
    skyUniforms['rayleigh'].value = THREE.MathUtils.lerp(2.8, 1.0, high)

    sunLight.position.set(sunPosition.x * PARK_SCALE, sunPosition.y * PARK_SCALE, (-56 + sunPosition.z) * PARK_SCALE)
    sunLight.color.lerpColors(lowSunColor, highSunColor, high)
    sunLight.intensity = THREE.MathUtils.lerp(1.55, 2.85, high)
    skyFillLight.position.set(-sunPosition.x, sunPosition.y * 0.75, -sunPosition.z)
    skyFillLight.intensity = 0.36
    hemiLight.color.lerpColors(lowSkyColor, highSkyColor, high)
    hemiLight.intensity = THREE.MathUtils.lerp(0.36, 0.72, high)

    // calm morning, gusty mid-afternoon, settling toward evening
    const isDusk = hour >= 16.0
    renderer.shadowMap.needsUpdate = true
    park.setWind(0.5 + 1.3 * Math.exp(-(((hour - 14) / 3) ** 2)))
    park.setLampGlow(0.15 + 2.6 * (1 - high) ** 2, isDusk) // lamps barely visible at noon, glowing RGB at dusk/evening
    park.setSun(sunPosition, sunLight.color)
    park.setAtmosphere(hemiLight.color, highSkyColor, 0.55 + 0.45 * high)
    audio.setTimeOfDay(hour)
}

const viewState = { mode: 'web' }
let renderingPaused = true
let warmupTimer = null
function scheduleWarmupRender(delay = 80) {
    if (!renderingPaused) return
    clearTimeout(warmupTimer)
    warmupTimer = setTimeout(warmupRender, delay)
}

// compile every shader and upload every buffer while the welcome card is still up,
// so entering the park does not freeze on the first frame
async function warmupRender() {
    if (!renderingPaused) return
    renderer.shadowMap.needsUpdate = true

    // Temporarily enable all ChunkLOD levels so every tree/bush/grass LOD uploads its GPU buffers before entering
    const lods = []
    scene.traverse((o) => {
        if (o instanceof ChunkLOD) {
            lods.push(o)
            for (const lvl of o.levels) lvl.object.visible = true
        }
    })

    if (renderer.compileAsync) {
        await renderer.compileAsync(scene, camera).catch(() => {})
    }
    if (renderingPaused) {
        const savedGodRays = godRaysPass.enabled
        godRaysPass.enabled = true
        composer.render()
        godRaysPass.enabled = savedGodRays
        renderer.render(scene, camera)
    }

    for (const lod of lods) lod.update(camera)
}

async function finishLoading() {
    if (loadState.done) return
    loadState.done = true
    parkUI.setLoadProgress(0.9, 'Menyiapkan tampilan…')
    // let the bar repaint before the heavy shader compile blocks the page
    await new Promise((resolve) => setTimeout(resolve, 60))
    await warmupRender().catch(() => {})
    parkUI.setReady()
}
// safety net: never keep the visitor stuck on the loading card (slow network, a file that never answers)
setTimeout(() => {
    if (!loadState.done) finishLoading()
}, 60000)

park.vegetation.addEventListener('loaded', () => {
    renderer.shadowMap.needsUpdate = true
    scheduleWarmupRender(120)
})
park.trees.addEventListener('loaded', () => {
    renderer.shadowMap.needsUpdate = true
    scheduleWarmupRender(120)
})
park.monument.addEventListener('loaded', () => {
    renderer.shadowMap.needsUpdate = true
    scheduleWarmupRender(120)
})
// Pre-render the base scene during the 1s pause (2.4s-3.4s) after welcome text finishes animating
scheduleWarmupRender(2450)

applyTimeOfDay(timeOfDay.hour)
updateEnvironment()

// 4K still from the same angle as the reference photo: standing in front of the plaza steps,
// left of centre, looking across at the sign. The live view is restored afterwards.
function takePhoto() {
    const w = 3840
    const h = 2160
    const saved = {
        pos: camera.position.clone(),
        quat: camera.quaternion.clone(),
        fov: camera.fov,
        aspect: camera.aspect,
        pixelRatio: renderer.getPixelRatio(),
        controls: controls.enabled
    }
    controls.enabled = false
    camera.position.set(-7.5, 1.6, 6.5)
    camera.lookAt(1.5, 1.9, -2.4)
    camera.fov = 55
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false) // false: keep the on-page canvas size, only the buffer grows
    const savedAo = aoPass.enabled
    aoPass.enabled = true
    composer.setPixelRatio(1)
    composer.setSize(w, h)
    if (aoPass.enabled || bloomPass.enabled) {
        composer.render()
    } else {
        renderer.render(scene, camera)
    }
    aoPass.enabled = savedAo
    renderer.domElement.toBlob((blob) => {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = 'infinits-park-4k.png'
        link.click()
        URL.revokeObjectURL(link.href)
    }, 'image/png')

    camera.position.copy(saved.pos)
    camera.quaternion.copy(saved.quat)
    camera.fov = saved.fov
    camera.aspect = saved.aspect
    camera.updateProjectionMatrix()
    const restoreSize = getViewportSize()
    renderer.setPixelRatio(saved.pixelRatio)
    renderer.setSize(restoreSize.width, restoreSize.height)
    composer.setPixelRatio(saved.pixelRatio)
    composer.setSize(restoreSize.width, restoreSize.height)
    controls.enabled = saved.controls
}

// simplify mode for slow GPUs: swaps the heavy caustics/fresnel water shader for a plain glossy surface,
// turns off sun shadows, ambient occlusion, bloom and god-rays, and pins the time to noon.
// Lights stay on. Unticking restores the normal time and effects.
function setSimplifyMode(on) {
    simplify.on = on
    timeOfDay.hour = on ? 12 : simplify.normalHour
    applyTimeOfDay(timeOfDay.hour)
    updateEnvironment()
    park.setSimpleWater(on)
    sunLight.castShadow = !on
    renderer.shadowMap.needsUpdate = true
    aoPass.enabled = false
    bloomPass.enabled = false
    godRaysPass.enabled = false

    const targetDpr = on ? MIN_DPR : Math.min(window.devicePixelRatio, MAX_DPR)
    if (currentDpr !== targetDpr) {
        currentDpr = targetDpr
        const { width, height } = getViewportSize()
        applyViewportSize(width, height, currentDpr)
    }
}

// MSAA target: the composer otherwise drops the canvas antialiasing
const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(initSize.width, initSize.height, { type: THREE.HalfFloatType, samples: 2 })
)
composer.addPass(new RenderPass(scene, camera))
const aoPass = new GTAOPass(scene, camera, initSize.width, initSize.height)
aoPass.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 8 })
aoPass.enabled = false // off by default for high FPS; toggleable via GUI or enabled in 4K photo
let noAOMeshes = []
function refreshNoAOCache() {
    noAOMeshes = []
    scene.traverse((o) => {
        if (o.userData.noAO) noAOMeshes.push(o)
    })
}
refreshNoAOCache()
park.vegetation.addEventListener('loaded', refreshNoAOCache)
park.trees.addEventListener('loaded', refreshNoAOCache)
// alpha-tested leaves (userData.noAO) would be drawn as solid quads in GTAO's normal/depth pass
// and smear AO squares onto the sky. shortcut: patches a private GTAOPass method, recheck on three upgrades
const hideFromAO = aoPass._overrideVisibility.bind(aoPass)
aoPass._overrideVisibility = function () {
    hideFromAO()
    for (let i = 0; i < noAOMeshes.length; i++) {
        const o = noAOMeshes[i]
        if (o.visible) {
            o.visible = false
            this._visibilityCache.push(o)
        }
    }
}
composer.addPass(aoPass)
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.floor(initSize.width / 2), Math.floor(initSize.height / 2)),
    0.04,
    0.25,
    1.1
)
bloomPass.enabled = false
composer.addPass(bloomPass)
const smaaPass = new SMAAPass(initSize.width * currentDpr, initSize.height * currentDpr)
smaaPass.enabled = false
composer.addPass(smaaPass)

// Screen-space volumetric sun god-rays (crepuscular shafts + crisp object silhouettes against the sun)
const godRaysPass = new ShaderPass({
    uniforms: {
        tDiffuse: { value: null },
        uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
        uIntensity: { value: 0.0 },
        uRayColor: { value: new THREE.Color(0xffc982) }
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uSunScreenPos;
        uniform float uIntensity;
        uniform vec3 uRayColor;
        varying vec2 vUv;

        void main() {
            vec4 baseColor = texture2D(tDiffuse, vUv);
            if (uIntensity <= 0.001) {
                gl_FragColor = baseColor;
                return;
            }

            const int SAMPLES = 28;
            vec2 deltaUv = (vUv - uSunScreenPos) * (0.88 / float(SAMPLES));
            vec2 coord = vUv;
            float decay = 1.0;
            float accum = 0.0;

            for (int i = 0; i < SAMPLES; i++) {
                coord -= deltaUv;
                vec2 clampedCoord = clamp(coord, 0.001, 0.999);
                vec3 samp = texture2D(tDiffuse, clampedCoord).rgb;
                float lum = dot(samp, vec3(0.2126, 0.7152, 0.0722));
                // Only bright sky/sunlight gaps scatter rays; dark silhouetted trunks & leaves block them
                float bright = smoothstep(0.62, 1.45, lum);
                accum += bright * decay;
                decay *= 0.94;
            }

            float distToSun = length(vUv - uSunScreenPos);
            float radialFalloff = smoothstep(1.15, 0.0, distToSun);
            float rays = (accum / float(SAMPLES)) * radialFalloff * uIntensity;

            gl_FragColor = vec4(baseColor.rgb + uRayColor * rays * 1.45, baseColor.a);
        }
    `
})
godRaysPass.enabled = false
composer.addPass(godRaysPass)
composer.addPass(new OutputPass())
composer.setPixelRatio(currentDpr)
composer.setSize(initSize.width, initSize.height)

const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 1.85 * PARK_SCALE, -2.2 * PARK_SCALE)
controls.enableDamping = false // camera moves only while the mouse moves, no glide after release

function setOrbitControlsLimits() {
    controls.minDistance = 1.5
    controls.maxDistance = 400 * PARK_SCALE
    controls.enableRotate = true
    controls.enableZoom = true
    controls.enablePan = true
    controls.rotateSpeed = 1.2
    controls.zoomSpeed = 2.0
    controls.panSpeed = 2.2
    controls.screenSpacePanning = true
    controls.keyPanSpeed = 45
    controls.maxPolarAngle = Math.PI / 2 - 0.01
}

// Fast free-fly movement in God mode: WASD / Arrows move, Space/Q up, C down, Shift turbo boost
const flyKeys = new Set()
const flyForward = new THREE.Vector3()
const flyRight = new THREE.Vector3()
const flyMove = new THREE.Vector3()

function cancelIntroAndEnableControls() {
    if (!controls.enabled && viewState.mode === 'web') {
        TWEEN.removeAll()
        controls.enabled = true
        setOrbitControlsLimits()
    }
}

window.addEventListener('keydown', (e) => {
    if (viewState.mode !== 'web') return
    const code = e.code
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyQ', 'KeyC', 'ShiftLeft', 'ShiftRight'].includes(code)) {
        cancelIntroAndEnableControls()
        flyKeys.add(code)
    }
})
window.addEventListener('keyup', (e) => {
    flyKeys.delete(e.code)
})
window.addEventListener('blur', () => flyKeys.clear())
renderer.domElement.addEventListener('pointerdown', cancelIntroAndEnableControls)

function updateFreeFly(dt) {
    if (!controls.enabled || flyKeys.size === 0) return
    const speed = (flyKeys.has('ShiftLeft') || flyKeys.has('ShiftRight') ? 55 : 22) * dt

    camera.getWorldDirection(flyForward)
    flyForward.y = 0
    if (flyForward.lengthSq() > 0) flyForward.normalize()
    flyRight.crossVectors(flyForward, camera.up).normalize()

    flyMove.set(0, 0, 0)
    if (flyKeys.has('KeyW') || flyKeys.has('ArrowUp')) flyMove.add(flyForward)
    if (flyKeys.has('KeyS') || flyKeys.has('ArrowDown')) flyMove.sub(flyForward)
    if (flyKeys.has('KeyD') || flyKeys.has('ArrowRight')) flyMove.add(flyRight)
    if (flyKeys.has('KeyA') || flyKeys.has('ArrowLeft')) flyMove.sub(flyRight)
    if (flyKeys.has('Space') || flyKeys.has('KeyQ')) flyMove.y += 1
    if (flyKeys.has('KeyC')) flyMove.y -= 1

    if (flyMove.lengthSq() > 0) {
        flyMove.normalize().multiplyScalar(speed)
        camera.position.add(flyMove)
        controls.target.add(flyMove)
        if (camera.position.y < 0.5) {
            const lift = 0.5 - camera.position.y
            camera.position.y += lift
            controls.target.y += lift
        }
    }
}

function introAnimation() {
    controls.enabled = false

    new TWEEN.Tween(camera.position, true)
        .to(
            {
                x: 0.15 * PARK_SCALE,
                y: 2.35 * PARK_SCALE,
                z: 11.4 * PARK_SCALE
            },
            2800
        )
        .delay(400)
        .easing(TWEEN.Easing.Quartic.InOut)
        .start()
        .onComplete(function () {
            controls.enabled = viewState.mode === 'web'
            setOrbitControlsLimits()
            TWEEN.remove(this)
        })
}

// Start directly in Minecraft First-Person mode (press V or click button to switch to Orbit)

// --- camera modes: God (orbit/pan) and Walk (first person along the lake path) ---
park.group.updateMatrixWorld(true) // ground rays need world matrices before the first render
park.walk.start.multiplyScalar(PARK_SCALE)
const walk = createWalkControls({
    camera,
    domElement: renderer.domElement,
    ...park.walk,
    onStep: (surface, sprinting) => audio.playStep(surface, sprinting)
})
const walkHint = document.createElement('div')
walkHint.textContent = 'Klik di dalam frame untuk lihat sekitar · WASD jalan/berenang · Space lompat/naik · C menyelam · Shift lari · V ganti mode · ESC lepas kursor'
Object.assign(walkHint.style, {
    position: 'absolute',
    bottom: '14px',
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '6px 12px',
    borderRadius: '8px',
    background: 'rgba(0,0,0,0.55)',
    color: '#fff',
    fontFamily: 'system-ui, sans-serif',
    fontSize: '12px',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    display: 'none'
})
container.appendChild(walkHint)


const crosshair = document.createElement('div')
crosshair.textContent = '+'
Object.assign(crosshair.style, {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    color: 'rgba(255, 255, 255, 0.88)',
    fontFamily: 'monospace',
    fontSize: '22px',
    fontWeight: '700',
    textShadow: '0 1px 3px rgba(0, 0, 0, 0.85)',
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex: '1000'
})
container.appendChild(crosshair)

function focusLocation(loc, duration = 1150) {
    if (viewState.mode !== 'web') {
        setViewMode('web', { initial: true })
    }
    TWEEN.removeAll()
    controls.enabled = false

    const endCam = {
        x: loc.cam[0] * PARK_SCALE,
        y: loc.cam[1] * PARK_SCALE,
        z: loc.cam[2] * PARK_SCALE
    }
    const endTarget = {
        x: loc.target[0] * PARK_SCALE,
        y: loc.target[1] * PARK_SCALE,
        z: loc.target[2] * PARK_SCALE
    }

    if (duration <= 0) {
        camera.position.set(endCam.x, endCam.y, endCam.z)
        controls.target.set(endTarget.x, endTarget.y, endTarget.z)
        setOrbitControlsLimits()
        controls.enabled = true
        controls.update()
        return
    }

    new TWEEN.Tween(camera.position, true)
        .to(endCam, duration)
        .easing(TWEEN.Easing.Quartic.InOut)
        .start()

    new TWEEN.Tween(controls.target, true)
        .to(endTarget, duration)
        .easing(TWEEN.Easing.Quartic.InOut)
        .onUpdate(() => camera.lookAt(controls.target))
        .onComplete(() => {
            camera.lookAt(controls.target)
            setOrbitControlsLimits()
            controls.enabled = true
            controls.update()
        })
        .start()
}

// --- clickable places (web mode): click a dock, the amphitheater, a monument... to fly the camera there ---
// No markers in the scene: on hover the object glows slightly brighter and the cursor turns into a hand.
// The glow swaps each mesh's material for a brighter clone (same shader program, so nothing recompiles);
// the shared original material stays untouched for every other object that uses it.
const hotspotRay = new THREE.Raycaster()
const hotspotPointer = new THREE.Vector2()
const hotspotTargets = park.hotspots.flatMap((h) => h.objects)
const hotspotByObject = new Map()
for (const h of park.hotspots) for (const o of h.objects) hotspotByObject.set(o, h)
let hoveredHotspot = null
let hoverPending = null
let pressInfo = null

function pickHotspot(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect()
    hotspotPointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    hotspotRay.setFromCamera(hotspotPointer, camera)
    for (const hit of hotspotRay.intersectObjects(hotspotTargets, true)) {
        // skip only the water variant that is switched off (normal vs "Hemat GPU" water). Other hidden meshes
        // are fine: mergeStatic.js hides the original parts and lets them answer rays for the merged mesh.
        if (hotspotByObject.has(hit.object) && !hit.object.visible) continue
        for (let o = hit.object; o; o = o.parent) {
            const h = hotspotByObject.get(o)
            if (h) return h
        }
    }
    return null
}

const HOVER_GLOW = new THREE.Color(0.055, 0.055, 0.048)
const glowSwaps = [] // [mesh, original material]

function brighterClone(mat) {
    if (!mat || !mat.emissive) return mat // unlit / custom shader materials stay as they are
    const c = mat.clone()
    c.emissive.multiplyScalar(mat.emissiveIntensity ?? 1).add(HOVER_GLOW)
    c.emissiveIntensity = 1
    return c
}

function clearHoverGlow() {
    for (const [mesh, original] of glowSwaps) {
        const glow = mesh.material
        mesh.material = original
        for (const m of Array.isArray(glow) ? glow : [glow]) if (m && !m.__isOriginal) m.dispose()
    }
    glowSwaps.length = 0
}

function applyHoverGlow(objects) {
    for (const root of objects) {
        root.traverse((o) => {
            if (!o.isMesh || !o.visible || !o.material) return
            const original = o.material
            for (const m of Array.isArray(original) ? original : [original]) m.__isOriginal = true
            o.material = Array.isArray(original) ? original.map(brighterClone) : brighterClone(original)
            glowSwaps.push([o, original])
        })
    }
}

function setHoveredHotspot(h) {
    if (h === hoveredHotspot) return
    clearHoverGlow()
    hoveredHotspot = h
    if (h && h.glow !== false) applyHoverGlow(h.objects)
    renderer.domElement.style.cursor = h ? 'pointer' : ''
}

renderer.domElement.addEventListener('pointermove', (e) => {
    if (viewState.mode !== 'web' || renderingPaused || e.buttons !== 0) {
        if (e.buttons === 0) setHoveredHotspot(null)
        return
    }
    // raycasting the merged meshes is cheap, but not every mouse event: once per animation frame is enough
    if (hoverPending) return
    hoverPending = requestAnimationFrame(() => {
        hoverPending = null
        setHoveredHotspot(pickHotspot(e.clientX, e.clientY))
    })
})
renderer.domElement.addEventListener('pointerleave', () => setHoveredHotspot(null))
renderer.domElement.addEventListener('pointerdown', (e) => {
    pressInfo = e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null
    setHoveredHotspot(null) // no outline while orbiting
})
renderer.domElement.addEventListener('pointerup', (e) => {
    const press = pressInfo
    pressInfo = null
    if (!press || viewState.mode !== 'web' || renderingPaused) return
    // a drag (orbit / pan) is not a click
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5 || performance.now() - press.t > 400) return
    const h = pickHotspot(e.clientX, e.clientY)
    if (!h) return
    const loc = PARK_LOCATIONS.find((l) => l.id === h.id)
    if (!loc) return
    parkUI.setActiveLocation(loc.id)
    focusLocation(loc, 1150)
})

window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyV') {
        setViewMode(viewState.mode === 'walk' ? 'web' : 'walk')
    }
})

function setViewMode(mode, { fromWelcome = false, initial = false } = {}) {
    if (fromWelcome) renderingPaused = false
    audio.start() // first click on the welcome card unlocks sound in the browser
    viewState.mode = mode
    setHoveredHotspot(null)
    if (mode === 'walk') {
        TWEEN.removeAll()
        controls.enabled = false
        camera.fov = 70
        camera.updateProjectionMatrix()
        walk.enable()
        if (fromWelcome) renderFrame()
    } else {
        walk.disable()
        camera.fov = 44
        camera.updateProjectionMatrix()
        setOrbitControlsLimits()
        controls.enabled = true
        parkUI.setActiveLocation('default')
        if (initial) {
            camera.position.set(32 * PARK_SCALE, 34 * PARK_SCALE, 42 * PARK_SCALE)
            controls.target.set(0, 1.5 * PARK_SCALE, -26 * PARK_SCALE)
            controls.update()
        } else if (fromWelcome) {
            camera.position.set(32 * PARK_SCALE, 34 * PARK_SCALE, 42 * PARK_SCALE)
            controls.target.set(0, 1.5 * PARK_SCALE, -26 * PARK_SCALE)
            controls.update()
            focusLocation(PARK_LOCATIONS[0], 1500)
        } else {
            focusLocation(PARK_LOCATIONS[0], 0)
        }
    }
    walkHint.style.display = mode === 'walk' ? 'block' : 'none'
    crosshair.style.display = mode === 'walk' ? 'block' : 'none'
    parkUI.setMode(mode)
}

setViewMode('web', { initial: true })

function applyViewportSize(width, height, dpr) {
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height)
    composer.setPixelRatio(dpr)
    composer.setSize(width, height)
    bloomPass.resolution.set(Math.floor(width / 2), Math.floor(height / 2))
    smaaPass.setSize(Math.floor(width * dpr), Math.floor(height * dpr))
}

function handleViewportResize() {
    const { width, height } = getViewportSize()
    camera.aspect = width / height
    camera.updateProjectionMatrix()

    const maxAllowed = Math.min(window.devicePixelRatio, MAX_DPR)
    currentDpr = THREE.MathUtils.clamp(currentDpr, MIN_DPR, maxAllowed)
    applyViewportSize(width, height, currentDpr)
}

window.addEventListener('resize', handleViewportResize)
new ResizeObserver(handleViewportResize).observe(container)

function exportParkToGLB() {
    const exporter = new GLTFExporter()
    exporter.parse(
        park.group,
        (result) => {
            const blob = new Blob([result], { type: 'model/gltf-binary' })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = 'infinits-park.glb'
            link.click()
            URL.revokeObjectURL(url)
        },
        (err) => {
            console.error('GLB export failed:', err)
        },
        { binary: true }
    )
}

// const exportBtn = document.createElement('button')
// exportBtn.textContent = 'Export .GLB (Blender)'
// Object.assign(exportBtn.style, {
//     position: 'fixed',
//     top: '14px',
//     right: '14px',
//     zIndex: '1000',
//     padding: '8px 14px',
//     borderRadius: '8px',
//     border: 'none',
//     background: '#0c63d6',
//     color: '#ffffff',
//     fontFamily: 'system-ui, sans-serif',
//     fontSize: '13px',
//     fontWeight: '600',
//     cursor: 'pointer',
//     boxShadow: '0 2px 8px rgba(0,0,0,0.25)'
// })
// exportBtn.addEventListener('click', exportParkToGLB)
// document.body.appendChild(exportBtn)

window.addEventListener('keydown', (e) => {
    // E sits next to WASD, so only export from God mode
    if ((e.key === 'e' || e.key === 'E') && viewState.mode === 'god') {
        exportParkToGLB()
    }
})

const clock = new THREE.Clock()

// cheap eye adaptation: exposure drops when looking toward the sun and recovers when looking away.
// shortcut: uses view direction, not measured scene luminance; upgrade to a luminance-based pass if needed
const baseExposure = renderer.toneMappingExposure
const viewDir = new THREE.Vector3()
const sunDir = new THREE.Vector3()
const sunProj = new THREE.Vector3()
let lastElapsed = 0

// Adaptive pixel ratio with hysteresis & cooldown so DPR never ping-pongs every second
let fpsFrames = 0
let fpsAccum = 0
let stableHighWindows = 0
let dprCooldownUntil = 0
const FPS_WINDOW_SEC = 2.0
const DPR_STEP = 0.25

function updateAdaptiveQuality(dt) {
    if (simplify.on || TWEEN.getAll().length > 0) {
        fpsFrames = 0
        fpsAccum = 0
        return
    }
    fpsFrames++
    fpsAccum += dt
    if (fpsAccum < FPS_WINDOW_SEC) return

    const avgFps = fpsFrames / fpsAccum
    fpsFrames = 0
    fpsAccum = 0

    const now = performance.now()
    const maxAllowed = Math.min(window.devicePixelRatio, MAX_DPR)
    let nextDpr = currentDpr

    if (avgFps < 46 && currentDpr > MIN_DPR) {
        nextDpr = Math.max(MIN_DPR, Math.round((currentDpr - DPR_STEP) * 4) / 4)
        stableHighWindows = 0
        dprCooldownUntil = now + 12000
    } else if (avgFps >= 59.5 && currentDpr < maxAllowed && now >= dprCooldownUntil) {
        stableHighWindows++
        if (stableHighWindows >= 3) {
            nextDpr = Math.min(maxAllowed, Math.round((currentDpr + DPR_STEP) * 4) / 4)
            stableHighWindows = 0
            dprCooldownUntil = now + 12000
        }
    } else {
        stableHighWindows = 0
    }

    if (nextDpr !== currentDpr) {
        currentDpr = nextDpr
        const { width, height } = getViewportSize()
        applyViewportSize(width, height, currentDpr)
    }
}

// perf probe for profiling in the browser console: window.__perf.info(), window.__perf.fps
const perf = { fps: 0, frameMs: 0, frames: 0, t0: performance.now() }
window.__perf = {
    renderer,
    scene,
    camera,
    composer,
    get fps() {
        return perf.fps
    },
    get frameMs() {
        return perf.frameMs
    },
    get dpr() {
        return currentDpr
    },
    info() {
        const r = renderer.info.render
        const m = renderer.info.memory
        return { calls: r.calls, triangles: r.triangles, geometries: m.geometries, textures: m.textures, programs: renderer.info.programs.length }
    },
    // GPU-synchronous benchmark from fixed viewpoints; works even when the tab is in the background
    // (rAF is throttled there, so the live fps reading is not reliable). Usage: __perf.bench()
    bench(frames = 8) {
        const gl = renderer.getContext()
        const saved = { pos: camera.position.clone(), quat: camera.quaternion.clone() }
        const views = {
            walkStart: [[-4, 2.6, 8.3], [-3.2, 2.6, -5]],
            lakeWalk: [[-10, 2.6, -60], [0, 2.4, -90]],
            treesLawn: [[30, 2.6, -30], [0, 2, -80]],
            godOverview: [[40, 90, 60], [0, 0, -80]]
        }
        const out = {}
        // gl.finish() returns early in Chrome/ANGLE; a 1-pixel readPixels really waits for the GPU
        const px = new Uint8Array(4)
        const waitGpu = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        for (const [name, [pos, look]] of Object.entries(views)) {
            camera.position.set(...pos)
            camera.lookAt(...look)
            camera.updateMatrixWorld()
            updateLocalLights()
            renderer.render(scene, camera) // warm-up: LOD levels and programs settle
            waitGpu()
            renderer.info.reset()
            // fastest frame of the run: the GPU timing is noisy (other tabs, clocks), the minimum is stable
            let cpu = 0
            let ms = Infinity
            for (let i = 0; i < frames; i++) {
                const c0 = performance.now()
                renderer.render(scene, camera)
                cpu += performance.now() - c0
                waitGpu()
                ms = Math.min(ms, performance.now() - c0)
            }
            const r = renderer.info.render
            out[name] = {
                ms: +ms.toFixed(1),
                cpuMs: +(cpu / frames).toFixed(1),
                fps: Math.round(1000 / ms),
                calls: Math.round(r.calls / frames),
                triangles: Math.round(r.triangles / frames)
            }
        }
        camera.position.copy(saved.pos)
        camera.quaternion.copy(saved.quat)
        updateLocalLights()
        const { width, height } = getViewportSize()
        out.viewport = `${width}x${height} @ dpr ${renderer.getPixelRatio()}`
        console.table(out)
        return out
    }
}
renderer.info.autoReset = false

// on-screen stats for checking performance in the browser: key P, or open the page with ?stats
const statsBox = document.createElement('div')
Object.assign(statsBox.style, {
    position: 'absolute',
    top: '14px',
    left: '14px',
    zIndex: '1001',
    padding: '6px 10px',
    borderRadius: '6px',
    background: 'rgba(0,0,0,0.6)',
    color: '#9f9',
    font: '12px/1.45 monospace',
    whiteSpace: 'pre',
    pointerEvents: 'none',
    display: 'none'
})
container.appendChild(statsBox)
const statsView = { show: new URLSearchParams(window.location.search).has('stats') }
function setStatsVisible(on) {
    statsView.show = on
    statsBox.style.display = on ? 'block' : 'none'
}
setStatsVisible(statsView.show)
window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') setStatsVisible(!statsView.show)
})
function updateStatsBox() {
    if (!statsView.show) return
    const r = renderer.info.render
    statsBox.textContent = [
        `FPS ${perf.fps.toFixed(0)}  (${perf.frameMs.toFixed(1)} ms)`,
        `draw calls ${r.calls}`,
        `triangles ${(r.triangles / 1e6).toFixed(2)} M`,
        `pixel ratio ${currentDpr.toFixed(2)}`,
        document.hidden ? '(tab hidden: FPS throttled)' : ''
    ]
        .filter(Boolean)
        .join('\n')
}

// one frame of the live view. With no screen effect active the composer is skipped (half-float MSAA
// target + copy passes). The static shadow map is re-rendered only on demand; for that one frame every
// chunk shows its shadow level so trees outside the current view distance still cast shadows.
function renderFrame() {
    updateLocalLights()
    ChunkLOD.forceShadowLevel = renderer.shadowMap.needsUpdate && sunLight.castShadow
    if (aoPass.enabled || bloomPass.enabled || godRaysPass.enabled || smaaPass.enabled) {
        composer.render()
    } else {
        renderer.render(scene, camera)
    }
    ChunkLOD.forceShadowLevel = false
}

function renderLoop() {
    perf.frames++
    const now = performance.now()
    if (now - perf.t0 >= 1000) {
        perf.fps = (perf.frames * 1000) / (now - perf.t0)
        perf.frameMs = (now - perf.t0) / perf.frames
        perf.frames = 0
        perf.t0 = now
        updateStatsBox() // shows the previous frame's counters, refreshed once per second
    }
    renderer.info.reset() // counters cover exactly one frame (autoReset is off so they include the shadow pass)
    const elapsed = clock.getElapsedTime()
    const dt = Math.min(0.1, elapsed - lastElapsed)
    lastElapsed = elapsed

    if (renderingPaused) {
        requestAnimationFrame(renderLoop)
        return
    }

    updateAdaptiveQuality(dt)

    camera.getWorldDirection(viewDir)
    sunDir.copy(sunPosition).normalize()
    const sunDot = viewDir.dot(sunDir)
    const facingSun = THREE.MathUtils.smoothstep(sunDot, 0.4, 0.95)
    const targetExposure = baseExposure * THREE.MathUtils.lerp(1, 0.86, facingSun)
    renderer.toneMappingExposure += (targetExposure - renderer.toneMappingExposure) * (1 - Math.exp(-dt * 2.5))

    // Update volumetric sun god-rays pass only when looking toward the sun (never in simplify mode or at night)
    if (sunDot > 0.08 && !simplify.on && sky.visible) {
        sunProj.copy(camera.position).addScaledVector(sunDir, 2000).project(camera)
        godRaysPass.uniforms.uSunScreenPos.value.set(sunProj.x * 0.5 + 0.5, sunProj.y * 0.5 + 0.5)
        godRaysPass.uniforms.uIntensity.value = THREE.MathUtils.smoothstep(sunDot, 0.08, 0.72) * 0.62
        godRaysPass.uniforms.uRayColor.value.copy(sunLight.color).lerp(new THREE.Color(0xffe0a8), 0.35)
        godRaysPass.enabled = true
    } else {
        godRaysPass.enabled = false
        godRaysPass.uniforms.uIntensity.value = 0.0
    }

    TWEEN.update()
    if (walk.enabled) walk.update(dt)
    audio.setSwimming(walk.inWater, walk.moving)
    if (!walk.enabled) {
        updateFreeFly(dt)
        controls.update()
    }
    park.update(elapsed)
    skyUniforms['time'].value = elapsed

    renderFrame()
    requestAnimationFrame(renderLoop)
}

renderLoop()
