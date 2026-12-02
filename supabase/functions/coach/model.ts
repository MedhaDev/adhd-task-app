/**
 * The only file that knows which AI model the coach uses. While testing it's
 * Google's free Gemini tier; switching to Claude later means rewriting just
 * this function, with the same inputs and output.
 */

export class ModelError extends Error {
  constructor(
    message: string,
    readonly busy = false,
  ) {
    super(message)
  }
}

type Ask = {
  /** The playbook plus what the coach knows about them. */
  system: string
  /** This turn's request. */
  prompt: string
  /** The shape the reply must have (Gemini's structured-output schema). */
  schema: object
  apiKey: string
  /** Pin one model (no fallback). Otherwise the newest Flash, then Flash-Lite. */
  model?: string
  fetcher?: typeof fetch
  retryWaitMs?: number
}

/**
 * The free tier's newest model is often "too busy". Then it waits a moment and
 * tries again, and after that falls back to the lighter model, so a crowded
 * moment at Google rarely reaches you.
 */
export const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite']

/** Asks the model and returns its reply as parsed JSON (checked by the caller). */
export async function askModel(ask: Ask): Promise<unknown> {
  const order = ask.model ? [ask.model] : [MODELS[0], MODELS[0], MODELS[1]]
  let last: ModelError | null = null
  for (const [i, model] of order.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, ask.retryWaitMs ?? 1500))
    try {
      return await askOnce({ ...ask, model })
    } catch (error) {
      if (!(error instanceof ModelError) || !error.busy) throw error
      last = error
    }
  }
  throw last ?? new ModelError('model busy', true)
}

async function askOnce({ system, prompt, schema, apiKey, model, fetcher = fetch }: Ask & { model: string }): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  let res: Response
  try {
    res = await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, maxOutputTokens: 2048 },
      }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    throw new ModelError(`model unreachable: ${String(error)}`)
  }
  if (!res.ok) {
    throw new ModelError(`model said ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status === 429 || res.status === 503 || res.status === 500)
  }
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]
  }
  const parts = body.candidates?.[0]?.content?.parts ?? []
  const text = parts
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
  try {
    return JSON.parse(text)
  } catch {
    throw new ModelError('model reply was not JSON')
  }
}
