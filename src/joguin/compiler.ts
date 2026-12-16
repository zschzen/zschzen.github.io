// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// One clang worker for every embed on the page: the toolchain takes hundreds of MB once loaded
import type { Compiled, Headers } from './compile'
import type { CompileReply, CompileRequest } from './compile.worker'
import { ref } from 'vue'
import { isStored } from './toolchain'

const IDLE = 30_000 // Milliseconds without a compilation before the worker's memory is given back; reloading it from disk takes about 2 s

interface Job {
  resolve: (result: Compiled) => void
  reject: (error: Error) => void
  onProgress: (progress: number) => void
}

/** Whether running needs no download, because this visit or an earlier one already did it */
export const downloaded = ref(false)

const jobs = new Map<number, Job>()
let worker: Worker | undefined
let idle: ReturnType<typeof setTimeout> | undefined
let lastId = 0
let users = 0

export function compile(source: string, headers: Headers, lang: string, onProgress: (progress: number) => void): Promise<Compiled> {
  return send({ source, headers, lang }, onProgress)
}

/** Whether a check costs little: the compiler is in memory and has nothing else to do. */
export function isReady(): boolean {
  return downloaded.value && !!worker && !jobs.size
}

/** What clang says of the code, without making a cartridge. Only while `isReady`, so it never starts the download. */
export async function check(source: string, headers: Headers, lang: string): Promise<string> {
  return (await send({ source, headers, lang, checkOnly: true }, () => {})).messages
}

function send(request: Omit<CompileRequest, 'id'>, onProgress: (progress: number) => void): Promise<Compiled> {
  clearTimeout(idle)
  const target = worker ??= startWorker()
  const id = ++lastId
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject, onProgress })
    target.postMessage({ id, ...request } satisfies CompileRequest)
  })
}

/** Keeps the compiler for one embed; the returned function gives it up, and the last one stops it. */
export function holdCompiler(): () => void {
  ++users
  return () => {
    if (--users === 0)
      stop()
  }
}

export async function checkDownloaded(): Promise<void> {
  downloaded.value ||= await isStored()
}

function startWorker(): Worker {
  const created = new Worker(new URL('./compile.worker.ts', import.meta.url), { type: 'module' })
  created.onerror = () => stop()
  created.onmessage = ({ data }: MessageEvent<CompileReply>) => {
    if ('error' in data) { // A toolchain that loaded badly stays bad: the next run starts a new worker
      console.error('[joguin]', data.error)
      stop()
      return
    }
    if ('progress' in data) {
      downloaded.value ||= data.progress >= 1
      for (const job of jobs.values())
        job.onProgress(data.progress)
      return
    }
    const job = jobs.get(data.id)
    jobs.delete(data.id)
    if (!jobs.size)
      idle = setTimeout(stop, IDLE)
    job?.resolve(data)
  }
  return created
}

/** Gives up the download, for every embed waiting on it. A file that already arrived whole stays stored. */
export function cancelDownload(): void {
  if (!downloaded.value)
    stop('cancelled')
}

function stop(reason = 'no-compiler'): void {
  clearTimeout(idle)
  worker?.terminate()
  worker = undefined
  for (const job of jobs.values())
    job.reject(new Error(reason)) // terminate() tells nobody, and whoever waits would wait forever
  jobs.clear()
}
