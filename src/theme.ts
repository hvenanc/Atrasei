export type Theme = 'light' | 'dark';
const storageKey = 'atrasei-theme';
export function savedTheme(): Theme | null {
  try { const value = localStorage.getItem(storageKey); return value === 'dark' || value === 'light' ? value : null; }
  catch { return null; }
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}
export function initializeTheme() {
  applyTheme(savedTheme() ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
}
export function persistTheme(theme: Theme) {
  applyTheme(theme);
  try { localStorage.setItem(storageKey, theme); } catch { /* Theme still works when storage is unavailable. */ }
}
