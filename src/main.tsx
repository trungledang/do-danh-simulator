import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applySavedAppearance } from './lib/theme'

applySavedAppearance() // sáng/tối đã lưu áp trước lần vẽ đầu, không loé màn sáng

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
