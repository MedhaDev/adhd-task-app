import { useEffect, useState } from 'react'

export type Route = 'today' | 'plan' | 'later' | 'journal' | 'settings' | 'buddy' | 'coach'

const ROUTES: readonly Route[] = ['today', 'plan', 'later', 'journal', 'settings', 'buddy', 'coach']

/** Hash-based routes (#/later) so links work on GitHub Pages without server setup. */
export function readRoute(hash: string = window.location.hash): Route {
  const path = hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(path) ? (path as Route) : 'today'
}

export function routeHref(route: Route): string {
  return route === 'today' ? '#/' : `#/${route}`
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => readRoute())
  useEffect(() => {
    const onChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
