import { z } from 'zod'
import { endpointDescriptors, PACKAGE } from './contract.js'

const nullableNumber = z.number().nullable()

export const quoteSchema = z.object({
  id: z.string(), name: z.string(), last: nullableNumber, previousClose: nullableNumber, open: nullableNumber,
  high: nullableNumber, low: nullableNumber, volume: nullableNumber, amount: nullableNumber,
  change: nullableNumber, changePct: nullableNumber, quoteAt: nullableNumber, fetchedAt: z.number(),
  provider: z.string(), halted: z.boolean(),
})

export const quotesResultSchema = z.object({
  rows: z.array(z.object({ id: z.string(), quote: quoteSchema.nullable(), state: z.string() })),
  issues: z.array(z.object({ provider: z.string(), code: z.string(), retryAt: z.number() })),
})

export const searchResultSchema = z.object({
  matches: z.array(z.object({ id: z.string(), name: z.string(), code: z.string(), market: z.string() })),
  issue: z.string().nullable(),
})

export const symbolSchema = z.string().regex(/^(?:(?:SH|SZ|BJ)\.[0-9]{6}|HK\.[0-9]{5})$/)

export const remote = {
  package: PACKAGE,
  descriptors: endpointDescriptors({
    ids: z.array(symbolSchema).max(100),
    query: z.string().min(1).max(48),
    quotes: quotesResultSchema,
    search: searchResultSchema,
  }),
}
