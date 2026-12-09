import { Plus, X } from 'lucide-react'
import { EMPTY_BAG_LINE, cleanBagLines, bagLinesSummary } from '../lib/bags'

const BAG_TYPE_SUGGESTIONS = ['25 kg PP woven bag', 'Jumbo bag', 'Jumbo bag filled with 25 kg bags']

// rows are form strings ({ count, type, kg_per_bag }); quantityKg is the order quantity, used only
// to show whether the bags add up — a mismatch is a hint, not a validation error.
export default function BagLinesEditor({ rows, onChange, quantityKg }) {
  const update = (i, field, value) => onChange(rows.map((r, j) => (j === i ? { ...r, [field]: value } : r)))
  const remove = (i) => onChange(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ ...EMPTY_BAG_LINE }])
  const add = () => onChange([...rows, { ...EMPTY_BAG_LINE }])

  const { totalKg, unweighed, totalBags } = bagLinesSummary(cleanBagLines(rows))
  const qty = Number(quantityKg) || 0
  const matches = unweighed === 0 && totalKg > 0 && Math.abs(totalKg - qty) < 0.5

  return (
    <div className="bag-lines">
      <datalist id="bag-type-suggestions">
        {BAG_TYPE_SUGGESTIONS.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      {rows.map((row, i) => (
        <div className="bag-line" key={i}>
          <input
            type="number"
            aria-label={`Line ${i + 1}: number of bags`}
            placeholder="No. of bags"
            min="1"
            step="1"
            value={row.count}
            onChange={(e) => update(i, 'count', e.target.value)}
          />
          <span className="bag-line-x">×</span>
          <input
            type="text"
            aria-label={`Line ${i + 1}: bag type`}
            placeholder="Bag type, e.g. Jumbo bag"
            list="bag-type-suggestions"
            value={row.type}
            onChange={(e) => update(i, 'type', e.target.value)}
          />
          <input
            type="number"
            aria-label={`Line ${i + 1}: kg per bag`}
            placeholder="kg / bag"
            min="0"
            step="any"
            value={row.kg_per_bag}
            onChange={(e) => update(i, 'kg_per_bag', e.target.value)}
          />
          <button type="button" className="btn-icon-sm" onClick={() => remove(i)} aria-label={`Remove line ${i + 1}`}>
            <X size={14} />
          </button>
        </div>
      ))}
      <div className="bag-lines-footer">
        <button type="button" className="btn-secondary" onClick={add}>
          <Plus size={14} /> Add bag line
        </button>
        {totalBags > 0 && (
          <span className={`form-hint ${matches ? 'form-hint-profit' : ''}`}>
            {totalBags.toLocaleString()} bags
            {totalKg > 0 && ` · ${totalKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
            {qty > 0 && totalKg > 0 && ` of ${qty.toLocaleString()} kg`}
            {matches && ' ✓'}
            {unweighed > 0 && ` · ${unweighed} line${unweighed > 1 ? 's' : ''} without kg / bag`}
          </span>
        )}
      </div>
    </div>
  )
}
