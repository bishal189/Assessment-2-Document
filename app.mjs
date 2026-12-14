import { PROVINCES, PLANS, validate, documentStatus, documentNotes, parseMapsLink, amountFor, wordCount, fileError, buildPayload } from "./rules.mjs";
import { openViewer } from "./viewer.mjs";

const TABS = [["pharmacy", "Pharmacy"], ["owner", "Owner"], ["documents", "Documents"], ["subscription", "Subscription"]];
const data = {
  pharmacy: { name: "", registeredName: "", province: "", city: "", ward: "", address1: "", address2: "", mapsLink: "" },
  owner: { name: "", phone: "", email: "", referral: "", consent: false },
  documents: { dda: { no: "", expiry: "", file: null }, pan: { no: "", file: null } },
  subscription: { startAs: "Trial", plan: "", trialDays: "30", months: "1", override: false, manualAmount: "", reason: "", notes: "" },
};
const touched = new Set();
const attemptedTabs = new Set();
const fileErrors = { dda: "", pan: "" }; // FIX: file messages are kept here and shown inline
let attemptedAll = false;
let missingHtml = "";
let current = "pharmacy";

const $ = (s, r = document) => r.querySelector(s);
const id = (path) => "f-" + path.replace(/\./g, "-");

function field(path, label, { type = "text", required = false, options = null, hint = "", placeholder = "" } = {}) {
  const control = options
    ? `<select id="${id(path)}" data-path="${path}"><option value="">Select</option>${options.map((o) => `<option>${o}</option>`).join("")}</select>`
    : `<input id="${id(path)}" data-path="${path}" type="${type}" placeholder="${placeholder}" autocomplete="off">`;
  return `<div class="field"><label for="${id(path)}">${label}${required ? ' <span class="req" aria-hidden="true">*</span>' : ""}</label>${control}${hint ? `<small>${hint}</small>` : ""}<div class="err" data-err="${path}" role="alert"></div></div>`;
}

function docCard(key, title, fields) {
  return `<section class="doc" data-doc="${key}"><h3>${title}</h3>${fields}
    <div class="file-row"><label class="btn">Choose file<input type="file" accept=".jpg,.jpeg,.png,.pdf" data-file="${key}" hidden></label>
    <span class="fname" data-fname="${key}">No file</span>
    <button type="button" class="btn" data-view="${key}" hidden>View</button>
    <button type="button" class="btn" data-remove="${key}" hidden>Remove file</button></div>
    <div class="err" data-err="documents.${key}.file"></div></section>`;
}

function build() {
  $("#tabs").innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}">${n}<span class="dot" hidden></span></button>`).join("");
  $("#pane-pharmacy").innerHTML =
    field("pharmacy.name", "Pharmacy name", { required: true }) +
    field("pharmacy.registeredName", "Registered name", { placeholder: "Same as pharmacy name" }) +
    field("pharmacy.province", "Province", { required: true, options: PROVINCES }) +
    field("pharmacy.city", "City / Municipality", { required: true }) +
    field("pharmacy.ward", "Ward", { required: true, type: "number" }) +
    field("pharmacy.address1", "Address line 1", { required: true, hint: "Street, tole or landmark" }) +
    field("pharmacy.address2", "Address line 2", { hint: "Building, floor or nearby landmark" }) +
    field("pharmacy.mapsLink", "Google Maps link", { required: true }) +
    `<p class="coords" id="coords">Latitude, longitude: not set</p>`;
  $("#pane-owner").innerHTML =
    field("owner.name", "Owner name", { required: true }) +
    field("owner.phone", "Mobile number", { required: true, type: "tel" }) +
    field("owner.email", "Email", { required: true, type: "email" }) +
    field("owner.referral", "Referral / Rep") +
    `<div class="field"><label><input type="checkbox" id="${id("owner.consent")}" data-path="owner.consent"> This mobile number and email will be used for SMS and email messages. <span class="req" aria-hidden="true">*</span></label><div class="err" data-err="owner.consent" role="alert"></div></div>`;
  $("#pane-documents").innerHTML =
    docCard("dda", "DDA Licence", field("documents.dda.no", "Licence no.") + field("documents.dda.expiry", "Expiry date", { type: "date" })) +
    docCard("pan", "PAN / VAT", field("documents.pan.no", "PAN no.", { hint: "9 digits" }) + `<p class="ro">Registered name: <b id="panName"></b></p>`);
  $("#pane-subscription").innerHTML =
    `<div class="field"><span class="lbl">Start as <span class="req">*</span></span><div class="seg"><button type="button" data-start="Trial">Trial</button><button type="button" data-start="Paid">Paid</button></div></div>` +
    field("subscription.plan", "Plan", { required: true, options: Object.keys(PLANS) }) +
    `<div data-show="Trial">${field("subscription.trialDays", "Trial days", { required: true, type: "number", hint: "Starts on the day of verification" })}</div>` +
    `<div data-show="Paid">${field("subscription.months", "Number of months", { required: true, type: "number", hint: "Billing starts on the day of verification" })}<p class="ro">Amount: <b id="amount">Select a plan</b></p></div>` +
    `<div class="field"><label><input type="checkbox" data-path="subscription.override"> Override amount</label></div>` +
    `<div data-show-override>${field("subscription.manualAmount", "Manual amount (Rs)", { required: true, type: "number" })}${field("subscription.reason", "Reason for the override", { required: true })}</div>` +
    `<div class="field"><label for="${id("subscription.notes")}">Notes</label><textarea id="${id("subscription.notes")}" data-path="subscription.notes" rows="3"></textarea><small id="wc">0 / 100 words</small><div class="err" data-err="subscription.notes"></div></div>` +
    `<p class="ro">Assigned by: <b>Staff user (auto)</b></p>`;
}

function get(path) { return path.split(".").reduce((o, k) => o[k], data); }
function set(path, v) { const ks = path.split("."); const last = ks.pop(); ks.reduce((o, k) => o[k], data)[last] = v; }
const errKey = (e) => `${e.tab}.${e.field}`;
const visible = (e) => touched.has(errKey(e)) || attemptedTabs.has(e.tab) || attemptedAll;

function refresh() {
  const errors = validate(data);
  document.querySelectorAll("[data-err]").forEach((el) => { el.textContent = ""; });
  document.querySelectorAll("[data-path]").forEach((el) => el.removeAttribute("aria-invalid"));
  errors.filter(visible).forEach((e) => {
    const el = $(`[data-err="${errKey(e)}"]`);
    if (el) el.textContent = "⚠ " + e.msg;
    const inp = document.getElementById(id(errKey(e)));
    if (inp) inp.setAttribute("aria-invalid", "true");
  });
  // FIX: show file errors under the document, not in an alert. They do not block registering.
  Object.entries(fileErrors).forEach(([k, msg]) => { if (msg) $(`[data-err="documents.${k}.file"]`).textContent = "⚠ " + msg; });
  const fileErrorCount = Object.values(fileErrors).filter(Boolean).length;
  TABS.forEach(([k, n]) => {
    const n_ = errors.filter((e) => e.tab === k && visible(e)).length + (k === "documents" ? fileErrorCount : 0);
    const b = $(`[data-tab="${k}"]`, $("#tabs"));
    $(".dot", b).hidden = n_ === 0;
    b.setAttribute("aria-label", n_ ? `${n}, ${n_} error${n_ > 1 ? "s" : ""}` : n);
    b.setAttribute("aria-selected", String(k === current));
  });
  document.querySelectorAll(".pane").forEach((p) => { p.hidden = p.id !== "pane-" + current; });
  const sub = data.subscription;
  document.querySelectorAll("[data-show]").forEach((el) => { el.hidden = el.dataset.show !== sub.startAs; });
  $("[data-show-override]").hidden = !sub.override;
  document.querySelectorAll("[data-start]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.start === sub.startAs)));
  const amt = amountFor(sub.plan, Number(sub.months) || 0);
  $("#amount").textContent = amt === null ? "Select a plan" : "Rs " + amt.toLocaleString("en-IN");
  $("#wc").textContent = `${wordCount(sub.notes)} / 100 words`;
  const ll = parseMapsLink(data.pharmacy.mapsLink);
  $("#coords").textContent = ll ? `Latitude, longitude: ${ll.lat}, ${ll.lng}` : "Latitude, longitude: not set";
  $("#panName").textContent = data.pharmacy.registeredName.trim() || data.pharmacy.name || "-";

  const status = documentStatus(data.documents);
  $("#status").textContent = "Will register as " + status;
  let html;
  if (errors.length === 0) html = `<h3>Ready to register</h3>`;
  else {
    const byTab = TABS.map(([k, n]) => [n, errors.filter((e) => e.tab === k)]).filter(([, l]) => l.length);
    html = `<h3>Still missing (${errors.length})</h3>` + byTab.map(([n, l]) => `<div class="grp"><b>${n}</b>${l.map((e) => `<button type="button" class="jump" data-jump="${errKey(e)}" data-jtab="${e.tab}">${n}: ${e.label}</button>`).join("")}</div>`).join("");
  }
  // FIX: redraw the panel only when it changed. Leaving a field calls refresh(), which replaced the
  // button in the middle of a click, so the first click on a "Still missing" item was lost.
  if (html !== missingHtml) { $("#missing").innerHTML = html; missingHtml = html; }
  const notes = documentNotes(data.documents);
  $("#notes").innerHTML = notes.map((t) => `<li>${t}</li>`).join("");
  ["dda", "pan"].forEach((k) => {
    const f = data.documents[k].file;
    $(`[data-fname="${k}"]`).textContent = f ? f.name : "No file";
    $(`[data-view="${k}"]`).hidden = !f;
    $(`[data-remove="${k}"]`).hidden = !f;
  });
}

function goTab(k, focusPath) {
  current = k; refresh();
  if (focusPath) { const el = document.getElementById(id(focusPath)); if (el) { el.scrollIntoView({ block: "center" }); el.focus(); } }
}

function register() {
  attemptedAll = true; refresh();
  const errors = validate(data);
  if (errors.length) { $("#result").textContent = ""; goTab(errors[0].tab, errKey(errors[0])); return; }
  $("#result").textContent = JSON.stringify(buildPayload(data), null, 2);
}

document.addEventListener("input", (e) => {
  const p = e.target.dataset && e.target.dataset.path;
  if (p) { set(p, e.target.type === "checkbox" ? e.target.checked : e.target.value); touched.add(p); refresh(); }
});
document.addEventListener("focusout", (e) => {
  const p = e.target.dataset && e.target.dataset.path;
  if (p) { touched.add(p); refresh(); }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset && e.target.dataset.file;
  if (!k) return;
  const f = e.target.files[0];
  if (!f) return;
  fileErrors[k] = fileError(f);
  if (fileErrors[k]) e.target.value = "";
  else data.documents[k].file = f;
  refresh();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab && b.closest("#tabs")) goTab(b.dataset.tab);
  if (b.dataset.start) { data.subscription.startAs = b.dataset.start; refresh(); }
  if (b.dataset.jump) goTab(b.dataset.jtab, b.dataset.jump);
  if (b.dataset.remove) { data.documents[b.dataset.remove].file = null; fileErrors[b.dataset.remove] = ""; $(`[data-file="${b.dataset.remove}"]`).value = ""; refresh(); }
  if (b.dataset.view) {
    const f = data.documents[b.dataset.view].file;
    openViewer([{ label: f.name, url: URL.createObjectURL(f), type: f.type }], b);
  }
  // FIX: mark the tab as attempted so its untouched required fields show their errors.
  if (b.id === "next") { attemptedTabs.add(current); const i = TABS.findIndex(([k]) => k === current); goTab(TABS[Math.min(i + 1, 3)][0]); }
  if (b.id === "back") { const i = TABS.findIndex(([k]) => k === current); goTab(TABS[Math.max(i - 1, 0)][0]); }
  if (b.id === "register") register();
});

build();
refresh();
