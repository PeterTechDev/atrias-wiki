import Inbox from '@/components/feedback/Inbox'
import { AdminShell } from '@/app/admin/_components/AdminShell'
export default function Page() {
  return (
    <AdminShell title="Meus feedbacks" variant="wiki" backHref="/">
      <Inbox />
    </AdminShell>
  )
}
