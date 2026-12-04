import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'

export type EditorField = 'description' | 'items' | 'uses' | 'danger' | 'puzzle'
type AddField = Exclude<EditorField, 'description'>

export interface RoomText {
  description: string
  items: string[]
  uses: string[]
  danger: string
  puzzle: string
}

interface Props {
  roomName: string
  initial: RoomText
  /** The field that gets the cursor when the window opens. */
  focus: EditorField
  onSave: (text: RoomText) => void
  onCancel: () => void
}

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent)

/**
 * The chord that adds highlighted text to a field. On a Mac, Option + letter types a symbol (or starts
 * an accent) and replaces the highlight, so Mac uses Control + Shift + letter, which types nothing.
 * Elsewhere Alt + letter is free.
 */
const CHORD_LABEL = IS_MAC ? '⌃⇧' : 'Alt+'
const isChord = (e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) =>
  IS_MAC ? e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey : e.altKey && !e.ctrlKey && !e.metaKey

/** The four fields phrases can be added to, in the order they are shown. */
const SIDE_FIELDS: { key: AddField; label: string; letter: string; empty: string }[] = [
  { key: 'items', label: 'Items', letter: 'I', empty: 'Things found or picked up here' },
  { key: 'danger', label: 'Danger', letter: 'D', empty: 'Deaths, thieves, things to save before' },
  { key: 'uses', label: 'Use here', letter: 'U', empty: 'Things to use, drop or give here' },
  { key: 'puzzle', label: 'Puzzle', letter: 'P', empty: 'The puzzle and how to solve it' },
]

/** The chord's letter adds the highlighted text to a field. Matched by physical key, not the typed character. */
const CHORDS: Record<string, AddField> = { KeyI: 'items', KeyD: 'danger', KeyU: 'uses', KeyP: 'puzzle' }

/** When a phrase is in several fields the first of these wins its shading. */
const SHADE_ORDER: AddField[] = ['danger', 'puzzle', 'uses', 'items']

/** Capitalizes the first letter of the text and of every line. */
const capitalize = (s: string) => s.replace(/(^|\n)(\p{Ll})/gu, (_, start: string, c: string) => start + c.toUpperCase())

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const toLines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

/** Cleans a highlighted phrase: one line, no stray quotes or end punctuation, first letter capitalized. */
function tidyPhrase(raw: string): string {
  const t = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["“”]+/, '')
    .replace(/[\s.,;:!?"“”]+$/, '')
  return t.replace(/^\p{Ll}/u, (c) => c.toUpperCase())
}

interface Segment {
  text: string
  field: AddField | null
}

/** Splits the description into plain and shaded parts: shaded wherever a line of a field appears in it. */
function shade(description: string, fields: Record<AddField, string>): Segment[] {
  const found: { start: number; end: number; field: AddField }[] = []
  const seen = new Set<string>()
  for (const field of SHADE_ORDER) {
    for (const line of toLines(fields[field])) {
      const key = line.toLowerCase()
      if (line.length < 2 || seen.has(key)) continue
      seen.add(key)
      const pattern = line.split(/\s+/).map(escapeRegExp).join('\\s+')
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'giu')
      for (const m of description.matchAll(re)) {
        const start = m.index ?? 0
        found.push({ start, end: start + m[0].length, field })
      }
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start))
  const out: Segment[] = []
  let pos = 0
  for (const f of found) {
    if (f.start < pos) continue
    if (f.start > pos) out.push({ text: description.slice(pos, f.start), field: null })
    out.push({ text: description.slice(f.start, f.end), field: f.field })
    pos = f.end
  }
  if (pos < description.length) out.push({ text: description.slice(pos), field: null })
  return out
}

export default function RoomEditor({ roomName, initial, focus, onSave, onCancel }: Props) {
  const [text, setText] = useState<Record<EditorField, string>>({
    description: initial.description,
    items: initial.items.join('\n'),
    uses: initial.uses.join('\n'),
    danger: initial.danger,
    puzzle: initial.puzzle,
  })
  const [selected, setSelected] = useState('')
  const [flash, setFlash] = useState<AddField | null>(null)
  const fieldRefs = useRef<Partial<Record<EditorField, HTMLTextAreaElement | null>>>({})
  const backdropRef = useRef<HTMLDivElement>(null)
  const guard = useRef<{ box: HTMLTextAreaElement; value: string; start: number; end: number } | null>(null)

  useEffect(() => {
    const focusField = () => {
      const el = fieldRefs.current[focus]
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
    focusField()
    // The click that opened the window can move focus to the page afterwards, so claim it again.
    const t = setTimeout(focusField, 0)
    return () => clearTimeout(t)
  }, [focus])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 700)
    return () => clearTimeout(t)
  }, [flash])

  const segments = useMemo(
    () => shade(text.description, { items: text.items, uses: text.uses, danger: text.danger, puzzle: text.puzzle }),
    [text],
  )

  const onChange = (field: EditorField) => (e: ChangeEvent<HTMLTextAreaElement>) => {
    const el = e.target
    const g = guard.current
    if (g && g.box === el && el.value !== g.value) {
      el.value = g.value
      el.setSelectionRange(g.end, g.end)
      return
    }
    const next = capitalize(el.value)
    if (next !== el.value) {
      // Same length, so the caret stays where it was.
      const pos = el.selectionStart
      el.value = next
      el.setSelectionRange(pos, pos)
    }
    setText((t) => ({ ...t, [field]: next }))
  }

  const readSelection = () => {
    const el = fieldRefs.current.description
    if (!el) return
    setSelected(el.selectionStart !== el.selectionEnd ? el.value.slice(el.selectionStart, el.selectionEnd) : '')
  }

  /** Copies the highlighted description text into a field, tidied and without duplicates. */
  const addSelection = (field: AddField) => {
    const el = fieldRefs.current.description
    if (!el) return
    const phrase = tidyPhrase(el.value.slice(el.selectionStart, el.selectionEnd))
    if (!phrase) return
    const lines = toLines(text[field])
    if (!lines.some((l) => l.toLowerCase() === phrase.toLowerCase())) {
      setText((t) => ({ ...t, [field]: [...toLines(t[field]), phrase].join('\n') }))
      // Show the newest entry once it has been rendered.
      setTimeout(() => {
        const target = fieldRefs.current[field]
        if (target) target.scrollTop = target.scrollHeight
      }, 0)
    }
    setFlash(field)
    // Collapse the highlight so the same text is not added twice by accident.
    el.setSelectionRange(el.selectionEnd, el.selectionEnd)
    setSelected('')
  }

  const save = () =>
    onSave({
      description: text.description.trim(),
      items: toLines(text.items),
      uses: toLines(text.uses),
      danger: toLines(text.danger).join('\n'),
      puzzle: toLines(text.puzzle).join('\n'),
    })

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      save()
    } else if (isChord(e) && CHORDS[e.code]) {
      e.preventDefault()
      // If anything still types into the box in the next instant (a symbol from the keyboard layout, say),
      // undo it, so a chord can never replace the highlighted text.
      const box = e.target
      if (box instanceof HTMLTextAreaElement) {
        guard.current = { box, value: box.value, start: box.selectionStart, end: box.selectionEnd }
        setTimeout(() => (guard.current = null), 200)
      }
      addSelection(CHORDS[e.code])
    }
  }

  const preview = selected.replace(/\s+/g, ' ').trim()
  const shortPreview = preview.length > 36 ? `${preview.slice(0, 35)}…` : preview

  return (
    <div className="dialog-backdrop" onPointerDown={onCancel}>
      <div
        className="dialog room-editor"
        role="dialog"
        aria-label={`Edit room – ${roomName}`}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <h2>Edit room – {roomName}</h2>
        <div className="editor-grid">
          <section className="editor-main">
            <label className="field-label" htmlFor="room-description">
              Description
            </label>
            <div className="hl-wrap">
              <div className="hl-backdrop" ref={backdropRef} aria-hidden="true">
                {segments.map((seg, i) =>
                  seg.field ? (
                    <mark key={i} className={`hl hl-${seg.field}`}>
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  ),
                )}
                {'​'}
              </div>
              <textarea
                id="room-description"
                className="hl-input"
                ref={(el) => {
                  fieldRefs.current.description = el
                }}
                autoCapitalize="sentences"
                spellCheck={false}
                value={text.description}
                onChange={onChange('description')}
                onSelect={readSelection}
                onKeyUp={readSelection}
                onMouseUp={readSelection}
                onScroll={(e) => {
                  if (backdropRef.current) backdropRef.current.scrollTop = e.currentTarget.scrollTop
                }}
              />
            </div>
            <div className="add-bar">
              <span className="add-label">
                {selected ? (
                  <>
                    Add <strong>“{shortPreview}”</strong> to:
                  </>
                ) : (
                  'Highlight words in the description, then add them to:'
                )}
              </span>
              <div className="add-buttons">
                {SIDE_FIELDS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    disabled={!selected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addSelection(f.key)}
                  >
                    <span className={`hue hue-${f.key}`} />
                    {f.label} <kbd>{CHORD_LABEL}{f.letter}</kbd>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="editor-side">
            {SIDE_FIELDS.map((f) => (
              <div key={f.key} className={`side-field${flash === f.key ? ' flash' : ''}`}>
                <label className="field-label" htmlFor={`room-${f.key}`}>
                  <span className={`hue hue-${f.key}`} />
                  {f.label}
                </label>
                <textarea
                  id={`room-${f.key}`}
                  ref={(el) => {
                    fieldRefs.current[f.key] = el
                  }}
                  rows={3}
                  placeholder={f.empty}
                  autoCapitalize="sentences"
                  spellCheck={false}
                  value={text[f.key]}
                  onChange={onChange(f.key)}
                />
              </div>
            ))}
          </section>
        </div>
        <p className="dialog-hint">
          One entry per line. Copied phrases stay in the description and are shaded there. Ctrl/Cmd+Enter saves.
        </p>
        <div className="dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={save}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
