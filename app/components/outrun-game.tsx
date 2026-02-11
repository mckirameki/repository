'use client'

import React, { useEffect, useRef, useState } from 'react'

type Segment = {
  curve: number
  y: number
}

type Obstacle = {
  lane: number
  z: number
  speed: number
  color: string
}

const ROAD_SEGMENTS = 220
const DRAW_DISTANCE = 130
const SEGMENT_LENGTH = 180
const MAX_SPEED = 340

const buildTrack = () => {
  const segments: Segment[] = []
  for (let i = 0; i < ROAD_SEGMENTS; i += 1) {
    const t = i / ROAD_SEGMENTS
    segments.push({
      curve: Math.sin(t * Math.PI * 8) * 1.35,
      y: Math.sin(t * Math.PI * 6) * 120,
    })
  }
  return segments
}

const makeTraffic = () => {
  const traffic: Obstacle[] = []
  for (let i = 0; i < 26; i += 1) {
    traffic.push({
      lane: [-0.85, -0.45, 0, 0.45, 0.85][i % 5],
      z: 1500 + i * 1450,
      speed: 120 + (i % 4) * 20,
      color: ['#facc15', '#60a5fa', '#fb7185', '#34d399'][i % 4],
    })
  }
  return traffic
}

const OutrunGame = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (!started)
      return

    const canvas = canvasRef.current
    if (!canvas)
      return

    const ctx = canvas.getContext('2d')
    if (!ctx)
      return

    const dpr = window.devicePixelRatio || 1
    const resize = () => {
      const width = Math.min(window.innerWidth * 0.95, 1100)
      const height = Math.min(window.innerHeight * 0.82, 680)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    const keys = { left: false, right: false, accelerate: false, brake: false }
    const track = buildTrack()
    const traffic = makeTraffic()

    let speed = 0
    let roadPosition = 0
    let playerX = 0
    let score = 0
    let last = performance.now()

    const onKey = (isDown: boolean) => (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a')
        keys.left = isDown
      if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd')
        keys.right = isDown
      if (event.key === 'ArrowUp' || event.key.toLowerCase() === 'w')
        keys.accelerate = isDown
      if (event.key === 'ArrowDown' || event.key.toLowerCase() === 's')
        keys.brake = isDown
    }

    const down = onKey(true)
    const up = onKey(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)

    const project = (x: number, y: number, z: number, cameraDepth: number, width: number, height: number) => {
      const scale = cameraDepth / z
      return {
        x: Math.round(width / 2 + scale * x * width / 2),
        y: Math.round(height / 2 - scale * y * height / 2),
        w: Math.round(scale * width * 0.64),
      }
    }

    const drawQuad = (x1: number, y1: number, w1: number, x2: number, y2: number, w2: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(x1 - w1, y1)
      ctx.lineTo(x2 - w2, y2)
      ctx.lineTo(x2 + w2, y2)
      ctx.lineTo(x1 + w1, y1)
      ctx.closePath()
      ctx.fill()
    }

    const drawCar = (x: number, y: number, scale: number, color: string) => {
      const width = 54 * scale
      const height = 30 * scale
      ctx.fillStyle = color
      ctx.fillRect(x - width / 2, y - height, width, height)
      ctx.fillStyle = '#111827'
      ctx.fillRect(x - width * 0.34, y - height * 0.9, width * 0.68, height * 0.35)
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(x - width * 0.35, y - 4 * scale, width * 0.2, 4 * scale)
      ctx.fillRect(x + width * 0.15, y - 4 * scale, width * 0.2, 4 * scale)
    }

    const drawPalm = (x: number, y: number, scale: number) => {
      ctx.fillStyle = '#854d0e'
      ctx.fillRect(x - 3 * scale, y - 30 * scale, 6 * scale, 30 * scale)
      ctx.fillStyle = '#22c55e'
      ctx.beginPath()
      ctx.moveTo(x, y - 56 * scale)
      ctx.lineTo(x - 20 * scale, y - 36 * scale)
      ctx.lineTo(x + 20 * scale, y - 36 * scale)
      ctx.closePath()
      ctx.fill()
    }

    let raf = 0
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now

      speed += keys.accelerate ? 180 * dt : -95 * dt
      speed += keys.brake ? -240 * dt : 0
      speed = Math.max(0, Math.min(MAX_SPEED, speed))

      const steerFactor = (speed / MAX_SPEED) * dt * 1.8
      if (keys.left)
        playerX -= steerFactor
      if (keys.right)
        playerX += steerFactor
      playerX = Math.max(-1.2, Math.min(1.2, playerX))

      roadPosition += speed * dt * SEGMENT_LENGTH
      score += Math.floor(speed * dt * 3)

      const width = canvas.clientWidth
      const height = canvas.clientHeight

      const horizon = height * 0.42
      const sky = ctx.createLinearGradient(0, 0, 0, horizon)
      sky.addColorStop(0, '#0f172a')
      sky.addColorStop(1, '#fb7185')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, width, horizon)

      const ground = ctx.createLinearGradient(0, horizon, 0, height)
      ground.addColorStop(0, '#14532d')
      ground.addColorStop(1, '#052e16')
      ctx.fillStyle = ground
      ctx.fillRect(0, horizon, width, height - horizon)

      let x = 0
      let dx = 0
      let maxY = height
      const baseSegment = Math.floor(roadPosition / SEGMENT_LENGTH)
      const cameraDepth = 0.9

      for (let n = DRAW_DISTANCE; n > 0; n -= 1) {
        const segmentIndex = (baseSegment + n) % track.length
        const segment = track[segmentIndex]
        const z1 = n * SEGMENT_LENGTH - (roadPosition % SEGMENT_LENGTH)
        const z2 = (n - 1) * SEGMENT_LENGTH - (roadPosition % SEGMENT_LENGTH)

        const p1 = project(x, segment.y, z1 + 0.01, cameraDepth, width, height)
        x += dx
        dx += segment.curve * 0.0008

        const nextSegment = track[(segmentIndex - 1 + track.length) % track.length]
        const p2 = project(x, nextSegment.y, z2 + 0.01, cameraDepth, width, height)

        if (p2.y >= maxY)
          continue

        const dark = n % 2 === 0
        drawQuad(p1.x, p1.y, p1.w * 1.42, p2.x, p2.y, p2.w * 1.42, dark ? '#3f6212' : '#4d7c0f')
        drawQuad(p1.x, p1.y, p1.w, p2.x, p2.y, p2.w, dark ? '#4b5563' : '#6b7280')
        drawQuad(p1.x, p1.y, p1.w * 0.13, p2.x, p2.y, p2.w * 0.13, '#fef3c7')

        if (n % 16 === 0) {
          const palmScale = p2.w / 240
          drawPalm(p2.x - p2.w * 1.5, p2.y, palmScale)
          drawPalm(p2.x + p2.w * 1.5, p2.y, palmScale)
        }

        maxY = p2.y
      }

      for (const car of traffic) {
        car.z -= (speed - car.speed) * dt * SEGMENT_LENGTH * 0.45
        if (car.z < SEGMENT_LENGTH)
          car.z += ROAD_SEGMENTS * SEGMENT_LENGTH

        const relativeZ = car.z - (roadPosition % (ROAD_SEGMENTS * SEGMENT_LENGTH))
        const wrappedZ = relativeZ > 0 ? relativeZ : relativeZ + ROAD_SEGMENTS * SEGMENT_LENGTH

        if (wrappedZ > DRAW_DISTANCE * SEGMENT_LENGTH)
          continue

        const segmentAtCar = track[Math.floor((roadPosition + wrappedZ) / SEGMENT_LENGTH) % track.length]
        const laneX = car.lane + segmentAtCar.curve * 0.26
        const p = project(laneX - playerX * 0.95, segmentAtCar.y, wrappedZ, cameraDepth, width, height)
        const scale = Math.max(0.32, p.w / 190)
        if (p.y > horizon && p.y < height + 40)
          drawCar(p.x, p.y, scale, car.color)

        const close = wrappedZ < 900
        if (close && Math.abs(car.lane - playerX) < 0.24) {
          speed *= 0.48
          score = Math.max(0, score - 80)
        }
      }

      const playerY = height * 0.88
      drawCar(width / 2 + playerX * width * 0.25, playerY, 1.25, '#ef4444')

      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 20px system-ui, sans-serif'
      ctx.fillText(`SPEED ${Math.round((speed / MAX_SPEED) * 320)} km/h`, 24, 34)
      ctx.fillText(`SCORE ${score.toString().padStart(6, '0')}`, width - 240, 34)
      ctx.font = '13px system-ui, sans-serif'
      ctx.fillStyle = '#e2e8f0'
      ctx.fillText('← → / A D: ハンドル   ↑ / W: アクセル   ↓ / S: ブレーキ', 24, height - 24)

      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [started])

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#020617', color: '#f8fafc', padding: '2rem' }}>
      <section style={{ width: '100%', maxWidth: 1120, textAlign: 'center' }}>
        <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 900, marginBottom: '0.5rem', letterSpacing: '0.1em' }}>
          OUTRUN INSPIRED WEB ARCADE
        </h1>
        <p style={{ opacity: 0.86, marginBottom: '1.25rem' }}>
          SEGAの名作「アウトラン」にインスパイアされた、レトロな疑似3Dドライブゲームです。
        </p>
        {!started && (
          <button
            type="button"
            style={{
              padding: '0.75rem 1.2rem',
              borderRadius: 999,
              border: '1px solid #fda4af',
              background: '#be123c',
              color: 'white',
              fontWeight: 700,
              marginBottom: '1.25rem',
              cursor: 'pointer',
            }}
            onClick={() => setStarted(true)}
          >
            START ENGINE
          </button>
        )}
        <canvas ref={canvasRef} style={{ width: '100%', maxWidth: 1100, borderRadius: 16, border: '2px solid #334155', boxShadow: '0 24px 80px rgba(251, 113, 133, 0.2)' }} />
      </section>
    </main>
  )
}

export default OutrunGame
