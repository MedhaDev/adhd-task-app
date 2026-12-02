import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CheckinPick } from './coach'

const api = vi.hoisted(() => ({
  fetchCheckin: vi.fn(),
  checkIn: vi.fn(),
  saveChoice: vi.fn(),
  putOnTop: vi.fn(),
  fetchMessages: vi.fn(),
  say: vi.fn(),
  logCoach: vi.fn(),
}))
vi.mock('./coach', async (importOriginal) => ({ ...(await importOriginal<typeof import('./coach')>()), ...api }))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { CheckIn } = await import('./CheckIn')
const { CoachScreen } = await import('./CoachScreen')
const { CoachError } = await import('./coach')

const pick: CheckinPick = {
  main: { taskId: 't1', title: 'Send one application', area: 'job_search', why: "Zero this week. That's dread, not laziness.", smaller: 'Fill in the form, don’t send it' },
  other: { taskId: null, title: 'Save three postings', area: 'job_search', why: 'Browsing is fine on a foggy day.', smaller: 'Save one' },
}

beforeEach(() => {
  window.localStorage.clear()
  Object.values(api).forEach((fn) => fn.mockReset())
  api.fetchCheckin.mockResolvedValue(null)
  api.checkIn.mockResolvedValue(pick)
  api.saveChoice.mockResolvedValue(undefined)
  api.putOnTop.mockResolvedValue(undefined)
  api.fetchMessages.mockResolvedValue([])
  api.logCoach.mockResolvedValue(undefined)
})

const word = (name: string) => screen.getByRole('button', { name })

describe('check-in on Today', () => {
  it('asks two questions, then shows one thing with why', async () => {
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'okay' }))
    fireEvent.click(word('an hour or more'))
    expect(await screen.findByText('Send one application')).toBeInTheDocument()
    expect(api.checkIn).toHaveBeenCalledWith('okay', 60)
    expect(screen.queryByText(/dread, not laziness/)).toBeNull()
    fireEvent.click(word('why'))
    expect(screen.getByText(/dread, not laziness/)).toBeInTheDocument()
  })

  it('on a rough day it skips the time question', async () => {
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'rough' }))
    await waitFor(() => expect(api.checkIn).toHaveBeenCalledWith('rough', 15))
  })

  it('start puts the pick at the top of Today and steps back', async () => {
    const changed = vi.fn()
    api.fetchCheckin.mockResolvedValue({ brain: 'okay', minutes: 60, pick, choice: null })
    render(<CheckIn onTodayChanged={changed} />)
    fireEvent.click(await screen.findByRole('button', { name: 'start' }))
    await waitFor(() => expect(changed).toHaveBeenCalled())
    expect(api.putOnTop).toHaveBeenCalledWith(pick.main)
    expect(api.saveChoice).toHaveBeenCalledWith('start')
    expect(screen.getByRole('link', { name: 'talk to the coach' })).toBeInTheDocument()
  })

  it('too much shrinks it and adds the smaller step as a new task', async () => {
    api.fetchCheckin.mockResolvedValue({ brain: 'okay', minutes: 60, pick, choice: null })
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'too much' }))
    expect(screen.getByText('Fill in the form, don’t send it')).toBeInTheDocument()
    fireEvent.click(word('start'))
    await waitFor(() =>
      expect(api.putOnTop).toHaveBeenCalledWith({ taskId: null, title: 'Fill in the form, don’t send it', area: 'job_search' }),
    )
    expect(api.saveChoice).toHaveBeenCalledWith('smaller')
  })

  it('something else swaps it once', async () => {
    api.fetchCheckin.mockResolvedValue({ brain: 'foggy', minutes: 60, pick, choice: null })
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'something else' }))
    expect(screen.getByText('Save three postings')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'something else' })).toBeNull()
  })

  it('says so when Today is full, and keeps the pick', async () => {
    api.fetchCheckin.mockResolvedValue({ brain: 'okay', minutes: 60, pick, choice: null })
    api.putOnTop.mockRejectedValue(new Error('today_full'))
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'start' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Three. The limit is three.')
    expect(screen.getByText('Send one application')).toBeInTheDocument()
  })

  it('shows a plain message when the coach can’t answer, and lets you try again', async () => {
    api.checkIn.mockRejectedValue(new CoachError('The coach is busy. Try again in a minute. Your tasks are fine.'))
    render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'rough' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The coach is busy.')
    expect(word('rough')).toBeInTheDocument()
  })

  it('not now hides it for the day', async () => {
    const first = render(<CheckIn onTodayChanged={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'not now' }))
    expect(screen.getByRole('link', { name: 'talk to the coach' })).toBeInTheDocument()
    first.unmount()
    render(<CheckIn onTodayChanged={() => undefined} />)
    expect(await screen.findByRole('link', { name: 'talk to the coach' })).toBeInTheDocument()
  })
})

describe('Coach page', () => {
  it('sends a message and shows the reply with a step you can add to Today', async () => {
    api.say.mockResolvedValue({
      reply: "You've said that for a year. Fifteen minutes: open one posting.",
      suggestion: { taskId: null, title: 'Open one posting and save it', area: 'job_search', why: '', smaller: 'Open the job site' },
    })
    render(<CoachScreen />)
    const box = await screen.findByRole('textbox', { name: 'Write to the coach' })
    fireEvent.change(box, { target: { value: "I don't feel ready" } })
    fireEvent.click(word('send'))
    expect(await screen.findByText(/said that for a year/)).toBeInTheDocument()
    expect(screen.getByText("I don't feel ready")).toBeInTheDocument()
    fireEvent.click(word('smaller'))
    fireEvent.click(word('add to today'))
    expect(await screen.findByText('Added to Today: Open the job site')).toBeInTheDocument()
    expect(api.putOnTop).toHaveBeenCalledWith({ taskId: null, title: 'Open the job site', area: 'job_search' })
  })

  it('never drops your message: if it wasn’t saved, it goes back in the box', async () => {
    api.say.mockRejectedValue(new CoachError("That's the coach's limit for today. Your tasks are fine."))
    api.fetchMessages.mockResolvedValue([])
    render(<CoachScreen />)
    const box = await screen.findByRole('textbox', { name: 'Write to the coach' })
    fireEvent.change(box, { target: { value: 'help' } })
    fireEvent.click(word('send'))
    expect(await screen.findByRole('alert')).toHaveTextContent("coach's limit for today")
    expect(box).toHaveValue('help')
  })

  it('asks you to write something first instead of sending nothing', async () => {
    render(<CoachScreen />)
    await screen.findByRole('textbox', { name: 'Write to the coach' })
    fireEvent.click(word('send'))
    expect(screen.getByText('Write something first.')).toBeInTheDocument()
    expect(api.say).not.toHaveBeenCalled()
  })

  it('says plainly that Google can read it while testing', async () => {
    render(<CoachScreen />)
    expect(await screen.findByText('While testing, Google can read what you write here.')).toBeInTheDocument()
  })
})
