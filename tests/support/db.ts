import { vi } from 'vitest'

function model() {
  return {
    findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(),
    create: vi.fn(), createMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(),
    upsert: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), count: vi.fn(),
    aggregate: vi.fn(), groupBy: vi.fn(),
  }
}

export const db = {
  user: model(), session: model(), otp: model(), book: model(), chapter: model(), category: model(),
  cartItem: model(), order: model(), orderItem: model(), payment: model(),
  banner: model(), contest: model(), contestEntry: model(), question: model(),
  prize: model(), winner: model(), howItWorksStep: model(),
  faq: model(), $transaction: vi.fn(), $queryRaw: vi.fn(),
}

export function resetDb() {
  for (const value of Object.values(db)) {
    if (typeof value === 'object') {
      for (const fn of Object.values(value)) fn.mockReset()
    }
  }
  db.$queryRaw.mockReset().mockResolvedValue([{ count: 1, retryAfter: 60 }])
  db.$transaction.mockReset().mockImplementation(async (input) =>
    typeof input === 'function' ? input(db) : Promise.all(input),
  )
}
