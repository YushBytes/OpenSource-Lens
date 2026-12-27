import '@/assets/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browser } from 'wxt/browser';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Popup root element is missing');

const manifest = browser.runtime.getManifest();
if (manifest.manifest_version !== 3) throw new Error('Manifest V3 is required');

createRoot(root).render(
  <StrictMode>
    <App manifest={manifest} />
  </StrictMode>,
);
