import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pwa-basis/basis.css'
import './index.css'
import App from './App.tsx'
import { startMeten } from './meten'

// Gebruik meten (F39): één telling bij het starten van de app.
startMeten()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
