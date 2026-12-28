import { useRef, useState } from 'react'
import { Paperclip, X } from 'lucide-react'
import { MAX_ORDER_DOC_BYTES } from '../lib/orderDocuments'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx'

// Files chosen in the order form, uploaded by the form after the order itself is saved (a new
// order has no id to attach to until then). pending: [{ file, docType }].
// docTypes: the types on offer; with a single one there is nothing to choose, so no dropdown.
export default function AttachmentPicker({ docTypes, pending, onChange }) {
  const inputRef = useRef(null)
  const [docType, setDocType] = useState(docTypes[0].value)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  const addFiles = (fileList) => {
    const files = Array.from(fileList)
    const tooBig = files.filter((f) => f.size > MAX_ORDER_DOC_BYTES)
    setError(tooBig.length ? `Over 20 MB, skipped: ${tooBig.map((f) => f.name).join(', ')}` : '')
    const ok = files.filter((f) => f.size <= MAX_ORDER_DOC_BYTES).map((file) => ({ file, docType }))
    if (ok.length) onChange([...pending, ...ok])
  }

  return (
    <div className="attachment-picker">
      <div className="attachment-picker-row">
        {docTypes.length > 1 && (
          <select value={docType} onChange={(e) => setDocType(e.target.value)} aria-label="Attachment type">
            {docTypes.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className={`attachment-dropzone ${dragging ? 'attachment-dropzone-active' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            addFiles(e.dataTransfer.files)
          }}
        >
          <Paperclip size={18} />
          <span>Drag files here or click to upload (PDF, image, Word, Excel · max 20 MB)</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {error && <p className="attachment-error">{error}</p>}
      {pending.length > 0 && (
        <ul className="attachment-list">
          {pending.map((p, i) => (
            <li key={i} className="attachment-item">
              <span className="attachment-open attachment-pending">
                <span className="attachment-type">{docTypes.find((t) => t.value === p.docType)?.label}</span>
                <span className="attachment-name">{p.file.name}</span>
              </span>
              <span className="attachment-meta">uploads on save</span>
              <button
                type="button"
                className="btn-icon-sm"
                onClick={() => onChange(pending.filter((_, j) => j !== i))}
                aria-label={`Remove ${p.file.name}`}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
