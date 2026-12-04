import z from '@deepseek-ai/schemastery'
import { LIMITS, limitsOf } from './src/shared/model.js'
import { createQuoteService } from './src/host/service.js'

const SERVICE = 'stockWatch'

/**
 * Host tuning a profile row may override in `cordis.patch.yml`; the same keys
 * travel through `limitsOf()`, which clamps anything a hand-written patch sends.
 */
export const Config = z.object({
  batchSize: z.number().min(1).max(100).default(LIMITS.batchSize)
    .description('每次上游请求最多包含的代码数。'),
  minFetchAge: z.number().min(0).max(60_000).default(LIMITS.minFetchAge)
    .description('同一只股票两次取数的最小间隔（毫秒）。'),
  cacheLimit: z.number().min(20).max(5_000).default(LIMITS.cacheLimit)
    .description('每市场上游报价缓存的条目上限。'),
  searchCacheSize: z.number().min(4).max(512).default(LIMITS.searchCacheSize)
    .description('搜索结果的缓存条目上限。'),
})

export function apply(ctx, config) {
  ctx.effect(() => {
    const service = createQuoteService({ limits: limitsOf(config), logger: ctx.logger })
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
