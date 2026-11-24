/** Keep symbols like ▶ ✓ ✎ as plain ink; without this, iPhones draw some as colorful emoji. */
export function textSymbol(symbol: string): string {
  return `${symbol}︎`
}
