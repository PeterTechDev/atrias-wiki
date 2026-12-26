import assert from 'node:assert/strict'
import { Window } from 'happy-dom'
const dom = new Window({ url: 'https://wiki.test/login?next=/wiki/favorites' })
const browserGlobals: Record<string, unknown> = {
  window: dom,
  document: dom.document,
  HTMLElement: dom.HTMLElement,
  SVGElement: dom.SVGElement,
  Element: dom.Element,
  Node: dom.Node,
  DocumentFragment: dom.DocumentFragment,
  navigator: dom.navigator,
  MutationObserver: dom.MutationObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom),
  requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 0),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  self: globalThis,
  IS_REACT_ACT_ENVIRONMENT: true,
}
for (const [key, value] of Object.entries(browserGlobals)) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
}


async function main() {
  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime')
  const { default: AuthProvider } = await import('../src/components/AuthProvider')
  const { default: Login } = await import('../src/app/login/page')
  const container = document.createElement('div')
  document.body.appendChild(container)
  const redirects: string[] = []
  dom.location.replace = (url => { redirects.push(String(url)) }) as typeof dom.location.replace
  const original = globalThis.fetch
  try {
    for (const state of ['expired', 'offline', 'member']) {
      const root = createRoot(container)
      globalThis.fetch = async url => {
        assert.equal(url, '/api/wiki/profile')
        if (state === 'offline') throw new Error('offline')
        return Response.json(state === 'member' ? { id: '1', user_metadata: { display_name: 'Alice' } } : null)
      }
      await act(async () => {
        root.render(createElement(PathnameContext.Provider, { value: '/login' },
          createElement(AuthProvider, null, createElement(Login))))
      })
      assert.equal(redirects.length, state === 'member' ? 1 : 0)
      if (state === 'member') assert.equal(redirects[0], '/wiki/favorites')
      else assert.ok(container.querySelector('input[name=email]'))
      if (state === 'offline') assert.match(container.textContent ?? '', /confirmar a sessão/)
      await act(async () => root.unmount())
    }
  } finally {
    globalThis.fetch = original
    await dom.happyDOM.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
