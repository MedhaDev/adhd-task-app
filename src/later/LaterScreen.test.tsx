import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { outbox } from '../data/outbox'

const api = vi.hoisted(() => ({
  fetchTasks: vi.fn(),
  insertTask: vi.fn(),
  updateTaskArea: vi.fn(),
  updateTaskTitle: vi.fn(),
  updateTaskWeek: vi.fn(),
  deleteTask: vi.fn(),
}))
vi.mock('../data/tasks', () => api)
const todayApi = vi.hoisted(() => ({
  moveToToday: vi.fn(),
  finishTask: vi.fn(),
  setStepDone: vi.fn(),
  addStep: vi.fn(),
  updateStepBody: vi.fn(),
  deleteStep: vi.fn(),
}))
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
  {
    id: 't4',
    title: 'Buy running gear',
    area: 'personal',
    status: 'later',
    created_at: '2026-11-18T07:00:00Z',
    steps: [
      { id: 'g1', body: 'shoes', position: 0, done_at: null },
      { id: 'g2', body: 'leggings', position: 1, done_at: null },
      { id: 'g3', body: 'socks', position: 2, done_at: '2026-11-18T12:00:00Z' },
    ],
  },
].map((t) => ({ steps: [], ...t }))

function renderLater() {
  return render(
    <WithTimer>
      <LaterScreen />
    </WithTimer>,
  )
}

function addTask(title: string) {
  const input = screen.getByRole('textbox', { name: /new task/i })
  fireEvent.change(input, { target: { value: title } })
  fireEvent.submit(input)
}

function showArea(word: string) {
  fireEvent.click(within(screen.getByRole('group', { name: /^area$/i })).getByRole('button', { name: word }))
}

function openTask(title: string) {
  fireEvent.click(screen.getByRole('button', { name: title }))
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset())
  Object.values(todayApi).forEach((fn) => fn.mockReset())
  api.fetchTasks.mockResolvedValue(saved)
  api.insertTask.mockResolvedValue(undefined)
  api.deleteTask.mockResolvedValue(undefined)
  api.updateTaskArea.mockResolvedValue(undefined)
  api.updateTaskTitle.mockResolvedValue(undefined)
  api.updateTaskWeek.mockResolvedValue(undefined)
  todayApi.moveToToday.mockResolvedValue(undefined)
  todayApi.finishTask.mockResolvedValue(undefined)
  todayApi.setStepDone.mockResolvedValue(undefined)
  todayApi.addStep.mockResolvedValue(undefined)
  todayApi.updateStepBody.mockResolvedValue(undefined)
  todayApi.deleteStep.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
  outbox.list().forEach((p) => outbox.remove(p.id))
})

describe('LaterScreen', () => {
  it('lists task names only, with no counts', async () => {
    renderLater()
    expect(await screen.findByText('Clean survey data')).toBeInTheDocument()
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark done' })).not.toBeInTheDocument()
    expect(screen.queryByText(/\b\d+\s+(tasks?|items?)\b/i)).not.toBeInTheDocument()
  })

  describe('areas', () => {
    it('"all" shows everything, and new tasks there get no area yet', async () => {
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
      showArea('job')
      addTask('Send 1 cold email')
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
      showArea('personal')
      expect(screen.queryByText('Clean survey data')).not.toBeInTheDocument()
      expect(screen.getByText('Do laundry')).toBeInTheDocument()
    })

    it('changes a task\'s area with plain words', async () => {
      renderLater()
      await screen.findByText('Do laundry')
      openTask('Do laundry')
      fireEvent.click(screen.getByRole('button', { name: /area: personal\. change/i }))
      fireEvent.click(within(screen.getByRole('group', { name: /choose an area/i })).getByRole('button', { name: 'fun' }))
      await waitFor(() => expect(api.updateTaskArea).toHaveBeenCalledWith('t2', 'fun'))
    })
  })

  it('renames a task by tapping its name and typing', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument()
    const input = screen.getByRole('textbox', { name: /edit "do laundry"/i })
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: 'Do laundry and fold' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByText('Do laundry and fold')).toBeInTheDocument()
    await waitFor(() => expect(api.updateTaskTitle).toHaveBeenCalledWith('t2', 'Do laundry and fold'))
  })

  it('Escape leaves the name as it was', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    const input = screen.getByRole('textbox', { name: /edit "do laundry"/i })
    fireEvent.change(input, { target: { value: 'oops' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
    expect(api.updateTaskTitle).not.toHaveBeenCalled()
  })

  it('ticks a task done straight from Later', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }))
    expect(screen.queryByText('Do laundry')).not.toBeInTheDocument()
    await waitFor(() => expect(todayApi.finishTask).toHaveBeenCalledWith('t2'))
  })

  it('puts the task back and says so if ticking it fails', async () => {
    todayApi.finishTask.mockRejectedValue(new TypeError('Failed to fetch'))
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't mark "do laundry" done/i)
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
  })

  it('sets a timer on a Later task without moving it to Today', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Set timer' }))
    fireEvent.click(screen.getByRole('button', { name: '15' }))
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByRole('timer')).toHaveTextContent('15:00')
    expect(todayApi.moveToToday).not.toHaveBeenCalled()
  })

  it('moves a task to Today without a first step', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Move to Today' }))
    fireEvent.click(screen.getByRole('button', { name: /move "do laundry" to today/i }))
    await waitFor(() => expect(todayApi.moveToToday).toHaveBeenCalledWith('t2', ''))
    await waitFor(() => expect(screen.queryByText('Do laundry')).not.toBeInTheDocument())
  })

  it('moves a task to Today with a first step', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Move to Today' }))
    const input = screen.getByRole('textbox', { name: /first step for "do laundry"/i })
    fireEvent.change(input, { target: { value: 'carry the basket' } })
    fireEvent.submit(input)
    await waitFor(() => expect(todayApi.moveToToday).toHaveBeenCalledWith('t2', 'carry the basket'))
  })

  it('explains when Today is already full', async () => {
    todayApi.moveToToday.mockRejectedValue({ message: 'today_full' })
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Move to Today' }))
    fireEvent.click(screen.getByRole('button', { name: /move "do laundry" to today/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/the limit is three/i)
    expect(screen.getByDisplayValue('Do laundry')).toBeInTheDocument()
  })

  it('keeps a task that failed to save, says so, and retries', async () => {
    api.insertTask.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderLater()
    await screen.findByText('Clean survey data')
    addTask('Apply to 1 role')

    expect(await screen.findByText(/not saved yet/i)).toBeInTheDocument()
    expect(screen.getByText('Apply to 1 role')).toBeInTheDocument()
    expect(outbox.list().map((p) => p.title)).toEqual(['Apply to 1 role'])

    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(screen.queryByText(/not saved yet/i)).not.toBeInTheDocument())
    expect(api.insertTask).toHaveBeenCalledTimes(2)
    expect(api.insertTask.mock.calls[0][0].id).toBe(api.insertTask.mock.calls[1][0].id)
    expect(outbox.list()).toHaveLength(0)
  })

  it('retries tasks left on the device from last time', async () => {
    outbox.add({ id: 'left', title: 'Left over', area: null, createdAt: '2026-11-18T11:00:00Z' })
    renderLater()
    expect(await screen.findByText('Left over')).toBeInTheDocument()
    await waitFor(() => expect(api.insertTask).toHaveBeenCalledWith({ id: 'left', title: 'Left over', area: null, list: 'later' }))
  })

  it('shows tasks waiting on the device even when loading fails', async () => {
    api.fetchTasks.mockRejectedValue(new TypeError('Failed to fetch'))
    outbox.add({ id: 'w', title: 'Waiting task', area: null, createdAt: '2026-11-18T11:00:00Z' })
    renderLater()
    expect(await screen.findByText(/couldn't load later/i)).toBeInTheDocument()
    expect(screen.getByText('Waiting task')).toBeInTheDocument()
  })

  it('lets you undo a delete', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.queryByText('Do laundry')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.getByText('Do laundry')).toBeInTheDocument()
    expect(api.deleteTask).not.toHaveBeenCalled()
  })

  it('deletes for real after the undo window', async () => {
    renderLater()
    await screen.findByText('Do laundry')
    openTask('Do laundry')
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    expect(api.deleteTask).toHaveBeenCalledWith('t2')
  })

  it('shows no labels or keyboard hints', async () => {
    renderLater()
    await screen.findByText('Clean survey data')
    expect(screen.queryByText(/press n/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/brain dump/i)).not.toBeInTheDocument()
  })

  describe('steps inside a Later task', () => {
    it('shows a faint count of what is left inside, only while closed', async () => {
      renderLater()
      expect(await screen.findByText('· 2')).toBeInTheDocument()
      openTask('Buy running gear · 2')
      expect(screen.queryByText('· 2')).not.toBeInTheDocument()
    })

    it('shows the list when you tap the task, without moving it to Today', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      expect(screen.queryByRole('checkbox', { name: 'shoes' })).not.toBeInTheDocument()
      openTask('Buy running gear · 2')
      expect(screen.getByRole('checkbox', { name: 'shoes' })).not.toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'socks' })).toBeChecked()
      expect(todayApi.moveToToday).not.toHaveBeenCalled()
    })

    it('ticks an item', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('checkbox', { name: 'shoes' }))
      expect(screen.getByRole('checkbox', { name: 'shoes' })).toBeChecked()
      await waitFor(() => expect(todayApi.setStepDone).toHaveBeenCalledWith('g1', true))
    })

    it('adds an item with Return', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      const input = screen.getByRole('textbox', { name: /add a step/i })
      fireEvent.change(input, { target: { value: 'water bottle' } })
      fireEvent.submit(input)
      expect(await screen.findByRole('checkbox', { name: 'water bottle' })).toBeInTheDocument()
      await waitFor(() =>
        expect(todayApi.addStep).toHaveBeenCalledWith(expect.objectContaining({ taskId: 't4', body: 'water bottle', position: 3 })),
      )
    })

    it('untick goes back and says so if saving fails', async () => {
      todayApi.setStepDone.mockRejectedValue(new TypeError('Failed to fetch'))
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('checkbox', { name: 'shoes' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't save the tick/i)
      expect(screen.getByRole('checkbox', { name: 'shoes' })).not.toBeChecked()
    })

    it('a task with steps goes straight to Today, no first-step question', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('button', { name: 'Move to Today' }))
      expect(screen.queryByRole('textbox', { name: /first step/i })).not.toBeInTheDocument()
      await waitFor(() => expect(todayApi.moveToToday).toHaveBeenCalledWith('t4', ''))
      await waitFor(() => expect(screen.queryByText('Buy running gear')).not.toBeInTheDocument())
    })

    it('says so if Today is full', async () => {
      todayApi.moveToToday.mockRejectedValue({ message: 'today_full' })
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('button', { name: 'Move to Today' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/the limit is three/i)
    })
  })

  describe('editing step words', () => {
    it('tap a step\'s words to fix them', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('button', { name: 'shoes' }))
      const input = screen.getByRole('textbox', { name: /edit step "shoes"/i })
      fireEvent.change(input, { target: { value: 'trail shoes' } })
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(await screen.findByRole('button', { name: 'trail shoes' })).toBeInTheDocument()
      await waitFor(() => expect(todayApi.updateStepBody).toHaveBeenCalledWith('g1', 'trail shoes'))
    })

    it('clearing a step\'s words removes it', async () => {
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('button', { name: 'leggings' }))
      const input = screen.getByRole('textbox', { name: /edit step "leggings"/i })
      fireEvent.change(input, { target: { value: '' } })
      fireEvent.keyDown(input, { key: 'Enter' })
      await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'leggings' })).not.toBeInTheDocument())
      expect(todayApi.deleteStep).toHaveBeenCalledWith('g2')
    })

    it('puts the step back and says so if removing fails', async () => {
      todayApi.deleteStep.mockRejectedValue(new TypeError('Failed to fetch'))
      renderLater()
      await screen.findByText('Buy running gear')
      openTask('Buy running gear · 2')
      fireEvent.click(screen.getByRole('button', { name: 'leggings' }))
      const input = screen.getByRole('textbox', { name: /edit step "leggings"/i })
      fireEvent.change(input, { target: { value: '' } })
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't remove "leggings"/i)
      expect(screen.getByRole('checkbox', { name: 'leggings' })).toBeInTheDocument()
    })
  })

  describe('this week', () => {
    it('loads only Later tasks that are not on this week', async () => {
      renderLater()
      await screen.findByText('Clean survey data')
      expect(api.fetchTasks).toHaveBeenCalledWith('later')
    })

    it('the word "week" sends a task to the Plan page', async () => {
      renderLater()
      await screen.findByText('Clean survey data')
      openTask('Clean survey data')
      const week = screen.getByRole('button', { name: 'This week' })
      expect(week).toHaveAttribute('aria-pressed', 'false')
      fireEvent.click(week)
      await waitFor(() => expect(screen.queryByText('Clean survey data')).not.toBeInTheDocument())
      expect(api.updateTaskWeek).toHaveBeenCalledWith('t1', true)
    })

    it('puts it back and says so if that fails', async () => {
      api.updateTaskWeek.mockRejectedValue(new TypeError('Failed to fetch'))
      renderLater()
      await screen.findByText('Clean survey data')
      openTask('Clean survey data')
      fireEvent.click(screen.getByRole('button', { name: 'This week' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't move "clean survey data"/i)
      expect(screen.getByText('Clean survey data')).toBeInTheDocument()
    })
  })
})
