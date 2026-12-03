export function calculateBill(subtotal, discountPct = 0, taxPct = 5) {
  const discount = +(subtotal * discountPct / 100).toFixed(2);
  const tax = +((subtotal - discount) * taxPct / 100).toFixed(2);
  return { subtotal, discount, tax, total: +(subtotal - discount + tax).toFixed(2) };
}
