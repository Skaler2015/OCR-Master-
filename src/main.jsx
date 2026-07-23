import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

window.addEventListener('error', (e) => {
  window.omp?.logError('Renderer error', `${e.message} @ ${e.filename}:${e.lineno}`)
})
window.addEventListener('unhandledrejection', (e) => {
  window.omp?.logError('Unhandled rejection', String(e.reason?.stack || e.reason))
})

createRoot(document.getElementById('root')).render(<App />)
