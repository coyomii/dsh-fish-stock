import { createQuoteService } from './src/host/service.js'

const SERVICE = 'stockWatch'

export function apply(ctx) {
  ctx.effect(() => {
    const service = createQuoteService()
    // The Gateway validates the service identity even with a strict descriptor.
    Object.defineProperty(service, 'typertRemote', {
      value: Object.freeze({ service, serviceKey: SERVICE, namespace: SERVICE }),
    })
    const remove = ctx.reflect.provide(SERVICE, service)
    return () => {
      remove()
      service.dispose()
    }
  }, 'stock-watch: host quote service')
}
