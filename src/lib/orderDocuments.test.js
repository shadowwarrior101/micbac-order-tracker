import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const upload = vi.fn()
const insert = vi.fn()
vi.mock('./supabase', () => ({
  supabase: {
    storage: { from: () => ({ upload }) },
    from: () => ({ insert: (row) => ({ select: () => ({ single: () => insert(row) }) }) }),
  },
  factorySupabase: {},
}))

const { uploadOrderDocument } = await import('./orderDocuments')

const file = (over = {}) => ({
  name: 'quotation.pdf',
  size: 3,
  type: 'application/pdf',
  arrayBuffer: async () => new ArrayBuffer(3),
  ...over,
})
const dropped = { data: null, error: { name: 'StorageUnknownError', message: 'Load failed' } }
const ok = { data: {}, error: null }

async function run(f) {
  const result = uploadOrderDocument('o1', 'po', f).then(
    (value) => ({ value }),
    (error) => ({ error }),
  )
  await vi.runAllTimersAsync()
  return result
}

describe('uploadOrderDocument', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    upload.mockReset()
    insert.mockReset().mockResolvedValue({ data: { id: 'd1' }, error: null })
  })
  afterEach(() => vi.useRealTimers())

  it('retries a dropped connection to the same path and then records one attachment', async () => {
    upload.mockResolvedValueOnce(dropped).mockResolvedValueOnce(dropped).mockResolvedValueOnce(ok)
    expect((await run(file())).value).toEqual({ id: 'd1' })
    expect(new Set(upload.mock.calls.map(([path]) => path)).size).toBe(1)
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('accepts "already exists" on a retry: the first try got through', async () => {
    upload.mockResolvedValueOnce(dropped).mockResolvedValueOnce({ error: { statusCode: '409', message: 'exists' } })
    expect((await run(file())).value).toEqual({ id: 'd1' })
  })

  it('gives up after three tries with a clear message and records nothing', async () => {
    upload.mockResolvedValue(dropped)
    expect((await run(file())).error.message).toContain('connection dropped')
    expect(upload).toHaveBeenCalledTimes(3)
    expect(insert).not.toHaveBeenCalled()
  })

  it('does not retry when the server refuses the file', async () => {
    upload.mockResolvedValue({ error: { statusCode: '403', message: 'not allowed' } })
    expect((await run(file())).error.message).toBe('not allowed')
    expect(upload).toHaveBeenCalledTimes(1)
  })

  it('says so when the file cannot be read, without uploading', async () => {
    const unreadable = file({ arrayBuffer: () => Promise.reject(new Error('NotReadableError')) })
    expect((await run(unreadable)).error.message).toContain('could not read this file')
    expect(upload).not.toHaveBeenCalled()
  })
})
