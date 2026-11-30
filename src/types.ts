export type Side = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const SIDES: Side[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export type ArrowMode = 'none' | 'to' | 'from'

export interface Point {
  x: number
  y: number
}

export interface Anchor {
  roomId: string
  side: Side
}

export interface Room {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  description: string
  /** Things found or picked up in this room. */
  items: string[]
  /** Things you need to use or drop in this room. */
  uses: string[]
  /** Walkthrough order of first visit (0 = not on the main route). */
  step: number
  /** Area name used for colour grouping and the legend. */
  region: string
  /** The puzzle here and how to solve it. */
  puzzle: string
  /** A warning: death traps, thieves, things to save before. */
  danger: string
  /** Directions marked as still needing a line (shown as filled white points). */
  exits?: Side[]
}

export interface Link {
  id: string
  from: Anchor
  to: Anchor
  dashed: boolean
  /** 'to' points the arrow at the second room that was clicked. */
  arrow: ArrowMode
  label: string
}

export interface MapData {
  rooms: Room[]
  links: Link[]
  /** The map's title: shown on the SVG export and used as the file name when saving. */
  title?: string
  /** Region name -> hex colour, for regions whose colour was chosen by hand. */
  regionColors?: Record<string, string>
}

export interface View {
  x: number
  y: number
  zoom: number
}

export type Mode = 'select' | 'place' | 'line'
