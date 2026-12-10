import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'

interface MemoTextareaProps
  extends Pick<ComponentProps<'textarea'>, 'aria-label' | 'placeholder' | 'rows' | 'onFocus' | 'onBlur'> {
  value: string
  onSave: (text: string) => void
}

export function MemoTextarea({ value, onSave, onBlur, ...props }: MemoTextareaProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pendingSave = useRef<(() => void) | undefined>(undefined)

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    const save = pendingSave.current
    pendingSave.current = undefined
    save?.()
  }, [])

  useEffect(() => flush, [flush])

  function finishEdit() {
    flush()
    setDraft(null)
  }

  return (
    <textarea
      {...props}
      value={draft ?? value}
      onChange={(event) => {
        const text = event.currentTarget.value
        setDraft(text)
        window.clearTimeout(timer.current)
        pendingSave.current = () => onSave(text)
        timer.current = window.setTimeout(finishEdit, 300)
      }}
      onBlur={(event) => {
        finishEdit()
        onBlur?.(event)
      }}
    />
  )
}
