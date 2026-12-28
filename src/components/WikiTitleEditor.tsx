'use client'

type Props = {
  value: string
  onChange: (title: string) => void
  sectionIndex?: number
  textId: string
}

// The hidden copy sizes the grid row even in browsers without field-sizing.
export function WikiTitleEditor({ value, onChange, sectionIndex, textId }: Props) {
  const main = sectionIndex === undefined
  const placeholder = main ? 'Nome da página' : 'Título da seção'
  return <span className={main ? 'wiki-title wiki-title-main' : 'wiki-title'}>
    <span aria-hidden="true">{value || placeholder}</span>
    <textarea
      data-article-title={main || undefined}
      data-block-title={sectionIndex}
      ref={node => {
        node?.setCustomValidity(value && !value.trim() ? 'Digite um título além dos espaços.' : '')
      }}
      rows={1}
      required
      maxLength={main ? 200 : 120}
      placeholder={placeholder}
      value={value}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          document.getElementById(textId)?.focus()
        }
      }}
      onChange={event => {
        const next = event.target.value.replace(/\r?\n/g, ' ')
        onChange(next)
      }}
    />
  </span>
}
