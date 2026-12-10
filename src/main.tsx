import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.DEV) import('./store').then((m) => Object.assign(window, { __museum: m }));
