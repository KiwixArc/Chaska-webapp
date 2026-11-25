import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/**
 * Punto de entrada raíz de la SPA Ch'asca WebApp.
 * Monta la aplicación React 19 dentro de `<StrictMode>` sobre el nodo DOM `#root`.
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
