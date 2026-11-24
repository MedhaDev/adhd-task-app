/**
 * The one place colors are defined. The app reads these at runtime and the
 * contrast tests read the same values, so a color can't change without the
 * contrast check seeing it.
 *
 * Look: a school notebook. White paper, soft blue rules, navy ink, a pink
 * margin line. Dark mode is a black notebook (cream ink, gold margin) and
 * follows the device setting, with nothing to choose.
 */
export type Mode = 'paper' | 'carbon'
export const MODES: readonly Mode[] = ['paper', 'carbon']

export type ThemeTokens = {
  bg: string
  text: string
  muted: string
  rule: string
  /** The decorative margin line. */
  margin: string
  /** Error marks: same family as the margin, dark enough to read. */
  alert: string
}

export const themes: Record<Mode, ThemeTokens> = {
  paper: {
    bg: '#FFFFFF',
    text: '#1F2A44',
    muted: '#5B6B8C',
    rule: '#C9D6EA',
    margin: '#E0707A',
    alert: '#B83246',
  },
  carbon: {
    bg: '#1B1A18',
    text: '#EDE6D6',
    muted: '#A39C8C',
    rule: '#3A3833',
    margin: '#C9A227',
    alert: '#E0A93B',
  },
}

/** Every text-on-background pairing, for the contrast check. */
export function textPairs(t: ThemeTokens): Array<[label: string, fg: string, bg: string]> {
  return [
    ['text on paper', t.text, t.bg],
    ['muted text on paper', t.muted, t.bg],
    ['error marks on paper', t.alert, t.bg],
  ]
}

function channel(v: number): number {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio between two colors, from 1 (none) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
