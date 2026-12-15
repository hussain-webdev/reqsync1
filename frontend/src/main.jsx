import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import axios from 'axios'

// If the backend says the login token is missing or expired (401), or the
// account was deactivated by a project manager, clear the saved login and
// go back to the login page.
axios.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthCall = /\/(login|register)$/.test(err?.config?.url || '')
    const status = err?.response?.status
    const inactive = status === 403 && err?.response?.data?.message === 'Account is inactive'
    if ((status === 401 || inactive) && !isAuthCall) {
      ['token', 'role', 'user'].forEach((k) => localStorage.removeItem(k))
      if (window.location.pathname !== '/login') window.location.assign('/login')
    }
    return Promise.reject(err)
  }
)

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)