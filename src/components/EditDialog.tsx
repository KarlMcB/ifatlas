import { useEffect, useRef, useState } from 'react'

interface Props {
  title: string
  hint?: string
  initial: string
  multiline?: boolean
  onSave: (value: string) => void
  onCancel: () => void
}

export default function EditDialog({ title, hint, initial, multiline, onSave, onCancel }: Props) {
  const [value, setValue] = useState(initial)
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  useEffect(() => {
    fieldRef.current?.focus()
    fieldRef.current?.select()
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    } else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      onSave(value)
    }
  }

  return (
    <div className="dialog-backdrop" onPointerDown={onCancel}>
      <div className="dialog" role="dialog" aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {multiline ? (
          <textarea
            ref={fieldRef}
            rows={7}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
          />
        ) : (
          <input
            ref={fieldRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
          />
        )}
        {hint && <p className="dialog-hint">{hint}</p>}
        <div className="dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => onSave(value)}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
