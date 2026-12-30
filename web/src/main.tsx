import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ApiError } from './api/client';
import { startLive } from './api/live';
import { meStore } from './api/me';
import { useStore } from './api/store';
import { Layout } from './components/Layout';
import { CheckPage } from './features/check/CheckPage';
import { ChoosePage } from './features/check/ChoosePage';
import { AddSetDialog } from './features/sets/AddSetDialog';
import { RemoveSetDialog } from './features/sets/RemoveSetDialog';
import { EditSetDialog } from './features/sets/EditSetDialog';
import { WhoPage } from './features/people/WhoPage';
import { SetsPage } from './features/sets/SetsPage';
import { StatusPage } from './features/status/StatusPage';
import './styles.css';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // An answer such as "not found" does not change by asking again.
      retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      networkMode: 'always',
    },
    // The home network works even when the browser thinks it is offline.
    mutations: { networkMode: 'always' },
  },
});

startLive(client);

/** Without a name there is nothing to see: every action says who did it. */
const WithName = ({ children }: { children: ReactNode }) => (useStore(meStore) ? children : <WhoPage />);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <WithName><BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/set" element={<SetsPage />}>
              <Route path="aggiungi" element={<AddSetDialog />} />
              <Route path=":id/modifica" element={<EditSetDialog />} />
              <Route path=":id/togli" element={<RemoveSetDialog />} />
            </Route>
            <Route path="/verifica" element={<ChoosePage />} />
            <Route path="/verifica/:id" element={<CheckPage />}>
              <Route path="modifica" element={<EditSetDialog />} />
              <Route path="togli" element={<RemoveSetDialog />} />
            </Route>
            <Route path="/stato" element={<StatusPage />} />
            <Route path="*" element={<Navigate to="/set" replace />} />
          </Route>
        </Routes>
      </BrowserRouter></WithName>
    </QueryClientProvider>
  </StrictMode>,
);
