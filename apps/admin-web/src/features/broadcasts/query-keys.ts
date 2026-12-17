export const broadcastsKeys = {
  all: ['broadcasts'] as const,
  list: () => [...broadcastsKeys.all, 'list'] as const,
  estimate: (body: unknown) =>
    [...broadcastsKeys.all, 'estimate', body] as const,
  cities: () => [...broadcastsKeys.all, 'cities'] as const,
}
