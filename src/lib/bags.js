// Bag lines on an order: [{ count, type, kg_per_bag }]. count/kg_per_bag may be null when the
// owner didn't know them yet; a line with neither count nor type is treated as empty.

export const EMPTY_BAG_LINE = { count: '', type: '', kg_per_bag: '' }

const toNumber = (v) => {
  if (v === '' || v == null) return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

// Form rows (strings) -> stored lines (numbers/null), dropping rows left blank.
export function cleanBagLines(rows) {
  return rows
    .map((r) => ({
      count: toNumber(r.count) == null ? null : Math.round(toNumber(r.count)),
      type: (r.type ?? '').trim() || null,
      kg_per_bag: toNumber(r.kg_per_bag),
    }))
    .filter((l) => l.count != null || l.type != null)
}

// Stored lines -> form rows (strings), always at least one row to type into.
export function toBagRows(lines) {
  const rows = (lines ?? []).map((l) => ({
    count: l.count != null ? String(l.count) : '',
    type: l.type ?? '',
    kg_per_bag: l.kg_per_bag != null ? String(l.kg_per_bag) : '',
  }))
  return rows.length ? rows : [{ ...EMPTY_BAG_LINE }]
}

export function bagLineKg(line) {
  return line.count != null && line.kg_per_bag != null ? line.count * line.kg_per_bag : null
}

// totalKg counts only lines whose weight is known; unweighed says how many lines were left out.
export function bagLinesSummary(lines) {
  let totalKg = 0
  let unweighed = 0
  let totalBags = 0
  for (const line of lines) {
    const kg = bagLineKg(line)
    if (kg == null) unweighed++
    else totalKg += kg
    totalBags += line.count ?? 0
  }
  return { totalKg, unweighed, totalBags }
}

export function formatBagLine(line) {
  const parts = [line.count != null ? `${line.count.toLocaleString()} ×` : null, line.type || 'bags']
  if (line.kg_per_bag != null) parts.push(`(${line.kg_per_bag.toLocaleString()} kg)`)
  const kg = bagLineKg(line)
  return parts.filter(Boolean).join(' ') + (kg != null ? ` = ${kg.toLocaleString()} kg` : '')
}
