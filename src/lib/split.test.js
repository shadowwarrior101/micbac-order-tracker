import { describe, it, expect } from 'vitest'
import { shareAmount, evenParts, splitProblem, buildSplitParts } from './split'

const sum = (xs) => Math.round(xs.reduce((a, x) => a + x, 0) * 100) / 100

describe('shareAmount', () => {
  it('shares in proportion to kg', () => {
    expect(shareAmount(9240, [12000, 8000, 8000])).toEqual([3960, 2640, 2640])
  })

  it('always adds back up to the exact total', () => {
    const shares = shareAmount(100, [1, 1, 1])
    expect(shares).toEqual([33.33, 33.33, 33.34])
    expect(sum(shares)).toBe(100)
    expect(sum(shareAmount(9240.55, [23200, 4800]))).toBe(9240.55)
    expect(sum(shareAmount(0.01, [1, 1]))).toBe(0.01)
  })

  it('keeps nulls null and zero zero', () => {
    expect(shareAmount(null, [1, 2])).toEqual([null, null])
    expect(shareAmount(0, [1, 2])).toEqual([0, 0])
  })

  it('accepts numeric strings (Postgres numeric comes back as a string)', () => {
    expect(shareAmount('9240.00', [1, 1])).toEqual([4620, 4620])
  })
})

describe('evenParts', () => {
  it('splits evenly with the remainder on the first parts', () => {
    expect(evenParts(28000, 2)).toEqual([14000, 14000])
    expect(evenParts(10, 3)).toEqual([4, 3, 3])
  })
})

describe('splitProblem', () => {
  it('accepts parts that add up', () => {
    expect(splitProblem(28000, [12000, 8000, 8000])).toBeNull()
  })

  it('reports missing or extra kg', () => {
    expect(splitProblem(28000, [12000, 8000])).toBe('Parts add up to 20,000 kg — 8,000 kg still to assign.')
    expect(splitProblem(28000, [20000, 9000])).toBe('Parts add up to 29,000 kg — 1,000 kg too many.')
  })

  it('rejects too few parts, empty, fractional or zero parts', () => {
    expect(splitProblem(28000, [28000])).toMatch(/at least 2/)
    expect(splitProblem(28000, [28000, 0])).toMatch(/above 0/)
    expect(splitProblem(10, [9.5, 0.5])).toMatch(/whole number/)
    expect(splitProblem(10, [NaN, 10])).toMatch(/whole number/)
    expect(splitProblem(27, Array(27).fill(1))).toMatch(/At most 26/)
  })
})

describe('buildSplitParts', () => {
  it('builds the RPC payload with shared money and empty bag lines', () => {
    expect(buildSplitParts({ order_value: null, selling_price: 9240 }, [14000, 14000])).toEqual([
      { quantity: 14000, order_value: null, selling_price: 4620, bag_lines: [] },
      { quantity: 14000, order_value: null, selling_price: 4620, bag_lines: [] },
    ])
  })
})
