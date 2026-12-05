import { CanvasTexture, SRGBColorSpace } from 'three'
import { decorativeQrMatrix } from '../../lib/qr'

const W = 1024
const H = 1536

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function draw(ctx: CanvasRenderingContext2D) {
  const display = '"Bricolage Grotesque", "Inter", sans-serif'
  const mono = '"JetBrains Mono", Consolas, monospace'

  // pouch film
  ctx.fillStyle = '#f7f6f2'
  ctx.fillRect(0, 0, W, H)

  // brand band
  ctx.fillStyle = '#1546D9'
  ctx.fillRect(0, 190, W, 300)
  ctx.fillStyle = '#F9B318'
  ctx.fillRect(0, 490, W, 14)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 118px ${display}`
  ctx.fillText('TONED MILK', W / 2, 345)
  ctx.fillStyle = '#F9B318'
  ctx.font = `500 56px ${mono}`
  ctx.fillText('500 ml', W / 2, 430)

  ctx.fillStyle = '#101C36'
  ctx.font = `600 40px ${mono}`
  ctx.fillText('MILK CHAIN · DEMO PACK', W / 2, 130)

  // identity panel
  const px = 252
  const py = 620
  const pw = 520
  const ph = 640
  ctx.fillStyle = '#ffffff'
  roundRect(ctx, px, py, pw, ph, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(16,28,54,0.18)'
  ctx.lineWidth = 4
  ctx.stroke()

  const m = decorativeQrMatrix(25, 8912)
  const cell = 16
  const qx = px + (pw - 25 * cell) / 2
  const qy = py + 50
  ctx.fillStyle = '#101C36'
  m.forEach((row, r) => row.forEach((on, c) => on && ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell)))

  ctx.fillStyle = '#1546D9'
  ctx.font = `600 38px ${mono}`
  ctx.fillText('MC-PKG-008912', W / 2, py + 520)
  ctx.fillStyle = '#4a5470'
  ctx.font = `500 26px ${mono}`
  ctx.fillText('ILLUSTRATIVE · NOT A REAL CODE', W / 2, py + 580)

  ctx.fillStyle = '#4a5470'
  ctx.font = `500 34px ${mono}`
  ctx.fillText('BATCH MC-BLR-2026-001', W / 2, 1370)
}

/** Canvas texture for the pouch front. Redraws once web fonts are ready. */
export function createLabelTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  document.fonts?.ready.then(() => {
    draw(ctx)
    tex.needsUpdate = true
  })
  return tex
}

/** Soft radial shadow used to ground the pouch. */
export function createShadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(16,28,54,0.22)')
  g.addColorStop(0.45, 'rgba(16,28,54,0.08)')
  g.addColorStop(1, 'rgba(16,28,54,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return new CanvasTexture(c)
}
