import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';

// Wake the Render backend as soon as the site opens. The response is not needed.
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
fetch(API_BASE, { mode: 'no-cors', cache: 'no-store' }).catch(() => {});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
