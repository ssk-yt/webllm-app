import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { getRouter } from './router'
import './styles.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('#root が見つからない。index.html と整合していない')
}

const router = getRouter()

createRoot(rootElement).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
