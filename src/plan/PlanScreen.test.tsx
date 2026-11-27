import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { outbox } from '../data/outbox'
import { LINES } from '../lib/lines'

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

const { PlanScreen } = await import('./PlanScreen')
const { WithTimer } = await import('../test/WithTimer')

const goals = [
  {
    id: 'goal1',
    title: 'Get 1 interview',
    area: null,
    status: 'goal',
    created_at: '2026-11-20T10:00:00Z',
    steps: [
      { id: 'p1', body: 'fix resume summary', position: 0, done_at: null },
      { id: 'p2', body: '3 apps a week', position: 1, done_at: null },
    ],
  },
]
const week = [
  { id: 'w1', title: 'Update the resume', area: 'job_search', status: 'later', created_at: '2026-11-24T10:00:00Z', steps: [] },
]

function renderPlan() {
  return render(
    <WithTimer>
      <PlanScreen />
    </WithTimer>,
  )
}

function add(label: RegExp, text: string) {
  const input = screen.getByRole('textbox', { name: label })
  fireEvent.change(input, { target: { value: text } })
  fireEvent.submit(input)
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset())
  api.fetchTasks.mockImplementation(async (list: string) => (list === 'goal' ? goals : list === 'week' ? week : []))
  api.insertTask.mockResolvedValue(undefined)
  api.updateTaskWeek.mockResolvedValue(undefined)
  todayApi.finishTask.mockResolvedValue(undefined)
  todayApi.addStep.mockResolvedValue(undefined)
})

afterEach(() => {
  window.localStorage.clear()
  outbox.list().forEach((p) => outbox.remove(p.id))
})

describe('PlanScreen', () => {
  it('shows the month, its goals, and this week', async () => {
    renderPlan()
    expect(await screen.findByText('Get 1 interview')).toBeInTheDocument()
    expect(screen.getByText('Update the resume')).toBeInTheDocument()
    const month = new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(new Date()).toLowerCase()
    expect(screen.getByRole('heading', { name: month })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'this week' })).toBeInTheDocument()
  })

  it("tapping a goal shows its plan, and a step can be added to it", async () => {
    renderPlan()
    fireEvent.click(await screen.findByRole('button', { name: /get 1 interview/i }))
    expect(screen.getByRole('checkbox', { name: 'fix resume summary' })).toBeInTheDocument()
    const box = screen.getByRole('textbox', { name: 'Add a step' })
    fireEvent.change(box, { target: { value: 'ask Priya for a referral' } })
    fireEvent.submit(box)
    await waitFor(() =>
      expect(todayApi.addStep).toHaveBeenCalledWith(
        expect.objectContaining({ taskId: 'goal1', body: 'ask Priya for a referral', position: 2 }),
      ),
    )
  })

  it('goals only offer done and delete: no timer, no Today, no area', async () => {
    renderPlan()
    fireEvent.click(await screen.findByRole('button', { name: /get 1 interview/i }))
    expect(screen.getByRole('button', { name: 'Mark done' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set timer' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Move to Today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^area/i })).not.toBeInTheDocument()
  })

  it('adds a goal and a task for this week to the right lists', async () => {
    renderPlan()
    await screen.findByText('Get 1 interview')
    add(/new goal/i, 'Run 3x a week')
    add(/new task for this week/i, 'Finish codebook task')
    await waitFor(() =>
      expect(api.insertTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Run 3x a week', list: 'goal' })),
    )
    expect(api.insertTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Finish codebook task', list: 'week' }))
  })

  it('finishing a goal gets a line, not a lecture', async () => {
    renderPlan()
    fireEvent.click(await screen.findByRole('button', { name: /get 1 interview/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }))
    const cheer = await screen.findByRole('status')
    expect(LINES.goalDone as readonly string[]).toContain(cheer.textContent)
    await waitFor(() => expect(todayApi.finishTask).toHaveBeenCalledWith('goal1'))
  })

  it('tapping "week" on a week task sends it back to Later', async () => {
    renderPlan()
    fireEvent.click(await screen.findByRole('button', { name: 'Update the resume' }))
    const word = screen.getByRole('button', { name: 'This week' })
    expect(word).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(word)
    await waitFor(() => expect(screen.queryByText('Update the resume')).not.toBeInTheDocument())
    expect(api.updateTaskWeek).toHaveBeenCalledWith('w1', false)
  })

  it('says something rude but harmless when there are no goals', async () => {
    api.fetchTasks.mockResolvedValue([])
    renderPlan()
    await waitFor(() => expect(api.fetchTasks).toHaveBeenCalledTimes(2))
    const line = await screen.findByText((text) => (LINES.noGoals as readonly string[]).includes(text))
    expect(line).toBeInTheDocument()
  })

  it('says so when the plan cannot load', async () => {
    api.fetchTasks.mockRejectedValue(new TypeError('Failed to fetch'))
    renderPlan()
    expect(await screen.findByText(/couldn't load your plan/i)).toBeInTheDocument()
  })
})
