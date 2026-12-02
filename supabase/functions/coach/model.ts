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
  model?: string
  fetcher?: typeof fetch
}

/** Asks the model and returns its reply as parsed JSON (checked by the caller). */
export async function askModel({ system, prompt, schema, apiKey, model = 'gemini-3.8-flash', fetcher = fetch }: Ask): Promise<unknown> {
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
    throw new ModelError(`model said ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status === 429 || res.status === 503)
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
