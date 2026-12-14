# Technical Assessment 2: Register pharmacy and Billing screens (view code)

Time: 1 day. Stack: plain HTML + JavaScript modules, no build step.

## Run it
    python3 -m http.server 8000     # in this folder
    open http://localhost:8000/index.html and http://localhost:8000/billing.html
Node 18+ is only needed if you write tests (`node --test`).

## About the code
This is a small slice of the staff-side app with two screens:
- Register pharmacy (index.html): the form, its validation rules, the status chip, the "Still missing" panel and the file viewer.
- Billing and payment (billing.html): adding medicines to a bill, discount, payment, dosage schedule and invoice.
It was based on a working version, and a few things have been changed.

## Goal 1: Register pharmacy
1. Four tabs: Pharmacy, Owner, Documents, Subscription. Tabs can be opened in any order.
2. Pharmacy: Address line 1 is required, Address line 2 is optional. Latitude and longitude are read from the Google Maps link.
3. Owner: mobile is exactly 10 digits and starts with 9.
4. Documents: JPG, PNG or PDF up to 5 MB. A document missing a file does not block registering. It only changes the status:
   DDA licence and PAN/VAT files both uploaded = Pending Verification, otherwise Lead.
5. Subscription: Trial or Paid. Paid uses a typed number of months. The amount is plan price x months. The system stores billing in days (30 days per month).
   Override needs a manual amount and a reason. Notes: up to 100 words.
6. Errors: shown inline under the field. A red dot appears on a tab with errors. After pressing Continue or Register, untouched required fields show their errors too.
7. "Still missing" panel: lists missing required fields by tab. Clicking one opens that tab and focuses the field. Shows "Ready to register" when nothing is missing.
8. File viewer: zoom 50% to 400%, step 25%, Fit button, keyboard +, - and 0, Esc closes and focus returns to the View button.

## Goal 2: Billing and payment
1. Each medicine line shows manufacturer and expiry date. A batch can be sold up to and including its expiry date, not after. Controlled medicines cannot be sold. Quantity is a whole number, 1 or more, and cannot be more than stock (selling the last unit is allowed).
2. Discount is a percentage from 0 to 100. Amounts are rounded to 2 decimals (paisa are never dropped).
3. Prescription medicines need "Prescription checked" before the sale can be confirmed.
4. Payment methods:
   - Cash: amount received must cover the total. Show the change.
   - Fonepay QR: a transaction reference is required.
   - Credit: customer name and a valid phone (10 digits, starts with 9) are required. "Paid now" is between 0 and the total. Status is Paid, Partial or Unpaid. Show the balance due.
5. Confirming a sale deducts stock. It is all-or-nothing: if any line cannot be fulfilled, no stock changes. The caller's stock data is not edited in place.
6. After confirming, a dosage schedule (frequency and days, 1 or more) is required for EVERY medicine. The invoice can print only when all are done.

## What to do
1. Explain the code (max 3 pages): what each file, function and part of the screens does, and how data moves from a user action to the screen and to the final payload or invoice.
2. Review it against Goal 1 and Goal 2. Find everything that does not match, and for each one explain the cause, the impact and your fix.
3. Fix the code.
4. Add tests for what you fixed.
5. Write a short note: what you think about this task and the code, and what you would improve next.

## Send back
- The fixed code (zip)
- One document (Word, PDF or Markdown) containing items 1, 2 and 5
- If you used AI tools, say which and for what. In the final call you will walk us through your changes and explain them without help.
