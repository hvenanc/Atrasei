import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, persistTheme, savedTheme, type Theme } from './theme';
export default function ThemeToggle() {
  const [theme,setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => { const next = savedTheme() ?? (media.matches ? 'dark' : 'light'); applyTheme(next); setTheme(next); };
    media.addEventListener('change',sync);
    const storage = (event: StorageEvent) => { if(event.key === 'atrasei-theme' || event.key === null) sync(); };
    window.addEventListener('storage',storage);
    return () => { media.removeEventListener('change',sync); window.removeEventListener('storage',storage); };
  },[]);
  const dark = theme === 'dark';
  return <button type="button" className="quiet theme-toggle" aria-label={dark?'Ativar modo claro':'Ativar modo escuro'} aria-pressed={dark} title={dark?'Ativar modo claro':'Ativar modo escuro'} onClick={() => {const next = dark?'light':'dark';persistTheme(next);setTheme(next);}}>{dark?<Sun size={17}/>:<Moon size={17}/>}<span>{dark?'Modo claro':'Modo escuro'}</span></button>;
}
