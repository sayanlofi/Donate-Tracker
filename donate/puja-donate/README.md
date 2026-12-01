# puja-donate

A free, open-source donation page for pujas, clubs and small communities.

**Flow:** donor enters name + email or WhatsApp number, verifies an OTP, then the UPI ID is revealed (it is never in the frontend code). After paying, the donor submits the UTR. An admin approves it, and a PDF receipt is sent automatically to the same email or WhatsApp number. Approved, non-anonymous donors appear on a public donor wall.

## Setup
1. Install Node.js 18+.
2. `npm install`
3. Copy `.env.example` to `.env` and fill it in (UPI ID, admin password, SMTP). With no SMTP set, OTPs print in the console for testing.
4. Edit `config.json` with your committee name.
5. `npm start`, then open `http://localhost:3000`. Admin page: `/admin.html`.

## WhatsApp (optional)
Uses the Meta WhatsApp Cloud API. You need a Meta business account, a phone number, and two approved message templates (see `.env.example`). WhatsApp messages may cost money, and Meta's pricing and approval rules change, so check their docs. Without WhatsApp set up, email works on its own, and WhatsApp OTPs/receipts just print in the console. The WhatsApp code path was written from Meta's documented API and has not been tested against a live account.
10-digit numbers are assumed to be Indian (+91).

## Be honest about the limits
- Bank payments cannot be confirmed automatically for free. Here an admin checks the bank statement and approves each UTR.
- For shops or a very large puja, a payment gateway (e.g. Razorpay, Cashfree) charges a small fee (~2%) but confirms payments instantly and reliably. Adding one is a good first contribution.
- Receipts are acknowledgements, not tax-exemption certificates.
- Data is stored in `data/db.json`. Back it up, and never commit `.env` or `data/`.

## Free hosting
Any Node host works (Render, Railway, a spare PC). Free-tier limits change, so check them. Use HTTPS in production.

## License
MIT
