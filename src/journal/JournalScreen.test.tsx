import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ fetchJournal: vi.fn(), saveJournal: vi.fn() }))
vi.mock('../data/journal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/journal')>()),
  ...api,
}))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { JournalScreen } = await import('./JournalScreen')
const { journalDay, journalDrafts } = await import('../data/journal')

const today = journalDay()

function page() {
  return screen.getByRole('textbox', { name: /today's journal page/i })
}

beforeEach(() => {
  api.fetchJournal.mockReset().mockResolvedValue([
    { day: '2026-11-25', body: 'finally ran today\nfelt good' },
    { day: '2026-11-24', body: 'rant about meetings' },
  ])
  api.saveJournal.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('JournalScreen', () => {
  it('saves what you write a moment after you stop typing', async () => {
    render(<JournalScreen />)
    await screen.findByRole('textbox', { name: /today's journal page/i })
    fireEvent.change(page(), { target: { value: 'recruiter ghosted. annoyed.' } })
    expect(journalDrafts.read(today)).toBe('recruiter ghosted. annoyed.')
    await waitFor(() => expect(api.saveJournal).toHaveBeenCalledWith(today, 'recruiter ghosted. annoyed.'), {
      timeout: 2000,
    })
    await waitFor(() => expect(journalDrafts.read(today)).toBeNull())
  })

  it("keeps the words on the device and says so if saving fails", async () => {
    api.saveJournal.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<JournalScreen />)
    await screen.findByRole('textbox', { name: /today's journal page/i })
    fireEvent.change(page(), { target: { value: 'do not lose this' } })
    expect(await screen.findByRole('alert', {}, { timeout: 2000 })).toHaveTextContent(/kept on this device/i)
    expect(journalDrafts.read(today)).toBe('do not lose this')
    expect(page()).toHaveValue('do not lose this')
  })

  it('opens with words left on the device last time, and saves them', async () => {
    journalDrafts.write(today, 'written on the train')
    render(<JournalScreen />)
    await waitFor(() => expect(page()).toHaveValue('written on the train'))
    await waitFor(() => expect(api.saveJournal).toHaveBeenCalledWith(today, 'written on the train'))
  })

  it("never overwrites today's saved page with words written before it loaded", async () => {
    api.fetchJournal.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<JournalScreen />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/kept on this device/i)
    fireEvent.change(page(), { target: { value: 'offline thought' } })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 900))
    })
    expect(api.saveJournal).not.toHaveBeenCalled()

    api.fetchJournal.mockResolvedValue([{ day: today, body: 'this morning' }])
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(api.saveJournal).toHaveBeenCalledWith(today, 'this morning\n\noffline thought'))
    expect(page()).toHaveValue('this morning\n\noffline thought')
  })

  it('lists earlier pages by their first line, and opens one to reread', async () => {
    render(<JournalScreen />)
    const day = await screen.findByRole('button', { name: /wed 25 nov/i })
    expect(day).toHaveTextContent('finally ran today')
    expect(day).not.toHaveTextContent('felt good')
    fireEvent.click(day)
    expect(screen.getByText(/finally ran today\s+felt good/)).toBeInTheDocument()
  })
})
