import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PreferenciasProvider } from './contexto/Preferencias';
import { AuthProvider } from './auth/AuthContext';
import SincronizarPreferencias from './contexto/SincronizarPreferencias';
import { AvisosProvider } from './componentes/Avisos';
import App from './App';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <PreferenciasProvider>
          <TooltipProvider delayDuration={300}>
            <AvisosProvider>
              <AuthProvider>
                <SincronizarPreferencias>
                  <App />
                </SincronizarPreferencias>
              </AuthProvider>
            </AvisosProvider>
          </TooltipProvider>
        </PreferenciasProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
