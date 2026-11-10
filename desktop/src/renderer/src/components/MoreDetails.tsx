import { useEffect, useRef, type ReactNode } from 'react'
import { useT } from '@/store/prefs'

/** Never leave a validation error hidden inside a collapsed section. */
export function MoreDetails({ children, label, initialOpen = false, className = '' }: { children: ReactNode; label?: ReactNode; initialOpen?: boolean; className?: string }) {
  const t = useT()
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const element = ref.current!
    const reveal = () => { if (element.querySelector('[aria-invalid="true"], [role="alert"]')) element.open = true }
    reveal()
    const observer = new MutationObserver(reveal)
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-invalid'] })
    return () => observer.disconnect()
  }, [])
  return <details ref={ref} open={initialOpen || undefined} className={`more-controls ${className}`}>
    <summary>{label ?? t('تفاصيل إضافية', 'More details')}</summary><div className="px-3 pb-3">{children}</div>
  </details>
}
