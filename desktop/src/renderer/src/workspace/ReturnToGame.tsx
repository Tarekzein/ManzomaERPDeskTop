import { Gamepad2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { useT } from '@/store/prefs'
import { usePrivacy } from '@/store/privacy'

/**
 * Visible "Return to game" control for every desktop ERP screen (activation,
 * company selection, login, the password gate, the lock screen and workspaces).
 * Renders nothing in browsers, which have no game.
 */
export function ReturnToGame({ size = 'sm', variant = 'ghost', className }: { size?: 'sm' | 'md'; variant?: 'ghost' | 'default'; className?: string }) {
  const t = useT()
  const enabled = usePrivacy((state) => state.enabled)
  if (!enabled) return null
  return (
    <Button size={size} variant={variant} icon={Gamepad2} className={className} data-return-to-game onClick={() => usePrivacy.getState().returnToGame()}>
      {t('العودة إلى اللعبة', 'Return to game')}
    </Button>
  )
}
