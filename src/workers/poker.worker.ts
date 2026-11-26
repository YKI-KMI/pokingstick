import { simulate, type SimulateOptions, type SimulationResult } from '../lib/pokerEngine'

export interface PokerWorkerRequest {
  id: number
  options: SimulateOptions
}

export type PokerWorkerResponse =
  | { id: number; ok: true; result: SimulationResult }
  | { id: number; ok: false; error: string }

/** Structural typing keeps the DOM lib happy without pulling in webworker globals. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<PokerWorkerRequest>) => void) | null
  postMessage: (message: PokerWorkerResponse) => void
}

const scope = globalThis as unknown as WorkerScope

scope.onmessage = (event) => {
  const request = event.data
  if (!request || typeof request.id !== 'number') return

  try {
    const result = simulate(request.options)
    scope.postMessage({ id: request.id, ok: true, result })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    scope.postMessage({ id: request.id, ok: false, error: message })
  }
}
