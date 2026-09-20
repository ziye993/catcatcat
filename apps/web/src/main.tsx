import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './disableBrowserZoom';
import App from './App';
import './styles.css';
import './cozy.css';
import './ui/ui-states.css';
import './pages/figma-screens.css';
import './pages/meta.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
