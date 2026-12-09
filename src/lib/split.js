// Splitting one order into several truck-load orders: kg per part is chosen by the owner, and
// cost / selling price are shared out in proportion to kg.

// Shares `total` by `weights`, rounded to cents, with the last share absorbing the rounding so
// the shares always add back up to the exact total. null total -> all nulls.
export function shareAmount(total, weights) {
  if (total == null) return weights.map(() => null)
  const totalCents = Math.round(Number(total) * 100)
  const weightSum = weights.reduce((a, w) => a + w, 0)
  let given = 0
  return weights.map((w, i) => {
    const cents = i === weights.length - 1 ? totalCents - given : Math.round((totalCents * w) / weightSum)
    given += cents
    return cents / 100
  })
}

// Even split of `total` kg into `n` whole-kg parts; the first parts take the leftover kg.
export function evenParts(total, n) {
  const base = Math.floor(total / n)
  return Array.from({ length: n }, (_, i) => base + (i < total % n ? 1 : 0))
}

// null when the parts can be sent to split_order, otherwise the reason they can't.
export function splitProblem(orderQuantity, quantities) {
  if (quantities.length < 2) return 'Split into at least 2 parts.'
  if (quantities.length > 26) return 'At most 26 parts.'
  if (quantities.some((q) => !Number.isInteger(q) || q <= 0)) return 'Every part needs a whole number of kg above 0.'
  const sum = quantities.reduce((a, q) => a + q, 0)
  if (sum !== orderQuantity) {
    const diff = orderQuantity - sum
    return `Parts add up to ${sum.toLocaleString()} kg — ${Math.abs(diff).toLocaleString()} kg ${diff > 0 ? 'still to assign' : 'too many'}.`
  }
  return null
}

// The p_parts payload for the split_order RPC. Bag lines start empty: how the bags divide
// between trucks isn't derivable, so the owner sets them on each part afterwards.
export function buildSplitParts(order, quantities) {
  const cost = shareAmount(order.order_value, quantities)
  const selling = shareAmount(order.selling_price, quantities)
  return quantities.map((quantity, i) => ({
    quantity,
    order_value: cost[i],
    selling_price: selling[i],
    bag_lines: [],
  }))
}
