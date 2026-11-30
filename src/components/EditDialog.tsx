import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  hint?: string
  initial: string
  multiline?: boolean
  /** Capitalize every word instead of just the first letter of each line. */
  eachWord?: boolean
  /** Capitalize every word of the first line (a name) and the start of later lines. */
  firstLineWords?: boolean
  onSave: (value: string) => void
  onCancel: () => void
  /** Extra content shown under the text field, e.g. quick-pick buttons. */
  children?: ReactNode
}

/** Capitalizes the first letter of the text and of every line. */
const capitalize = (s: string) => s.replace(/(^|\n)(\p{Ll})/gu, (_, start: string, c: string) => start + c.toUpperCase())

/** Capitalizes the first letter of every word. */
const capitalizeWords = (s: string) => s.replace(/(^|\s)(\p{Ll})/gu, (_, start: string, c: string) => start + c.toUpperCase())

const capitalizeFirstLineWords = (s: string) => {
  const nl = s.indexOf('\n')
  return nl < 0 ? capitalizeWords(s) : capitalizeWords(s.slice(0, nl)) + capitalize(s.slice(nl))
}

export default function EditDialog({ title, hint, initial, multiline, eachWord, firstLineWords, onSave, onCancel, children }: Props) {
  const [value, setValue] = useState(initial)
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  useEffect(() => {
    const focus = () => {
      fieldRef.current?.focus()
      fieldRef.current?.select()
    }
    focus()
    // The click that opened the dialog can move focus to the page once its mousedown
    // default action runs, so claim focus again right after it.
    const t = setTimeout(focus, 0)
    return () => clearTimeout(t)
  }, [])

  const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const el = e.target
    const next = firstLineWords
      ? capitalizeFirstLineWords(el.value)
      : eachWord
        ? capitalizeWords(el.value)
        : capitalize(el.value)
    if (next !== el.value) {
      // Same length, so the caret stays where it was.
      const pos = el.selectionStart
      el.value = next
      el.setSelectionRange(pos, pos)
    }
    setValue(next)
  }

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
            autoCapitalize="sentences"
            value={value}
            onChange={onChange}
            onKeyDown={onKeyDown}
          />
        ) : (
          <input
            ref={fieldRef}
            type="text"
            autoCapitalize={eachWord ? 'words' : 'sentences'}
            value={value}
            onChange={onChange}
            onKeyDown={onKeyDown}
          />
        )}
        {children}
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
