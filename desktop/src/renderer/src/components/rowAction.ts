import type { KeyboardEvent, MouseEvent } from 'react'

/** A record opens with a click or Enter; embedded controls keep their own action. */
export function rowAction(open: () => void) {
  return {
    tabIndex: 0,
    onClick(event: MouseEvent<HTMLElement>) {
      if (!(event.target as HTMLElement).closest('button, a, input, select, textarea, [role="button"]')) open()
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        open()
      }
    },
  }
}
