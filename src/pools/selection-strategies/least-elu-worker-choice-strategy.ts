import type { IPool } from '../pool.ts'
import type { IWorker } from '../worker.ts'
import { AbstractLeastTimeWorkerChoiceStrategy } from './abstract-least-time-worker-choice-strategy.ts'
import type {
  WorkerChoiceStrategy,
  WorkerChoiceStrategyOptions,
} from './selection-strategies-types.ts'

/**
 * Selects the worker with the least ELU.
 *
 * @typeParam Worker - Type of worker which manages the strategy.
 * @typeParam Data - Type of data sent to the worker. This can only be structured-cloneable data.
 * @typeParam Response - Type of execution response. This can only be structured-cloneable data.
 */
export class LeastEluWorkerChoiceStrategy<
  Worker extends IWorker,
  Data = unknown,
  Response = unknown,
> extends AbstractLeastTimeWorkerChoiceStrategy<Worker, Data, Response> {
  /** @inheritDoc */
  // public readonly name: WorkerChoiceStrategy = WorkerChoiceStrategies.LEAST_ELU
  public readonly name: WorkerChoiceStrategy =
    'LEAST_ELU' as WorkerChoiceStrategy

  /** @inheritDoc */
  public constructor(
    pool: IPool<Worker, Data, Response>,
    opts?: WorkerChoiceStrategyOptions,
  ) {
    super(pool, 'elu', opts)
  }
}
