import '@/assets/theme.css';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { preferences, type Theme } from '@/lib/preferences';

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/** Applies the saved theme before the first paint, then keeps every open page in step. */
export async function mount(ui: ReactNode) {
  const root = document.getElementById('root');
  if (!root) throw new Error('Page root element is missing');
  applyTheme((await preferences.getValue()).theme);
  preferences.watch(({ theme }) => {
    applyTheme(theme);
  });
  createRoot(root).render(<StrictMode>{ui}</StrictMode>);
}
