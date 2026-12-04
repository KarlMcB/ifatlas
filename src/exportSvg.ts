import { computeLinkPoints, sidePoint } from './geometry.ts'
import { regionColors, routeLinkIds } from './regions.ts'
import type { MapData, Room } from './types.ts'

const PAD = 60
const FONT = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const INK = '#1f2328'
const MUTED = '#59636e'
const DANGER = '#c62828'
const ROUTE = '#1a73e8'
const LABEL = '#14762f'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s)

/** Greedy word wrap by character count (good enough for a print key). */
function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > max) {
        lines.push(line)
        line = word
      } else {
        line = line ? `${line} ${word}` : word
      }
    }
    lines.push(line)
  }
  return lines
}

interface KeyEntry {
  room: Room
  lines: { text: string; color: string; bold?: boolean }[]
}

function keyEntries(rooms: Room[], overlay: boolean, charsPerLine: number): KeyEntry[] {
  const hasSteps = overlay && rooms.some((r) => r.step > 0)
  const picked = hasSteps
    ? rooms.filter((r) => r.step > 0).sort((a, b) => a.step - b.step)
    : rooms.filter((r) => r.puzzle || r.danger || r.items.length || r.uses.length)
  return picked.map((room) => {
    const lines: KeyEntry['lines'] = []
    const head = `${room.step > 0 && overlay ? `${room.step}. ` : ''}${room.name}`
    lines.push({ text: head, color: INK, bold: true })
    if (room.danger) wrap(`⚠ ${room.danger}`, charsPerLine).forEach((t) => lines.push({ text: t, color: DANGER }))
    if (room.puzzle) wrap(`? ${room.puzzle}`, charsPerLine).forEach((t) => lines.push({ text: t, color: '#6a1b9a' }))
    // Descriptions are left out on purpose: the key is for the things you act on.
    if (room.items.length) wrap(`Items: ${room.items.join('; ')}`, charsPerLine).forEach((t) => lines.push({ text: t, color: MUTED }))
    if (room.uses.length) wrap(`Use: ${room.uses.join('; ')}`, charsPerLine).forEach((t) => lines.push({ text: t, color: '#2e7d32' }))
    return { room, lines }
  })
}

export function buildSvg(map: MapData, opts: { title: string; overlay: boolean }): string {
  const { rooms } = map
  if (rooms.length === 0) throw new Error('There are no rooms to export.')
  const { overlay } = opts

  const minX = Math.min(...rooms.map((r) => r.x))
  const minY = Math.min(...rooms.map((r) => r.y))
  const maxX = Math.max(...rooms.map((r) => r.x + r.w))
  const maxY = Math.max(...rooms.map((r) => r.y + r.h))
  const mapW = maxX - minX
  const mapH = maxY - minY
  const width = Math.max(mapW + PAD * 2, 900)

  const colors = regionColors(rooms, map.regionColors)
  const route = overlay ? routeLinkIds(map) : new Set<string>()
  const points = computeLinkPoints(map)

  // Layout: title, legend, map, key.
  const titleH = 56
  const legendH = 44
  const mapTop = PAD + titleH + legendH
  const ox = PAD - minX + (width - (mapW + PAD * 2)) / 2
  const oy = mapTop - minY
  const mapBottom = mapTop + mapH

  // Key in columns beneath the map.
  const colW = 520
  const cols = Math.max(1, Math.floor((width - PAD * 2) / colW))
  const charsPerLine = Math.floor((colW - 24) / 6.4)
  const entries = keyEntries(rooms, overlay, charsPerLine)
  const LH = 16
  const entryH = (e: KeyEntry) => e.lines.length * LH + 12
  const total = entries.reduce((n, e) => n + entryH(e), 0)
  const target = total / cols
  const columns: KeyEntry[][] = Array.from({ length: cols }, () => [])
  let c = 0
  let acc = 0
  for (const e of entries) {
    if (acc >= target && c < cols - 1) {
      c++
      acc = 0
    }
    columns[c].push(e)
    acc += entryH(e)
  }
  const keyTop = mapBottom + PAD + 30
  const keyH = Math.max(0, ...columns.map((col) => col.reduce((n, e) => n + entryH(e), 0)))
  const height = keyTop + (entries.length ? keyH + 40 : 0) + PAD / 2

  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${esc(FONT)}">`,
  )
  out.push(`<title>${esc(opts.title)}</title>`)
  out.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`)
  out.push(`<text x="${PAD}" y="${PAD + 28}" font-size="30" font-weight="700" fill="${INK}">${esc(opts.title)}</text>`)

  // Legend.
  let lx = PAD
  const ly = PAD + titleH + 16
  for (const [name, color] of colors) {
    out.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="${color}"/>`)
    out.push(`<text x="${lx + 20}" y="${ly}" font-size="14" fill="${INK}">${esc(name)}</text>`)
    lx += 20 + name.length * 7.6 + 24
  }
  // The travel and route symbols are drawn as shapes, not glyphs, so they survive in every renderer.
  const symbols: [string, string, string][] = [
    ['⚠', DANGER, 'danger'],
    ['?', '#6a1b9a', 'puzzle'],
    ['dash', MUTED, 'special travel'],
  ]
  if (overlay) symbols.push(['dot', ROUTE, 'walkthrough order'])
  let sx = PAD
  const sy = ly + 24
  for (const [g, color, label] of symbols) {
    if (g === 'dash') {
      out.push(`<line x1="${sx}" y1="${sy - 4}" x2="${sx + 14}" y2="${sy - 4}" stroke="${color}" stroke-width="2" stroke-dasharray="3 3"/>`)
    } else if (g === 'dot') {
      out.push(`<circle cx="${sx + 7}" cy="${sy - 4}" r="5" fill="${color}"/>`)
    } else {
      out.push(`<text x="${sx}" y="${sy}" font-size="14" font-weight="700" fill="${color}">${g}</text>`)
    }
    out.push(`<text x="${sx + 18}" y="${sy}" font-size="13" fill="${MUTED}">${esc(label)}</text>`)
    sx += 18 + label.length * 7 + 22
  }

  out.push(`<g transform="translate(${ox} ${oy})">`)

  // Links.
  for (const l of map.links) {
    const a = points.get(`${l.id}:from`)
    const b = points.get(`${l.id}:to`)
    if (!a || !b) continue
    const onRoute = route.has(l.id)
    const stroke = onRoute ? ROUTE : '#444'
    const sw = onRoute ? 4 : 2
    out.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${
        l.dashed ? ' stroke-dasharray="8 6"' : ''
      }/>`,
    )
    // Arrowheads are drawn as plain triangles: markers scale with the line width and are not
    // handled the same way by every renderer, so a polygon keeps the size constant.
    if (l.arrow !== 'none') {
      const tip = l.arrow === 'to' ? b : a
      const from = l.arrow === 'to' ? a : b
      const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
      const ux = (tip.x - from.x) / len
      const uy = (tip.y - from.y) / len
      const base = { x: tip.x - ux * 13, y: tip.y - uy * 13 }
      const half = 5
      out.push(
        `<polygon points="${tip.x},${tip.y} ${base.x - uy * half},${base.y + ux * half} ${base.x + uy * half},${base.y - ux * half}" fill="${stroke}"/>`,
      )
    }
  }
  for (const l of map.links) {
    const a = points.get(`${l.id}:from`)
    const b = points.get(`${l.id}:to`)
    if (!a || !b || !l.label) continue
    // A white halo is drawn first, as its own text, so the label stays readable over the line. (A
    // single text with paint-order is not understood by every renderer, PDF conversion included.)
    const mid = `x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2}" text-anchor="middle" dy=".35em" font-size="12"`
    out.push(
      `<text ${mid} fill="#ffffff" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${esc(l.label)}</text>`,
      `<text ${mid} fill="${LABEL}">${esc(l.label)}</text>`,
    )
  }

  // Rooms.
  for (const r of rooms) {
    const color = colors.get(r.region) ?? '#888'
    const border = r.danger ? DANGER : '#444'
    const dim = overlay && r.step === 0 && rooms.some((x) => x.step > 0)
    out.push(`<g${dim ? ' opacity="0.45"' : ''}>`)
    out.push(
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6" fill="#ffffff" stroke="${border}" stroke-width="2"/>`,
    )
    out.push(`<path d="M${r.x + 1},${r.y + 9} V${r.y + 6} a5,5 0 0 1 5,-5 H${r.x + r.w - 6} a5,5 0 0 1 5,5 V${r.y + 9} Z" fill="${color}"/>`)
    // Long names wrap onto extra lines, pushing the item list down.
    const nameChars = Math.floor((r.w - 20) / 7.6)
    const maxNameLines = Math.max(1, Math.floor((r.h - 46) / 17))
    let nameLines = wrap(r.name, nameChars)
    if (nameLines.length > maxNameLines) {
      nameLines = nameLines.slice(0, maxNameLines)
      nameLines[maxNameLines - 1] += '…'
    }
    nameLines.forEach((ln, i) =>
      out.push(
        `<text x="${r.x + 10}" y="${r.y + 28 + i * 17}" font-size="14" font-weight="700" fill="${INK}">${esc(clip(ln, nameChars))}</text>`,
      ),
    )
    const itemsTop = 46 + (nameLines.length - 1) * 17
    const itemLines = [
      ...r.items.map((t) => ({ t: t.replace(/\s*\(TREASURE[^)]*\)/i, ' ★'), c: MUTED })),
      ...r.uses.map((t) => ({ t: `→ ${t}`, c: '#2e7d32' })),
    ]
    const maxLines = Math.max(1, Math.floor((r.h - itemsTop + 6) / 13))
    const shown = itemLines.slice(0, maxLines)
    if (itemLines.length > maxLines) shown[maxLines - 1] = { t: `+${itemLines.length - maxLines + 1} more`, c: MUTED }
    const chars = Math.floor((r.w - 20) / 5.9)
    shown.forEach((ln, i) =>
      out.push(
        `<text x="${r.x + 10}" y="${r.y + itemsTop + i * 13}" font-size="11" fill="${ln.c}">${esc(clip(ln.t, chars))}</text>`,
      ),
    )
    let mx = r.x + r.w - 12
    if (r.danger) {
      out.push(`<text x="${mx}" y="${r.y + r.h - 8}" text-anchor="middle" font-size="14" font-weight="700" fill="${DANGER}">⚠</text>`)
      mx -= 18
    }
    if (r.puzzle) {
      out.push(`<text x="${mx}" y="${r.y + r.h - 8}" text-anchor="middle" font-size="14" font-weight="700" fill="#6a1b9a">?</text>`)
    }
    if (overlay && r.step > 0) {
      const bx = r.x
      const by = r.y
      const label = String(r.step)
      const rad = label.length > 2 ? 14 : 12
      out.push(`<circle cx="${bx}" cy="${by}" r="${rad}" fill="${ROUTE}" stroke="#ffffff" stroke-width="2"/>`)
      out.push(
        `<text x="${bx}" y="${by}" text-anchor="middle" dy=".35em" font-size="${label.length > 2 ? 11 : 12}" font-weight="700" fill="#ffffff">${label}</text>`,
      )
    }
    // Directions still waiting for a line.
    for (const side of r.exits ?? []) {
      const p = sidePoint(r, side)
      out.push(`<circle cx="${p.x}" cy="${p.y}" r="5" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`)
    }
    out.push(`</g>`)
  }
  out.push(`</g>`)

  // Key.
  if (entries.length) {
    out.push(
      `<text x="${PAD}" y="${keyTop - 12}" font-size="20" font-weight="700" fill="${INK}">${overlay && entries.some((e) => e.room.step > 0) ? 'Walkthrough key' : 'Room notes'}</text>`,
    )
    out.push(`<line x1="${PAD}" y1="${keyTop - 4}" x2="${width - PAD}" y2="${keyTop - 4}" stroke="#d0d7de"/>`)
    columns.forEach((col, ci) => {
      let y = keyTop + 16
      const x = PAD + ci * colW
      for (const e of col) {
        e.lines.forEach((ln, i) => {
          out.push(
            `<text x="${x}" y="${y + i * LH}" font-size="${i === 0 ? 14 : 13}"${ln.bold ? ' font-weight="700"' : ''} fill="${ln.color}" xml:space="preserve">${esc(ln.text)}</text>`,
          )
        })
        y += entryH(e)
      }
    })
  }

  out.push(`</svg>`)
  return out.join('\n')
}
