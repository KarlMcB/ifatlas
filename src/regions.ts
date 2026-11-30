import type { MapData, Room } from './types.ts'

const PALETTE = ['#e6550d', '#3182bd', '#31a354', '#8e24aa', '#d81b60', '#00897b', '#f9a825', '#6d4c41']

/** Swatches offered when picking a region colour by hand. */
export const SWATCHES = [
  ...PALETTE,
  '#546e7a',
  '#039be5',
  '#7cb342',
  '#e53935',
  '#5e35b1',
  '#fb8c00',
  '#000000',
  '#9e9e9e',
]

/**
 * Region name -> colour. Colours are assigned in order of first appearance, so they always
 * differ; a colour chosen by hand (`overrides`) replaces the automatic one for that region.
 */
export function regionColors(rooms: Room[], overrides: Record<string, string> = {}): Map<string, string> {
  return new Map(regionList(rooms).map((name, i) => [name, overrides[name] ?? PALETTE[i % PALETTE.length]]))
}

/** Distinct region names, in order of first appearance. */
export function regionList(rooms: Room[]): string[] {
  return [...new Set(rooms.map((r) => r.region).filter(Boolean))]
}

/**
 * Links that lie directly on the walkthrough route: both rooms have a step number and the
 * rooms are next to each other in step order.
 */
export function routeLinkIds(map: MapData): Set<string> {
  const stepped = map.rooms.filter((r) => r.step > 0).sort((a, b) => a.step - b.step)
  const out = new Set<string>()
  for (let i = 0; i + 1 < stepped.length; i++) {
    const a = stepped[i].id
    const b = stepped[i + 1].id
    for (const l of map.links) {
      const ends = [l.from.roomId, l.to.roomId]
      if (ends.includes(a) && ends.includes(b)) out.add(l.id)
    }
  }
  return out
}
