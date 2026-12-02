import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  resetToday: vi.fn(),
  fetchToday: vi.fn(),
  finishTask: vi.fn(),
  startHere: vi.fn(),
  sendBackToLater: vi.fn(),
  setStepDone: vi.fn(),
  addStep: vi.fn(),
  updateStepBody: vi.fn(),
  deleteStep: vi.fn(),
  undoDone: vi.fn(),
}))
vi.mock('../data/today', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/today')>()),
  ...api,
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

const tasksApi = vi.hoisted(() => ({ updateTaskTitle: vi.fn(), deleteTask: vi.fn() }))
vi.mock('../data/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/tasks')>()),
  ...tasksApi,
}))

const { TodayScreen } = await import('./TodayScreen')
const { WithTimer } = await import('../test/WithTimer')

function renderToday() {
  return render(
    <WithTimer>
      <TodayScreen />
    </WithTimer>,
  )
}

const step = (body: string) => ({ id: `s-${body}`, body, position: 0, done_at: null })
const active = [
  { id: 'a', title: 'Apply to 1 data analyst role', area: 'job_search', today_position: 0, steps: [step('open saved jobs')] },
  { id: 'b', title: 'Clean survey data', area: 'work', today_position: 1, steps: [step('open the file')] },
]

beforeEach(() => {
  window.localStorage.clear()
  Object.values(api).forEach((fn) => fn.mockReset())
  api.resetToday.mockResolvedValue(undefined)
  api.fetchToday.mockResolvedValue({ active, done: [{ id: 'd', title: 'Reply to recruiter', finished_at: 'x' }] })
  api.finishTask.mockResolvedValue(undefined)
  api.startHere.mockResolvedValue(undefined)
  api.sendBackToLater.mockResolvedValue(undefined)
  api.setStepDone.mockResolvedValue(undefined)
  api.addStep.mockResolvedValue(undefined)
  api.updateStepBody.mockResolvedValue(undefined)
  api.deleteStep.mockResolvedValue(undefined)
  tasksApi.updateTaskTitle.mockReset().mockResolvedValue(undefined)
  tasksApi.deleteTask.mockReset().mockResolvedValue(undefined)
  api.undoDone.mockResolvedValue('today')
})

function openTask(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

describe('TodayScreen', () => {
  it('puts one task on top with its first step', async () => {
    renderToday()
    expect(await screen.findByRole('heading', { name: /apply to 1 data analyst role/i })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /open saved jobs/i })).not.toBeChecked()
    expect(screen.getByText('Clean survey data')).toBeInTheDocument()
  })

  it('shows only names until you tap a task', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    expect(screen.queryByRole('button', { name: 'done' })).not.toBeInTheDocument()
    openTask(/^clean survey data$/i)
    expect(screen.getByRole('button', { name: 'done' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'timer' })).toBeInTheDocument()
  })

  it('tapping anywhere else closes an open task, the top one too', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/^clean survey data$/i)
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('button', { name: 'done' })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button').find((b) => b.classList.contains('task-name-strong'))!)
    expect(screen.getByRole('button', { name: 'done' })).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('button', { name: 'done' })).not.toBeInTheDocument()
  })

  it('resets yesterday before loading', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    expect(api.resetToday).toHaveBeenCalledBefore(api.fetchToday)
  })

  it('shows what was done today', async () => {
    renderToday()
    expect(await screen.findByText('Reply to recruiter')).toBeInTheDocument()
  })

  it('marks the top task done', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/apply to 1 data analyst role/i)
    fireEvent.click(screen.getByRole('button', { name: 'done' }))
    await waitFor(() => expect(api.finishTask).toHaveBeenCalledWith('a'))
  })

  it('moves another task to the top', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/^clean survey data$/i)
    fireEvent.click(screen.getByRole('button', { name: 'first' }))
    await waitFor(() => expect(api.startHere).toHaveBeenCalledWith('b'))
  })

  it('says so visibly when an action fails', async () => {
    api.finishTask.mockRejectedValue(new TypeError('Failed to fetch'))
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/apply to 1 data analyst role/i)
    fireEvent.click(screen.getByRole('button', { name: 'done' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't mark/i)
  })

  it('points to Later when Today is empty', async () => {
    api.fetchToday.mockResolvedValue({ active: [], done: [] })
    renderToday()
    expect(await screen.findByRole('link', { name: /pick something from later/i })).toBeInTheDocument()
  })

  it('never shows a count of tasks waiting', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    expect(screen.queryByText(/\b\d+\s+(tasks?|left|remaining)\b/i)).not.toBeInTheDocument()
  })

  it('ticks a step', async () => {
    renderToday()
    const box = await screen.findByRole('checkbox', { name: /open saved jobs/i })
    fireEvent.click(box)
    expect(box).toBeChecked()
    await waitFor(() => expect(api.setStepDone).toHaveBeenCalledWith('s-open saved jobs', true))
  })

  it('un-ticks the step and says so if saving the tick fails', async () => {
    api.setStepDone.mockRejectedValue(new TypeError('Failed to fetch'))
    renderToday()
    const box = await screen.findByRole('checkbox', { name: /open saved jobs/i })
    fireEvent.click(box)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't save the tick/i)
    expect(box).not.toBeChecked()
  })

  it('adds the next step with Return', async () => {
    renderToday()
    const input = await screen.findByRole('textbox', { name: /add a step/i })
    fireEvent.change(input, { target: { value: 'pick one posting' } })
    fireEvent.submit(input)
    expect(await screen.findByRole('checkbox', { name: /pick one posting/i })).toBeInTheDocument()
    await waitFor(() =>
      expect(api.addStep).toHaveBeenCalledWith(expect.objectContaining({ taskId: 'a', body: 'pick one posting', position: 1 })),
    )
    expect(input).toHaveValue('')
  })

  it('keeps the typed step in the box if it could not be saved', async () => {
    api.addStep.mockRejectedValue(new TypeError('Failed to fetch'))
    renderToday()
    const input = await screen.findByRole('textbox', { name: /add a step/i })
    fireEvent.change(input, { target: { value: 'pick one posting' } })
    fireEvent.submit(input)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't add the step/i)
    await waitFor(() => expect(input).toHaveValue('pick one posting'))
  })

  it('set timer: 5 minutes is picked first, then start', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: /set timer/i }))
    expect(screen.getByRole('button', { name: '5' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByRole('timer')).toHaveTextContent('5:00')
    expect(screen.getByText('Apply to 1 data analyst role')).toBeInTheDocument()
  })

  it('set timer: pick 45, and it remembers 45 next time', async () => {
    const first = renderToday()
    fireEvent.click(await screen.findByRole('button', { name: /set timer/i }))
    fireEvent.click(screen.getByRole('button', { name: '45' }))
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByRole('timer')).toHaveTextContent('45:00')
    first.unmount()
    window.localStorage.removeItem('today.timer')
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: /set timer/i }))
    expect(screen.getByRole('button', { name: '45' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('set timer: type your own length', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: /set timer/i }))
    fireEvent.change(screen.getByRole('textbox', { name: /other length/i }), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByRole('timer')).toHaveTextContent('40:00')
  })

  it('set timer: refuses a length over 180 minutes', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: /set timer/i }))
    fireEvent.change(screen.getByRole('textbox', { name: /other length/i }), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByText('1 to 180 minutes')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('renames a task by tapping its name and typing', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/^clean survey data$/i)
    const input = screen.getByRole('textbox', { name: /edit "clean survey data"/i })
    fireEvent.change(input, { target: { value: 'Clean the survey data' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByText('Clean the survey data')).toBeInTheDocument()
    await waitFor(() => expect(tasksApi.updateTaskTitle).toHaveBeenCalledWith('b', 'Clean the survey data'))
  })

  it('renames the top task the same way, and has no pencil button', async () => {
    renderToday()
    await screen.findByText('Clean survey data')
    openTask(/apply to 1 data analyst role/i)
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument()
    const input = screen.getByRole('textbox', { name: /edit "apply to 1 data analyst role"/i })
    fireEvent.change(input, { target: { value: 'Apply to 2 roles' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByRole('heading', { name: 'Apply to 2 roles' })).toBeInTheDocument()
  })

  it('edits a step\'s words by tapping them', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'open saved jobs' }))
    const input = screen.getByRole('textbox', { name: /edit step "open saved jobs"/i })
    fireEvent.change(input, { target: { value: 'open LinkedIn saved jobs' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByRole('button', { name: 'open LinkedIn saved jobs' })).toBeInTheDocument()
    await waitFor(() => expect(api.updateStepBody).toHaveBeenCalledWith('s-open saved jobs', 'open LinkedIn saved jobs'))
  })

  it('works fine for a task with no steps', async () => {
    api.fetchToday.mockResolvedValue({
      active: [{ id: 'n', title: 'Call mom', area: 'personal', today_position: 0, steps: [] }],
      done: [],
    })
    renderToday()
    expect(await screen.findByText('Call mom')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /set timer/i })).toBeInTheDocument()
  })

  it('undoes an accidental done from the done list', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Reply to recruiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'not done' }))
    await waitFor(() => expect(api.undoDone).toHaveBeenCalledWith('d'))
    expect(api.fetchToday).toHaveBeenCalledTimes(2)
  })

  it('says where an undone task went when Today is full', async () => {
    api.undoDone.mockResolvedValue('later_full')
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Reply to recruiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'not done' }))
    expect(await screen.findByText(`Today's full, so "Reply to recruiter" went back to Later.`)).toBeInTheDocument()
  })

  it('deletes a done task, and says so if the undo fails', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Reply to recruiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'delete' }))
    await waitFor(() => expect(tasksApi.deleteTask).toHaveBeenCalledWith('d'))

    api.undoDone.mockRejectedValue(new Error('offline'))
    fireEvent.click(await screen.findByRole('button', { name: 'Reply to recruiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'not done' }))
    expect(await screen.findByText(`Couldn't undo "Reply to recruiter". Try again.`)).toBeInTheDocument()
  })

  it('closes an open done task when you tap anywhere else', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Reply to recruiter' }))
    expect(screen.getByRole('button', { name: 'not done' })).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('button', { name: 'not done' })).toBeNull()
  })
})
