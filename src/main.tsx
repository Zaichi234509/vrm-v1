import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const CharacterQA = import.meta.env.DEV ? lazy(() => import('./dev/CharacterQA')) : null;
const showQA = import.meta.env.DEV && new URLSearchParams(window.location.search).has('character-qa');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showQA && CharacterQA ? <Suspense fallback={<div>Loading QA panel…</div>}><CharacterQA /></Suspense> : <App />}
  </StrictMode>
);
