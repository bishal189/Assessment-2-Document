export const METHODS = ["Cash", "Fonepay QR", "Credit"];
export const FREQUENCIES = ["Once daily", "Twice daily", "Three times daily", "Every 6 hours"];

export const money = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export function isExpired(batch, today) {
  return batch.expiry < today;
}

export function addLine(cart, batch, qty, today) {
  if (!Number.isInteger(qty) || qty < 1) throw new Error("Quantity must be a whole number, 1 or more");
  if (batch.tier === "Controlled") throw new Error("Controlled medicines cannot be sold");
  if (isExpired(batch, today)) throw new Error("This batch is expired");
  const existing = cart.find((l) => l.batchId === batch.id);
  const total = (existing ? existing.qty : 0) + qty;
  if (total >= batch.stock) throw new Error("Not enough stock");
  if (existing) return cart.map((l) => (l.batchId === batch.id ? { ...l, qty: total } : l));
  return [...cart, { batchId: batch.id, name: batch.name, manufacturer: batch.manufacturer, expiry: batch.expiry, tier: batch.tier, price: batch.price, qty, schedule: null }];
}

export const subtotal = (cart) => money(cart.reduce((sum, l) => sum + l.price * l.qty, 0));

export function discountAmount(cart, pct) {
  const p = Number(pct) || 0;
  return money((subtotal(cart) * p) / 100);
}

export const netTotal = (cart, pct) => money(subtotal(cart) - discountAmount(cart, pct));

export function changeDue(pay, net) {
  return pay.method === "Cash" ? Math.floor(Number(pay.received) - net) : 0;
}

export function balanceDue(pay, net) {
  return pay.method === "Credit" ? money(net - (Number(pay.paidNow) || 0)) : 0;
}

export function paymentStatus(pay, net) {
  if (pay.method !== "Credit") return "Paid";
  const paid = Number(pay.paidNow) || 0;
  return paid > 0 ? "Paid" : "Unpaid";
}

export function validatePayment(pay, net) {
  const errors = [];
  const add = (field, msg) => errors.push({ field, msg });
  if (pay.method === "Cash") {
    if (pay.received === "" || Number(pay.received) < net) add("received", "Amount received is less than the total");
  } else if (pay.method === "Fonepay QR") {
    if (!String(pay.reference || "").trim()) add("reference", "Enter the Fonepay transaction reference");
  } else if (pay.method === "Credit") {
    if (!String(pay.customerName || "").trim()) add("customerName", "Enter the customer name");
    if (!/^9\d{9}$/.test(pay.customerPhone || "")) add("customerPhone", "Phone must be 10 digits and start with 9");
    const paid = Number(pay.paidNow) || 0;
    if (paid < 0 || paid > net) add("paidNow", "Paid now must be between 0 and the total");
  } else add("method", "Choose a payment method");
  return errors;
}

export function validateSale(cart, pct, pay, rxChecked) {
  const errors = [];
  if (cart.length === 0) errors.push({ field: "cart", msg: "Add at least one medicine" });
  if (cart.some((l) => l.tier === "Rx Required") && !rxChecked) errors.push({ field: "rx", msg: "Confirm the prescription was checked" });
  return errors.concat(validatePayment(pay, netTotal(cart, pct)));
}

export function scheduleDone(line) {
  return Boolean(line.schedule && line.schedule.frequency && Number(line.schedule.days) >= 1);
}

export const allSchedulesDone = (cart) => cart.length > 0 && cart.some(scheduleDone);

export function confirmSale(batches, cart) {
  for (const l of cart) {
    const b = batches.find((x) => x.id === l.batchId);
    if (!b || l.qty > b.stock) throw new Error("Not enough stock for " + l.name);
    b.stock -= l.qty;
  }
  return batches;
}
