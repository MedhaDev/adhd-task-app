import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ fetchProfile: vi.fn(), saveProfile: vi.fn(), fetchNotes: vi.fn(), deleteNote: vi.fn() }))
vi.mock('./coach', async (importOriginal) => ({ ...(await importOriginal<typeof import('./coach')>()), ...api }))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { AboutYou } = await import('./AboutYou')

const profile = { situation: 'Part-time job', aiming_for: '', hard_things: '', weekly_job_target: 3 }

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset())
  api.fetchProfile.mockResolvedValue(profile)
  api.saveProfile.mockResolvedValue(undefined)
  api.fetchNotes.mockResolvedValue([{ id: 'n1', body: 'Short timers work better.' }])
  api.deleteNote.mockResolvedValue(undefined)
})

describe('About you', () => {
  it('saves an answer when you leave the box', async () => {
    render(<AboutYou />)
    const box = await screen.findByRole('textbox', { name: "What you're aiming for" })
    fireEvent.change(box, { target: { value: 'Research data analyst role' } })
    fireEvent.blur(box)
    await waitFor(() => expect(api.saveProfile).toHaveBeenCalledWith({ ...profile, aiming_for: 'Research data analyst role' }))
  })

  it("doesn't save when nothing changed", async () => {
    render(<AboutYou />)
    fireEvent.blur(await screen.findByRole('textbox', { name: 'Your situation' }))
    expect(api.saveProfile).not.toHaveBeenCalled()
  })

  it('keeps your words and says so if saving fails', async () => {
    api.saveProfile.mockRejectedValue(new Error('offline'))
    render(<AboutYou />)
    const box = await screen.findByRole('textbox', { name: 'What gets in the way' })
    fireEvent.change(box, { target: { value: 'Starting' } })
    fireEvent.blur(box)
    expect(await screen.findByRole('alert')).toHaveTextContent(`Couldn't save "What gets in the way". Your words are still here`)
    expect(box).toHaveValue('Starting')
  })

  it('changes the weekly target, and puts it back if saving fails', async () => {
    render(<AboutYou />)
    fireEvent.click(await screen.findByRole('button', { name: 'One more' }))
    expect(screen.getByText('4')).toBeInTheDocument()
    await waitFor(() => expect(api.saveProfile).toHaveBeenCalledWith({ ...profile, weekly_job_target: 4 }))

    api.saveProfile.mockRejectedValue(new Error('offline'))
    fireEvent.click(screen.getByRole('button', { name: 'One more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the weekly number.")
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('lets you delete what the coach noticed', async () => {
    render(<AboutYou />)
    fireEvent.click(await screen.findByRole('button', { name: 'delete' }))
    expect(screen.queryByText('Short timers work better.')).toBeNull()
    expect(api.deleteNote).toHaveBeenCalledWith('n1')
  })

  it('says so if it could not load', async () => {
    api.fetchProfile.mockRejectedValue(new Error('offline'))
    render(<AboutYou />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load what the coach knows about you.")
  })
})
