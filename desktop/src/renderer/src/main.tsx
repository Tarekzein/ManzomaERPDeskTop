import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import './styles/app.css'
import { queryClient } from '@/lib/query'
import { DialogHost } from '@/components/Dialogs'
import { PrintPreviewHost } from '@/features/print/PrintPreviewHost'
import { PrivacyGate } from '@/workspace/PrivacyGate'
import { usePrivacy } from '@/store/privacy'
import { App } from './App'

/**
 * Toasts are not rendered while the ERP is concealed: nothing appears behind
 * the game, and toasts raised meanwhile are dropped rather than replayed later.
 */
function GatedToaster() {
  const concealed = usePrivacy((state) => state.enabled && state.concealed)
  if (concealed) return null
  return <Toaster position="bottom-left" richColors closeButton dir="auto" toastOptions={{ style: { fontFamily: 'inherit' } }} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <DialogHost />
      <PrintPreviewHost />
      <GatedToaster />
      <PrivacyGate />
    </QueryClientProvider>
  </StrictMode>,
)
