export async function pilotApi<T>(key: string, payload?: object, signal?: AbortSignal, view?: 'runs'): Promise<T> {
  const response = await fetch('/api/pilot' + (view ? '?view=' + view : ''), {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(payload && { 'Content-Type': 'application/json' }) },
    body: payload ? JSON.stringify(payload) : undefined,
    signal,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || 'Не удалось связаться с кабинетом пилота.')
  return body
}

export const pilotProblem = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить действие.'
