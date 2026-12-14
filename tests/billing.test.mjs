// Billing rules (Goal 2). Run all tests with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as billing from "../billing.mjs";

const TODAY = "2026-12-14";
const batch = (changes = {}) => ({ id: "b1", name: "Paracetamol", manufacturer: "Sample Pharma", expiry: "2027-06-01", stock: 5, price: 2.5, tier: "OTC", ...changes });
const line = (changes = {}) => ({ batchId: "b1", name: "Paracetamol", tier: "OTC", price: 100, qty: 1, schedule: null, ...changes });
const credit = (paidNow) => ({ method: "Credit", customerName: "Ram", customerPhone: "9812345678", paidNow });
const fields = (errors) => errors.map((e) => e.field);

test("the last unit can be sold, but not more than stock", () => {
  assert.equal(billing.addLine([], batch({ stock: 1 }), 1, TODAY)[0].qty, 1);
  const cart = billing.addLine([], batch(), 3, TODAY);
  assert.equal(billing.addLine(cart, batch(), 2, TODAY)[0].qty, 5);
  assert.throws(() => billing.addLine(cart, batch(), 3, TODAY), /Not enough stock/);
});

test("quantity must be a whole number, 1 or more", () => {
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => billing.addLine([], batch(), bad, TODAY), /whole number/);
});

test("a batch can be sold on its expiry date but not after", () => {
  assert.equal(billing.addLine([], batch({ expiry: TODAY }), 1, TODAY).length, 1);
  assert.throws(() => billing.addLine([], batch({ expiry: "2026-12-13" }), 1, TODAY), /expired/);
});

test("controlled medicines cannot be sold", () => {
  assert.throws(() => billing.addLine([], batch({ tier: "Controlled" }), 1, TODAY), /Controlled/);
});

test("today is the local date, even just after midnight", () => {
  assert.equal(billing.localDate(new Date(2026, 11, 14, 0, 30)), "2026-12-14");
  assert.equal(billing.localDate(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});

test("discount must be from 0 to 100", () => {
  const pay = { method: "Cash", received: "1000" };
  for (const ok of ["0", "12.5", "100", ""]) assert.deepEqual(billing.validateSale([line()], ok, pay, false), [], ok);
  for (const bad of ["-1", "101", "abc"]) assert.deepEqual(fields(billing.validateSale([line()], bad, pay, false)), ["discount"], bad);
  assert.equal(billing.netTotal([line()], "12.5"), 87.5);
  assert.equal(billing.netTotal([line()], "150"), 100); // an invalid discount is not applied
});

test("change keeps the paisa and is never negative", () => {
  assert.equal(billing.changeDue({ method: "Cash", received: "50" }, 22.25), 27.75);
  assert.equal(billing.changeDue({ method: "Cash", received: "" }, 22.25), 0);
});

test("cash must cover the total", () => {
  assert.deepEqual(billing.validatePayment({ method: "Cash", received: "100" }, 100), []);
  for (const bad of ["99.99", "", "abc"]) assert.deepEqual(fields(billing.validatePayment({ method: "Cash", received: bad }, 100)), ["received"], bad);
});

test("Fonepay needs a transaction reference", () => {
  assert.deepEqual(fields(billing.validatePayment({ method: "Fonepay QR", reference: " " }, 100)), ["reference"]);
});

test("credit status is Unpaid, Partial or Paid, with the balance due", () => {
  const result = (paidNow) => [billing.paymentStatus(credit(paidNow), 100), billing.balanceDue(credit(paidNow), 100)];
  assert.deepEqual(result("0"), ["Unpaid", 100]);
  assert.deepEqual(result("40"), ["Partial", 60]);
  assert.deepEqual(result("100"), ["Paid", 0]);
});

test("credit: paid now must be between 0 and the total", () => {
  for (const ok of ["0", "100"]) assert.deepEqual(billing.validatePayment(credit(ok), 100), [], ok);
  for (const bad of ["-1", "101", "abc"]) assert.deepEqual(fields(billing.validatePayment(credit(bad), 100)), ["paidNow"], bad);
});

test("prescription medicines need the prescription check", () => {
  const cart = [line({ tier: "Rx Required" })], pay = { method: "Cash", received: "100" };
  assert.deepEqual(fields(billing.validateSale(cart, "0", pay, false)), ["rx"]);
  assert.deepEqual(billing.validateSale(cart, "0", pay, true), []);
});

test("the invoice needs a schedule for every medicine", () => {
  const done = line({ schedule: { frequency: "Once daily", days: "5" } });
  assert.equal(billing.allSchedulesDone([done, line()]), false);
  assert.equal(billing.allSchedulesDone([done, done]), true);
  assert.equal(billing.allSchedulesDone([line({ schedule: { frequency: "Once daily", days: "0" } })]), false);
});

test("confirming returns new stock and leaves the original unchanged", () => {
  const before = [batch(), batch({ id: "b2" })];
  const after = billing.confirmSale(before, [line({ qty: 2 })]);
  assert.deepEqual(after.map((b) => b.stock), [3, 5]);
  assert.deepEqual(before.map((b) => b.stock), [5, 5]);
});

test("if one line fails, no stock changes", () => {
  const before = [batch(), batch({ id: "b2", stock: 1 })];
  assert.throws(() => billing.confirmSale(before, [line({ qty: 2 }), line({ batchId: "b2", qty: 2 })]), /Not enough stock/);
  assert.deepEqual(before.map((b) => b.stock), [5, 1]);
});
