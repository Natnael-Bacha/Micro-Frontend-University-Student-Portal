import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const token = new URLSearchParams(window.location.search).get('token') ?? '';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App token={token} />
  </StrictMode>,
);
