import { expect } from '@std/expect'
import { after, before, describe, it } from '@std/testing/bdd'
import { FixedThreadPool, PoolEvents } from '../../../src/mod.ts'
import { LeastBusyWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/least-busy-worker-choice-strategy.ts'
// LeastEluWorkerChoiceStrategy is not available in web workers (no ELU metrics)
// import { LeastEluWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/least-elu-worker-choice-strategy.ts'
import { each } from '../../contract-test-utils.mjs'
import { waitPoolEvents } from '../../test-utils.mjs'

describe('Least time worker choice strategy test suite', () => {
  const max = 3
  let pool

  before(async () => {
    pool = new FixedThreadPool(
      max,
      new URL('./../../worker-files/thread/testWorker.mjs', import.meta.url),
    )
    await waitPoolEvents(pool, PoolEvents.ready, 1)
  })

  after(async () => {
    await pool.destroy()
  })

  it('Verify that LeastBusy choose() with empty workerNodeKeysSet returns undefined', () => {
    const strategy = new LeastBusyWorkerChoiceStrategy(pool)
    expect(strategy.choose(new Set())).toBe(undefined)
  })

  it('Verify that LeastBusy choose() with single workerNodeKey returns that key if ready', () => {
    const strategy = new LeastBusyWorkerChoiceStrategy(pool)
    expect(strategy.choose(new Set([0]))).toBe(0)
  })

  // LeastElu tests are commented out because LeastEluWorkerChoiceStrategy
  // is not available in web workers (no ELU metrics support)
  // it('Verify that LeastElu choose() with empty workerNodeKeysSet returns undefined', () => {
  //   const strategy = new LeastEluWorkerChoiceStrategy(pool)
  //   expect(strategy.choose(new Set())).toBe(undefined)
  // })

  // it('Verify that LeastElu choose() with single workerNodeKey returns that key if ready', () => {
  //   const strategy = new LeastEluWorkerChoiceStrategy(pool)
  //   expect(strategy.choose(new Set([0]))).toBe(0)
  // })

  each([
    ['LeastBusy', LeastBusyWorkerChoiceStrategy, (usage) => usage.runTime],
    // ['LeastElu', LeastEluWorkerChoiceStrategy, (usage) => usage.elu.active],
  ])(
    'Verify that %s choose() selects the first ready worker with the lowest score within affinity',
    (_name, Strategy, getMeasurement) => {
      const strategy = new Strategy(pool)
      const [, first, second] = pool.workerNodes
      const firstMeasurement = getMeasurement(first.usage)
      const firstWaitTime = first.usage.waitTime
      const secondWaitTime = second.usage.waitTime
      const firstReady = first.info.ready
      // Affinity insertion order must not determine the winner on a tie.
      const workerNodeKeysSet = new Set([2, 1])

      try {
        firstMeasurement.aggregate = 2
        firstWaitTime.aggregate = 2
        secondWaitTime.aggregate = 3
        // The second worker has the lower sum, but the higher maximum.
        expect(strategy.choose(workerNodeKeysSet)).toBe(2)

        delete firstWaitTime.aggregate
        secondWaitTime.aggregate = 1
        expect(strategy.choose(workerNodeKeysSet)).toBe(2)

        secondWaitTime.aggregate = 2
        expect(strategy.choose(workerNodeKeysSet)).toBe(1)

        first.info.ready = false
        expect(strategy.choose(workerNodeKeysSet)).toBe(2)
        expect(strategy.choose(new Set([1]))).toBeUndefined()
      } finally {
        first.info.ready = firstReady
        delete firstMeasurement.aggregate
        delete firstWaitTime.aggregate
        delete secondWaitTime.aggregate
      }
    },
  )
})
