import type { useNoise } from './useNoise'

type Noise = ReturnType<typeof useNoise>

const NEXT = { off: 'brown', brown: 'white', white: 'off' } as const

/** One quiet word: tap to go off → brown → white. Use the phone's own volume. */
export function NoiseControls({ noise }: { noise: Noise }) {
  if (!noise.supported) return null
  return (
    <button
      type="button"
      className="word-button noise-word"
      aria-label={`Background noise: ${noise.kind}. Change`}
      onClick={() => noise.setKind(NEXT[noise.kind])}
    >
      noise: {noise.kind}
    </button>
  )
}
