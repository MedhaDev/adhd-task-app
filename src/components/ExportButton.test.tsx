import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ fetchAllEvents: vi.fn() }))
vi.mock('../data/exportCsv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/exportCsv')>()),
  ...api,
}))
const journalApi = vi.hoisted(() => ({ fetchAllJournal: vi.fn() }))
vi.mock('../data/exportJournal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/exportJournal')>()),
  ...journalApi,
}))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { ExportButton, JournalExportButton } = await import('./ExportButton')
const { journalToText } = await import('../data/exportJournal')

function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.readAsText(blob)
  })
}

beforeEach(() => {
  api.fetchAllEvents.mockReset()
  journalApi.fetchAllJournal.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
})

describe('ExportButton', () => {
  it('downloads a dated CSV of all events', async () => {
    api.fetchAllEvents.mockResolvedValue([
      { occurred_at: '2026-11-19T10:00:00Z', name: 'task_added', task_id: 't1', details: {}, tasks: { title: 'A' } },
    ])
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<ExportButton />)
    fireEvent.click(screen.getByRole('button', { name: /download my data/i }))
    expect(await screen.findByText('Downloaded')).toBeInTheDocument()
    expect(click).toHaveBeenCalled()
    const blob = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0][0] as Blob
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsText(blob)
    })
    expect(text).toContain('occurred_at_utc,day,local_time')
    expect(text).toContain('task_added')
  })

  it('says so visibly if the download fails', async () => {
    api.fetchAllEvents.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<ExportButton />)
    fireEvent.click(screen.getByRole('button', { name: /download my data/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't download your data/i)
  })
})

describe('JournalExportButton', () => {
  it('downloads every journal page, oldest week included, as dated plain text', async () => {
    journalApi.fetchAllJournal.mockResolvedValue([
      { day: '2026-11-16', body: 'a week ago\n\n— 9:15 pm\nlater that night' },
      { day: '2026-11-17', body: '   ' },
      { day: '2026-11-27', body: 'today' },
    ])
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<JournalExportButton />)
    fireEvent.click(screen.getByRole('button', { name: /download my journal/i }))
    expect(await screen.findByText('Downloaded')).toBeInTheDocument()
    expect(click).toHaveBeenCalled()
    const blob = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0][0] as Blob
    const text = await blobText(blob)
    expect(text).toContain('Monday 16 November 2026\n\na week ago')
    expect(text).toContain('— 9:15 pm\nlater that night')
    expect(text).toContain('Friday 27 November 2026\n\ntoday')
    expect(text).not.toContain('Tuesday 17 November')
  })

  it('says so visibly if the download fails', async () => {
    journalApi.fetchAllJournal.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<JournalExportButton />)
    fireEvent.click(screen.getByRole('button', { name: /download my journal/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't download your journal/i)
  })

  it('says plainly when there is nothing written yet', () => {
    expect(journalToText([])).toBe('No journal pages yet.\n')
  })
})
