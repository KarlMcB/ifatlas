import type { PointerEvent } from 'react'
import { SIDES } from '../types.ts'
import type { Anchor, Mode, Room, Side } from '../types.ts'

interface Props {
  room: Room
  selected: boolean
  /** Walkthrough overlay: show step numbers and dim rooms that are not on the route. */
  overlay: boolean
  /** Colour of this room's region, if it has one. */
  color?: string
  dimmed: boolean
  /** This room matches the current search. */
  matched: boolean
  mode: Mode
  pending: Anchor | null
  /** Directions flagged as still needing a line. */
  exits: Side[]
  /** The compass points of this room are being edited. */
  editingExits: boolean
  onExitToggle: (roomId: string, side: Side) => void
  onPointerDown: (e: PointerEvent, room: Room) => void
  onResizeStart: (e: PointerEvent, room: Room) => void
  onHandleClick: (roomId: string, side: Side) => void
  /** Hovering the box shows everything written out, instead of one icon at a time. */
  fullInfo: boolean
}

function DescriptionIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M3 1.5h7l3 3v10H3z M10 1.5v3h3 M5.5 8h5 M5.5 10.5h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ItemsIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M2 5.5 8 2l6 3.5v5L8 14l-6-3.5z M2 5.5 8 9l6-3.5 M8 9v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function RoomBox({
  room,
  selected,
  overlay,
  color,
  dimmed,
  matched,
  mode,
  pending,
  exits,
  editingExits,
  onExitToggle,
  onPointerDown,
  onResizeStart,
  onHandleClick,
  fullInfo,
}: Props) {
  const fullSections = [
    { key: 'items', label: 'Items', cls: '', icon: <ItemsIcon />, lines: room.items },
    { key: 'uses', label: 'Use or drop here', cls: 'uses-icon', icon: <b>→</b>, lines: room.uses },
    { key: 'puzzle', label: 'Puzzle', cls: 'puzzle-icon', icon: <b>?</b>, lines: room.puzzle ? room.puzzle.split('\n') : [] },
    { key: 'danger', label: 'Danger', cls: 'danger-icon', icon: <b>⚠</b>, lines: room.danger ? room.danger.split('\n') : [] },
  ].filter((s) => s.lines.length > 0)

  return (
    <div
      className={`room${selected ? ' selected' : ''}${room.danger ? ' has-danger' : ''}${room.region ? ' has-region' : ''}${dimmed ? ' dimmed' : ''}${matched ? ' matched' : ''}`}
      style={{
        left: room.x,
        top: room.y,
        width: room.w,
        height: room.h,
        ['--region' as string]: color ?? 'transparent',
      }}
      onPointerDown={(e) => onPointerDown(e, room)}
    >
      {room.region && <div className="room-stripe" />}
      {overlay && room.step > 0 && <div className="step-badge">{room.step}</div>}
      <div className="room-name" title={room.name}>
        {room.name}
      </div>
      <div className="room-icons">
        {room.danger && (
          <span className="icon danger-icon">
            <b aria-label="Danger">⚠</b>
            <span className="tip">
              <strong>Danger</strong>
              <ul>
                {room.danger.split('\n').map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </span>
          </span>
        )}
        {room.puzzle && (
          <span className="icon puzzle-icon">
            <b aria-label="Puzzle">?</b>
            <span className="tip">
              <strong>Puzzle</strong>
              <ul>
                {room.puzzle.split('\n').map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </span>
          </span>
        )}
        {room.description && (
          <span className="icon">
            <DescriptionIcon />
            <span className="tip">{room.description}</span>
          </span>
        )}
        {room.items.length > 0 && (
          <span className="icon">
            <ItemsIcon />
            <span className="tip">
              <strong>Items</strong>
              <ul>
                {room.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </span>
          </span>
        )}
        {room.uses.length > 0 && (
          <span className="icon uses-icon">
            <b aria-label="Use here">→</b>
            <span className="tip">
              <strong>Use or drop here</strong>
              <ul>
                {room.uses.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </span>
          </span>
        )}
      </div>
      {fullInfo && !editingExits && fullSections.length > 0 && (
        <div className="full-tip">
          {fullSections.map((sec) => (
            <div className="full-row" key={sec.key}>
              <span className={`icon ${sec.cls}`}>{sec.icon}</span>
              <div>
                <strong>{sec.label}</strong>
                <ul>
                  {sec.lines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
      {!editingExits && exits.map((side) => <span key={side} className={`exit-dot h-${side}`} />)}
      {editingExits &&
        SIDES.map((side) => (
          <button
            key={side}
            type="button"
            aria-label={`Mark ${side} as needing a line`}
            aria-pressed={exits.includes(side)}
            className={`handle exit-point h-${side}${exits.includes(side) ? ' filled' : ''}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onExitToggle(room.id, side)
            }}
          />
        ))}
      {mode === 'select' && !editingExits && <div className="resize" onPointerDown={(e) => onResizeStart(e, room)} />}
      {mode === 'line' &&
        SIDES.map((side) => (
          <button
            key={side}
            type="button"
            aria-label={`Connect at ${side}`}
            className={`handle h-${side}${
              pending?.roomId === room.id && pending.side === side ? ' active' : ''
            }${exits.includes(side) ? ' marked' : ''}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onHandleClick(room.id, side)
            }}
          />
        ))}
    </div>
  )
}
