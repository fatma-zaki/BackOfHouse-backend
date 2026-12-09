export const myWorkKeys = {
  all: ['my-work'] as const,
  myQueue: (kind: string) => [...myWorkKeys.all, 'my-queue', kind] as const,
  myDesk: () => [...myWorkKeys.all, 'my-desk'] as const,
  myTickets: (view: string) => [...myWorkKeys.all, 'my-tickets', view] as const,
  analystHome: () => [...myWorkKeys.all, 'analyst-home'] as const,
}
