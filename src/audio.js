import * as THREE from 'three'

// Park audio: looping ambience (day / dusk, crossfaded by time of day) and walk-mode SFX
// (footsteps on paving or grass, splashing while swimming). Everything runs on one Web Audio graph:
//   ambience sources -> ambienceGain -+
//   step / swim sources -> sfxGain ---+-> master -> speakers
// Files are loaded with THREE.AudioLoader, so they are counted by THREE.DefaultLoadingManager (loading bar).

const SOUND_DIR = '/sounds/'

// Each step file is one ~5 s recording of several footsteps. These are the single steps inside it:
// [start (s), duration (s), gain that evens out loud and soft steps]
const STEP_SLICES = {
    paving: [
        [0.244, 0.44, 1.64], [0.768, 0.44, 2.14], [1.307, 0.44, 4.0], [1.846, 0.44, 3.13],
        [2.345, 0.44, 1.93], [2.878, 0.44, 3.39], [3.412, 0.44, 1.84], [3.976, 0.44, 2.04],
        [4.495, 0.44, 2.21], [4.994, 0.44, 1.38], [5.497, 0.432, 1.97]
    ],
    grass: [
        [0.125, 0.44, 2.07], [0.778, 0.44, 1.51], [1.397, 0.344, 1.48], [1.751, 0.44, 0.61],
        [2.365, 0.314, 1.74], [2.689, 0.329, 0.55], [3.028, 0.344, 1.35], [3.382, 0.334, 0.57],
        [3.726, 0.319, 3.47], [4.056, 0.44, 0.78]
    ]
}

const STORAGE_KEY = 'park-audio-volume'
const DEFAULT_VOLUME = { ambience: 0.6, sfx: 0.7 }
const DUSK_HOUR = 16.0

function loadVolume() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
        if (saved && typeof saved.ambience === 'number' && typeof saved.sfx === 'number') return saved
    } catch {
        // ignore broken or blocked storage
    }
    return { ...DEFAULT_VOLUME }
}

export function createParkAudio() {
    const ctx = THREE.AudioContext.getContext()
    const master = ctx.createGain()
    master.connect(ctx.destination)

    const volume = loadVolume()
    const ambienceGain = ctx.createGain()
    const sfxGain = ctx.createGain()
    ambienceGain.gain.value = volume.ambience
    sfxGain.gain.value = volume.sfx
    ambienceGain.connect(master)
    sfxGain.connect(master)

    // day and dusk each have their own gain so they can crossfade
    const dayGain = ctx.createGain()
    const duskGain = ctx.createGain()
    dayGain.gain.value = 0
    duskGain.gain.value = 0
    dayGain.connect(ambienceGain)
    duskGain.connect(ambienceGain)

    // swim loop is always playing once started; its gain is raised only while swimming and moving
    const swimGain = ctx.createGain()
    swimGain.gain.value = 0
    swimGain.connect(sfxGain)

    const buffers = {}
    const loader = new THREE.AudioLoader()
    const files = {
        day: 'ambience_day.mp3',
        dusk: 'ambience_dusk.mp3',
        paving: 'step_paving.mp3',
        grass: 'step_grass.mp3',
        swim: 'swim.mp3'
    }
    for (const [key, file] of Object.entries(files)) {
        loader.load(
            SOUND_DIR + file,
            (buffer) => {
                buffers[key] = buffer
                if (started) startLoops()
            },
            undefined,
            (err) => console.warn(`[audio] gagal memuat ${file}`, err)
        )
    }

    let started = false
    const loops = {}
    let isDusk = false
    let lastSlice = { paving: -1, grass: -1 }
    let swimTarget = 0

    function startLoop(key, destination) {
        if (loops[key] || !buffers[key]) return
        const src = ctx.createBufferSource()
        src.buffer = buffers[key]
        src.loop = true
        src.connect(destination)
        // start each loop at a random point so day/dusk never sound identical after a refresh
        src.start(0, Math.random() * buffers[key].duration)
        loops[key] = src
    }

    function startLoops() {
        startLoop('day', dayGain)
        startLoop('dusk', duskGain)
        startLoop('swim', swimGain)
    }

    function rampTo(param, value, seconds) {
        const now = ctx.currentTime
        param.cancelScheduledValues(now)
        param.setValueAtTime(param.value, now)
        param.linearRampToValueAtTime(value, now + seconds)
    }

    function applyAmbienceMix(seconds) {
        rampTo(dayGain.gain, isDusk ? 0 : 1, seconds)
        rampTo(duskGain.gain, isDusk ? 1 : 0, seconds)
    }

    function saveVolume() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(volume))
        } catch {
            // storage can be unavailable (private mode); volume then lasts for this visit only
        }
    }

    return {
        // Browsers only allow sound after a user gesture: call this from a click (welcome buttons).
        start() {
            if (ctx.state === 'suspended') ctx.resume()
            if (started) return
            started = true
            startLoops()
            applyAmbienceMix(1.5)
        },
        setTimeOfDay(hour) {
            const dusk = hour >= DUSK_HOUR
            if (dusk === isDusk && started) return
            isDusk = dusk
            if (started) applyAmbienceMix(2.5)
        },
        get volume() {
            return { ...volume }
        },
        setAmbienceVolume(v) {
            volume.ambience = v
            rampTo(ambienceGain.gain, v, 0.08)
            saveVolume()
        },
        setSfxVolume(v) {
            volume.sfx = v
            rampTo(sfxGain.gain, v, 0.08)
            saveVolume()
        },
        // one footstep; surface is 'paving' or 'grass'
        playStep(surface, sprinting = false) {
            if (!started) return
            const buffer = buffers[surface]
            const slices = STEP_SLICES[surface]
            if (!buffer || !slices) return
            // random slice, never the same one twice in a row
            let i = Math.floor(Math.random() * slices.length)
            if (i === lastSlice[surface]) i = (i + 1) % slices.length
            lastSlice[surface] = i
            const [offset, duration, gain] = slices[i]

            const src = ctx.createBufferSource()
            src.buffer = buffer
            src.playbackRate.value = 0.94 + Math.random() * 0.12 // small pitch change per step
            const g = ctx.createGain()
            const peak = gain * (sprinting ? 1.15 : 0.9)
            const now = ctx.currentTime
            g.gain.setValueAtTime(peak, now)
            g.gain.setValueAtTime(peak, now + duration * 0.7)
            g.gain.linearRampToValueAtTime(0, now + duration) // short fade so the cut never clicks
            src.connect(g).connect(sfxGain)
            src.start(now, offset, duration)
            src.onended = () => g.disconnect()
        },
        // called every frame in walk mode
        setSwimming(swimming, moving) {
            if (!started) return
            const target = swimming ? (moving ? 1 : 0.25) : 0
            if (target === swimTarget) return
            swimTarget = target
            const now = ctx.currentTime
            swimGain.gain.cancelScheduledValues(now)
            swimGain.gain.setValueAtTime(swimGain.gain.value, now)
            swimGain.gain.setTargetAtTime(target, now, 0.18)
        },
        stopSfx() {
            this.setSwimming(false, false)
        }
    }
}
