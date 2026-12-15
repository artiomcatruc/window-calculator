import './index.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppLayout, ErrorPage, NotFoundPage } from '@/components/app-layout';
import { Toaster } from '@/components/ui/sonner';
import { CalcPage } from '@/features/calc/calc-page';
import { ClientsPage } from '@/features/clients/clients-page';
import { ConstructorPage } from '@/features/constructor/constructor-page';
import { OfferPage } from '@/features/offers/offer-page';
import { OffersPage } from '@/features/offers/offers-page';
import { WorkshopPage } from '@/features/offers/workshop-page';
import { PricesPage } from '@/features/prices/prices-page';
import { queryClient } from '@/lib/queries';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <CalcPage /> },
      { path: 'constructor', element: <ConstructorPage /> },
      { path: 'offers', element: <OffersPage /> },
      { path: 'offers/:id', element: <OfferPage /> },
      { path: 'offers/:id/sizes', element: <WorkshopPage /> },
      { path: 'clients', element: <ClientsPage /> },
      { path: 'prices', element: <PricesPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
);
