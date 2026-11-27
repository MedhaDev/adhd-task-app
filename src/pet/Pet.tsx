import { useEffect, useRef, useState } from 'react'
import { LINES, pick, pickFor, type Moment } from '../lib/lines'
import { spritePath, type Creature } from './sprites'
import { usePet, type Pet } from './usePet'

const MOMENT: Record<Creature, Moment> = {
  seed: 'petSeed',
  bean: 'petBean',
  toast: 'petToast',
  mushroom: 'petMushroom',
  frog: 'petFrog',
  rock: 'petRock',
}

const momentFor = (pet: Pet): Moment => (pet.asleep ? 'petAsleep' : MOMENT[pet.creature])

export function PetSprite({ creature }: { creature: Creature }) {
  return (
    <svg className="pet-sprite" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path d={spritePath(creature)} fill="currentColor" />
    </svg>
  )
}

/** Hops each time `hops` changes (remounting restarts the animation), wiggles otherwise. */
function Body({ pet, hops }: { pet: Pet; hops: number }) {
  return (
    <span key={hops} className={hops > 0 ? 'pet-body pet-hop' : 'pet-body'}>
      <span className={pet.asleep ? 'pet-still' : 'pet-wiggle'}>
        <PetSprite creature={pet.creature} />
      </span>
      {pet.asleep ? (
        <span className="pet-z" aria-hidden="true">
          z
        </span>
      ) : null}
    </span>
  )
}

/** The small ink pet in the margin. Tap it and it hops and says one line. */
export function MarginPet() {
  const pet = usePet(5 * 60 * 1000)
  const [taps, setTaps] = useState(0)
  const [line, setLine] = useState<string | null>(null)
  const hide = useRef<number | null>(null)

  useEffect(() => () => {
    if (hide.current !== null) window.clearTimeout(hide.current)
  }, [])

  function poke() {
    setTaps((n) => n + 1)
    setLine(pick(momentFor(pet)))
    if (hide.current !== null) window.clearTimeout(hide.current)
    hide.current = window.setTimeout(() => setLine(null), 4000)
  }

  return (
    <div className="margin-pet">
      {line ? (
        <p className="pet-bubble" role="status">
          {line}
        </p>
      ) : null}
      <button type="button" className="pet-button" aria-label={`Your ${pet.creature}`} onClick={poke}>
        <Body pet={pet} hops={taps + pet.cheers} />
      </button>
    </div>
  )
}

/*
 * The iPad page: the pet big on its little LCD screen. Asks the screen to stay
 * on while it's open (where the browser allows it).
 */
function useScreenAwake() {
  useEffect(() => {
    type Lock = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Lock> } }
    if (!nav.wakeLock) return
    let lock: Lock | null = null
    let gone = false
    const ask = async () => {
      try {
        const next = await nav.wakeLock!.request('screen')
        if (gone) void next.release()
        else lock = next
      } catch {
        // Not allowed here. Auto-Lock "Never" on the iPad does the same job.
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ask()
    }
    void ask()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [])
}

export function BuddyScreen() {
  const pet = usePet(60 * 1000)
  const [taps, setTaps] = useState(0)
  // The latest thing it said: after a tap, or after you did something.
  const [said, setSaid] = useState<string | null>(null)
  const [seenCheers, setSeenCheers] = useState(pet.cheers)
  useScreenAwake()

  if (pet.cheers !== seenCheers) {
    setSeenCheers(pet.cheers)
    setSaid(LINES.petCheer[pet.cheers % LINES.petCheer.length])
  }

  // Otherwise a line that holds still for the day.
  const resting = pickFor(momentFor(pet), `${pet.creature}${pet.asleep}${new Date().toDateString()}`)

  function poke() {
    setTaps((n) => n + 1)
    setSaid(pick(momentFor(pet)))
  }

  return (
    <section className="buddy" aria-label="Buddy">
      <button type="button" className="pet-button buddy-pet" aria-label={`Your ${pet.creature}`} onClick={poke}>
        <Body pet={pet} hops={taps + pet.cheers} />
      </button>
      <p className="buddy-line" role="status">
        {said ?? resting}
      </p>
    </section>
  )
}
