/** Read a small HTTP request body without accumulating more than the byte cap.
 * Content-Length is only an early rejection hint: the streamed byte count is
 * authoritative even when the header is absent. Never log the body. */
export async function readBoundedBody(request: Pick<Request,'headers'|'body'>, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = request.headers.get('content-length')
  if (declared !== null && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > limit)) {
    // Do not wait for a slow or non-cooperative sender to finish cancellation.
    void request.body?.cancel().catch(() => {})
    return null
  }
  if (!request.body) return new Uint8Array(0)

  const reader = request.body.getReader()
  const bytes = new Uint8Array(limit)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return bytes.subarray(0, length)
      if (value.byteLength > limit - length) {
        void reader.cancel().catch(() => {})
        return null
      }
      bytes.set(value, length)
      length += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }
}
