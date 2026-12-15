import * as THREE from 'three'

// Minecraft-style First-Person Controls:
// Click canvas for PointerLock mouse-look (or drag fallback), WASD/Arrows move, Shift sprint, Space jump, ESC unlock.
const MAX_STEP = 0.65
const BODY_RADIUS = 0.38
const GRAVITY = -16.5
const JUMP_SPEED = 6.2

export function createWalkControls({
    camera,
    domElement,
    walkables,
    obstacles,
    waterMesh = null,
    grassSurfaces = [],
    onStep = null,
    start,
    startDir,
    eyeHeight = 2.4
}) {
    const keys = new Set()
    const look = { yaw: 0, pitch: 0 }
    const feet = new THREE.Vector3()
    let eyeY = 0
    let velY = 0
    let grounded = true
    let swimming = false
    let enabled = false
    let dragging = false
    let bobPhase = 0
    let swimPhase = 0
    let stepIndex = 0 // a footstep sounds every half bob cycle (each foot)
    let moving = false
    let inWater = false
    const grassSet = new Set(grassSurfaces)

    const downRay = new THREE.Raycaster()
    downRay.ray.direction.set(0, -1, 0)
    const sideRay = new THREE.Raycaster()
    const forward = new THREE.Vector3()
    const right = new THREE.Vector3()
    const delta = new THREE.Vector3()

    const isLocked = () => document.pointerLockElement === domElement

    const groundAt = (x, z, fromY = 30) => {
        downRay.ray.origin.set(x, fromY, z)
        const hit = downRay.intersectObjects(walkables, true)[0]
        return hit ? hit.point.y : null
    }

    // 'grass' when the ground under the feet is the lawn / grassy lake bank, otherwise 'paving'
    // (paths, plaza, docks, playground and gym pads all count as hard ground)
    const surfaceUnderFeet = () => {
        downRay.ray.origin.set(feet.x, feet.y + 1.15, feet.z)
        const hit = downRay.intersectObjects(walkables, true)[0]
        return hit && grassSet.has(hit.object) ? 'grass' : 'paving'
    }

    const waterAt = (x, z) => {
        if (!waterMesh) return null
        downRay.ray.origin.set(x, 30, z)
        const hit = downRay.intersectObject(waterMesh, false)[0]
        return hit ? hit.point.y : null
    }

    const tryMove = (dx, dz, activeWaterY = null) => {
        const len = Math.hypot(dx, dz)
        if (len === 0) return null
        // Cast from just above step height so the player can walk under playground tower roofs while climbing stairs
        const castFromY = swimming && activeWaterY !== null ? Math.max(feet.y + 1.5, activeWaterY + 1.2) : feet.y + 1.15
        const y = groundAt(feet.x + dx, feet.z + dz, castFromY)
        if (y === null) return null
        // Allow stepping up smoothly when grounded, or climbing onto the shore/bank when swimming
        if (swimming) {
            if (y - feet.y > MAX_STEP + 0.55 && activeWaterY !== null && y > activeWaterY + 0.45) return null
        } else if (grounded && y - feet.y > MAX_STEP) {
            return null
        } else if (!grounded && y > feet.y + 0.35) {
            return null
        }
        const rayY = swimming && activeWaterY !== null ? Math.max(feet.y + 0.85, activeWaterY - 0.05) : feet.y + 0.85
        sideRay.ray.origin.set(feet.x, rayY, feet.z)
        sideRay.ray.direction.set(dx / len, 0, dz / len)
        sideRay.far = len + BODY_RADIUS
        if (sideRay.intersectObjects(obstacles, true).length) return null
        return y
    }

    const onKey = (e) => {
        if (!enabled) return
        const k = e.key.toLowerCase()
        if (e.type === 'keydown') {
            if (e.code === 'Space') {
                e.preventDefault()
                if (grounded && !swimming) {
                    velY = JUMP_SPEED
                    grounded = false
                }
            }
            keys.add(k)
        } else {
            keys.delete(k)
        }
    }

    const onDown = (e) => {
        if (!enabled || e.button !== 0) return
        dragging = true
        if (!isLocked() && domElement.requestPointerLock) {
            domElement.requestPointerLock()
        }
    }
    const onUp = () => {
        dragging = false
    }
    const onMove = (e) => {
        if (!enabled) return
        if (!isLocked() && !dragging) return
        const sens = isLocked() ? 0.0022 : 0.004
        look.yaw -= e.movementX * sens
        look.pitch = THREE.MathUtils.clamp(look.pitch - e.movementY * sens, -1.42, 1.42)
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointermove', onMove)

    const pressed = (...names) => names.some((n) => keys.has(n))

    const initGround = groundAt(start.x, start.z) ?? 0.3
    feet.set(start.x, initGround, start.z)
    look.yaw = Math.atan2(-startDir.x, -startDir.z)

    return {
        get enabled() {
            return enabled
        },
        get position() {
            return feet
        },
        // true while swimming or wading, and whether the player is pressing a move key (for the swim sound)
        get inWater() {
            return enabled && inWater
        },
        get moving() {
            return enabled && moving
        },
        enable() {
            enabled = true
            const g = groundAt(feet.x, feet.z)
            if (g !== null) feet.y = g
            eyeY = feet.y + eyeHeight
            velY = 0
            grounded = true
            look.pitch = -0.04
            camera.position.set(feet.x, eyeY, feet.z)
            camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ')
        },
        disable() {
            enabled = false
            moving = false
            keys.clear()
            dragging = false
            if (isLocked() && document.exitPointerLock) {
                document.exitPointerLock()
            }
        },
        update(dt) {
            if (!enabled) return
            forward.set(-Math.sin(look.yaw), 0, -Math.cos(look.yaw))
            right.set(-forward.z, 0, forward.x)

            const move = (pressed('w', 'arrowup') ? 1 : 0) - (pressed('s', 'arrowdown') ? 1 : 0)
            const strafe = (pressed('d', 'arrowright') ? 1 : 0) - (pressed('a', 'arrowleft') ? 1 : 0)
            const sprinting = keys.has('shift') && move > 0
            const waterY = waterAt(feet.x, feet.z)
            const castFromY = waterY !== null ? Math.max(feet.y + 1.15, waterY + 1.2) : feet.y + 1.15
            let floorY = groundAt(feet.x, feet.z, castFromY) ?? feet.y

            const surfaceFeetY = waterY !== null ? waterY - eyeHeight + 0.42 : -Infinity
            const inLakeDepth = waterY !== null && floorY < waterY - 0.55

            if (inLakeDepth && feet.y <= surfaceFeetY + 0.35) {
                if (!swimming) velY *= 0.25 // splash damping when entering water
                swimming = true
                grounded = false
            } else if (!inLakeDepth || (waterY !== null && feet.y > waterY + 0.15)) {
                swimming = false
            }

            const speed = swimming ? (sprinting ? 5.6 : 3.5) : (sprinting ? 9.5 : 4.8)

            delta.copy(forward).multiplyScalar(move).addScaledVector(right, strafe)
            moving = delta.lengthSq() > 0

            if (moving) {
                delta.normalize().multiplyScalar(speed * dt)
                let y = tryMove(delta.x, delta.z, waterY)
                if (y !== null) {
                    feet.x += delta.x
                    feet.z += delta.z
                    floorY = y
                } else if ((y = tryMove(delta.x, 0, waterY)) !== null) {
                    feet.x += delta.x
                    floorY = y
                } else if ((y = tryMove(0, delta.z, waterY)) !== null) {
                    feet.z += delta.z
                    floorY = y
                }
            }

            // Re-evaluate water after horizontal move
            const nextWaterY = waterAt(feet.x, feet.z)
            const nextSurfaceFeetY = nextWaterY !== null ? nextWaterY - eyeHeight + 0.42 : -Infinity
            const nextInLakeDepth = nextWaterY !== null && floorY < nextWaterY - 0.55

            if (swimming && nextInLakeDepth) {
                // Swimming buoyancy + Space (up) / C (dive)
                const swimUp = keys.has(' ')
                const diveDown = pressed('c', 'control')
                if (swimUp) {
                    velY += (3.6 - velY) * (1 - Math.exp(-dt * 8))
                } else if (diveDown) {
                    velY += (-3.2 - velY) * (1 - Math.exp(-dt * 8))
                } else {
                    const buoyancy = (nextSurfaceFeetY - feet.y) * 9.0
                    velY += buoyancy * dt
                    velY *= Math.exp(-dt * 5.0)
                }
                feet.y += velY * dt
                if (feet.y < floorY) {
                    feet.y = floorY
                    velY = Math.max(0, velY)
                }
                // Allow swimming right up onto shallow shore without getting stuck
                if (feet.y > nextSurfaceFeetY + 0.55 && !swimUp) {
                    feet.y = nextSurfaceFeetY + 0.55
                }
            } else {
                swimming = false
                // Gravity & jumping physics
                if (!grounded || feet.y > floorY + 0.05) {
                    grounded = false
                    velY += GRAVITY * dt
                    feet.y += velY * dt
                    if (feet.y <= floorY) {
                        const fallSpeed = -velY
                        feet.y = floorY
                        velY = 0
                        grounded = true
                        // landing from a jump or drop sounds like a step
                        if (fallSpeed > 3 && onStep && !inWater) onStep(surfaceUnderFeet(), true)
                    }
                } else {
                    feet.y = floorY
                    velY = 0
                }
            }

            const targetFov = sprinting && !swimming ? 76 : 70
            if (Math.abs(camera.fov - targetFov) > 0.05) {
                camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 10))
                camera.updateProjectionMatrix()
            }

            // Head bobbing on ground, or gentle water bobbing while swimming
            if (swimming) {
                swimPhase += dt * (moving ? 5.5 : 2.6)
            } else if (moving && grounded) {
                bobPhase += dt * (sprinting ? 13 : 8.5)
            }

            // shallow water (wading near the bank) sounds like swimming, not footsteps
            const waterNow = waterAt(feet.x, feet.z)
            inWater = swimming || (waterNow !== null && feet.y < waterNow - 0.05)

            const nextStep = Math.floor(bobPhase / Math.PI)
            if (nextStep !== stepIndex) {
                stepIndex = nextStep
                if (onStep && moving && grounded && !inWater) onStep(surfaceUnderFeet(), sprinting)
            }
            const bobY = swimming
                ? Math.sin(swimPhase) * (moving ? 0.05 : 0.032)
                : (moving && grounded ? Math.sin(bobPhase) * (sprinting ? 0.055 : 0.032) : 0)
            const bobX = swimming
                ? Math.cos(swimPhase * 0.5) * (moving ? 0.024 : 0.012)
                : (moving && grounded ? Math.cos(bobPhase * 0.5) * 0.018 : 0)

            eyeY += (feet.y + eyeHeight - eyeY) * (1 - Math.exp(-dt * (swimming ? 8 : 14)))
            camera.position.set(
                feet.x + right.x * bobX,
                eyeY + bobY,
                feet.z + right.z * bobX
            )
            camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ')
        }
    }
}
