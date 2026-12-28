import { formatBagLine } from './bags'

// What goes on the shareable factory card. Deliberately an allow-list: the card is forwarded to
// workers over WhatsApp, so customer, delivery address, notes, prices and attachments must never
// appear on it. Anything not picked out here can't leak onto the image.

const STATUS_LABEL = {
  pending: 'PENDING',
  production: 'IN PRODUCTION',
  labelled: 'LABELS APPLIED',
  ready: 'READY',
  dispatched: 'DISPATCHED',
}

// Stored values are lowercase keys ('bag', 'jumbo_bag'); the app shows them via CSS capitalize.
const packagingLabel = (value) => value && value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const longDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function shareCardFields(order) {
  const dateLine =
    order.status === 'dispatched'
      ? `Dispatched ${longDate(order.updated_at)}`
      : `Ready by ${longDate(order.readiness_date + 'T00:00:00')}`

  const rows = [
    ['Product', order.item],
    ['Quantity', `${order.quantity.toLocaleString()} kg`],
    ['Packaging', packagingLabel(order.packaging)],
    ...(order.bag_lines ?? []).map((line, i) => [i === 0 ? 'Bags' : '', formatBagLine(line)]),
    ['Branding', order.branding],
    // The truck's city, not the export country: the card is for loading and driving the truck.
    ['Truck to', order.truck_destination],
  ].filter(([, value]) => value != null && value !== '')

  return {
    orderNumber: order.order_number ?? '',
    status: STATUS_LABEL[order.status] ?? order.status.toUpperCase(),
    dateLine,
    rows,
  }
}

// File name safe for WhatsApp / Android share targets: "ORDER-010-A.png".
export function shareCardFileName(order) {
  return `${(order.order_number || 'order').replace(/[^A-Za-z0-9-]+/g, '-')}.png`
}
