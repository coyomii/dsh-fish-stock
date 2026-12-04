/**
 * Host and Client share one endpoint shape; only the schemas behind each codec
 * differ. Keeping the shape free of schema dependencies lets the Client bundle
 * skip zod entirely (the Gateway never executes Client-side schemas for unary
 * JSON calls).
 */

export const PACKAGE = 'dsh-stock-watch'
export const NAMESPACE = 'stockWatch'

const endpointId = (method, part) => PACKAGE + '#' + NAMESPACE + '/' + method + ':' + part

function codec(typeSymbol, schema) {
  return { typeSymbol, mode: 'strict', create: () => schema }
}

/**
 * Build the strict invocation descriptors both faces register.
 * @param {{ ids: unknown, query: unknown, quotes: unknown, search: unknown }} schemas
 *   schema values per endpoint input and result.
 */
export function endpointDescriptors({ ids, query, quotes, search }) {
  const quotesInput = codec(endpointId('quotes', 'ids'), ids)
  const searchInput = codec(endpointId('search', 'query'), query)
  return [
    {
      id: PACKAGE + '#' + NAMESPACE + '/quotes',
      namespace: NAMESPACE,
      method: 'quotes',
      service: NAMESPACE,
      invocation: { kind: 'direct' },
      parameters: [{ name: 'ids', wire: 'ids', source: 'json', codec: quotesInput, strictCodec: quotesInput }],
      cancellation: { parameter: 'signal' },
      result: codec(endpointId('quotes', 'result'), quotes),
    },
    {
      id: PACKAGE + '#' + NAMESPACE + '/search',
      namespace: NAMESPACE,
      method: 'search',
      service: NAMESPACE,
      invocation: { kind: 'direct' },
      parameters: [{ name: 'query', wire: 'query', source: 'json', codec: searchInput, strictCodec: searchInput }],
      cancellation: { parameter: 'signal' },
      result: codec(endpointId('search', 'result'), search),
    },
  ]
}
