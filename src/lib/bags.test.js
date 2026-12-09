import { describe, it, expect } from 'vitest'
import { cleanBagLines, toBagRows, bagLinesSummary, formatBagLine } from './bags'

describe('cleanBagLines', () => {
  it('converts form strings and drops blank rows', () => {
    expect(
      cleanBagLines([
        { count: '29', type: ' Jumbo bag ', kg_per_bag: '800' },
        { count: '', type: '', kg_per_bag: '' },
        { count: '7', type: 'Jumbo bag filled with 25 kg bags', kg_per_bag: '' },
      ]),
    ).toEqual([
      { count: 29, type: 'Jumbo bag', kg_per_bag: 800 },
      { count: 7, type: 'Jumbo bag filled with 25 kg bags', kg_per_bag: null },
    ])
  })

  it('rejects zero, negative and non-numeric numbers', () => {
    expect(cleanBagLines([{ count: '0', type: 'x', kg_per_bag: '-5' }])).toEqual([
      { count: null, type: 'x', kg_per_bag: null },
    ])
    expect(cleanBagLines([{ count: 'abc', type: '', kg_per_bag: '' }])).toEqual([])
  })

  it('keeps fractional kg but rounds bag counts', () => {
    expect(cleanBagLines([{ count: '2.6', type: 'x', kg_per_bag: '685.7' }])).toEqual([
      { count: 3, type: 'x', kg_per_bag: 685.7 },
    ])
  })
})

describe('toBagRows', () => {
  it('gives one empty row for no lines', () => {
    expect(toBagRows([])).toEqual([{ count: '', type: '', kg_per_bag: '' }])
    expect(toBagRows(null)).toEqual([{ count: '', type: '', kg_per_bag: '' }])
  })

  it('round-trips with cleanBagLines', () => {
    const lines = [{ count: 1120, type: '25 KGS', kg_per_bag: null }]
    expect(cleanBagLines(toBagRows(lines))).toEqual(lines)
  })
})

describe('bagLinesSummary', () => {
  it('sums weighed lines and counts unweighed ones', () => {
    expect(
      bagLinesSummary([
        { count: 29, type: 'Jumbo', kg_per_bag: 800 },
        { count: 7, type: 'Jumbo with 25 kg bags', kg_per_bag: null },
      ]),
    ).toEqual({ totalKg: 23200, unweighed: 1, totalBags: 36 })
  })

  it('matches the 28,000 kg example when both lines are weighed', () => {
    expect(
      bagLinesSummary([
        { count: 29, type: 'Jumbo', kg_per_bag: 800 },
        { count: 7, type: 'Jumbo with 25 kg bags', kg_per_bag: 685.7142857 },
      ]).totalKg,
    ).toBeCloseTo(28000, 3)
  })

  it('handles an empty list', () => {
    expect(bagLinesSummary([])).toEqual({ totalKg: 0, unweighed: 0, totalBags: 0 })
  })
})

describe('formatBagLine', () => {
  it('formats full and partial lines', () => {
    expect(formatBagLine({ count: 29, type: 'Jumbo bag', kg_per_bag: 800 })).toBe('29 × Jumbo bag (800 kg) = 23,200 kg')
    expect(formatBagLine({ count: 1120, type: '25 KGS', kg_per_bag: null })).toBe('1,120 × 25 KGS')
    expect(formatBagLine({ count: null, type: 'Jumbo bag', kg_per_bag: null })).toBe('Jumbo bag')
    expect(formatBagLine({ count: 5, type: null, kg_per_bag: null })).toBe('5 × bags')
  })
})
