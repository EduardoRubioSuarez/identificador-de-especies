import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { supabase } from './lib/supabase'

// Solo en desarrollo y sin Supabase se usan los datos del repositorio; la versión publicada no los incluye.
const localData = import.meta.env.DEV && !supabase ? (await import('./engine/localData')).localData : undefined

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App localData={localData} />
  </StrictMode>,
)
