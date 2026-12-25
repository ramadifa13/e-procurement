export type BidScoreInput = { bidId: string; administrative: number; technical: number };
export type BidAmountInput = { id: string; vendorId: string; amount: number };
export type Weights = { administrative: number; technical: number; price: number };

export function calculateBidRanking(bids: BidAmountInput[], scores: BidScoreInput[], weights: Weights) {
  if (!bids.length || Math.abs(weights.administrative + weights.technical + weights.price - 100) > 0.0001) throw new Error('Invalid evaluation input');
  const minAmount = Math.min(...bids.map(bid => bid.amount));
  return bids.map(bid => {
    const score = scores.find(item => item.bidId === bid.id);
    if (!score || bid.amount <= 0) throw new Error('Missing score or invalid bid amount');
    const price = Math.min(100, minAmount / bid.amount * 100);
    const total = (score.administrative * weights.administrative + score.technical * weights.technical + price * weights.price) / 100;
    return { bidId: bid.id, vendorId: bid.vendorId, amount: bid.amount, administrative: score.administrative, technical: score.technical, price, total };
  }).sort((a, b) => b.total - a.total || a.amount - b.amount);
}

export function calculateOrderTotal(lines: { quantity: number; unitPrice: number; taxRate: number; discount: number }[]) {
  return lines.reduce((sum, line) => sum + line.quantity * line.unitPrice * (1 + line.taxRate / 100) - line.discount, 0);
}
