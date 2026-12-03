import type {
  Backup,
  BackupStatus,
  Client,
  ClientInput,
  Offer,
  OfferInput,
  OfferPatch,
  OfferStatus,
  OfferSummary,
  OfferUpdate,
  PriceList,
  PricesResponse,
} from '@wc/core';
import { QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { errorText, request, RequestError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) =>
        error instanceof RequestError && error.code === 'network' && count < 2,
    },
    mutations: { onError: (error) => toast.error(errorText(error)) },
  },
});

const refresh = (...keys: string[]) =>
  Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

const params = (values: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) search.set(key, value);
  return search.size > 0 ? `?${search}` : '';
};

/* ---------- prices ---------- */

export const usePrices = () =>
  useQuery({
    queryKey: ['prices'],
    queryFn: () => request<PricesResponse>('GET', '/prices'),
  });

export const useSavePrices = () =>
  useMutation({
    mutationFn: (prices: PriceList) => request<PricesResponse>('PUT', '/prices', prices),
    onSuccess: (data) => queryClient.setQueryData(['prices'], data),
  });

export const useBackupStatus = () =>
  useQuery({
    queryKey: ['backup-status'],
    queryFn: () => request<BackupStatus>('GET', '/backup-status'),
    staleTime: 60 * 60_000,
    refetchInterval: 60 * 60_000,
  });

export const fetchBackup = () => request<Backup>('GET', '/export');

export const useImport = () =>
  useMutation({
    mutationFn: (backup: unknown) =>
      request<{ clients: number; offers: number }>('POST', '/import', backup),
    onSuccess: () => refresh('prices', 'clients', 'offers'),
  });

/* ---------- clients ---------- */

export const useClients = (filter: { q?: string; trash?: boolean } = {}) =>
  useQuery({
    queryKey: ['clients', filter],
    queryFn: () =>
      request<Client[]>(
        'GET',
        `/clients${params({ q: filter.q, trash: filter.trash ? '1' : undefined })}`,
      ),
    placeholderData: (previous) => previous,
  });

export const useSaveClient = () =>
  useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ClientInput }) =>
      id
        ? request<Client>('PUT', `/clients/${id}`, input)
        : request<Client>('POST', '/clients', input),
    onSuccess: () => refresh('clients'),
  });

export const useTrashClient = () =>
  useMutation({
    mutationFn: ({ id, restore }: { id: string; restore: boolean }) =>
      restore
        ? request<Client>('POST', `/clients/${id}/restore`)
        : request<Client>('DELETE', `/clients/${id}`),
    onSuccess: () => refresh('clients'),
  });

/* ---------- offers ---------- */

export interface OfferFilter {
  q?: string;
  status?: OfferStatus;
  clientId?: string;
  trash?: boolean;
}

export const useOffers = (filter: OfferFilter = {}) =>
  useQuery({
    queryKey: ['offers', filter],
    queryFn: () =>
      request<OfferSummary[]>(
        'GET',
        `/offers${params({ ...filter, trash: filter.trash ? '1' : undefined })}`,
      ),
    placeholderData: (previous) => previous,
  });

export const offerQuery = (id: string) => ({
  queryKey: ['offers', 'one', id],
  queryFn: () => request<Offer>('GET', `/offers/${id}`),
});

export const useOffer = (id: string) => useQuery(offerQuery(id));

const keepOffer = async (offer: Offer) => {
  await refresh('offers', 'clients');
  queryClient.setQueryData(['offers', 'one', offer.id], offer);
};

export const useSaveOffer = () =>
  useMutation({
    mutationFn: ({ id, input }: { id?: string; input: OfferInput & { reprice: boolean } }) => {
      if (id) return request<Offer>('PUT', `/offers/${id}`, input satisfies OfferUpdate);
      const { reprice, ...create } = input;
      return request<Offer>('POST', '/offers', create satisfies OfferInput);
    },
    onSuccess: keepOffer,
    onError: async (error) => {
      if (error instanceof RequestError && error.code === 'price_changed') await refresh('prices');
      toast.error(errorText(error));
    },
  });

export const usePatchOffer = () =>
  useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: OfferPatch }) =>
      request<Offer>('PATCH', `/offers/${id}`, patch),
    onSuccess: keepOffer,
  });

export const useDuplicateOffer = () =>
  useMutation({
    mutationFn: (id: string) => request<Offer>('POST', `/offers/${id}/duplicate`),
    onSuccess: keepOffer,
  });

export const useTrashOffer = () =>
  useMutation({
    mutationFn: ({ id, restore }: { id: string; restore: boolean }) =>
      restore
        ? request<OfferSummary>('POST', `/offers/${id}/restore`)
        : request<OfferSummary>('DELETE', `/offers/${id}`),
    onSuccess: () => refresh('offers', 'clients'),
  });
