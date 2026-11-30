import type { MapData, Point, Room, Side, View } from './types.ts'

export const GRID = 20
export const MIN_GRID = 10
export const MAX_GRID = 100
export const GRID_STEP = 10
export const MIN_W = 100
export const MIN_H = 60
export const DEFAULT_W = 160
export const DEFAULT_H = 100
export const MIN_ZOOM = 0.2
export const MAX_ZOOM = 3

export const snap = (v: number, grid = GRID) => Math.round(v / grid) * grid
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const isCorner = (side: Side) => side.length === 2

const center = (r: Room): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** A point on a room's edge. `t` (0..1) is the position along a side; corners ignore it. */
export function sidePoint(room: Room, side: Side, t = 0.5): Point {
  const { x, y, w, h } = room
  switch (side) {
    case 'n':
      return { x: x + w * t, y }
    case 's':
      return { x: x + w * t, y: y + h }
    case 'w':
      return { x, y: y + h * t }
    case 'e':
      return { x: x + w, y: y + h * t }
    case 'nw':
      return { x, y }
    case 'ne':
      return { x: x + w, y }
    case 'sw':
      return { x, y: y + h }
    case 'se':
      return { x: x + w, y: y + h }
  }
}

interface End {
  key: string
  room: Room
  side: Side
  other: Point
}

/**
 * Resolves every line end to a point. Several ends on the same side are fanned out
 * along it (ordered by where the other end is) so lines never sit on top of each other.
 */
export function computeLinkPoints(map: MapData): Map<string, Point> {
  const rooms = new Map(map.rooms.map((r) => [r.id, r]))
  const out = new Map<string, Point>()
  const groups = new Map<string, End[]>()

  for (const link of map.links) {
    for (const end of ['from', 'to'] as const) {
      const anchor = link[end]
      const other = link[end === 'from' ? 'to' : 'from']
      const room = rooms.get(anchor.roomId)
      const otherRoom = rooms.get(other.roomId)
      if (!room || !otherRoom) continue
      const key = `${link.id}:${end}`
      if (isCorner(anchor.side)) {
        out.set(key, sidePoint(room, anchor.side))
        continue
      }
      const groupKey = `${room.id}:${anchor.side}`
      const list = groups.get(groupKey) ?? []
      list.push({ key, room, side: anchor.side, other: center(otherRoom) })
      groups.set(groupKey, list)
    }
  }

  for (const list of groups.values()) {
    const horizontal = list[0].side === 'n' || list[0].side === 's'
    list.sort(
      (a, b) =>
        (horizontal ? a.other.x - b.other.x : a.other.y - b.other.y) ||
        a.key.localeCompare(b.key),
    )
    list.forEach((end, i) => {
      out.set(end.key, sidePoint(end.room, end.side, (i + 1) / (list.length + 1)))
    })
  }
  return out
}

/** Snaps rooms to the grid and pushes overlapping rooms apart, leaving a gap of two grid cells. */
export function tidyRooms(rooms: Room[], grid = GRID): Room[] {
  const gap = grid * 2
  const out = rooms.map((r) => ({
    ...r,
    x: snap(r.x, grid),
    y: snap(r.y, grid),
    w: Math.max(MIN_W, snap(r.w, grid)),
    h: Math.max(MIN_H, snap(r.h, grid)),
  }))
  const order = out.map((_, i) => i).sort((a, b) => out[a].y - out[b].y || out[a].x - out[b].x)

  for (let pass = 0; pass < 500; pass++) {
    let changed = false
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const a = out[order[i]]
        const b = out[order[j]]
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap
        if (ox <= 0 || oy <= 0) continue
        if (ox <= oy) {
          const dir = b.x + b.w / 2 >= a.x + a.w / 2 ? 1 : -1
          b.x += dir * Math.ceil(ox / grid) * grid
        } else {
          const dir = b.y + b.h / 2 >= a.y + a.h / 2 ? 1 : -1
          b.y += dir * Math.ceil(oy / grid) * grid
        }
        changed = true
      }
    }
    if (!changed) break
  }
  return out
}

/** A view that shows every room, centered, within a viewport of the given size. */
export function fitView(rooms: Room[], width: number, height: number): View {
  if (rooms.length === 0) return { x: 0, y: 0, zoom: 1 }
  const minX = Math.min(...rooms.map((r) => r.x))
  const minY = Math.min(...rooms.map((r) => r.y))
  const maxX = Math.max(...rooms.map((r) => r.x + r.w))
  const maxY = Math.max(...rooms.map((r) => r.y + r.h))
  const pad = 60
  const bw = maxX - minX
  const bh = maxY - minY
  const zoom = clamp(Math.min((width - pad * 2) / bw, (height - pad * 2) / bh, 1.5), MIN_ZOOM, MAX_ZOOM)
  return {
    zoom,
    x: (width - bw * zoom) / 2 - minX * zoom,
    y: (height - bh * zoom) / 2 - minY * zoom,
  }
}
