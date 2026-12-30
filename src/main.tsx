import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LangProvider } from './lib/i18n';
import './styles.css';

// App and TeacherPanel pull in Firebase at module load, which throws if the
// Firebase env vars are missing. Lazy-load them so the static /preview route
// (no Firebase) renders even before the backend is configured.
const Preview = lazy(() => import('./pages/Preview'));
const ClassDemo = lazy(() => import('./pages/ClassDemo'));
const App = lazy(() => import('./App'));
const TeacherPanel = lazy(() => import('./pages/TeacherPanel'));

function Loading() {
  return (
    <div className="h-screen flex items-center justify-center bg-slate-900 text-slate-400 text-sm">
      Loading…
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LangProvider>
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/teacher" element={<TeacherPanel />} />
          <Route path="/preview" element={<Preview />} />
          <Route path="/preview/class" element={<ClassDemo />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
    </LangProvider>
  </React.StrictMode>,
);
