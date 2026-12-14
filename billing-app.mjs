import { METHODS, FREQUENCIES, money, addLine, subtotal, discountAmount, netTotal, changeDue, balanceDue, paymentStatus, validateSale, allSchedulesDone, confirmSale, localDate, isValidDiscount } from "./billing.mjs";

// FIX: use the local date, not UTC (see localDate in billing.mjs).
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localDate(d); };

let batches = [
  { id: "b1", name: "Paracetamol 500 mg", manufacturer: "Sample Pharma", batchNo: "P-101", expiry: plus(200), stock: 50, price: 2.5, tier: "OTC" },
  { id: "b2", name: "Amoxicillin 500 mg", manufacturer: "Demo Labs", batchNo: "A-220", expiry: plus(90), stock: 20, price: 12, tier: "Rx Required" },
  { id: "b3", name: "Cetirizine 10 mg", manufacturer: "Sample Pharma", batchNo: "C-310", expiry: plus(10), stock: 1, price: 3.75, tier: "OTC" },
  { id: "b4", name: "Cough Syrup 100 ml", manufacturer: "Demo Labs", batchNo: "S-007", expiry: plus(-5), stock: 8, price: 85, tier: "OTC" },
  { id: "b5", name: "Codeine Phosphate", manufacturer: "Demo Labs", batchNo: "K-900", expiry: plus(300), stock: 10, price: 40, tier: "Controlled" },
];
let cart = [];
let discount = "0";
let pay = { method: "Cash", received: "", reference: "", customerName: "", customerPhone: "", paidNow: "0" };
let rxChecked = false;
let phase = "billing";
let attempted = false;
let invoiceText = "";

const $ = (s) => document.querySelector(s);
const rs = (n) => "Rs " + n.toFixed(2);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// FIX: render() rebuilds the inputs, so put the focus and cursor back where they were.
// The amount, discount and days boxes are now text inputs with a number keypad (inputmode), because
// the cursor of type="number" cannot be restored: typing 15 came out as 51.
function renderKeepingCursor(input, selector) {
  const pos = input.selectionStart;
  render();
  const el = $(selector);
  el.focus();
  el.setSelectionRange(pos, pos);
}

function render() {
  const net = netTotal(cart, discount);
  $("#stock").innerHTML = `<table><tr><th>Medicine</th><th>Manufacturer</th><th>Expiry</th><th>Stock</th><th>Price</th><th></th></tr>` +
    batches.map((b) => `<tr><td>${esc(b.name)} <span class="tag">${b.tier}</span></td><td>${esc(b.manufacturer)}</td><td>${b.expiry}</td><td>${b.stock}</td><td>${rs(b.price)}</td>
    <td><input type="number" min="1" value="1" id="q-${b.id}" aria-label="Quantity for ${esc(b.name)}"> <button class="btn" data-add="${b.id}" ${phase !== "billing" ? "disabled" : ""}>Add</button></td></tr>`).join("") + `</table>`;
  $("#cart").innerHTML = cart.length === 0 ? "<p>No items yet.</p>" :
    `<table><tr><th>Medicine</th><th>Expiry</th><th>Qty</th><th>Price</th><th>Total</th><th></th></tr>` +
    cart.map((l) => `<tr><td>${esc(l.name)}<br><small>${esc(l.manufacturer)}</small></td><td>${l.expiry}</td><td>${l.qty}</td><td>${rs(l.price)}</td><td>${rs(money(l.price * l.qty))}</td>
    <td><button class="btn" data-del="${l.batchId}" ${phase !== "billing" ? "disabled" : ""}>Remove</button></td></tr>`).join("") + `</table>`;
  const errs = attempted ? validateSale(cart, discount, pay, rxChecked) : [];
  const e = (f) => { const x = errs.find((y) => y.field === f); return x ? `<div class="err" role="alert">⚠ ${x.msg}</div>` : ""; };
  const disabled = phase !== "billing" ? "disabled" : "";
  let payFields = "";
  if (pay.method === "Cash") payFields = `<div class="field"><label for="received">Amount received</label><input id="received" data-p="received" type="text" inputmode="decimal" value="${esc(pay.received)}" ${disabled}>${e("received")}<p>Change: <b>${rs(changeDue(pay, net))}</b></p></div>`;
  if (pay.method === "Fonepay QR") payFields = `<div class="field"><label for="reference">Transaction reference</label><input id="reference" data-p="reference" value="${esc(pay.reference)}" ${disabled}>${e("reference")}</div>`;
  if (pay.method === "Credit") payFields = `<div class="field"><label for="customerName">Customer name</label><input id="customerName" data-p="customerName" value="${esc(pay.customerName)}" ${disabled}>${e("customerName")}</div>
    <div class="field"><label for="customerPhone">Customer phone</label><input id="customerPhone" data-p="customerPhone" value="${esc(pay.customerPhone)}" ${disabled}>${e("customerPhone")}</div>
    <div class="field"><label for="paidNow">Paid now</label><input id="paidNow" data-p="paidNow" type="text" inputmode="decimal" value="${esc(pay.paidNow)}" ${disabled}>${e("paidNow")}<p>Balance due: <b>${rs(balanceDue(pay, net))}</b> (${paymentStatus(pay, net)})</p></div>`;
  $("#side").innerHTML = `<h2>Summary</h2>
    <div class="tot"><span>Subtotal</span><span>${rs(subtotal(cart))}</span></div>
    <div class="field"><label for="discount">Discount %</label><input id="discount" type="text" inputmode="decimal" value="${esc(discount)}" ${disabled}>${isValidDiscount(discount) ? "" : `<div class="err" role="alert">⚠ Discount must be between 0 and 100</div>`}</div>
    <div class="tot"><span>Discount</span><span>- ${rs(discountAmount(cart, discount))}</span></div>
    <div class="tot big"><span>Total</span><span>${rs(net)}</span></div>
    ${cart.some((l) => l.tier === "Rx Required") ? `<label><input type="checkbox" id="rx" ${rxChecked ? "checked" : ""} ${disabled}> Prescription checked</label>${e("rx")}` : ""}
    <div class="field"><label for="method">Payment method</label><select id="method" ${disabled}>${METHODS.map((m) => `<option ${m === pay.method ? "selected" : ""}>${m}</option>`).join("")}</select></div>
    ${pay.method === "Fonepay QR" ? `<p class="tag">Show the Fonepay QR to the customer</p>` : ""}
    ${payFields}${e("cart")}
    ${phase === "billing" ? `<button class="btn" id="confirm">Confirm sale</button>` : `<button class="btn" id="print" ${allSchedulesDone(cart) ? "" : "disabled"}>Print invoice</button>`}`;
  $("#dosage").hidden = phase === "billing";
  $("#schedules").innerHTML = cart.map((l) => `<div class="row"><b>${esc(l.name)}</b>
    <select data-sf="${l.batchId}" aria-label="Frequency for ${esc(l.name)}"><option value="">Frequency</option>${FREQUENCIES.map((f) => `<option ${l.schedule && l.schedule.frequency === f ? "selected" : ""}>${f}</option>`).join("")}</select>
    <input type="text" inputmode="numeric" data-sd="${l.batchId}" placeholder="Days" value="${esc((l.schedule && l.schedule.days) || "")}" aria-label="Days for ${esc(l.name)}"></div>`).join("");
  $("#invoice").textContent = invoiceText;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  $("#addErr").textContent = "";
  if (b.dataset.add) {
    const batch = batches.find((x) => x.id === b.dataset.add);
    try { cart = addLine(cart, batch, Number($("#q-" + batch.id).value), localDate(new Date())); }
    catch (err) { $("#addErr").textContent = "⚠ " + err.message; }
    render();
  }
  if (b.dataset.del) { cart = cart.filter((l) => l.batchId !== b.dataset.del); render(); }
  if (b.id === "confirm") {
    attempted = true;
    if (validateSale(cart, discount, pay, rxChecked).length) return render();
    try { batches = confirmSale(batches, cart); phase = "schedule"; }
    catch (err) { $("#addErr").textContent = "⚠ " + err.message; }
    render();
  }
  if (b.id === "print") {
    const net = netTotal(cart, discount);
    invoiceText = ["INVOICE", ...cart.map((l) => `${l.name} (${l.manufacturer}, exp ${l.expiry}) x${l.qty} = ${rs(money(l.price * l.qty))} | ${l.schedule.frequency} for ${l.schedule.days} days`),
      `Subtotal ${rs(subtotal(cart))}`, `Discount ${rs(discountAmount(cart, discount))}`, `Total ${rs(net)}`,
      `Payment: ${pay.method} (${paymentStatus(pay, net)})`, pay.method === "Cash" ? `Change ${rs(changeDue(pay, net))}` : "", pay.method === "Credit" ? `Balance due ${rs(balanceDue(pay, net))}` : ""].filter(Boolean).join("\n");
    render();
  }
});
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.id === "discount") { discount = t.value; renderKeepingCursor(t, "#discount"); }
  if (t.dataset.p) { pay[t.dataset.p] = t.value; renderKeepingCursor(t, "#" + t.id); }
  // FIX: changing a schedule clears the printed invoice, so it never shows old details.
  if (t.dataset.sd) { const l = cart.find((x) => x.batchId === t.dataset.sd); l.schedule = { ...(l.schedule || {}), days: t.value }; invoiceText = ""; renderKeepingCursor(t, `[data-sd="${t.dataset.sd}"]`); }
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.id === "method") { pay.method = t.value; render(); }
  if (t.id === "rx") { rxChecked = t.checked; render(); }
  if (t.dataset.sf) { const l = cart.find((x) => x.batchId === t.dataset.sf); l.schedule = { ...(l.schedule || {}), frequency: t.value }; invoiceText = ""; render(); }
});
render();
