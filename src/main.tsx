import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { OverlayApp } from './components/OverlayApp';
import { AppSettingsProvider } from './context/AppSettingsContext';
import './index.css';

const params = new URLSearchParams(window.location.search);
const isOverlay = params.get('window') === 'overlay';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppSettingsProvider>
      {isOverlay ? <OverlayApp /> : <App />}
    </AppSettingsProvider>
  </React.StrictMode>,
);
