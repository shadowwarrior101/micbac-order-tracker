import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { getFactoryPreviewUrls, openOrderDocument } from '../lib/orderDocuments'

const isImage = (doc) => /\.(jpe?g|png|webp)$/i.test(doc.storage_path)

// Label stickers on a factory card: image labels as previews, other files as a plain button.
// docs come with the order (getOrders), so a label added later shows up on the next poll.
export default function OrderLabels({ docs, showMissing }) {
  const [urls, setUrls] = useState({})
  const [error, setError] = useState(null)
  const imagePaths = docs.filter(isImage).map((d) => d.storage_path).join('\n')

  useEffect(() => {
    if (!imagePaths) return
    let cancelled = false
    getFactoryPreviewUrls(imagePaths.split('\n'))
      .then((next) => !cancelled && setUrls(next))
      // The label can still be opened by its name, so a missing preview isn't shown as an error.
      .catch((err) => console.error('Failed to load label previews:', err))
    return () => {
      cancelled = true
    }
  }, [imagePaths])

  if (docs.length === 0 && !showMissing) return null

  const open = async (doc) => {
    setError(null)
    try {
      await openOrderDocument(doc, { factoryView: true })
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="factory-labels">
      <span className="factory-field-label">Labels to apply</span>
      {docs.length === 0 ? (
        <p className="factory-labels-missing">⚠ No label uploaded. Please check with the office.</p>
      ) : (
        <div className="factory-labels-list">
          {docs.map((doc) => (
            <button key={doc.id} type="button" className="factory-label" onClick={() => open(doc)} title="Open full size">
              {urls[doc.storage_path] && <img src={urls[doc.storage_path]} alt="" loading="lazy" />}
              <span className="factory-label-name">
                <FileText size={14} />
                <span>{doc.file_name}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="attachment-error">{error}</p>}
    </div>
  )
}
