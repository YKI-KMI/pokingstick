import type { SimulateOptions, SimulationResult } from './pokerEngine'
import type { PokerWorkerRequest, PokerWorkerResponse } from '../workers/poker.worker'

interface PendingRequest {
  resolve: (result: SimulationResult) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let nextRequestId = 1
const pending = new Map<number, PendingRequest>()

function getWorker(): Worker {
  if (worker) return worker

  const instance = new Worker(new URL('../workers/poker.worker.ts', import.meta.url), { type: 'module' })

  instance.onmessage = (event: MessageEvent<PokerWorkerResponse>) => {
    const message = event.data
    const request = pending.get(message.id)
    if (!request) return
    pending.delete(message.id)
    if (message.ok) request.resolve(message.result)
    else request.reject(new Error(message.error))
  }

  instance.onerror = (event) => {
    const detail = event instanceof ErrorEvent && event.message ? `: ${event.message}` : ''
    for (const [id, request] of pending) {
      pending.delete(id)
      request.reject(new Error(`Poker worker crashed${detail}`))
    }
    instance.terminate()
    if (worker === instance) worker = null
  }

  worker = instance
  return instance
}

/** Runs one simulation on the dedicated worker; the UI thread never blocks. */
export function requestSimulation(options: SimulateOptions): Promise<SimulationResult> {
  const instance = getWorker()
  const id = nextRequestId++

  return new Promise<SimulationResult>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    const request: PokerWorkerRequest = { id, options }
    instance.postMessage(request)
  })
}

export function disposePokerWorker(): void {
  if (!worker) return
  for (const [id, request] of pending) {
    pending.delete(id)
    request.reject(new Error('Poker worker was disposed.'))
  }
  worker.terminate()
  worker = null
}
