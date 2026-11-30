import { expect } from '@std/expect'
import { after, before, describe, it } from '@std/testing/bdd'
import { assertSpyCalls, returnsNext, stub } from '@std/testing/mock'
import {
  DynamicThreadPool,
  FixedThreadPool,
  WorkerChoiceStrategies,
} from '../../../src/mod.ts'
import { FairShareWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/fair-share-worker-choice-strategy.ts'
import { InterleavedWeightedRoundRobinWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/interleaved-weighted-round-robin-worker-choice-strategy.ts'
import { LeastBusyWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/least-busy-worker-choice-strategy.ts'
// import { LeastEluWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/least-elu-worker-choice-strategy.ts'
import { LeastUsedWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/least-used-worker-choice-strategy.ts'
import { RoundRobinWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/round-robin-worker-choice-strategy.ts'
import { WeightedRoundRobinWorkerChoiceStrategy } from '../../../src/pools/selection-strategies/weighted-round-robin-worker-choice-strategy.ts'
import { WorkerChoiceStrategiesContext } from '../../../src/pools/selection-strategies/worker-choice-strategies-context.ts'
import { each } from '../../contract-test-utils.mjs'

describe('Worker choice strategies context test suite', () => {
  const min = 1
  const max = 3
  let fixedPool, dynamicPool

  before(() => {
    fixedPool = new FixedThreadPool(
      max,
      new URL('./../../worker-files/thread/testWorker.mjs', import.meta.url),
    )
    dynamicPool = new DynamicThreadPool(
      min,
      max,
      new URL('./../../worker-files/thread/testWorker.mjs', import.meta.url),
    )
  })

  after(async () => {
    await fixedPool.destroy()
    await dynamicPool.destroy()
  })

  it('Verify that constructor() initializes the context with the default choice strategy', () => {
    let workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    expect(workerChoiceStrategiesContext.workerChoiceStrategies.size).toBe(1)
    expect(
      workerChoiceStrategiesContext.workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      ),
    ).toBeInstanceOf(LeastUsedWorkerChoiceStrategy)
    workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      dynamicPool,
    )
    expect(workerChoiceStrategiesContext.workerChoiceStrategies.size).toBe(1)
    expect(
      workerChoiceStrategiesContext.workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      ),
    ).toBeInstanceOf(LeastUsedWorkerChoiceStrategy)
  })

  it('Verify that constructor() initializes the context with retries attribute properly set', () => {
    let workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    expect(workerChoiceStrategiesContext.retries).toBe(
      fixedPool.info.maxSize * 2,
    )
    workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      dynamicPool,
    )
    expect(workerChoiceStrategiesContext.retries).toBe(
      dynamicPool.info.maxSize * 2,
    )
  })

  it('Verify that execute() throws error if null or undefined is returned after retries', () => {
    const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    expect(workerChoiceStrategiesContext.defaultWorkerChoiceStrategy).toBe(
      WorkerChoiceStrategies.LEAST_USED,
    )
    const workerChoiceStrategyUndefinedStub = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    stub(
      workerChoiceStrategyUndefinedStub,
      'choose',
      returnsNext(Array(7).fill(undefined)),
    )
    let err
    try {
      workerChoiceStrategiesContext.execute()
    } catch (e) {
      err = e
    }
    expect(err).toBeInstanceOf(Error)
    expect(err.message).toBe(
      `Worker node key chosen by ${workerChoiceStrategyUndefinedStub.name} is null or undefined after ${workerChoiceStrategyUndefinedStub.retriesCount.toString()} retries (max: ${workerChoiceStrategiesContext.retries.toString()})`,
    )
    assertSpyCalls(
      workerChoiceStrategyUndefinedStub.choose,
      workerChoiceStrategyUndefinedStub.retriesCount + 1,
    )
    expect(workerChoiceStrategiesContext.getStrategyRetries()).toBe(
      workerChoiceStrategyUndefinedStub.retriesCount,
    )
    workerChoiceStrategyUndefinedStub.choose.restore()
    const workerChoiceStrategyNullStub = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    stub(
      workerChoiceStrategyNullStub,
      'choose',
      returnsNext(Array(7).fill(null)),
    )
    err = undefined
    try {
      workerChoiceStrategiesContext.execute()
    } catch (e) {
      err = e
    }
    expect(err).toBeInstanceOf(Error)
    expect(err.message).toBe(
      `Worker node key chosen by ${workerChoiceStrategyNullStub.name} is null or undefined after ${workerChoiceStrategyNullStub.retriesCount.toString()} retries (max: ${workerChoiceStrategiesContext.retries.toString()})`,
    )
    assertSpyCalls(
      workerChoiceStrategyNullStub.choose,
      workerChoiceStrategyUndefinedStub.retriesCount + 1,
    )
    expect(workerChoiceStrategiesContext.getStrategyRetries()).toBe(
      workerChoiceStrategyNullStub.retriesCount,
    )
    workerChoiceStrategyNullStub.choose.restore()
  })

  it('Verify that execute() retry until a worker node is chosen', () => {
    const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    expect(workerChoiceStrategiesContext.defaultWorkerChoiceStrategy).toBe(
      WorkerChoiceStrategies.LEAST_USED,
    )
    const workerChoiceStrategyStub = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    stub(
      workerChoiceStrategyStub,
      'choose',
      returnsNext(Array(5).fill(undefined).concat(Array(1).fill(1))),
    )
    const chosenWorkerKey = workerChoiceStrategiesContext.execute()
    assertSpyCalls(workerChoiceStrategyStub.choose, 6)
    expect(workerChoiceStrategiesContext.getStrategyRetries()).toBe(5)
    expect(chosenWorkerKey).toBe(1)
    workerChoiceStrategyStub.choose.restore()
  })

  each([
    ['fixed pool', () => fixedPool],
    ['dynamic pool', () => dynamicPool],
  ])(
    'Verify that execute() return the worker node key chosen by the strategy with %s',
    (_poolType, getPool) => {
      const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
        getPool(),
      )
      expect(workerChoiceStrategiesContext.defaultWorkerChoiceStrategy).toBe(
        WorkerChoiceStrategies.LEAST_USED,
      )
      const workerChoiceStrategyStub = workerChoiceStrategiesContext
        .workerChoiceStrategies.get(
          workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
        )
      stub(workerChoiceStrategyStub, 'choose', returnsNext([0]))
      const chosenWorkerKey = workerChoiceStrategiesContext.execute()
      assertSpyCalls(workerChoiceStrategyStub.choose, 1)
      expect(workerChoiceStrategiesContext.getStrategyRetries()).toBe(0)
      expect(chosenWorkerKey).toBe(0)
      workerChoiceStrategyStub.choose.restore()
    },
  )

  each([
    [
      WorkerChoiceStrategies.ROUND_ROBIN,
      'fixed pool',
      () => fixedPool,
      RoundRobinWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.ROUND_ROBIN,
      'dynamic pool',
      () => dynamicPool,
      RoundRobinWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.LEAST_USED,
      'fixed pool',
      () => fixedPool,
      LeastUsedWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.LEAST_USED,
      'dynamic pool',
      () => dynamicPool,
      LeastUsedWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.LEAST_BUSY,
      'fixed pool',
      () => fixedPool,
      LeastBusyWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.LEAST_BUSY,
      'dynamic pool',
      () => dynamicPool,
      LeastBusyWorkerChoiceStrategy,
    ],
    // [
    //   WorkerChoiceStrategies.LEAST_ELU,
    //   'fixed pool',
    //   () => fixedPool,
    //   LeastEluWorkerChoiceStrategy,
    // ],
    // [
    //   WorkerChoiceStrategies.LEAST_ELU,
    //   'dynamic pool',
    //   () => dynamicPool,
    //   LeastEluWorkerChoiceStrategy,
    // ],
    [
      WorkerChoiceStrategies.FAIR_SHARE,
      'fixed pool',
      () => fixedPool,
      FairShareWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.FAIR_SHARE,
      'dynamic pool',
      () => dynamicPool,
      FairShareWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.WEIGHTED_ROUND_ROBIN,
      'fixed pool',
      () => fixedPool,
      WeightedRoundRobinWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.WEIGHTED_ROUND_ROBIN,
      'dynamic pool',
      () => dynamicPool,
      WeightedRoundRobinWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.INTERLEAVED_WEIGHTED_ROUND_ROBIN,
      'fixed pool',
      () => fixedPool,
      InterleavedWeightedRoundRobinWorkerChoiceStrategy,
    ],
    [
      WorkerChoiceStrategies.INTERLEAVED_WEIGHTED_ROUND_ROBIN,
      'dynamic pool',
      () => dynamicPool,
      InterleavedWeightedRoundRobinWorkerChoiceStrategy,
    ],
  ])(
    'Verify that setDefaultWorkerChoiceStrategy() works with %s and %s',
    (strategy, _poolType, getPool, ExpectedWorkerChoiceStrategy) => {
      const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
        getPool(),
      )
      expect(
        workerChoiceStrategiesContext.workerChoiceStrategies.get(
          workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
        ),
      ).toBeInstanceOf(LeastUsedWorkerChoiceStrategy)
      workerChoiceStrategiesContext.setDefaultWorkerChoiceStrategy(strategy)
      expect(
        workerChoiceStrategiesContext.workerChoiceStrategies.get(
          workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
        ),
      ).toBeInstanceOf(ExpectedWorkerChoiceStrategy)
    },
  )

  it('Verify that worker choice strategy options enable median runtime pool statistics', () => {
    const wwrWorkerChoiceStrategy = WorkerChoiceStrategies.WEIGHTED_ROUND_ROBIN
    let workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
      [wwrWorkerChoiceStrategy],
      {
        runTime: { median: true },
        waitTime: { median: true },
      },
    )
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .median,
    ).toBe(true)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .median,
    ).toBe(true)
    workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      dynamicPool,
      [wwrWorkerChoiceStrategy],
      {
        runTime: { median: true },
        waitTime: { median: true },
      },
    )
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .median,
    ).toBe(true)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .median,
    ).toBe(true)
    const fsWorkerChoiceStrategy = WorkerChoiceStrategies.FAIR_SHARE
    workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
      [fsWorkerChoiceStrategy],
      {
        runTime: { median: true },
        waitTime: { median: true },
      },
    )
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .median,
    ).toBe(true)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .median,
    ).toBe(true)
    workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      dynamicPool,
      [fsWorkerChoiceStrategy],
      {
        runTime: { median: true },
        waitTime: { median: true },
      },
    )
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().runTime
        .median,
    ).toBe(true)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .average,
    ).toBe(false)
    expect(
      workerChoiceStrategiesContext.getTaskStatisticsRequirements().waitTime
        .median,
    ).toBe(true)
  })

  it('Verify that execute() passes workerNodeKeysSet to strategy choose()', () => {
    const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    const workerChoiceStrategy = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    const chooseArgs = []
    stub(workerChoiceStrategy, 'choose', (workerNodeKeysSet) => {
      chooseArgs.push(workerNodeKeysSet)
      return 1
    })
    const workerNodeKeys = [1, 2]
    const chosenWorkerKey = workerChoiceStrategiesContext.execute(
      undefined,
      new Set(workerNodeKeys),
    )
    assertSpyCalls(workerChoiceStrategy.choose, 1)
    // Verify it was called with a Set containing the same elements
    expect(chooseArgs[0]).toBeInstanceOf(Set)
    expect([...chooseArgs[0]]).toStrictEqual(workerNodeKeys)
    expect(chosenWorkerKey).toBe(1)
    workerChoiceStrategy.choose.restore()
  })

  for (
    const [operation, firstResult] of [
      ['remove', false],
      ['update', false],
      ['remove', true],
      ['update', true],
    ]
  ) {
    it(`Verify that ${operation}() visits every strategy when the first returns ${firstResult}`, () => {
      const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
        fixedPool,
        [
          WorkerChoiceStrategies.LEAST_USED,
          WorkerChoiceStrategies.ROUND_ROBIN,
        ],
      )
      const calls = []
      const first = stub(
        workerChoiceStrategiesContext.workerChoiceStrategies.get(
          WorkerChoiceStrategies.LEAST_USED,
        ),
        operation,
        (workerNodeKey) => {
          calls.push(['first', workerNodeKey])
          return firstResult
        },
      )
      const second = stub(
        workerChoiceStrategiesContext.workerChoiceStrategies.get(
          WorkerChoiceStrategies.ROUND_ROBIN,
        ),
        operation,
        (workerNodeKey) => {
          calls.push(['second', workerNodeKey])
          return true
        },
      )
      const workerNodeKey = 1

      expect(workerChoiceStrategiesContext[operation](workerNodeKey)).toBe(
        firstResult,
      )
      expect(calls).toStrictEqual([
        ['first', workerNodeKey],
        ['second', workerNodeKey],
      ])
      first.restore()
      second.restore()
    })
  }

  it('Verify that execute() with workerNodeKeys affinity filters worker selection', () => {
    const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    const workerChoiceStrategy = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    const chooseArgs = []
    // Stub returns the first valid key from workerNodeKeysSet
    stub(workerChoiceStrategy, 'choose', (workerNodeKeysSet) => {
      chooseArgs.push(workerNodeKeysSet)
      if (workerNodeKeysSet != null && workerNodeKeysSet.size > 0) {
        return [...workerNodeKeysSet][0]
      }
      return 0
    })
    // Test with specific worker node affinity
    const workerNodeKeys = [2]
    const chosenWorkerKey = workerChoiceStrategiesContext.execute(
      undefined,
      new Set(workerNodeKeys),
    )
    expect(chosenWorkerKey).toBe(2)
    // Verify it was called with a Set containing the same elements
    expect(chooseArgs[0]).toBeInstanceOf(Set)
    expect([...chooseArgs[0]]).toStrictEqual(workerNodeKeys)
    workerChoiceStrategy.choose.restore()
  })

  it('Verify that execute() retries with workerNodes until valid worker found', () => {
    const workerChoiceStrategiesContext = new WorkerChoiceStrategiesContext(
      fixedPool,
    )
    const workerChoiceStrategy = workerChoiceStrategiesContext
      .workerChoiceStrategies.get(
        workerChoiceStrategiesContext.defaultWorkerChoiceStrategy,
      )
    let callCount = 0
    stub(workerChoiceStrategy, 'choose', () => {
      callCount++
      if (callCount < 3) {
        return undefined
      }
      return 1
    })
    const chosenWorkerKey = workerChoiceStrategiesContext.execute(
      undefined,
      new Set([0, 1, 2]),
    )
    assertSpyCalls(workerChoiceStrategy.choose, 3)
    expect(chosenWorkerKey).toBe(1)
    workerChoiceStrategy.choose.restore()
  })
})
