import { describe, it, expect } from 'vitest'
import { shareCardFields, shareCardFileName } from './shareCardFields'

const order = {
  order_number: 'ORDER 006',
  status: 'production',
  item: 'M500',
  quantity: 28000,
  packaging: 'bag',
  branding: 'Without branding 135 cm',
  destination_country: 'Malaysia',
  truck_destination: 'Kolkata',
  readiness_date: '2026-12-20',
  updated_at: '2026-12-10T08:00:00Z',
  bag_lines: [
    { count: 29, type: 'Jumbo bag', kg_per_bag: 800 },
    { count: 7, type: 'Jumbo bag filled with 25 kg bags', kg_per_bag: null },
  ],
  // Must never reach the card:
  customer: 'PUREBLEACH SDN BHD, Malaysia',
  delivery_address: '12 Dock Rd, Port Klang',
  notes: 'MB VALUE : 160 MB',
  po_number: 'PO-123',
  order_value: 1000,
  selling_price: 9240,
  factory: 'Dhanbad',
  created_by: 'nilesh@micbacindia.com',
}

describe('shareCardFields', () => {
  it('keeps only factory-floor details', () => {
    const fields = shareCardFields(order)
    expect(fields.orderNumber).toBe('ORDER 006')
    expect(fields.status).toBe('IN PRODUCTION')
    expect(fields.dateLine).toBe('Ready by 20 Dec 2026')
    expect(fields.rows).toEqual([
      ['Product', 'M500'],
      ['Quantity', '28,000 kg'],
      ['Packaging', 'Bag'],
      ['Bags', '29 × Jumbo bag (800 kg) = 23,200 kg'],
      ['', '7 × Jumbo bag filled with 25 kg bags'],
      ['Branding', 'Without branding 135 cm'],
      ['Truck to', 'Kolkata'],
    ])
  })

  it('never includes customer, address, notes, PO, prices, factory or creator', () => {
    const text = JSON.stringify(shareCardFields(order))
    for (const secret of ['Malaysia', 'PUREBLEACH', 'Dock Rd', 'MB VALUE', 'PO-123', '9240', '9,240', 'Dhanbad', 'nilesh']) {
      expect(text).not.toContain(secret)
    }
  })

  it('has a label for the Labels Applied step', () => {
    expect(shareCardFields({ ...order, status: 'labelled' }).status).toBe('LABELS APPLIED')
  })

  it('turns packaging keys into words', () => {
    expect(shareCardFields({ ...order, packaging: 'jumbo_bag' }).rows[2]).toEqual(['Packaging', 'Jumbo Bag'])
  })

  it('shows the dispatch date for dispatched orders and skips empty fields', () => {
    const fields = shareCardFields({ ...order, status: 'dispatched', truck_destination: null, bag_lines: [] })
    expect(fields.status).toBe('DISPATCHED')
    expect(fields.dateLine).toBe('Dispatched 10 Dec 2026')
    expect(fields.rows.map(([label]) => label)).toEqual(['Product', 'Quantity', 'Packaging', 'Branding'])
  })
})

describe('shareCardFileName', () => {
  it('makes a safe file name', () => {
    expect(shareCardFileName({ order_number: 'ORDER 010-A' })).toBe('ORDER-010-A.png')
    expect(shareCardFileName({ order_number: null })).toBe('order.png')
  })
})
