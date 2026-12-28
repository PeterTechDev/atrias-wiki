import { AdminShell } from '../_components/AdminShell'
import Inbox from '@/components/feedback/Inbox'
export default function Page() {
  return (
    <AdminShell title="Feedbacks" backHref="/admin">
      <Inbox admin />
    </AdminShell>
  )
}
