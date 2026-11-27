import { useEffect, useRef } from 'react'

/**
 * While something is open, a tap anywhere outside it closes it. Whatever was
 * being typed is saved first (the text box saves when it loses focus).
 */
export function useTapAway<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    if (!open) return
    function onTap(event: PointerEvent) {
      const box = ref.current
      if (!box || box.contains(event.target as Node)) return
      const typing = document.activeElement
      if (typing instanceof HTMLElement && box.contains(typing)) typing.blur()
      close.current()
    }
    document.addEventListener('pointerdown', onTap)
    return () => document.removeEventListener('pointerdown', onTap)
  }, [open])

  return ref
}
