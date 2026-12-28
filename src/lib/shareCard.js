import { shareCardFields, shareCardFileName } from './shareCardFields'

// Draws the factory share card as a PNG with a plain canvas (no html-to-image dependency).
// Fixed 1080px width — WhatsApp shows it full width on a phone without recompressing much.

const W = 1080
const PAD = 72
const LABEL_W = 250
const VALUE_W = W - PAD * 2 - LABEL_W
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

const COLORS = {
  bg: '#14110f',
  panel: '#1f1a17',
  text: '#f5f5f4',
  muted: '#a8a29e',
  accent: '#d9f99d',
  line: '#3a332e',
}
const STATUS_COLOR = {
  PENDING: '#eab308',
  'IN PRODUCTION': '#3b82f6',
  'LABELS APPLIED': '#a78bfa',
  READY: '#22c55e',
  DISPATCHED: '#a8a29e',
}

function wrap(ctx, text, maxWidth) {
  const lines = []
  for (const paragraph of String(text).split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width <= maxWidth || !line) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    lines.push(line)
  }
  return lines
}

function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null)
    const img = new Image()
    img.crossOrigin = 'anonymous' // packaging-images sends Access-Control-Allow-Origin: *
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null) // card still works without the photo
    img.src = url
  })
}

// Runs the layout once to measure (draw = false) and once to paint, so the canvas is exactly as
// tall as the content.
function layout(ctx, fields, img, draw) {
  let y = PAD

  ctx.textBaseline = 'top'
  ctx.font = `700 30px ${FONT}`
  ctx.fillStyle = COLORS.accent
  if (draw) ctx.fillText('MICBAC INDIA · FACTORY ORDER', PAD, y)
  y += 60

  ctx.font = `800 96px ${FONT}`
  ctx.fillStyle = COLORS.text
  if (draw) ctx.fillText(fields.orderNumber, PAD, y)
  y += 120

  // Status pill + date
  ctx.font = `700 30px ${FONT}`
  const pillW = ctx.measureText(fields.status).width + 56
  if (draw) {
    const color = STATUS_COLOR[fields.status] ?? COLORS.muted
    ctx.fillStyle = color + '33'
    ctx.beginPath()
    ctx.roundRect(PAD, y, pillW, 56, 28)
    ctx.fill()
    ctx.fillStyle = color
    ctx.fillText(fields.status, PAD + 28, y + 13)
    ctx.font = `500 32px ${FONT}`
    ctx.fillStyle = COLORS.muted
    ctx.fillText(fields.dateLine, PAD + pillW + 28, y + 11)
  }
  y += 56 + 48

  if (draw) {
    ctx.fillStyle = COLORS.line
    ctx.fillRect(PAD, y, W - PAD * 2, 2)
  }
  y += 44

  for (const [label, value] of fields.rows) {
    ctx.font = `600 38px ${FONT}`
    const lines = wrap(ctx, value, VALUE_W)
    if (draw) {
      ctx.font = `700 26px ${FONT}`
      ctx.fillStyle = COLORS.muted
      ctx.fillText(label.toUpperCase(), PAD, y + 8)
      ctx.font = `600 38px ${FONT}`
      ctx.fillStyle = COLORS.text
      lines.forEach((line, i) => ctx.fillText(line, PAD + LABEL_W, y + i * 50))
    }
    y += lines.length * 50 + 22
  }

  if (img) {
    y += 20
    const box = W - PAD * 2
    const maxH = 640
    const scale = Math.min((box - 48) / img.width, (maxH - 48) / img.height)
    const w = img.width * scale
    const h = img.height * scale
    if (draw) {
      ctx.fillStyle = COLORS.panel
      ctx.beginPath()
      ctx.roundRect(PAD, y, box, h + 48, 24)
      ctx.fill()
      ctx.drawImage(img, PAD + (box - w) / 2, y + 24, w, h)
    }
    y += h + 48
  }

  y += 40
  ctx.font = `500 24px ${FONT}`
  ctx.fillStyle = COLORS.muted
  if (draw) {
    const stamp = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    ctx.fillText(`Status as of ${stamp}`, PAD, y)
  }
  y += 24 + PAD
  return y
}

export async function renderShareCard(order, brandingImageUrl) {
  const fields = shareCardFields(order)
  const img = await loadImage(brandingImageUrl)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = W
  canvas.height = layout(ctx, fields, img, false)
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, canvas.height)
  layout(ctx, fields, img, true)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image'))), 'image/png'),
  )
}

// Phones: opens the share sheet (WhatsApp, Telegram, …) with the image attached.
// Desktop / browsers without file sharing: downloads the PNG instead.
// Returns 'shared', 'downloaded' or 'cancelled'.
export async function shareOrderCard(order, brandingImageUrl) {
  const blob = await renderShareCard(order, brandingImageUrl)
  const name = shareCardFileName(order)
  const file = new File([blob], name, { type: 'image/png' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: order.order_number })
      return 'shared'
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled'
      // NotAllowedError: the tap "expired" while the image was being drawn — fall through to download.
      if (err.name !== 'NotAllowedError') throw err
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}
