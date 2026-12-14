import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildClient } from '../scripts/build.mjs'

test('the committed client bundle matches a fresh build of the sources', async () => {
  const result = await buildClient({ write: false })
  const fresh = Buffer.from(result.outputFiles[0].contents)
  const committed = await readFile(fileURLToPath(new URL('../client.js', import.meta.url)))
  assert.equal(fresh.length, committed.length, 'client.js is stale: run npm run build')
  assert.ok(fresh.equals(committed), 'client.js differs from a fresh build: run npm run build')
})
