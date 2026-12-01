import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './index.css';
import AppRoutes from './routes/AppRoutes';
import { ToastProvider } from './context/Toast';
import ErrorBoundary from './components/ErrorBoundary';

createRoot(document.getElementById('root')).render(
  <StrictMode><ErrorBoundary><BrowserRouter><MotionConfig reducedMotion="user"><ToastProvider><AppRoutes /></ToastProvider></MotionConfig></BrowserRouter></ErrorBoundary></StrictMode>,
);
