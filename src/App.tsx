import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import './App.css'
import EditDialog from './components/EditDialog.tsx'
import RoomEditor from './components/RoomEditor.tsx'
import type { EditorField } from './components/RoomEditor.tsx'
import RegionDialog from './components/RegionDialog.tsx'
import RoomBox from './components/RoomBox.tsx'
import {
  DEFAULT_H,
  DEFAULT_W,
  GRID,
  GRID_STEP,
  MAX_GRID,
  MAX_ZOOM,
  MIN_GRID,
  MIN_H,
  MIN_W,
  MIN_ZOOM,
  clamp,
  computeLinkPoints,
  fitView,
  sidePoint,
  snap,
  tidyRooms,
} from './geometry.ts'
import { downloadPdf } from './exportPdf.ts'
import { buildSvg } from './exportSvg.ts'
import { regionColors, routeLinkIds } from './regions.ts'
import { searchMap } from './search.ts'
import type { SearchHit } from './search.ts'
import { fileBase, parseMap, serializeMap } from './storage.ts'
import type { Anchor, ArrowMode, MapData, Mode, Point, Room, Side, View } from './types.ts'

type CommandId =
  | 'newRoom'
  | 'autoRoom'
  | 'drawLine'
  | 'tidy'
  | 'route'
  | 'fit'
  | 'resetZoom'
  | 'fullInfo'
  | 'search'
  | 'description'
  | 'items'
  | 'uses'
  | 'puzzle'
  | 'directions'
  | 'danger'
  | 'step'
  | 'region'
  | 'rename'
  | 'arrow'
  | 'label'
  | 'delete'
  | 'newMap'
  | 'save'
  | 'load'
  | 'export'
  | 'manual'

interface MenuItem {
  id: CommandId
  label: string
  /** Keyboard shortcut shown beside the item. */
  key?: string
  active?: boolean
  disabled?: boolean
}

interface MenuSection {
  title: string
  items: MenuItem[]
}

/** Compass-layout keys for the eight points around a room. */
const COMPASS_KEYS: Record<string, Side> = {
  q: 'nw',
  w: 'n',
  e: 'ne',
  a: 'w',
  d: 'e',
  z: 'sw',
  x: 's',
  c: 'se',
}

const MOD = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'

type Selection = { type: 'room' | 'link'; id: string } | null
type RoomField = 'step' | 'region'
type DialogState = {
  kind: 'name' | 'label' | 'auto' | 'regionName' | 'room' | RoomField
  id: string
  /** For the Edit room window: the field that gets the cursor. */
  focus?: EditorField
} | null

/** A room typed or pasted in one go, waiting to be placed on the map. */
interface AutoRoom {
  name: string
  description: string
}

/** The first non-blank line is the name; everything after it is the description. */
function parseAutoRoom(text: string): AutoRoom | null {
  const lines = text.replace(/\r/g, '').split('\n')
  const first = lines.findIndex((l) => l.trim() !== '')
  if (first < 0) return null
  return { name: lines[first].trim(), description: lines.slice(first + 1).join('\n').trim() }
}

interface FieldDialog {
  title: string
  hint: string
  multiline: boolean
  initial: (r: Room) => string
  patch: (v: string) => Partial<Room>
}

/** Small single-value fields; the text fields live in the Edit room window. */
const FIELD_DIALOGS: Record<RoomField, FieldDialog> = {
  step: {
    title: 'Walkthrough step',
    hint: 'Order of first visit on the main route (1, 2, 3 …). Leave empty or 0 for none.',
    multiline: false,
    initial: (r) => (r.step > 0 ? String(r.step) : ''),
    patch: (v) => ({ step: Math.max(0, Math.round(Number(v)) || 0) }),
  },
  region: {
    title: 'Region',
    hint: 'Area name, e.g. "Coal Mine". Rooms with the same name share a colour.',
    multiline: false,
    initial: (r) => r.region,
    patch: (v) => ({ region: v.trim() }),
  },
}

const STORAGE_KEY = 'ifmapper:autosave'
const REGION_KEY = 'ifmapper:last-region'
const GRID_KEY = 'ifmapper:grid'
const FULL_INFO_KEY = 'ifmapper:full-info'

function loadFullInfo(): boolean {
  try {
    return localStorage.getItem(FULL_INFO_KEY) === '1'
  } catch {
    return false
  }
}

function loadGrid(): number {
  try {
    const n = Number(localStorage.getItem(GRID_KEY))
    if (Number.isFinite(n) && n >= MIN_GRID && n <= MAX_GRID) return Math.round(n)
  } catch {
    // Fall back to the default grid.
  }
  return GRID
}

function loadLastRegion(): string {
  try {
    return localStorage.getItem(REGION_KEY) ?? ''
  } catch {
    return ''
  }
}

const ARROW_CYCLE: ArrowMode[] = ['none', 'to', 'from', 'none']
const uid = () => crypto.randomUUID()

function loadInitial(): MapData {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (text) return parseMap(text)
  } catch {
    // Storage unavailable or corrupt: start with an empty map.
  }
  return { rooms: [], links: [] }
}

function statusText(
  mode: Mode,
  pending: Anchor | null,
  selection: Selection,
  autoName?: string,
  groupSize = 0,
  editingExits = false,
): string {
  if (editingExits) {
    return 'Click a point, or press Q W E / A D / Z X C (nw n ne / w e / sw s se), to mark it white or clear it. Esc, Enter or a click outside finishes.'
  }
  if (mode === 'select' && groupSize >= 2) {
    return `${groupSize} rooms selected: drag to move together · click a legend region to assign it · arrows nudge · Shift+click toggles · Del · Esc`
  }
  if (mode === 'place') {
    return autoName
      ? `Click an empty spot on the map to place "${autoName}". Esc cancels.`
      : 'Click an empty spot on the map to place the room. Esc cancels.'
  }
  if (mode === 'line') {
    return pending
      ? 'Now click a side or corner handle on the second room. Esc cancels.'
      : 'Click a side or corner handle on the first room. Esc cancels.'
  }
  if (selection?.type === 'room') {
    return 'Room: drag to move · D description · I items · U use here · P puzzle · C compass points · W danger · S step · G region · E rename · Del delete'
  }
  if (selection?.type === 'link') {
    return 'Line: click it to toggle solid/dashed · A arrow · E label · Del delete'
  }
  return 'M menu · N new room · L draw line · T tidy · R route overlay · V full info · / search · wheel to scroll · Ctrl/Cmd+wheel to zoom · Space+drag to pan'
}

export default function App() {
  const [map, setMap] = useState<MapData>(loadInitial)
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 })
  const [mode, setMode] = useState<Mode>('select')
  const [selection, setSelectionRaw] = useState<Selection>(null)
  const [popupRoom, setPopupRoom] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [pending, setPending] = useState<Anchor | null>(null)
  const [autoRoom, setAutoRoom] = useState<AutoRoom | null>(null)
  const [grid, setGrid] = useState(loadGrid)
  /** V: boxes list their items, use here, puzzle and danger entries instead of icons; hovering shows them all. */
  const [fullInfo, setFullInfo] = useState(loadFullInfo)
  const [menuOpen, setMenuOpen] = useState(false)
  /** The room whose compass points are being edited (key C). */
  const [dirRoom, setDirRoom] = useState<string | null>(null)
  /** Rooms picked together with Shift+click; they move as one block. */
  const [group, setGroup] = useState<string[]>([])
  /** Picking a single thing (including from search results) ends a multi-selection. */
  const setSelection = (next: Selection) => {
    setSelectionRaw(next)
    if (next) setGroup([])
  }
  const [mouse, setMouse] = useState<Point | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(-1)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  const canvasRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const mapRef = useRef(map)
  const viewRef = useRef(view)
  const spaceRef = useRef(false)
  const past = useRef<MapData[]>([])
  const future = useRef<MapData[]>([])
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {})
  const titleEdited = useRef(false)
  /** The region most recently set on a room; new rooms start in it. */
  const lastRegion = useRef(loadLastRegion())

  // Only rooms that still exist count, and one room on its own is a plain selection.
  const liveGroup = group.filter((id) => map.rooms.some((r) => r.id === id))
  const groupIds = new Set(liveGroup.length >= 2 ? liveGroup : [])

  useEffect(() => {
    mapRef.current = map
    try {
      localStorage.setItem(STORAGE_KEY, serializeMap(map))
    } catch {
      // Autosave is a convenience only.
    }
  }, [map])

  useEffect(() => {
    viewRef.current = view
  }, [view])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])

  /* ---------- history ---------- */

  const syncHistory = () => {
    setCanUndo(past.current.length > 0)
    setCanRedo(future.current.length > 0)
  }

  /** Remembers the current map so the next edit can be undone. */
  const pushHistory = () => {
    past.current.push(mapRef.current)
    if (past.current.length > 100) past.current.shift()
    future.current = []
    syncHistory()
  }

  const change = (fn: (m: MapData) => MapData) => {
    pushHistory()
    setMap(fn)
  }

  const undo = () => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(mapRef.current)
    setMap(prev)
    setSelection(null)
    setGroup([])
    setPopupRoom(null)
    syncHistory()
  }

  const redo = () => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(mapRef.current)
    setMap(next)
    setSelection(null)
    setGroup([])
    setPopupRoom(null)
    syncHistory()
  }

  /* ---------- view: zoom, pan, fit ---------- */

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const zoom = clamp(v.zoom * factor, MIN_ZOOM, MAX_ZOOM)
      const k = zoom / v.zoom
      return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k }
    })
  }, [])

  const zoomCenter = (factor: number) => {
    const el = canvasRef.current
    if (el) zoomAt(factor, el.clientWidth / 2, el.clientHeight / 2)
  }

  const fit = (rooms = mapRef.current.rooms) => {
    const el = canvasRef.current
    if (el) setView(fitView(rooms, el.clientWidth, el.clientHeight))
  }

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect()
        const d = clamp(e.deltaY, -50, 50)
        zoomAt(Math.exp(-d * 0.01), e.clientX - rect.left, e.clientY - rect.top)
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const toWorld = (clientX: number, clientY: number): Point => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const v = viewRef.current
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom }
  }

  /* ---------- dragging ---------- */

  const startDrag = (
    e: ReactPointerEvent,
    onMove: (dx: number, dy: number) => void,
    onEnd: (moved: boolean) => void,
  ) => {
    const sx = e.clientX
    const sy = e.clientY
    let moved = false
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      if (!moved && Math.hypot(dx, dy) < 4) return
      moved = true
      onMove(dx, dy)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      onEnd(moved)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const startPan = (e: ReactPointerEvent) => {
    const v0 = viewRef.current
    startDrag(
      e,
      (dx, dy) => setView({ ...v0, x: v0.x + dx, y: v0.y + dy }),
      () => {},
    )
  }

  /* ---------- rooms ---------- */

  const patchRoom = (id: string, patch: Partial<Room>) =>
    setMap((m) => ({ ...m, rooms: m.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))

  const rememberRegion = (region: string) => {
    lastRegion.current = region
    try {
      localStorage.setItem(REGION_KEY, region)
    } catch {
      // Remembering the region across reloads is a convenience only.
    }
  }

  const placeRoom = (p: Point) => {
    const id = uid()
    const auto = mode === 'place' ? autoRoom : null
    const room: Room = {
      id,
      name: auto?.name ?? `Room ${mapRef.current.rooms.length + 1}`,
      x: snap(p.x - DEFAULT_W / 2, grid),
      y: snap(p.y - DEFAULT_H / 2, grid),
      w: Math.max(MIN_W, snap(DEFAULT_W, grid)),
      h: Math.max(MIN_H, snap(DEFAULT_H, grid)),
      description: auto?.description ?? '',
      items: [],
      uses: [],
      step: 0,
      region: lastRegion.current,
      puzzle: '',
      danger: '',
    }
    change((m) => ({ ...m, rooms: [...m.rooms, room] }))
    setMode('select')
    setSelection({ type: 'room', id })
    setAutoRoom(null)
    // A room typed in advance already has its name, so only plain rooms ask for one.
    if (!auto) setDialog({ kind: 'name', id })
  }

  const onRoomPointerDown = (e: ReactPointerEvent, room: Room) => {
    if (e.button === 1 || spaceRef.current) return // let the canvas pan
    e.stopPropagation()
    if (e.button !== 0 || mode !== 'select') return
    setPopupRoom(null)
    if (dirRoom === room.id) return // inside the room being edited: only its points react
    setDirRoom(null)
    if (e.shiftKey) {
      toggleInGroup(room.id)
      return
    }
    // Dragging one highlighted room drags them all; anything else is a single room.
    const inGroup = groupIds.has(room.id)
    if (!inGroup) {
      setGroup([])
      setSelection({ type: 'room', id: room.id })
    }
    const zoom = viewRef.current.zoom
    const origins = new Map(
      mapRef.current.rooms.filter((r) => (inGroup ? groupIds.has(r.id) : r.id === room.id)).map((r) => [r.id, r]),
    )
    let recorded = false
    startDrag(
      e,
      (dx, dy) => {
        if (!recorded) {
          pushHistory()
          recorded = true
        }
        // One grid-snapped shift, applied to every moved room, keeps their spacing intact.
        const sx = snap(room.x + dx / zoom, grid) - room.x
        const sy = snap(room.y + dy / zoom, grid) - room.y
        setMap((m) => ({
          ...m,
          rooms: m.rooms.map((r) => {
            const o = origins.get(r.id)
            return o ? { ...r, x: o.x + sx, y: o.y + sy } : r
          }),
        }))
      },
      (moved) => {
        if (moved) return
        // A plain click on a highlighted room narrows the selection to just that room.
        setGroup([])
        setSelection({ type: 'room', id: room.id })
        setPopupRoom(room.id)
      },
    )
  }

  /** Flags or clears a direction as still needing a line. */
  const toggleExit = (roomId: string, side: Side) =>
    change((m) => ({
      ...m,
      rooms: m.rooms.map((r) => {
        if (r.id !== roomId) return r
        const exits = r.exits ?? []
        return { ...r, exits: exits.includes(side) ? exits.filter((s) => s !== side) : [...exits, side] }
      }),
    }))

  const toggleFullInfo = () => {
    const next = !fullInfo
    setFullInfo(next)
    try {
      localStorage.setItem(FULL_INFO_KEY, next ? '1' : '0')
    } catch {
      // Remembering the mode is a convenience only.
    }
  }

  /** Puts every highlighted room into the given region. */
  const assignRegion = (name: string) => {
    change((m) => ({
      ...m,
      rooms: m.rooms.map((r) => (groupIds.has(r.id) ? { ...r, region: name } : r)),
    }))
    rememberRegion(name)
  }

  /** Edits the map title. The whole editing session is one undo step. */
  const onTitleChange = (value: string) => {
    if (!titleEdited.current) {
      pushHistory()
      titleEdited.current = true
    }
    const title = value.replace(/^\p{Ll}/u, (c) => c.toUpperCase())
    setMap((m) => ({ ...m, title }))
  }

  const toggleInGroup = (id: string) => {
    const base = groupIds.size ? [...groupIds] : selection?.type === 'room' ? [selection.id] : []
    const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id]
    if (next.length >= 2) {
      setGroup(next)
      setSelection(null)
    } else {
      setGroup([])
      setSelection(next.length === 1 ? { type: 'room', id: next[0] } : null)
    }
  }

  const onResizeStart = (e: ReactPointerEvent, room: Room) => {
    e.stopPropagation()
    if (e.button !== 0) return
    setSelection({ type: 'room', id: room.id })
    setPopupRoom(null)
    const zoom = viewRef.current.zoom
    const { w: ow, h: oh } = room
    let recorded = false
    startDrag(
      e,
      (dx, dy) => {
        if (!recorded) {
          pushHistory()
          recorded = true
        }
        patchRoom(room.id, {
          w: Math.max(MIN_W, snap(ow + dx / zoom, grid)),
          h: Math.max(MIN_H, snap(oh + dy / zoom, grid)),
        })
      },
      () => {},
    )
  }

  /* ---------- lines ---------- */

  const onHandleClick = (roomId: string, side: Side) => {
    if (!pending || pending.roomId === roomId) {
      setPending({ roomId, side })
      return
    }
    const id = uid()
    const link = {
      id,
      from: pending,
      to: { roomId, side },
      dashed: false,
      arrow: 'none' as ArrowMode,
      // Named after the two box points it joins, e.g. east of one room to west of the next: "E/W".
      label: `${pending.side.toUpperCase()}/${side.toUpperCase()}`,
    }
    // A line that lands on a flagged direction answers it, so that point is switched off.
    const answered = [link.from, link.to]
    change((m) => ({
      ...m,
      links: [...m.links, link],
      rooms: m.rooms.map((r) =>
        answered.some((a) => a.roomId === r.id && r.exits?.includes(a.side))
          ? { ...r, exits: r.exits?.filter((side) => !answered.some((a) => a.roomId === r.id && a.side === side)) }
          : r,
      ),
    }))
    setPending(null)
    setMode('select')
    setSelection({ type: 'link', id })
  }

  const onLinkClick = (id: string) => {
    change((m) => ({ ...m, links: m.links.map((l) => (l.id === id ? { ...l, dashed: !l.dashed } : l)) }))
    setSelection({ type: 'link', id })
    setPopupRoom(null)
  }

  const cycleArrow = (id: string) =>
    change((m) => ({
      ...m,
      links: m.links.map((l) =>
        l.id === id ? { ...l, arrow: ARROW_CYCLE[ARROW_CYCLE.indexOf(l.arrow) + 1] } : l,
      ),
    }))

  /* ---------- commands ---------- */

  const toggleMode = (next: Mode) => {
    setMode((m) => (m === next ? 'select' : next))
    setPending(null)
    setAutoRoom(null)
    setPopupRoom(null)
    setDirRoom(null)
  }

  const tidy = () => change((m) => ({ ...m, rooms: tidyRooms(m.rooms, grid) }))

  const changeGrid = (delta: number) => {
    const next = Math.min(MAX_GRID, Math.max(MIN_GRID, grid + delta))
    if (next === grid) return
    setGrid(next)
    try {
      localStorage.setItem(GRID_KEY, String(next))
    } catch {
      // Remembering the grid size is a convenience only.
    }
  }

  const deleteSelection = () => {
    if (groupIds.size >= 2) {
      change((m) => ({
        ...m,
        rooms: m.rooms.filter((r) => !groupIds.has(r.id)),
        links: m.links.filter((l) => !groupIds.has(l.from.roomId) && !groupIds.has(l.to.roomId)),
      }))
      setGroup([])
      setPopupRoom(null)
      return
    }
    if (!selection) return
    const { id } = selection
    if (selection.type === 'room') {
      change((m) => ({
        ...m,
        rooms: m.rooms.filter((r) => r.id !== id),
        links: m.links.filter((l) => l.from.roomId !== id && l.to.roomId !== id),
      }))
    } else {
      change((m) => ({ ...m, links: m.links.filter((l) => l.id !== id) }))
    }
    setSelection(null)
    setPopupRoom(null)
  }

  /** Runs a menu command; the menu items themselves are just data. */
  const runCommand = (id: CommandId) => {
    const roomId = selectedRoom?.id
    switch (id) {
      case 'newRoom':
        return toggleMode('place')
      case 'autoRoom':
        return setDialog({ kind: 'auto', id: '' })
      case 'drawLine':
        return toggleMode('line')
      case 'tidy':
        return tidy()
      case 'route':
        return setOverlay((o) => !o)
      case 'fullInfo':
        return toggleFullInfo()
      case 'fit':
        return fit()
      case 'resetZoom':
        return zoomCenter(1 / view.zoom)
      case 'search':
        return searchRef.current?.focus()
      case 'description':
      case 'items':
      case 'uses':
      case 'puzzle':
      case 'danger':
        return roomId ? setDialog({ kind: 'room', id: roomId, focus: id }) : undefined
      case 'step':
      case 'region':
        return roomId ? setDialog({ kind: id, id: roomId }) : undefined
      case 'directions':
        return roomId ? setDirRoom(roomId) : undefined
      case 'rename':
        return roomId ? setDialog({ kind: 'name', id: roomId }) : undefined
      case 'arrow':
        return selectedLink ? cycleArrow(selectedLink.id) : undefined
      case 'label':
        return selectedLink ? setDialog({ kind: 'label', id: selectedLink.id }) : undefined
      case 'delete':
        return deleteSelection()
      case 'newMap':
        return newMap()
      case 'save':
        return save()
      case 'load':
        return fileRef.current?.click()
      case 'export':
        return void exportPdf()
      case 'manual':
        return void window.open(`${import.meta.env.BASE_URL}manual.html`, '_blank', 'noopener')
    }
  }

  const save = () => {
    const blob = new Blob([serializeMap(mapRef.current)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileBase(mapRef.current.title)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  /** Starts an empty map. It goes through history, so Undo brings the old map back. */
  const newMap = () => {
    if (mapRef.current.rooms.length === 0 && mapRef.current.links.length === 0) return
    if (!window.confirm('Start a new map? The current map will be cleared (you can still Undo, but only until you reload the page).')) return
    change(() => ({ rooms: [], links: [] }))
    rememberRegion('') // a new map starts without a carried-over region
    setSelection(null)
    setGroup([])
    setPopupRoom(null)
    setMode('select')
    setPending(null)
    setQuery('')
    setCursor(-1)
    setView({ x: 0, y: 0, zoom: 1 })
    setNotice('Started a new map. Press Undo to get the previous one back.')
  }

  const exportPdf = async () => {
    try {
      const title = mapRef.current.title?.trim() || 'Walkthrough Map'
      const svg = buildSvg(mapRef.current, { title, overlay })
      await downloadPdf(svg, title)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not export the map.')
    }
  }

  /* ---------- search ---------- */

  const linkPoints = useMemo(() => computeLinkPoints(map), [map])
  const hits = useMemo(() => searchMap(map, query), [map, query])
  const hitRooms = useMemo(() => new Set(hits.filter((h) => h.kind === 'room').map((h) => h.id)), [hits])
  const hitLinks = useMemo(() => new Set(hits.filter((h) => h.kind === 'link').map((h) => h.id)), [hits])
  const searching = query.trim().length > 0

  /** Selects a search result and scrolls the map to it. */
  const goToHit = (hit: SearchHit, index: number) => {
    const el = canvasRef.current
    if (!el) return
    let p: Point | null = null
    if (hit.kind === 'room') {
      const room = mapRef.current.rooms.find((r) => r.id === hit.id)
      if (room) p = { x: room.x + room.w / 2, y: room.y + room.h / 2 }
    } else {
      const a = linkPoints.get(`${hit.id}:from`)
      const b = linkPoints.get(`${hit.id}:to`)
      if (a && b) p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
    if (!p) return
    const zoom = Math.max(viewRef.current.zoom, 0.8)
    // Centre in the space left of the results panel (320px wide plus margins).
    const free = Math.max(el.clientWidth - 344, el.clientWidth / 2)
    setView({ zoom, x: free / 2 - p.x * zoom, y: el.clientHeight / 2 - p.y * zoom })
    setSelection({ type: hit.kind, id: hit.id })
    setPopupRoom(null)
    setCursor(index)
  }

  const stepHit = (delta: number) => {
    if (hits.length === 0) return
    const next = cursor < 0 ? (delta > 0 ? 0 : hits.length - 1) : (cursor + delta + hits.length) % hits.length
    goToHit(hits[next], next)
  }

  const clearSearch = () => {
    setQuery('')
    setCursor(-1)
    searchRef.current?.blur()
  }

  const onSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      stepHit(e.shiftKey ? -1 : 1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      stepHit(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      stepHit(-1)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      clearSearch()
    }
  }

  const onFileChosen = async (file: File | undefined) => {
    if (!file) return
    try {
      const loaded = parseMap(await file.text())
      change(() => loaded)
      setSelection(null)
      setGroup([])
      setPopupRoom(null)
      setMode('select')
      fit(loaded.rooms)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not load that file.')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const selectedRoom = selection?.type === 'room' ? map.rooms.find((r) => r.id === selection.id) : undefined
  const selectedLink = selection?.type === 'link' ? map.links.find((l) => l.id === selection.id) : undefined

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const down = (e: KeyboardEvent) => keyHandler.current(e)
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceRef.current = false
        setSpaceHeld(false)
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // Re-pointed after every render so the handler always sees current state.
  useEffect(() => {
    keyHandler.current = handleKey
  })

  function handleKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || dialog) return

    if (menuOpen) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setMenuOpen(false)
        return
      }
      // Any other command key closes the menu and then does its job.
      if (!['Shift', 'Meta', 'Alt', 'Control', 'm', 'M'].includes(e.key)) setMenuOpen(false)
    }

    if (e.key === ' ') {
      e.preventDefault()
      spaceRef.current = true
      setSpaceHeld(true)
      return
    }

    // While compass points are being edited, the keys laid out like a compass toggle them:
    //   Q W E  = nw n ne
    //   A   D  = w     e
    //   Z X C  = sw s se
    if (dirRoom && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const side = COMPASS_KEYS[e.key.toLowerCase()]
      if (side) {
        e.preventDefault()
        toggleExit(dirRoom, side)
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        setDirRoom(null)
        return
      }
    }

    // Option+Command (or Alt+Ctrl) with Up/Down changes the grid size.
    if ((e.metaKey || e.ctrlKey) && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      changeGrid(e.key === 'ArrowUp' ? GRID_STEP : -GRID_STEP)
      return
    }

    if (e.metaKey || e.ctrlKey) {
      const k = e.key.toLowerCase()
      if (k === 's') {
        e.preventDefault()
        save()
      } else if (k === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      } else if (k === 'o') {
        e.preventDefault()
        fileRef.current?.click()
      } else if (k === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (k === 'y') {
        e.preventDefault()
        redo()
      }
      return
    }
    if (e.altKey) return

    switch (e.key) {
      case 'm':
      case 'M':
        e.preventDefault()
        setMenuOpen((o) => !o)
        break
      case 'n':
      case 'N':
        toggleMode('place')
        break
      case 'l':
      case 'L':
        toggleMode('line')
        break
      case 't':
      case 'T':
        tidy()
        break
      case 'd':
      case 'D':
        e.preventDefault() // keep the keypress out of the dialog's input
        if (selectedRoom) setDialog({ kind: 'room', id: selectedRoom.id, focus: 'description' })
        break
      case 'i':
      case 'I':
        e.preventDefault() // keep the keypress out of the dialog's input
        if (selectedRoom) setDialog({ kind: 'room', id: selectedRoom.id, focus: 'items' })
        break
      case 'c':
      case 'C':
        e.preventDefault()
        if (dirRoom) setDirRoom(null)
        else if (selectedRoom) {
          setDirRoom(selectedRoom.id)
          setPopupRoom(null)
        }
        break
      case 'p':
      case 'P':
      case 'w':
      case 'W':
      case 'u':
      case 'U':
      case 's':
      case 'S':
      case 'g':
      case 'G': {
        if (!selectedRoom) break
        e.preventDefault() // keep the keypress out of the dialog's input
        const key = e.key.toLowerCase()
        if (key === 's' || key === 'g') {
          setDialog({ kind: key === 's' ? 'step' : 'region', id: selectedRoom.id })
        } else {
          const focus = ({ p: 'puzzle', w: 'danger', u: 'uses' } as const)[key as 'p' | 'w' | 'u']
          setDialog({ kind: 'room', id: selectedRoom.id, focus })
        }
        break
      }
      case '/':
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
        break
      case 'r':
      case 'R':
        setOverlay((o) => !o)
        break
      case 'v':
      case 'V':
        toggleFullInfo()
        break
      case 'a':
      case 'A':
        e.preventDefault() // keep the keypress out of the dialog's textarea
        if (selectedLink) cycleArrow(selectedLink.id)
        else setDialog({ kind: 'auto', id: '' })
        break
      case 'e':
      case 'E':
        e.preventDefault() // keep the keypress out of the dialog's input
        if (selectedLink) setDialog({ kind: 'label', id: selectedLink.id })
        else if (selectedRoom) setDialog({ kind: 'name', id: selectedRoom.id })
        break
      case 'Delete':
      case 'Backspace':
        e.preventDefault()
        deleteSelection()
        break
      case 'Escape':
        if (dirRoom) setDirRoom(null)
        else if (pending) setPending(null)
        else if (mode !== 'select') setMode('select')
        else if (popupRoom) setPopupRoom(null)
        else if (groupIds.size) setGroup([])
        else setSelection(null)
        break
      case '+':
      case '=':
        zoomCenter(1.2)
        break
      case '-':
      case '_':
        zoomCenter(1 / 1.2)
        break
      case '0':
        zoomCenter(1 / viewRef.current.zoom)
        break
      case 'f':
      case 'F':
        fit()
        break
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowRight': {
        e.preventDefault()
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
        if (selectedRoom || groupIds.size >= 2) {
          change((m) => ({
            ...m,
            rooms: m.rooms.map((r) =>
              r.id === selectedRoom?.id || groupIds.has(r.id)
                ? { ...r, x: r.x + dx * grid, y: r.y + dy * grid }
                : r,
            ),
          }))
        } else {
          setView((v) => ({ ...v, x: v.x - dx * 40, y: v.y - dy * 40 }))
        }
        break
      }
    }
  }

  /* ---------- canvas events ---------- */

  const onCanvasPointerDown = (e: ReactPointerEvent) => {
    if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
      e.preventDefault()
      setPopupRoom(null)
      startPan(e)
      return
    }
    if (e.button !== 0) return
    setPopupRoom(null)
    setDirRoom(null)
    if (mode === 'place') {
      placeRoom(toWorld(e.clientX, e.clientY))
      return
    }
    if (mode === 'select' && !e.shiftKey) {
      setSelection(null)
      setGroup([])
    }
    startPan(e)
  }

  const onCanvasPointerMove = (e: ReactPointerEvent) => {
    if (mode === 'line' && pending) setMouse(toWorld(e.clientX, e.clientY))
  }

  /* ---------- derived ---------- */

  const routeLinks = useMemo(() => routeLinkIds(map), [map])
  const colors = useMemo(() => regionColors(map.rooms, map.regionColors), [map.rooms, map.regionColors])
  const hasRoute = map.rooms.some((r) => r.step > 0)
  const roomsById = useMemo(() => new Map(map.rooms.map((r) => [r.id, r])), [map.rooms])

  const gridSize = grid * view.zoom * (grid * view.zoom < 8 ? 5 : 1)
  const dialogRoom = dialog && dialog.kind !== 'label' ? roomsById.get(dialog.id) : undefined
  const fieldDialog = dialog && dialog.kind in FIELD_DIALOGS ? FIELD_DIALOGS[dialog.kind as RoomField] : undefined
  const dialogLink = dialog?.kind === 'label' ? map.links.find((l) => l.id === dialog.id) : undefined
  /** Existing region names, in legend order, offered as quick picks in the Region dialog. */
  const regionNames = useMemo(() => [...colors.keys()], [colors])

  /** Saves the value typed in (or picked for) the small Step / Region window onto its room. */
  const saveRoomField = (value: string) => {
    if (!dialog || !dialogRoom || !fieldDialog) return
    if (dialog.kind === 'region') rememberRegion(value.trim())
    change((m) => ({
      ...m,
      rooms: m.rooms.map((r) => (r.id === dialogRoom.id ? { ...r, ...fieldDialog.patch(value) } : r)),
    }))
    setDialog(null)
    setPopupRoom(null)
  }
  const popup = popupRoom ? roomsById.get(popupRoom) : undefined

  const pendingFrom = pending ? roomsById.get(pending.roomId) : undefined
  const pendingPoint = pending && pendingFrom ? sidePoint(pendingFrom, pending.side) : null

  const noRoom = !selectedRoom
  const noLine = !selectedLink
  const menuSections: MenuSection[] = [
    {
      title: 'Add',
      items: [
        { id: 'newRoom', label: 'New room', key: 'N', active: mode === 'place' },
        { id: 'autoRoom', label: 'Auto room…', key: 'A' },
        { id: 'drawLine', label: 'Draw line', key: 'L', active: mode === 'line' },
      ],
    },
    {
      title: 'Map',
      items: [
        { id: 'tidy', label: 'Tidy', key: 'T' },
        { id: 'route', label: 'Route overlay', key: 'R', active: overlay },
        { id: 'fit', label: 'Fit to window', key: 'F' },
        { id: 'fullInfo', label: 'Full info', key: 'V', active: fullInfo },
        { id: 'resetZoom', label: 'Reset zoom', key: '0' },
        { id: 'search', label: 'Search', key: '/' },
      ],
    },
    {
      title: 'Selected room',
      items: [
        { id: 'description', label: 'Description…', key: 'D', disabled: noRoom },
        { id: 'items', label: 'Items…', key: 'I', disabled: noRoom },
        { id: 'uses', label: 'Use here…', key: 'U', disabled: noRoom },
        { id: 'puzzle', label: 'Puzzle…', key: 'P', disabled: noRoom },
        { id: 'directions', label: 'Compass points', key: 'C', disabled: noRoom },
        { id: 'danger', label: 'Danger…', key: 'W', disabled: noRoom },
        { id: 'step', label: 'Walkthrough step…', key: 'S', disabled: noRoom },
        { id: 'region', label: 'Region…', key: 'G', disabled: noRoom },
        { id: 'rename', label: 'Rename…', key: 'E', disabled: noRoom },
      ],
    },
    {
      title: 'Selected line',
      items: [
        { id: 'arrow', label: 'Cycle arrow', key: 'A', disabled: noLine },
        { id: 'label', label: 'Label…', key: 'E', disabled: noLine },
        { id: 'delete', label: 'Delete selected', key: 'Del', disabled: !selection && groupIds.size < 2 },
      ],
    },
    {
      title: 'File',
      items: [
        { id: 'newMap', label: 'New map', disabled: map.rooms.length === 0 && map.links.length === 0 },
        { id: 'save', label: 'Save', key: `${MOD}S` },
        { id: 'load', label: 'Load…', key: `${MOD}O` },
        { id: 'export', label: 'Export PDF', disabled: map.rooms.length === 0 },
      ],
    },
    {
      title: 'Help',
      items: [{ id: 'manual', label: 'User manual' }],
    },
  ]

  return (
    <div className="app">
      <header className="toolbar">
        <span className="brand">IF Atlas</span>
        <div className="menu-wrap">
          <button
            type="button"
            className={menuOpen ? 'active' : ''}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            Menu <kbd>M</kbd>
          </button>
          {menuOpen && (
            <>
              <div className="menu-backdrop" onPointerDown={() => setMenuOpen(false)} />
              <div className="menu" role="menu">
                {menuSections.map((section) => (
                  <div className="menu-section" key={section.title}>
                    <div className="menu-title">{section.title}</div>
                    {section.items.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        className={`menu-item${item.active ? ' active' : ''}`}
                        disabled={item.disabled}
                        onClick={() => {
                          setMenuOpen(false)
                          runCommand(item.id)
                        }}
                      >
                        <span>{item.label}</span>
                        {item.key && <kbd>{item.key}</kbd>}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="group">
          <button type="button" onClick={undo} disabled={!canUndo}>
            Undo
          </button>
          <button type="button" onClick={redo} disabled={!canRedo}>
            Redo
          </button>
        </div>
        <div className="group search">
          <input
            ref={searchRef}
            type="search"
            aria-label="Search the map"
            placeholder="Search rooms, items, notes…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(-1)
            }}
            onKeyDown={onSearchKeyDown}
          />
          {searching && (
            <span className="search-count">
              {hits.length === 0 ? 'No matches' : `${cursor >= 0 ? cursor + 1 : '–'} / ${hits.length}`}
            </span>
          )}
        </div>
        <div className="group" title="Grid size for placing, resizing and tidying rooms (Option+Command+Up/Down)">
          <button type="button" aria-label="Smaller grid" onClick={() => changeGrid(-GRID_STEP)}>
            −
          </button>
          <span className="grid-level">Grid {grid}</span>
          <button type="button" aria-label="Larger grid" onClick={() => changeGrid(GRID_STEP)}>
            +
          </button>
        </div>
        <div className="group zoom">
          <button type="button" aria-label="Zoom out" onClick={() => zoomCenter(1 / 1.2)}>
            −
          </button>
          <span className="zoom-level">{Math.round(view.zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => zoomCenter(1.2)}>
            +
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void onFileChosen(e.target.files?.[0])}
        />
      </header>

      <div
        ref={canvasRef}
        className={`canvas mode-${mode}${spaceHeld ? ' pan-ready' : ''}${fullInfo ? ' full-info' : ''}`}
        style={{
          backgroundSize: `${gridSize}px ${gridSize}px`,
          // The dots sit in the middle of each background tile, so shift by half a tile to put them on the grid lines rooms snap to.
          backgroundPosition: `${view.x - gridSize / 2}px ${view.y - gridSize / 2}px`,
        }}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onCanvasPointerMove}
      >
        <div className="map-title" onPointerDown={(e) => e.stopPropagation()}>
          <input
            type="text"
            aria-label="Map title"
            placeholder="Map title"
            autoCapitalize="sentences"
            value={map.title ?? ''}
            onFocus={() => {
              titleEdited.current = false
            }}
            onChange={(e) => onTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
            }}
          />
        </div>

        <div
          className="world"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
        >
          <svg className="links" aria-label="Connections">
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
              </marker>
              <marker
                id="arrow-sel"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" className="arrow-head sel" />
              </marker>
            </defs>
            {map.links.map((l) => {
              const a = linkPoints.get(`${l.id}:from`)
              const b = linkPoints.get(`${l.id}:to`)
              if (!a || !b) return null
              const sel = selectedLink?.id === l.id
              const marker = `url(#${sel ? 'arrow-sel' : 'arrow'})`
              return (
                <g key={l.id}>
                  <line
                    className="link-hit"
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    onPointerDown={(e) => {
                      if (e.button === 1 || spaceRef.current) return
                      e.stopPropagation()
                    }}
                    onClick={() => onLinkClick(l.id)}
                  />
                  <line
                    className={`link${sel ? ' sel' : ''}${overlay && routeLinks.has(l.id) ? ' route' : ''}${
                      hitLinks.has(l.id) ? ' match' : ''
                    }`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    strokeDasharray={l.dashed ? '8 6' : undefined}
                    markerEnd={l.arrow === 'to' ? marker : undefined}
                    markerStart={l.arrow === 'from' ? marker : undefined}
                  />
                  {l.label && (
                    <text
                      className="link-label"
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                    >
                      {l.label}
                    </text>
                  )}
                </g>
              )
            })}
            {mode === 'line' && pendingPoint && mouse && (
              <line
                className="link preview"
                x1={pendingPoint.x}
                y1={pendingPoint.y}
                x2={mouse.x}
                y2={mouse.y}
              />
            )}
          </svg>
          {map.rooms.map((room) => (
            <RoomBox
              key={room.id}
              room={room}
              selected={selectedRoom?.id === room.id || groupIds.has(room.id)}
              overlay={overlay}
              color={colors.get(room.region)}
              dimmed={searching ? !hitRooms.has(room.id) : overlay && hasRoute && room.step === 0}
              matched={searching && hitRooms.has(room.id)}
              mode={mode}
              pending={pending}
              exits={room.exits ?? []}
              editingExits={dirRoom === room.id}
              onExitToggle={toggleExit}
              onPointerDown={onRoomPointerDown}
              onResizeStart={onResizeStart}
              onHandleClick={onHandleClick}
              fullInfo={fullInfo}
            />
          ))}
        </div>

        {map.rooms.length === 0 && mode === 'select' && (
          <div className="empty">Press N (or click New Room) to add your first room.</div>
        )}

        {searching && hits.length > 0 && (
          <div className="results" role="listbox" aria-label="Search results" onPointerDown={(e) => e.stopPropagation()}>
            {hits.map((h, i) => (
              <button
                key={`${h.kind}:${h.id}`}
                type="button"
                role="option"
                aria-selected={i === cursor}
                className={`result${i === cursor ? ' current' : ''}`}
                onClick={() => goToHit(h, i)}
              >
                <span className="result-title">{h.title}</span>
                <span className="result-meta">
                  {h.field}: {h.snippet}
                </span>
              </button>
            ))}
          </div>
        )}

        {colors.size > 0 && (
          <div className="legend" aria-label="Regions">
            {groupIds.size >= 2 && (
              <div className="legend-hint">Click a region to give it to the {groupIds.size} selected rooms</div>
            )}
            {[...colors].map(([name, color]) => (
              <button
                key={name}
                type="button"
                className="legend-item"
                title={
                  groupIds.size >= 2
                    ? `Put the ${groupIds.size} selected rooms in ${name}`
                    : 'Click to rename this region or change its colour'
                }
                style={{ ['--region' as string]: color }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => (groupIds.size >= 2 ? assignRegion(name) : setDialog({ kind: 'regionName', id: name }))}
              >
                <span className="legend-swatch" />
                {name}
              </button>
            ))}
          </div>
        )}

        {popup && (
          <div
            className="popup"
            style={{
              left: Math.min(
                view.x + (popup.x + popup.w) * view.zoom + 8,
                window.innerWidth - 190,
              ),
              top: view.y + popup.y * view.zoom,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="popup-title">{popup.name}</div>
            <button type="button" onClick={() => setDialog({ kind: 'room', id: popup.id, focus: 'description' })}>
              {popup.description ? 'Edit description' : 'Add description'} <kbd>D</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'room', id: popup.id, focus: 'items' })}>
              {popup.items.length ? 'Edit items' : 'Add items'} <kbd>I</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'room', id: popup.id, focus: 'uses' })}>
              {popup.uses.length ? 'Edit use here' : 'Add use here'} <kbd>U</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'room', id: popup.id, focus: 'puzzle' })}>
              {popup.puzzle ? 'Edit puzzle' : 'Add puzzle'} <kbd>P</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirRoom(popup.id)
                setPopupRoom(null)
              }}
            >
              Compass points <kbd>C</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'room', id: popup.id, focus: 'danger' })}>
              {popup.danger ? 'Edit danger' : 'Add danger'} <kbd>W</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'step', id: popup.id })}>
              {popup.step ? `Step ${popup.step}` : 'Set step'} <kbd>S</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'region', id: popup.id })}>
              {popup.region ? 'Edit region' : 'Set region'} <kbd>G</kbd>
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'name', id: popup.id })}>
              Rename <kbd>E</kbd>
            </button>
            <button type="button" className="danger" onClick={deleteSelection}>
              Delete <kbd>Del</kbd>
            </button>
          </div>
        )}
      </div>

      <footer className="status">
        <span>{statusText(mode, pending, selection, autoRoom?.name, groupIds.size, dirRoom !== null)}</span>
        {notice && <span className="notice">{notice}</span>}
      </footer>

      {dialog && dialogRoom && dialog.kind === 'name' && (
        <EditDialog
          title="Room name"
          initial={dialogRoom.name}
          eachWord
          onCancel={() => setDialog(null)}
          onSave={(v) => {
            change((m) => ({
              ...m,
              rooms: m.rooms.map((r) => (r.id === dialogRoom.id ? { ...r, name: v.trim() || r.name } : r)),
            }))
            setDialog(null)
            setPopupRoom(null)
          }}
        />
      )}
      {dialog?.kind === 'regionName' && (
        <RegionDialog
          name={dialog.id}
          autoColor={regionColors(map.rooms).get(dialog.id) ?? '#888888'}
          customColor={map.regionColors?.[dialog.id] ?? null}
          onCancel={() => setDialog(null)}
          onSave={(rawName, picked) => {
            const oldName = dialog.id
            const newName = rawName.trim() || oldName
            const oldColor = map.regionColors?.[oldName] ?? null
            setDialog(null)
            if (newName === oldName && picked === oldColor) return
            change((m) => {
              const overrides = { ...m.regionColors }
              delete overrides[oldName]
              if (picked) overrides[newName] = picked
              return {
                ...m,
                rooms:
                  newName === oldName
                    ? m.rooms
                    : m.rooms.map((r) => (r.region === oldName ? { ...r, region: newName } : r)),
                regionColors: overrides,
              }
            })
            if (lastRegion.current === oldName) rememberRegion(newName)
          }}
        />
      )}
      {dialog?.kind === 'auto' && (
        <EditDialog
          title="Auto room"
          hint="First line is the room name; the lines after it become the description. Paste or type, then Ctrl/Cmd+Enter."
          multiline
          firstLineWords
          initial=""
          onCancel={() => setDialog(null)}
          onSave={(v) => {
            const parsed = parseAutoRoom(v)
            setDialog(null)
            if (!parsed) return
            setAutoRoom(parsed)
            setMode('place')
            setPending(null)
            setPopupRoom(null)
          }}
        />
      )}
      {dialog && dialogRoom && dialog.kind === 'room' && (
        <RoomEditor
          roomName={dialogRoom.name}
          initial={{
            description: dialogRoom.description,
            items: dialogRoom.items,
            uses: dialogRoom.uses,
            danger: dialogRoom.danger,
            puzzle: dialogRoom.puzzle,
          }}
          focus={dialog.focus ?? 'description'}
          onCancel={() => setDialog(null)}
          onSave={(text) => {
            change((m) => ({
              ...m,
              rooms: m.rooms.map((r) => (r.id === dialogRoom.id ? { ...r, ...text } : r)),
            }))
            setDialog(null)
            setPopupRoom(null)
          }}
        />
      )}
      {dialog && dialogRoom && fieldDialog && (
        <EditDialog
          title={`${fieldDialog.title} – ${dialogRoom.name}`}
          hint={fieldDialog.hint}
          multiline={fieldDialog.multiline}
          initial={fieldDialog.initial(dialogRoom)}
          onCancel={() => setDialog(null)}
          onSave={saveRoomField}
        >
          {dialog.kind === 'region' && regionNames.length > 0 && (
            <div className="region-picks" role="group" aria-label="Existing regions">
              <span className="region-picks-label">Existing regions – click one to use it</span>
              <div className="region-picks-list">
                {regionNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={`region-pick${dialogRoom.region === name ? ' current' : ''}`}
                    style={{ ['--region' as string]: colors.get(name) ?? '#888888' }}
                    aria-pressed={dialogRoom.region === name}
                    onClick={() => saveRoomField(name)}
                  >
                    <span className="legend-swatch" />
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </EditDialog>
      )}
      {dialog && dialogLink && (
        <EditDialog
          title="Line label"
          hint="Rename the line, or pick Up/Down or In/Out below, which also makes it dashed. Leave empty to remove the label."
          initial={dialogLink.label}
          onCancel={() => setDialog(null)}
          onSave={(v) => {
            change((m) => ({
              ...m,
              links: m.links.map((l) => (l.id === dialogLink.id ? { ...l, label: v.trim() } : l)),
            }))
            setDialog(null)
          }}
        >
          <div className="quick-options">
            {['Up/Down', 'In/Out'].map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => {
                  change((m) => ({
                    ...m,
                    links: m.links.map((l) => (l.id === dialogLink.id ? { ...l, label: text, dashed: true } : l)),
                  }))
                  setDialog(null)
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </EditDialog>
      )}
    </div>
  )
}
