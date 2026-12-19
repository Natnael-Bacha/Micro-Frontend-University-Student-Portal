import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const params = new URLSearchParams(window.location.search);
const passedToken = params.get('token');
const token =
  passedToken ?? sessionStorage.getItem('payments_mfe_token') ?? '';

if (passedToken) {
  sessionStorage.setItem('payments_mfe_token', passedToken);
  params.delete('token');
  const query = params.toString();
  history.replaceState(
    null,
    '',
    window.location.pathname + (query ? `?${query}` : '') + window.location.hash,
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App token={token} />
  </StrictMode>,
);
