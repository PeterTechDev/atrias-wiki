'use client'

import { useId, useRef, type ReactNode } from 'react'
import { ChevronRight, Feather, FilePenLine, X } from 'lucide-react'
import Link from 'next/link'

export default function AddRecord({ className, children }: { className: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const close = () => dialog.current?.close()
  const option = 'flex items-center gap-3 rounded-md px-3 py-4 sm:px-4 hover:bg-[#f5efe5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900!'

  return (
    <>
      <button type="button" aria-haspopup="dialog" className={className} onClick={() => dialog.current?.showModal()}>
        {children}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="m-auto w-[min(30rem,calc(100%-2rem))] rounded-xl bg-[#e8dcc8] p-4 text-left text-base text-[#0a1628] shadow-xl backdrop:bg-[#050d1d]/80 sm:p-6"
        onClick={event => {
          if (event.target !== event.currentTarget) return
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) close()
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <h2 id={title} style={{ fontFamily: 'var(--font-crimson), Georgia, serif' }} className="text-2xl! leading-tight! font-semibold! text-balance text-[#0a1628]! sm:text-3xl!">
            Como você quer adicionar o registro?
          </h2>
          <button type="button" aria-label="Fechar" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-amber-900!" onClick={close}>
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        {/* A full navigation starts with a fresh Workshop and notebook, even after a previous visit. */}
        <a href="/thaveus" className={option + ' border border-[#a8935a] bg-[#f5efe5]/70 hover:border-amber-900'} onClick={close}>
          <Feather aria-hidden="true" className="shrink-0 text-amber-900" />
          <span className="grow">
            <strong className="block">Conversar com Thaveus{' '}
              <span className="inline-block rounded border border-[#a8935a] bg-[#e8dcc8] px-1.5 align-middle text-xs font-semibold text-amber-950">Beta</span>
            </strong>
            <span className="mt-1 block text-sm">Conte por texto ou áudio. A IA organiza o relato em um rascunho para você revisar.</span>
          </span>
          <ChevronRight aria-hidden="true" className="shrink-0" size={18} />
        </a>
        <Link href="/wiki/others/new" className={option + ' mt-2'} onClick={close}>
          <FilePenLine aria-hidden="true" className="shrink-0 text-amber-900" />
          <span className="grow">
            <strong className="block">Preencher manualmente</strong>
            <span className="mt-1 block text-sm">Escolha a categoria e preencha o formulário da página.</span>
          </span>
          <ChevronRight aria-hidden="true" className="shrink-0" size={18} />
        </Link>
      </dialog>
    </>
  )
}
