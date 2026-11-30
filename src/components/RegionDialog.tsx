import { useEffect, useRef, useState } from 'react'
import { SWATCHES } from '../regions.ts'

interface Props {
  name: string
  /** The colour the region gets automatically. */
  autoColor: string
  /** The colour chosen by hand, or null if the region uses its automatic colour. */
  customColor: string | null
  /** `color` is null when the region should use its automatic colour. */
  onSave: (name: string, color: string | null) => void
  onCancel: () => void
}

const capitalize = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase())

export default function RegionDialog({ name, autoColor, customColor, onSave, onCancel }: Props) {
  const [text, setText] = useState(name)
  const [picked, setPicked] = useState<string | null>(customColor)
  const inputRef = useRef<HTMLInputElement>(null)
  const shown = picked ?? autoColor

  useEffect(() => {
    const focus = () => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    focus()
    const t = setTimeout(focus, 0)
    return () => clearTimeout(t)
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'text') {
      e.preventDefault()
      onSave(text, picked)
    }
  }

  return (
    <div className="dialog-backdrop" onPointerDown={onCancel}>
      <div
        className="dialog"
        role="dialog"
        aria-label="Edit region"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <h2>Edit region</h2>
        <label className="field-label" htmlFor="region-name">
          Name
        </label>
        <input
          id="region-name"
          ref={inputRef}
          type="text"
          autoCapitalize="sentences"
          value={text}
          onChange={(e) => setText(capitalize(e.target.value))}
        />
        <p className="dialog-hint">
          Renames the region on every room in it. Using the name of another region merges the two.
        </p>

        <div className="field-label">Colour</div>
        <div className="swatches">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch${shown.toLowerCase() === c ? ' chosen' : ''}`}
              style={{ background: c }}
              aria-label={`Use colour ${c}`}
              onClick={() => setPicked(c)}
            />
          ))}
        </div>
        <div className="color-row">
          <label className="color-wheel">
            <input type="color" value={shown} onChange={(e) => setPicked(e.target.value)} />
            Custom colour…
          </label>
          <span className="color-preview" style={{ background: shown }} />
          <button type="button" disabled={picked === null} onClick={() => setPicked(null)}>
            Automatic
          </button>
        </div>

        <div className="dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => onSave(text, picked)}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
