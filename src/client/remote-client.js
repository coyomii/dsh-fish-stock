import { endpointDescriptors, PACKAGE } from '../shared/contract.js'

/**
 * Client face of the shared contract. `$mount` only checks that every codec is
 * a strict factory; the Gateway validates arguments on the Host and passes JSON
 * results through without Client-side parsing, so this face needs no schema
 * library. Keeping zod out of this graph is what makes the bundle ~40 kB
 * instead of ~490 kB.
 */
const passthrough = Object.freeze({
  parse: value => value,
  safeParse: value => ({ success: true, data: value }),
})

export const remote = {
  package: PACKAGE,
  descriptors: endpointDescriptors({ ids: passthrough, query: passthrough, quotes: passthrough, search: passthrough }),
}
