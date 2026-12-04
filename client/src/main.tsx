import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './index.css';
import { HomePage } from './pages/HomePage';

// The map page brings Leaflet; loading it on demand keeps the start page small.
const MapPage = lazy(() =>
  import('./pages/MapPage').then((module) => ({ default: module.MapPage })),
);

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root missing in index.html');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<p className="p-8 text-ink-muted">Karte wird geladen</p>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/karte" element={<MapPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
