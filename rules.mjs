export const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"];
export const PLANS = { "Nirogi Pulse": 1000, "Nirogi Fortress": 2500, "Nirogi Horizon": 4000 };

export function parseMapsLink(url) {
  const m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url || "");
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

// FIX: the number must start with 9 (before: any 10 digits were accepted).
export function isValidPhone(v) {
  return /^9\d{9}$/.test(v || "");
}

export function isValidEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || "");
}

// FIX: billing uses 30 days per month (before: 28, so customers lost 2 days per month).
export function monthsToDays(months) {
  return months * 30;
}

export function amountFor(plan, months) {
  if (!(plan in PLANS)) return null;
  return PLANS[plan] * months;
}

export function wordCount(text) {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

const isWhole = (v, min) => /^\d+$/.test(String(v).trim()) && Number(v) >= min;

export function validate(d) {
  const errors = [];
  const add = (tab, field, label, msg) => errors.push({ tab, field, label, msg });
  const p = d.pharmacy, o = d.owner, s = d.subscription, docs = d.documents;

  if (!p.name.trim()) add("pharmacy", "name", "Pharmacy name", "Enter the pharmacy name");
  if (!p.province) add("pharmacy", "province", "Province", "Select a province");
  if (!p.city.trim()) add("pharmacy", "city", "City / Municipality", "Enter the city or municipality");
  if (!isWhole(p.ward, 1)) add("pharmacy", "ward", "Ward", "Enter a ward number, 1 or more");
  if (!p.address1.trim()) add("pharmacy", "address1", "Address line 1", "Enter the street, tole or landmark");
  // FIX: Address line 2 is optional, so its "required" check was removed.
  if (!p.mapsLink.trim()) add("pharmacy", "mapsLink", "Google Maps link", "Paste the Google Maps link");
  else if (!parseMapsLink(p.mapsLink)) add("pharmacy", "mapsLink", "Google Maps link", "Could not read a location from this link");

  if (!o.name.trim()) add("owner", "name", "Owner name", "Enter the owner's full name");
  if (!o.phone.trim()) add("owner", "phone", "Mobile number", "Enter the mobile number");
  else if (!isValidPhone(o.phone)) add("owner", "phone", "Mobile number", "Must be 10 digits and start with 9");
  if (!o.email.trim()) add("owner", "email", "Email", "Enter the email");
  else if (!isValidEmail(o.email)) add("owner", "email", "Email", "Enter a valid email");
  if (!o.consent) add("owner", "consent", "SMS and email consent", "Consent is required");

  if (docs.pan.no && !/^\d{9}$/.test(docs.pan.no)) add("documents", "pan.no", "PAN no.", "PAN must be 9 digits");

  if (!s.plan) add("subscription", "plan", "Plan", "Select a plan");
  if (s.startAs === "Trial" && !isWhole(s.trialDays, 0)) add("subscription", "trialDays", "Trial days", "Enter 0 or more days");
  if (s.startAs === "Paid" && !isWhole(s.months, 1)) add("subscription", "months", "Number of months", "Enter a whole number, 1 or more");
  if (s.override) {
    if (!(Number(s.manualAmount) > 0)) add("subscription", "manualAmount", "Manual amount", "Enter the manual amount");
    if (!s.reason.trim()) add("subscription", "reason", "Reason for the override", "Give a reason for the override");
  }
  if (wordCount(s.notes) > 100) add("subscription", "notes", "Notes", "Notes can be at most 100 words");
  return errors;
}

// FIX: both files are needed for Pending Verification (before: || accepted just one).
export function documentStatus(docs) {
  return docs.dda.file && docs.pan.file ? "Pending Verification" : "Lead";
}

export function documentNotes(docs) {
  const notes = [];
  if (!docs.dda.file) notes.push("DDA licence file not uploaded");
  if (!docs.pan.file) notes.push("PAN / VAT file not uploaded");
  return notes;
}

// FIX: the file check now lives here and returns a message, so the screen can show it inline
// (before: app.mjs used an alert). Returns "" when the file is fine.
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export function fileError(file) {
  if (!/\.(jpe?g|png|pdf)$/i.test(file.name)) return "Use a JPG, PNG or PDF file";
  if (file.size > MAX_FILE_BYTES) return "The file must be 5 MB or smaller";
  return "";
}

// FIX: moved here from app.mjs so it can be tested, and it now includes the documents and notes
// (before: the user filled them in but they were missing from the payload).
export function buildPayload(d) {
  const s = d.subscription, docs = d.documents;
  const paid = s.startAs === "Paid";
  return {
    pharmacy: d.pharmacy,
    owner: { ...d.owner, mobile: d.owner.phone },
    coordinates: parseMapsLink(d.pharmacy.mapsLink),
    status: documentStatus(docs),
    documents: {
      dda: { no: docs.dda.no, expiry: docs.dda.expiry, fileName: docs.dda.file ? docs.dda.file.name : null },
      pan: { no: docs.pan.no, fileName: docs.pan.file ? docs.pan.file.name : null },
    },
    subscription: {
      plan: s.plan, startAs: s.startAs,
      trialDays: paid ? null : Number(s.trialDays),
      billingDays: paid ? monthsToDays(Number(s.months)) : null,
      amount: s.override ? Number(s.manualAmount) : paid ? amountFor(s.plan, Number(s.months)) : 0,
      overrideReason: s.override ? s.reason : null,
      notes: s.notes,
    },
  };
}
