import { Paperclip } from 'lucide-react'
import '../styles/OrderTable.css'

// Needs the order_documents(doc_type) embed from getOrders. Rows are already RLS-filtered per viewer.
export default function AttachmentMarker({ order }) {
  const count = order.order_documents?.length ?? 0
  if (count === 0) return null
  const label = `${count} attachment${count === 1 ? '' : 's'}`
  return (
    <span className="attachment-marker" title={label} aria-label={label}>
      <Paperclip size={12} />
      {count > 1 && count}
    </span>
  )
}
