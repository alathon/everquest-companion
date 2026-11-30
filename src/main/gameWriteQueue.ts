// gameWriteQueue.ts - every write into the game folder, one at a time. The macro editor (`[Socials]`)
// and the spell set editor (`[SpellLoadouts]`) write the same character files, so they share one queue.

let queue: Promise<unknown> = Promise.resolve()

/** Run `job` after every write queued before it. */
export function gameWriteSerial<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => undefined)
  return next
}
