const privateArea =
  '[data-feedback],input,textarea,select,[contenteditable],[data-private],form,script,style,iframe'
export function selection() {
  const s = getSelection(),
    passage = s?.toString().trim()
  if (!s?.rangeCount || !passage || passage.length > 2000) return
  const r = s.getRangeAt(0),
    el = r.startContainer.parentElement
  const article = el?.closest('article,main')
  if (
    !el ||
    !article ||
    !article.contains(r.endContainer) ||
    el.closest(privateArea) ||
    r.endContainer.parentElement?.closest(privateArea)
  )
    return
  const text = el.textContent || '',
    i = text.indexOf(passage)
  const section = Array.from(article.querySelectorAll('h1,h2,h3,h4'))
    .filter(
      (h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
    )
    .at(-1)
  return {
    passage,
    anchor: {
      section: section?.textContent?.slice(0, 120),
      before: i >= 0 ? text.slice(Math.max(0, i - 60), i) : '',
      after:
        i >= 0 ? text.slice(i + passage.length, i + passage.length + 60) : '',
      version: document.lastModified,
    },
  }
}
export function locate() {
  if (location.hash !== '#atr-trecho') return
  const text = sessionStorage.getItem('atr-passage')
  if (!text) return
  sessionStorage.removeItem('atr-passage')
  const root = document.querySelector('article,main')
  if (root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const matches: Range[] = []
    while (walker.nextNode()) {
      const n = walker.currentNode,
        v = n.textContent || ''
      for (
        let i = v.indexOf(text);
        i >= 0;
        i = v.indexOf(text, i + text.length)
      ) {
        const r = new Range()
        r.setStart(n, i)
        r.setEnd(n, i + text.length)
        matches.push(r)
      }
    }
    if (matches.length === 1) {
      matches[0].startContainer.parentElement?.scrollIntoView({
        block: 'center',
      })
      getSelection()?.removeAllRanges()
      getSelection()?.addRange(matches[0])
      return
    }
  }
  window.alert(
    'A passagem mudou ou é ambígua. A citação original continua no relato.',
  )
}
export function observe(
  history: string[],
  select: (s: ReturnType<typeof selection>) => void,
) {
  const add = (s: string) => {
    history.push(new Date().toISOString() + ' ' + s)
    if (history.length > 20) history.shift()
  }
  const change = () => select(selection())
  const click = (e: MouseEvent) => {
    if (e.target instanceof Element && !e.target.closest(privateArea)) {
      const element = e.target.closest('button,a,summary,[role]')
      if (element) {
        const label =
          element.getAttribute('aria-label') || element.textContent || ''
        const safe = label
          .trim()
          .match(
            /^(Abrir|Fechar|Salvar|Buscar|Voltar|Favoritos|Editar|Cancelar|Próximo|Anterior|Buscar na wiki|Menu|Entrar|Sair)$/i,
          )
        const link =
          element instanceof HTMLAnchorElement &&
          element.origin === location.origin
            ? element.pathname.split('/')[1]
            : ''
        add(
          'Clique ' +
            element.localName +
            ' ' +
            (safe?.[0] || (/^[a-z-]{1,30}$/.test(link) ? link : '')),
        )
      }
    }
  }
  const error = (e: Event) => {
    const type =
      e instanceof ErrorEvent
        ? e.error?.name
        : e instanceof PromiseRejectionEvent
          ? e.reason?.name
          : 'ResourceError'
    add(
      'Erro ' +
        (/^(Resource|Type|Reference|Range|Syntax|Network)Error$/.test(type)
          ? type
          : 'de execução'),
    )
  }
  const observer = new PerformanceObserver((list) => {
    for (const item of list.getEntries()) {
      const r = item as PerformanceResourceTiming
      if (r.responseStatus >= 400)
        add(
          r.initiatorType +
            ' HTTP ' +
            r.responseStatus +
            ' ' +
            new URL(r.name).pathname
              .split('/')
              .slice(0, 3)
              .map((v) => (/^[a-z-]{1,20}$/.test(v) ? v : ''))
              .join('/'),
        )
    }
  })
  observer.observe({ entryTypes: ['resource'] })
  document.addEventListener('selectionchange', change)
  document.addEventListener('click', click, true)
  window.addEventListener('error', error, true)
  window.addEventListener('unhandledrejection', error)
  return () => {
    observer.disconnect()
    document.removeEventListener('selectionchange', change)
    document.removeEventListener('click', click, true)
    window.removeEventListener('error', error, true)
    window.removeEventListener('unhandledrejection', error)
  }
}
export function snapshot(
  path: string,
  events: string[],
  quote?: ReturnType<typeof selection>,
) {
  const root = document.querySelector('main') || document.body
  const tags = Array.from(
    root.querySelectorAll(
      'section,article,h1,h2,h3,p,button,a,canvas,img,dialog,ul,li',
    ),
  ).slice(0, 500)
  const dom = tags
    .filter((e) => !e.closest(privateArea))
    .map(
      (e) =>
        '<' +
        e.localName +
        (e.matches(':disabled') ? ' disabled' : '') +
        (e.matches('[aria-expanded=true]') ? ' aria-expanded="true"' : '') +
        '></' +
        e.localName +
        '>',
    )
    .join('')
    .slice(0, 18000)
  return {
    attempt: crypto.randomUUID(),
    path,
    title: (document.querySelector('h1')?.textContent || document.title).slice(
      0,
      300,
    ),
    ...quote,
    events: [...events],
    context: {
      browser: navigator.userAgent.slice(0, 500),
      viewport: innerWidth + ' × ' + innerHeight,
      screen: screen.width + ' × ' + screen.height,
      ratio: String(devicePixelRatio),
      orientation: screen.orientation?.type,
      scroll: scrollX + ',' + scrollY,
      entity: path.split('/').pop(),
      section: quote?.anchor.section,
      version: document.lastModified,
      tab: document
        .querySelector('[role=tab][aria-selected=true]')
        ?.textContent?.slice(0, 100),
      modal: document.querySelector('dialog[open],[aria-modal=true]')?.tagName,
      filters: Array.from(new URLSearchParams(location.search).keys())
        .filter((k) => ['type', 'sort', 'page', 'category'].includes(k))
        .join(', '),
      dom,
    },
  }
}
