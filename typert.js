import { remote } from './src/shared/remote.js'

export const TYPERT = {
  package: remote.package,
  face: 'host',
  schemas: [],
  invocations: remote.descriptors,
  model: { services: [], events: [], objects: [] },
}
