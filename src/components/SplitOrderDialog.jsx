import { useState } from 'react'
import { X, Plus, Scissors } from 'lucide-react'
import { splitOrder } from '../lib/supabase'
import { evenParts, splitProblem, buildSplitParts } from '../lib/split'

const usd = (n) =>
  n == null
    ? '—'
    : new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
      }).format(n)

const letter = (i) => String.fromCharCode(65 + i)

export default function SplitOrderDialog({ order, onClose, onSuccess }) {
  const [rows, setRows] = useState(() => evenParts(order.quantity, 2).map(String))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const quantities = rows.map((r) => (r === '' ? NaN : Number(r)))
  const problem = splitProblem(order.quantity, quantities)
  const preview = problem ? null : buildSplitParts(order, quantities)

  const setRow = (i, value) => setRows((rs) => rs.map((r, j) => (j === i ? value : r)))

  const handleSplit = async () => {
    setSaving(true)
    setError('')
    try {
      await splitOrder(order.id, buildSplitParts(order, quantities))
      onSuccess()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="split-title"
    >
      <div className="modal-content modal-narrow">
        <div className="modal-header">
          <h2 id="split-title">Split {order.order_number} into truck loads</h2>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!problem && !saving) handleSplit()
          }}
        >
          <p className="split-intro">
            {order.quantity.toLocaleString()} kg of {order.item} for {order.customer}. Each part becomes its own order
            with the same details and labels; cost and selling price are shared by kg. Set the bags on each part afterwards with
            Edit.
          </p>

          <div className="split-rows">
            {rows.map((row, i) => (
              <div className="split-row" key={i}>
                <span className="split-label">
                  {order.order_number}-{letter(i)}
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  aria-label={`Part ${letter(i)} kg`}
                  value={row}
                  onChange={(e) => setRow(i, e.target.value)}
                />
                <span className="split-unit">kg</span>
                <span className="split-money">{preview ? usd(preview[i].selling_price) : ''}</span>
                <button
                  type="button"
                  className="btn-icon-sm"
                  disabled={rows.length <= 2}
                  onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                  aria-label={`Remove part ${letter(i)}`}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>

          <div className="split-actions-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={rows.length >= 26}
              onClick={() => setRows((rs) => [...rs, ''])}
            >
              <Plus size={14} /> Add part
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setRows(evenParts(order.quantity, rows.length).map(String))}
            >
              Split evenly
            </button>
          </div>

          <p className={`form-hint ${problem ? 'form-hint-loss' : 'form-hint-profit'}`}>
            {problem ?? `${rows.length} parts · ${order.quantity.toLocaleString()} kg ✓`}
          </p>
          {error && <p className="error-msg">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!!problem || saving}>
              <Scissors size={16} /> {saving ? 'Splitting…' : `Split into ${rows.length} orders`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
