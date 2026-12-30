import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LangProvider } from './lib/i18n';
import App from './App';
import './styles.css';

// TeacherPanel pulls in Firebase at module load, which throws if the Firebase env
// vars are missing. App must not, so that pupils see the entry form at once.
const Preview = lazy(() => import('./pages/Preview'));
const ClassDemo = lazy(() => import('./pages/ClassDemo'));
const teacherPage = () => import('./pages/TeacherPanel');
const TeacherPanel = lazy(teacherPage);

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

// Behind the finished form: first Firebase, then the font. The device's own font does until then.
const path = location.pathname;
const first: Promise<unknown> = path.startsWith('/preview') ? Promise.resolve() : path.startsWith('/teacher') ? teacherPage() : import('./lib/door');
first.catch(() => {}).then(() => document.documentElement.classList.add('gc-font'));
