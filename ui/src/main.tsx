import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { FlueProvider } from '@flue/react';
import { flueClient } from './lib/flue.ts';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FlueProvider client={flueClient}>
        <App />
      </FlueProvider>
    </BrowserRouter>
  </StrictMode>,
);
