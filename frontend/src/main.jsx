import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './style.css'
import './brand-theme.css'
import './loading.css'
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)
