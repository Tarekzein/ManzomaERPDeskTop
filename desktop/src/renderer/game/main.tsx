import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './game.css'
import { GameApp } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameApp />
  </StrictMode>,
)
