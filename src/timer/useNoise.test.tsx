import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const player = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), close: vi.fn(), setVolume: vi.fn() }))
vi.mock('./noise', () => ({
  noiseSupported: () => true,
  NoisePlayer: class {
    start = player.start
    stop = player.stop
    close = player.close
    setVolume = player.setVolume
  },
}))

const { useNoise } = await import('./useNoise')
const { NoiseControls } = await import('./NoiseControls')

function Harness({ playing }: { playing: boolean }) {
  const noise = useNoise(playing)
  return <NoiseControls noise={noise} />
}

beforeEach(() => {
  Object.values(player).forEach((fn) => fn.mockReset())
  window.localStorage.clear()
})

function noiseWord() {
  return screen.getByRole('button', { name: /background noise/i })
}

describe('background noise', () => {
  it('is off until you tap it', () => {
    render(<Harness playing />)
    expect(noiseWord()).toHaveTextContent('noise: off')
    expect(player.start).not.toHaveBeenCalled()
  })

  it('one tap plays brown noise, the next white, the next off', () => {
    render(<Harness playing />)
    fireEvent.click(noiseWord())
    expect(noiseWord()).toHaveTextContent('noise: brown')
    expect(player.start).toHaveBeenLastCalledWith('brown', 0.4)
    fireEvent.click(noiseWord())
    expect(player.start).toHaveBeenLastCalledWith('white', 0.4)
    fireEvent.click(noiseWord())
    expect(noiseWord()).toHaveTextContent('noise: off')
  })

  it('goes quiet when time is up', () => {
    const view = render(<Harness playing />)
    fireEvent.click(noiseWord())
    player.stop.mockClear()
    view.rerender(<Harness playing={false} />)
    expect(player.stop).toHaveBeenCalled()
  })

  it('remembers the choice for the next timer on this device', () => {
    const first = render(<Harness playing />)
    fireEvent.click(noiseWord())
    first.unmount()
    player.start.mockClear()
    render(<Harness playing />)
    expect(player.start).toHaveBeenCalledWith('brown', 0.4)
  })
})
