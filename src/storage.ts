import { MIN_H, MIN_W } from './geometry.ts'
import { SIDES } from './types.ts'
import type { Anchor, ArrowMode, Link, MapData, Room, Side } from './types.ts'

const FILE_VERSION = 2
const ARROWS: ArrowMode[] = ['none', 'to', 'from']

/** A file name (without extension) made from the map title; safe on every platform. */
export function fileBase(title: string | undefined): string {
  const cleaned = Array.from(title ?? '', (ch) => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? '-' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim()
  return cleaned || 'ifmapper-map'
}

export function serializeMap(map: MapData): string {
  return JSON.stringify({ app: 'ifmapper', version: FILE_VERSION, ...map }, null, 2)
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : []

function parseAnchor(v: unknown, roomIds: Set<string>): Anchor | null {
  if (!isObj(v) || typeof v.roomId !== 'string' || !roomIds.has(v.roomId)) return null
  if (!SIDES.includes(v.side as Side)) return null
  return { roomId: v.roomId, side: v.side as Side }
}

/** Parses and sanitizes a saved map. Throws an Error with a readable message if it isn't one. */
export function parseMap(text: string): MapData {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (!isObj(raw) || !Array.isArray(raw.rooms) || !Array.isArray(raw.links)) {
    throw new Error('That file is not an IF Atlas map.')
  }

  const rooms: Room[] = []
  for (const r of raw.rooms) {
    if (!isObj(r) || typeof r.id !== 'string') continue
    rooms.push({
      id: r.id,
      name: str(r.name) || 'Room',
      x: num(r.x, 0),
      y: num(r.y, 0),
      w: Math.max(MIN_W, num(r.w, MIN_W)),
      h: Math.max(MIN_H, num(r.h, MIN_H)),
      description: str(r.description),
      items: strList(r.items),
      uses: strList(r.uses),
      step: Math.max(0, Math.round(num(r.step, 0))),
      region: str(r.region).trim(),
      puzzle: str(r.puzzle),
      danger: str(r.danger),
      exits: Array.isArray(r.exits)
        ? [...new Set(r.exits.filter((s): s is Side => SIDES.includes(s as Side)))]
        : [],
    })
  }

  const roomIds = new Set(rooms.map((r) => r.id))
  const links: Link[] = []
  for (const l of raw.links) {
    if (!isObj(l) || typeof l.id !== 'string') continue
    const from = parseAnchor(l.from, roomIds)
    const to = parseAnchor(l.to, roomIds)
    if (!from || !to) continue
    links.push({
      id: l.id,
      from,
      to,
      dashed: l.dashed === true,
      arrow: ARROWS.includes(l.arrow as ArrowMode) ? (l.arrow as ArrowMode) : 'none',
      label: str(l.label),
    })
  }
  const regionColors: Record<string, string> = {}
  if (isObj(raw.regionColors)) {
    for (const [name, color] of Object.entries(raw.regionColors)) {
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) regionColors[name] = color.toLowerCase()
    }
  }
  return { rooms, links, regionColors, title: str(raw.title).trim() }
}
