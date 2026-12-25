import { describe, expect, it } from 'vitest';
import { calculateBidRanking, calculateOrderTotal } from './workflow.math';

describe('bid evaluation', () => {
  const bids = [{ id: 'a', vendorId: 'v1', amount: 100 }, { id: 'b', vendorId: 'v2', amount: 80 }];
  it('combines technical, administrative, and calculated price scores', () => {
    const ranking = calculateBidRanking(bids, [{ bidId: 'a', administrative: 100, technical: 95 }, { bidId: 'b', administrative: 100, technical: 70 }], { administrative: 20, technical: 60, price: 20 });
    expect(ranking[0].vendorId).toBe('v1');
    expect(ranking[0].price).toBe(80);
    expect(ranking[0].total).toBe(93);
  });
  it('uses lower price to break a tied score', () => {
    const ranking = calculateBidRanking(bids, [{ bidId: 'a', administrative: 100, technical: 100 }, { bidId: 'b', administrative: 100, technical: 100 }], { administrative: 50, technical: 50, price: 0 });
    expect(ranking[0].bidId).toBe('b');
  });
  it('rejects missing scores and invalid weights', () => {
    expect(() => calculateBidRanking(bids, [], { administrative: 20, technical: 50, price: 30 })).toThrow();
    expect(() => calculateBidRanking(bids, [], { administrative: 20, technical: 50, price: 20 })).toThrow();
  });
});

describe('purchase order totals', () => {
  it('includes tax and subtracts discount', () => {
    expect(calculateOrderTotal([{ quantity: 2, unitPrice: 100, taxRate: 10, discount: 15 }])).toBeCloseTo(205);
  });
});
