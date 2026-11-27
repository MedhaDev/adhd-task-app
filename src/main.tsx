import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { startTheme } from './theme/theme'
import App from './App.tsx'
import { startFreshVersionCheck } from './lib/freshVersion'

// Paint paper or carbon (following the device) before the first render.
startTheme()

// Home Screen apps keep running an old version; pick up a new one when you come back.
startFreshVersionCheck()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
