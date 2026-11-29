import type { MapData, Room } from './types.ts'

export interface SearchHit {
  kind: 'room' | 'link'
  id: string
  /** Room name, or "From → To" for a line. */
  title: string
  /** Which field matched, e.g. "description" or "items". */
  field: string
  /** A short piece of the matching text. */
  snippet: string
}

const roomFields = (r: Room): [string, string][] => [
  ['name', r.name],
  ['region', r.region],
  ['description', r.description],
  ['items', r.items.join('\n')],
  ['use here', r.uses.join('\n')],
  ['puzzle', r.puzzle],
  ['danger', r.danger],
]

function snippetFor(text: string, term: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const at = flat.toLowerCase().indexOf(term)
  if (at < 0) return clip(flat)
  const start = Math.max(0, at - 24)
  const end = Math.min(flat.length, at + term.length + 48)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

const clip = (s: string) => (s.length > 72 ? `${s.slice(0, 71)}…` : s)

/**
 * Finds rooms and lines matching a query. Every word of the query must appear somewhere in the
 * room's text (case-insensitive), so "lamp cellar" finds a room mentioning both.
 */
export function searchMap(map: MapData, query: string): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []

  const hits: SearchHit[] = []
  for (const room of map.rooms) {
    const fields = roomFields(room)
    const all = fields.map(([, t]) => t).join('\n').toLowerCase()
    if (!terms.every((t) => all.includes(t))) continue
    // Prefer a field that contains the first word; the name is the most useful one to show.
    const [field, text] = fields.find(([, t]) => t.toLowerCase().includes(terms[0])) ?? fields[0]
    hits.push({ kind: 'room', id: room.id, title: room.name, field, snippet: snippetFor(text, terms[0]) })
  }

  const names = new Map(map.rooms.map((r) => [r.id, r.name]))
  for (const link of map.links) {
    if (!link.label) continue
    const label = link.label.toLowerCase()
    if (!terms.every((t) => label.includes(t))) continue
    hits.push({
      kind: 'link',
      id: link.id,
      title: `${names.get(link.from.roomId) ?? '?'} → ${names.get(link.to.roomId) ?? '?'}`,
      field: 'line label',
      snippet: link.label,
    })
  }
  return hits
}
