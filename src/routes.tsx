import type { ComponentPropsWithoutRef } from 'react'

export const pages = ['dashboard', 'requests', 'bases', 'logistics', 'calculator', 'carrier', 'pilot', 'pilot-carrier', 'about', 'landing', 'jury', 'apply'] as const
export type Page = typeof pages[number]
export const routeChange = 'ecoshalkar:navigate'

export function readPage(): Page {
  const legacy = location.hash.slice(1)
  const path = location.pathname.replace(/^\/|\/$/g, '')
  return pages.find((page) => page === legacy) ?? pages.find((page) => page === path) ?? 'dashboard'
}

export function go(page: Page) {
  const path = '/' + page
  if (location.pathname === path && !location.hash) return
  history.pushState(null, '', path)
  window.dispatchEvent(new Event(routeChange))
}

type LinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> & { page: Page }

export function Link({ page, onClick, ...props }: LinkProps) {
  return <a href={'/' + page} {...props} onClick={(event) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey ||
        event.shiftKey || (props.target && props.target !== '_self') || props.download != null) return
    event.preventDefault()
    go(page)
  }}/>
}
