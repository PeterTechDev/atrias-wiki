'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Icon } from '@iconify/react'
import { Pencil, Trash2 } from 'lucide-react'
import type { Entity } from '@/db/schema'
import { collectionLabels, isAdminCollection } from '../_lib/entityTypes'

export function AdminEntityTable({
  collection,
  entities,
}: {
  collection: string
  entities: Entity[]
}) {
  const router = useRouter()

  async function onDelete(entity: Entity) {
    if (!confirm(`Are you sure you want to delete ${entity.name}? This cannot be undone.`)) return

    const res = await fetch(`/api/admin/entities/${entity.id}`, {
      method: 'DELETE',
    })

    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      alert(data?.error ?? 'Failed to delete.')
      return
    }

    router.refresh()
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white/70">
        <table className="w-full table-fixed text-sm max-md:block">
          <thead className="max-md:sr-only bg-slate-100/70 text-slate-700">
            <tr>
              <th className="text-left px-4 py-3 font-crimson font-semibold">Name</th>
              <th className="hidden md:table-cell text-left px-4 py-3 font-crimson font-semibold">Slug</th>
              <th className="text-left px-4 py-3 font-crimson font-semibold">Status</th>
              <th className="w-56 text-right px-4 py-3 font-crimson font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {entities.map((e) => (
              <tr key={e.id} className="border-t border-slate-200 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:gap-3 max-md:p-4">
                <td className="wrap-anywhere md:px-4 md:py-3 font-medium text-slate-900">{e.name}</td>
                <td className="hidden md:table-cell wrap-anywhere px-4 py-3 text-slate-700">{e.slug}</td>
                <td className="md:px-4 md:py-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-1 text-xs ${
                      e.status === 'draft'
                        ? 'bg-slate-100 text-slate-600'
                        : e.status === 'review'
                          ? 'bg-amber-100 text-amber-700'
                          : e.status === 'published'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {e.status}
                  </span>
                </td>
                <td className="max-md:col-span-full md:px-4 md:py-3">
                  <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
                    <Link
                      aria-label={`Edit ${e.name}`} href={`/admin/${collection}/${e.slug}/edit`}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md bg-[#0a1628] px-3 py-3 text-xs font-semibold text-amber-300 hover:text-amber-200"
                    >
                      <Pencil className="w-4 h-4" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${e.name}`} onClick={() => onDelete(e)}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md bg-red-900/80 px-3 py-3 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {entities.length === 0 ? (
        <div className="text-center py-10 text-slate-600">
          <Icon icon="game-icons:empty-hourglass" className="w-12 h-12 mx-auto text-slate-400 mb-3" />
          {(() => {
            const label = isAdminCollection(collection) ? collectionLabels[collection] : 'Entries'
            return (
              <div className="space-y-2">
                <p className="text-sm">
                  No {label.toLowerCase()} found.{' '}
                  <Link href={`/admin/${collection}/new`} className="text-amber-700 hover:text-amber-800 font-semibold">
                    Add the first one.
                  </Link>
                </p>
              </div>
            )
          })()}
        </div>
      ) : null}
    </div>
  )
}
