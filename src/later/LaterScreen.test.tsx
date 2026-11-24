import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { outbox } from '../data/outbox'

const api = vi.hoisted(() => ({
  fetchLaterTasks: vi.fn(),
  insertTask: vi.fn(),
  updateTaskArea: vi.fn(),
  updateTaskTitle: vi.fn(),
  deleteTask: vi.fn(),
}))
vi.mock('../data/tasks', () => api)
const todayApi = vi.hoisted(() => ({ moveToToday: vi.fn(), finishTask: vi.fn() }))
vi.mock('../data/today', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/today')>()),
  ...todayApi,
}))
vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../data/parked', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/parked')>()),
  fetchUnresolvedParked: vi.fn().mockResolvedValue([]),
  insertParked: vi.fn().mockResolvedValue(undefined),
  resolveParked: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../data/timerSessions', () => ({
  saveSession: vi.fn().mockResolvedValue(undefined),
  fetchSessionsSince: vi.fn().mockResolvedValue([]),
}))

const { LaterScreen } = await import('./LaterScreen')
const { WithTimer } = await import('../test/WithTimer')

const saved = [
  { id: 't1', title: 'Clean survey data', area: 'work', status: 'later', created_at: '2026-11-18T10:00:00Z' },
  { id: 't2', title: 'Do laundry', area: 'personal', status: 'later', created_at: '2026-11-18T09:00:00Z' },
  { id: 't3', title: 'Book dentist', area: null, status: 'later', created_at: '2026-11-18T08:00:00Z' },
]

function renderLater() {
  return render(
    <WithTimer>
      <LaterScreen />
    </WithTimer>,
  )
}

function addTask(title: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /new task/i }), { target: { value: title } })
  fireEvent.click(screen.getByRole('button', { name: /^add$/i }))
}

function showArea(name: string) {
  fireEvent.click(within(screen.getByRole('group', { name: /^area$/i })).getByText(name))
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset())
  Object.values(todayApi).forEach((fn) => fn.mockReset())
  api.fetchLaterTasks.mockResolvedValue(saved)
  api.insertTask.mockResolvedValue(undefined)
  api.deleteTask.mockResolvedValue(undefined)
  api.updateTaskArea.mockResolvedValue(undefined)
  api.updateTaskTitle.mockResolvedValue(undefined)
  todayApi.moveToToday.mockResolvedValue(undefined)
  todayApi.finishTask.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
  outbox.list().forEach((p) => outbox.remove(p.id))
})

describe('LaterScreen', () => {
  it('lists saved tasks and never shows how many there are', async () => {
    renderLater()
    expect(await screen.findByText('Clean survey data')).toBeInTheDocument()
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
    expect(screen.queryByText(/\b\d+\s+(tasks?|items?)\b/i)).not.toBeInTheDocument()
  })

  describe('areas', () => {
    it('"All" shows everything, and new tasks there get no area yet', async () => {
      renderLater()
      await screen.findByText('Clean survey data')
      addTask('Send 1 cold email')
      await waitFor(() =>
        expect(api.insertTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Send 1 cold email', area: null })),
      )
      expect(screen.getByText('Do laundry')).toBeInTheDocument()
    })

    it('new tasks go into the area you are looking at', async () => {
      renderLater()
      await screen.findByText('Clean survey data')
      showArea('Job search')
      expect(screen.getByText(/brain dump · into job search/i)).toBeInTheDocument()
      addTask('Send 1 cold email')
      // It stays visible in the Job search view instead of vanishing.
      expect(screen.getByText('Send 1 cold email')).toBeInTheDocument()
      await waitFor(() =>
        expect(api.insertTask).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Send 1 cold email', area: 'job_search' }),
        ),
      )
    })

    it('shows only the chosen area', async () => {
      renderLater()
      await screen.findByText('Clean survey data')
      showArea('Personal')
      expect(screen.queryByText('Clean survey data')).not.toBeInTheDocument()
      expect(screen.getByText('Do laundry')).toBeInTheDocument()
    })

    it('changes a task\'s area with big buttons', async () => {
      renderLater()
      await screen.findByText('Do laundry')
      fireEvent.click(screen.getByRole('button', { name: /area: personal\. change area/i }))
      fireEvent.click(within(screen.getByRole('group', { name: /choose an area/i })).getByText('Fun'))
      await waitFor(() => expect(api.updateTaskArea).toHaveBeenCalledWith('t2', 'fun'))
    })

    it('sorts the new ones one at a time', async () => {
      renderLater()
      await screen.findByText('Book dentist')
      fireEvent.click(screen.getByRole('button', { name: /sort the new ones/i }))
      expect(screen.getByText('Which area?')).toBeInTheDocument()
      expect(screen.getByText('Book dentist')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Personal' }))
      await waitFor(() => expect(api.updateTaskArea).toHaveBeenCalledWith('t3', 'personal'))
      expect(await screen.findByText('All sorted.')).toBeInTheDocument()
    })
  })

  it('renames a task by tapping its name', async () => {
    renderLater()
    fireEvent.click(await screen.findByRole('button', { name: /do laundry\. edit name/i }))
    const input = screen.getByRole('textbox', { name: /edit "do laundry"/i })
    fireEvent.change(input, { target: { value: 'Do laundry and fold' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByText('Do laundry and fold')).toBeInTheDocument()
    await waitFor(() => expect(api.updateTaskTitle).toHaveBeenCalledWith('t2', 'Do laundry and fold'))
  })

  it('ticks a task done straight from Later', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /mark "do laundry" done/i }))
    expect(screen.queryByText('Do laundry')).not.toBeInTheDocument()
    await waitFor(() => expect(todayApi.finishTask).toHaveBeenCalledWith('t2'))
  })

  it('puts the task back and says so if ticking it fails', async () => {
    todayApi.finishTask.mockRejectedValue(new TypeError('Failed to fetch'))
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /mark "do laundry" done/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't mark "do laundry" done/i)
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
  })

  it('starts a timer on a Later task without moving it to Today', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    const row = screen.getByText('Do laundry').closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: /^start$/i }))
    fireEvent.click(within(row).getByRole('button', { name: '15 min' }))
    expect(screen.getByRole('timer')).toHaveTextContent('15:00')
    expect(todayApi.moveToToday).not.toHaveBeenCalled()
  })

  it('moves a task to Today without a first step', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /move "do laundry" to today/i }))
    fireEvent.click(screen.getByRole('button', { name: /^move to today$/i }))
    await waitFor(() => expect(todayApi.moveToToday).toHaveBeenCalledWith('t2', ''))
    await waitFor(() => expect(screen.queryByText('Do laundry')).not.toBeInTheDocument())
  })

  it('moves a task to Today with a first step', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /move "do laundry" to today/i }))
    fireEvent.change(screen.getByRole('textbox', { name: /first step for "do laundry"/i }), {
      target: { value: 'carry the basket' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^move to today$/i }))
    await waitFor(() => expect(todayApi.moveToToday).toHaveBeenCalledWith('t2', 'carry the basket'))
  })

  it('explains when Today is already full', async () => {
    todayApi.moveToToday.mockRejectedValue({ message: 'today_full' })
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /move "do laundry" to today/i }))
    fireEvent.click(screen.getByRole('button', { name: /^move to today$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/today already has 3/i)
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
  })

  it('keeps a task that failed to save, says so, and retries', async () => {
    api.insertTask.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderLater()
    await screen.findByText('Clean survey data')
    addTask('Apply to 1 role')

    expect(await screen.findByText(/couldn't save this yet/i)).toBeInTheDocument()
    expect(screen.getByText('Apply to 1 role')).toBeInTheDocument()
    expect(outbox.list().map((p) => p.title)).toEqual(['Apply to 1 role'])

    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(screen.queryByText(/couldn't save this yet/i)).not.toBeInTheDocument())
    expect(api.insertTask).toHaveBeenCalledTimes(2)
    // Same id both times, so a retry can't create a duplicate.
    expect(api.insertTask.mock.calls[0][0].id).toBe(api.insertTask.mock.calls[1][0].id)
    expect(outbox.list()).toHaveLength(0)
  })

  it('retries tasks left on the device from last time', async () => {
    outbox.add({ id: 'left', title: 'Left over', area: null, createdAt: '2026-11-18T11:00:00Z' })
    renderLater()
    expect(await screen.findByText('Left over')).toBeInTheDocument()
    await waitFor(() => expect(api.insertTask).toHaveBeenCalledWith({ id: 'left', title: 'Left over', area: null }))
  })

  it('shows tasks waiting on the device even when loading fails', async () => {
    api.fetchLaterTasks.mockRejectedValue(new TypeError('Failed to fetch'))
    outbox.add({ id: 'w', title: 'Waiting task', area: null, createdAt: '2026-11-18T11:00:00Z' })
    renderLater()
    expect(await screen.findByText(/couldn't load your later list/i)).toBeInTheDocument()
    expect(screen.getByText('Waiting task')).toBeInTheDocument()
  })

  it('lets you undo a delete', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: /delete "do laundry"/i }))
    expect(screen.queryByText('Do laundry')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
    expect(api.deleteTask).not.toHaveBeenCalled()
  })

  it('deletes for real after the undo window', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /delete "do laundry"/i }))
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    expect(api.deleteTask).toHaveBeenCalledWith('t2')
  })

  it('shows no keyboard hints', async () => {
    renderLater()
    await screen.findByText('Clean survey data')
    expect(screen.queryByText(/press n/i)).not.toBeInTheDocument()
  })
})
