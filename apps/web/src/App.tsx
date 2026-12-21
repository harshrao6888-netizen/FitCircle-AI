import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { useAuthEvents } from '@/features/auth/useAuth';
import { useApplyTheme } from '@/hooks/useApplyTheme';
import { routes } from '@/routes/routes';

const router = createBrowserRouter(routes);

function AppRoutes() {
  useApplyTheme();
  useAuthEvents();
  return (
    <>
      <RouterProvider router={router} />
      <Toaster richColors position="top-center" />
      <UpdatePrompt />
    </>
  );
}

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AppRoutes />
    </QueryClientProvider>
  );
}
