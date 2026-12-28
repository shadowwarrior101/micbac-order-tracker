import { useEffect, useState } from 'react'
import { FileText, Trash2 } from 'lucide-react'
import '../styles/OrderTable.css'
import { ORDER_DOC_TYPES, getOrderDocuments, openOrderDocument, deleteOrderDocument } from '../lib/orderDocuments'

const typeLabel = (value) => ORDER_DOC_TYPES.find((t) => t.value === value)?.label ?? value

// Saved attachments of one order. canDelete is a UI convenience only: RLS and the storage
// policies are what actually restrict deletes to the owner. docTypes limits which types are listed.
export default function OrderAttachments({ orderId, canDelete = false, refreshKey = 0, factoryView = false, docTypes = ORDER_DOC_TYPES }) {
  const [docs, setDocs] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    getOrderDocuments(orderId, { factoryView })
      .then((rows) => !cancelled && setDocs(rows))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [orderId, refreshKey, factoryView])

  const open = async (doc) => {
    setError(null)
    try {
      await openOrderDocument(doc, { factoryView })
    } catch (err) {
      setError(err.message)
    }
  }

  const remove = async (doc) => {
    if (!window.confirm(`Delete ${doc.file_name}? This can't be undone.`)) return
    setError(null)
    try {
      await deleteOrderDocument(doc)
      setDocs((d) => d.filter((x) => x.id !== doc.id))
    } catch (err) {
      setError(err.message)
    }
  }

  if (error) return <p className="attachment-error">{error}</p>
  if (!docs) return <p className="attachment-empty">Loading attachments…</p>
  const shown = docs.filter((d) => docTypes.some((t) => t.value === d.doc_type))
  if (shown.length === 0) return <p className="attachment-empty">None uploaded yet.</p>

  return (
    <ul className="attachment-list">
      {shown.map((doc) => (
        <li key={doc.id} className="attachment-item">
          <button type="button" className="attachment-open" onClick={() => open(doc)} title="Open">
            <FileText size={14} />
            <span className="attachment-type">{typeLabel(doc.doc_type)}</span>
            <span className="attachment-name">{doc.file_name}</span>
          </button>
          <span className="attachment-meta">
            {doc.created_by ? `${doc.created_by} · ` : ''}
            {new Date(doc.created_at).toLocaleDateString()}
          </span>
          {canDelete && (
            <button
              type="button"
              className="btn-icon-sm"
              onClick={() => remove(doc)}
              aria-label={`Delete ${doc.file_name}`}
            >
              <Trash2 size={13} />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
