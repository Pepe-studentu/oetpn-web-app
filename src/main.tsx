import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Register all type mods (built-ins and user mods) before any UI renders.
import './mods/types'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
