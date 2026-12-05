// The scripted wiki's answers to everything but a submit, for the dropObs tests that drive the drain
// against a fake `fetch` (tests/dropObsPacing.test.mts, tests/dropObsNoDuplicates.test.mts): a login
// token, a signed-in account, a CSRF token and a status that takes reports. Nothing reaches a network.

export const ACCOUNT = { id: 42, name: 'Kaltinril' }

/** A request's parameters as the client sent them: a GET's query, a POST's body. */
export const paramsOf = (url: string, init: { method: string; body?: string }): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(init.method === 'GET' ? url.split('?')[1] : init.body))

/** The wiki's answer to a sign-in or status request; undefined for anything else (a submit). */
export function signInAnswer(p: Record<string, string>, hourlyBatches = 120): unknown {
  if (p.meta === 'tokens') return { query: { tokens: { logintoken: 'LT', csrftoken: 'CSRF' } } }
  if (p.action === 'login') return { login: { result: 'Success', lgusername: ACCOUNT.name } }
  if (p.meta === 'userinfo') return { query: { userinfo: { ...ACCOUNT, rights: [] } } }
  if (p.operation === 'status')
    return { eozobservations: { schemaVersion: 1, enabled: true, available: true, account: ACCOUNT, limits: { events: 100, bytes: 262144, eventBytes: 4096, hourlyBatches } } }
  return undefined
}

export const jsonResponse = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
