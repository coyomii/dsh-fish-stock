import { z } from 'zod'

const namespace = 'stockWatch'
const packageName = 'dsh-stock-watch'
const nullableNumber = z.number().nullable()
const quote = z.object({
  id: z.string(), name: z.string(), last: nullableNumber, previousClose: nullableNumber, open: nullableNumber,
  change: nullableNumber, changePct: nullableNumber, quoteAt: nullableNumber, fetchedAt: z.number(),
  provider: z.string(), halted: z.boolean(),
})
const quoteResult = z.object({
  rows: z.array(z.object({ id: z.string(), quote: quote.nullable(), state: z.string() })),
  issues: z.array(z.object({ provider: z.string(), code: z.string(), retryAt: z.number() })),
})
const searchResult = z.object({
  matches: z.array(z.object({ id: z.string(), name: z.string(), code: z.string(), market: z.string() })),
  issue: z.string().nullable(),
})
const symbol = z.string().regex(/^(?:(?:SH|SZ|BJ)\.[0-9]{6}|HK\.[0-9]{5})$/)
const methods = {
  quotes: { param: 'ids', input: z.array(symbol).max(100), output: quoteResult },
  search: { param: 'query', input: z.string().min(1).max(48), output: searchResult },
}

function codec(typeSymbol, schema) {
  return { typeSymbol, mode: 'strict', create: () => schema }
}

export const remote = {
  package: packageName,
  descriptors: Object.entries(methods).map(([method, { param, input, output }]) => {
    const id = packageName + '#' + namespace + '/' + method
    const inputCodec = codec(id + ':' + param, input)
    return {
      id, namespace, method, service: namespace, invocation: { kind: 'direct' },
      parameters: [{ name: param, wire: param, source: 'json', codec: inputCodec, strictCodec: inputCodec }],
      cancellation: { parameter: 'signal' },
      result: codec(id + ':result', output),
    }
  }),
}
