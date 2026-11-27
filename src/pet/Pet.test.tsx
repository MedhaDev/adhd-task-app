import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PetData } from './growth'

const api = vi.hoisted(() => ({ fetchPetData: vi.fn() }))
vi.mock('./growth', async (importOriginal) => ({ ...(await importOriginal<typeof import('./growth')>()), ...api }))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { BuddyScreen } = await import('./Pet')
const { notifyActivity } = await import('./activity')
const { LINES } = await import('../lib/lines')

const awake = (finished: PetData['week']['finished'] = [], journalDays = 0): PetData => ({
  week: { finished, journalDays },
  finishedToday: 1,
  journaledToday: false,
})

function setDay(day: number, hour = 10) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, day, hour)) // Monday is the 23rd
}

const line = () => screen.getByRole('status').textContent

beforeEach(() => {
  api.fetchPetData.mockReset().mockResolvedValue(awake())
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('BuddyScreen', () => {
  it('is a seed on Monday', () => {
    setDay(23)
    render(<BuddyScreen />)
    expect(screen.getByRole('button', { name: 'Your seed' })).toBeInTheDocument()
  })

  it('is a bean midweek, with a bean line, and says another when tapped', async () => {
    setDay(25)
    render(<BuddyScreen />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalled())
    expect(LINES.petBean).toContain(line())
    fireEvent.click(screen.getByRole('button', { name: 'Your bean' }))
    expect(LINES.petBean).toContain(line())
  })

  it('grows into what the week was mostly, from Friday', async () => {
    setDay(28)
    api.fetchPetData.mockResolvedValue(awake(['job_search', 'job_search', 'work']))
    render(<BuddyScreen />)
    expect(await screen.findByRole('button', { name: 'Your toast' })).toBeInTheDocument()
  })

  it('sleeps until you do the first thing today', async () => {
    setDay(25)
    api.fetchPetData.mockResolvedValue({ ...awake(), finishedToday: 0 })
    render(<BuddyScreen />)
    await waitFor(() => expect(screen.getByText('z')).toBeInTheDocument())
    expect(LINES.petAsleep).toContain(line())
  })

  it('hops and cheers when you do something', async () => {
    setDay(25)
    const { container } = render(<BuddyScreen />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(1))
    expect(container.querySelector('.pet-hop')).toBeNull()
    act(() => notifyActivity('task'))
    expect(container.querySelector('.pet-hop')).not.toBeNull()
    expect(LINES.petCheer).toContain(line())
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(2))
  })

  it("keeps this week's adult if the check fails on a bad connection", async () => {
    setDay(28)
    api.fetchPetData.mockResolvedValueOnce(awake(['fun', 'fun', 'personal']))
    const first = render(<BuddyScreen />)
    expect(await screen.findByRole('button', { name: 'Your frog' })).toBeInTheDocument()
    first.unmount()

    api.fetchPetData.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<BuddyScreen />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Your frog' })).toBeInTheDocument()
  })
})
