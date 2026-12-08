import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { applyTheme, useUI } from './store/uiStore'
import './index.css'

applyTheme(useUI.getState().theme, window.matchMedia('(prefers-color-scheme: dark)').matches)
const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', staleTime: 5000, retry: 1 },
    mutations: { networkMode: 'always', retry: false },
  },
})
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
