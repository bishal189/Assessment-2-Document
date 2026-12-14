// Register pharmacy rules (Goal 1). Run all tests with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../rules.mjs";
import { clampZoom } from "../viewer.mjs";

const file = (name, size = 100) => ({ name, size });

// A form with every required field filled in. Each test changes only what it needs.
function validForm() {
  return {
    pharmacy: { name: "Asha Pharmacy", registeredName: "", province: "Bagmati", city: "Kathmandu", ward: "3", address1: "New Road", address2: "", mapsLink: "https://www.google.com/maps/@27.71,85.32,15z" },
    owner: { name: "Asha", phone: "9812345678", email: "asha@example.com", referral: "", consent: true },
    documents: { dda: { no: "", expiry: "", file: null }, pan: { no: "", file: null } },
    subscription: { startAs: "Paid", plan: "Nirogi Pulse", trialDays: "30", months: "3", override: false, manualAmount: "", reason: "", notes: "" },
  };
}
const errorFields = (form) => rules.validate(form).map((e) => `${e.tab}.${e.field}`);

test("a complete form has no errors, even without Address line 2 or documents", () => {
  assert.deepEqual(errorFields(validForm()), []);
});

test("Address line 1 is required", () => {
  const form = validForm();
  form.pharmacy.address1 = "";
  assert.deepEqual(errorFields(form), ["pharmacy.address1"]);
});

test("mobile must be exactly 10 digits and start with 9", () => {
  assert.equal(rules.isValidPhone("9812345678"), true);
  for (const bad of ["1234567890", "981234567", "98123456789", "98123abc78", ""]) {
    assert.equal(rules.isValidPhone(bad), false, bad);
  }
});

test("billing uses 30 days per month", () => {
  assert.equal(rules.monthsToDays(1), 30);
  assert.equal(rules.monthsToDays(3), 90);
});

test("status is Pending Verification only when both files are uploaded", () => {
  const status = (dda, pan) => rules.documentStatus({ dda: { file: dda }, pan: { file: pan } });
  assert.equal(status(null, null), "Lead");
  assert.equal(status(file("a.pdf"), null), "Lead");
  assert.equal(status(null, file("b.pdf")), "Lead");
  assert.equal(status(file("a.pdf"), file("b.pdf")), "Pending Verification");
});

test("files must be JPG, PNG or PDF, up to and including 5 MB", () => {
  const limit = 5 * 1024 * 1024;
  for (const ok of ["a.jpg", "a.jpeg", "a.PNG", "a.pdf"]) assert.equal(rules.fileError(file(ok)), "", ok);
  assert.equal(rules.fileError(file("a.pdf", limit)), "");
  assert.match(rules.fileError(file("a.pdf", limit + 1)), /5 MB/);
  assert.match(rules.fileError(file("a.txt")), /JPG, PNG or PDF/);
});

test("payload has the amount, billing days, documents and notes", () => {
  const form = validForm();
  form.documents.dda = { no: "D-1", expiry: "2027-01-01", file: file("dda.pdf") };
  form.subscription.notes = "Call first";
  const payload = rules.buildPayload(form);
  assert.equal(payload.status, "Lead");
  assert.deepEqual(payload.coordinates, { lat: 27.71, lng: 85.32 });
  assert.equal(payload.subscription.amount, 3000);
  assert.equal(payload.subscription.billingDays, 90);
  assert.equal(payload.subscription.notes, "Call first");
  assert.deepEqual(payload.documents.dda, { no: "D-1", expiry: "2027-01-01", fileName: "dda.pdf" });
});

test("override needs an amount and a reason, and replaces the plan price", () => {
  const form = validForm();
  form.subscription.override = true;
  assert.deepEqual(errorFields(form), ["subscription.manualAmount", "subscription.reason"]);
  Object.assign(form.subscription, { manualAmount: "500", reason: "Launch offer" });
  assert.deepEqual(errorFields(form), []);
  assert.equal(rules.buildPayload(form).subscription.amount, 500);
});

test("notes can be 100 words but not 101", () => {
  const form = validForm();
  form.subscription.notes = "word ".repeat(100);
  assert.deepEqual(errorFields(form), []);
  form.subscription.notes = "word ".repeat(101);
  assert.deepEqual(errorFields(form), ["subscription.notes"]);
});

test("zoom stays between 50% and 400%", () => {
  assert.equal(clampZoom(25), 50);
  assert.equal(clampZoom(425), 400);
  assert.equal(clampZoom(125), 125);
});
