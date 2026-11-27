import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PetData } from './growth'

const api = vi.hoisted(() => ({ fetchPetData: vi.fn() }))
vi.mock('./growth', async (importOriginal) => ({ ...(await importOriginal<typeof import('./growth')>()), ...api }))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { BuddyScreen, MarginPet } = await import('./Pet')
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

beforeEach(() => {
  api.fetchPetData.mockReset().mockResolvedValue(awake())
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('MarginPet', () => {
  it('is a bean midweek, and says a bean line when tapped', async () => {
    setDay(25)
    render(<MarginPet />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Your bean' }))
    expect(LINES.petBean).toContain(screen.getByRole('status').textContent)
  })

  it('is a seed on Monday', () => {
    setDay(23)
    render(<MarginPet />)
    expect(screen.getByRole('button', { name: 'Your seed' })).toBeInTheDocument()
  })

  it('grows into what the week was mostly, from Friday', async () => {
    setDay(28)
    api.fetchPetData.mockResolvedValue(awake(['job_search', 'job_search', 'work']))
    render(<MarginPet />)
    expect(await screen.findByRole('button', { name: 'Your toast' })).toBeInTheDocument()
  })

  it('sleeps until you do the first thing today', async () => {
    setDay(25)
    api.fetchPetData.mockResolvedValue({ ...awake(), finishedToday: 0 })
    render(<MarginPet />)
    await waitFor(() => expect(screen.getByText('z')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Your bean' }))
    expect(LINES.petAsleep).toContain(screen.getByRole('status').textContent)
  })

  it('hops when you finish something', async () => {
    setDay(25)
    const { container } = render(<MarginPet />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(1))
    expect(container.querySelector('.pet-hop')).toBeNull()
    act(() => notifyActivity('task'))
    expect(container.querySelector('.pet-hop')).not.toBeNull()
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(2))
  })

  it("keeps this week's adult if the check fails on a bad connection", async () => {
    setDay(28)
    api.fetchPetData.mockResolvedValueOnce(awake(['fun', 'fun', 'personal']))
    const first = render(<MarginPet />)
    expect(await screen.findByRole('button', { name: 'Your frog' })).toBeInTheDocument()
    first.unmount()

    api.fetchPetData.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<MarginPet />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Your frog' })).toBeInTheDocument()
  })
})

describe('BuddyScreen', () => {
  it('shows the pet big with a line, and cheers when you do something', async () => {
    setDay(25)
    render(<BuddyScreen />)
    await waitFor(() => expect(api.fetchPetData).toHaveBeenCalled())
    expect(screen.getByRole('button', { name: 'Your bean' })).toBeInTheDocument()
    expect(LINES.petBean).toContain(screen.getByRole('status').textContent)

    act(() => notifyActivity('journal'))
    expect(LINES.petCheer).toContain(screen.getByRole('status').textContent)
  })
})
