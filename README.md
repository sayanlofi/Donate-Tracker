# 🙏 Donation Tracker

> A free, open-source, and secure donation page built for pujas, clubs, and small communities.

<div align="center">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![Open Source](https://badges.frapsoft.com/os/v1/open-source.svg?v=103)](https://github.com/sayanlofi)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](http://makeapullrequest.com)

</div>

## ✨ About The Project

Managing community donations shouldn't be complicated or expensive. **Donation Tracker** provides a secure, lightweight, and transparent way to collect UPI donations without exposing your UPI ID in the frontend code. 

Automate OTP verification, UTR submission, admin approval, and PDF receipt delivery via Email or WhatsApp—all while maintaining a beautiful public donor wall to celebrate your contributors.

---

## 🚀 Key Features

- 🔒 **Secure UPI Flow**: UPI ID is never exposed in the frontend code.
- 📱 **OTP Verification**: Secure donor identity via Email or WhatsApp.
- 🧾 **Automated Receipts**: PDF receipts sent automatically upon admin approval.
- 🏆 **Public Donor Wall**: Showcase approved, non-anonymous donors to build trust.
- 💸 **Zero Platform Fees**: No payment gateway cuts. 100% of the donation reaches you.
- ⚙️ **Flexible Storage**: Use Firebase Firestore for production or local `data/db.json` for testing.


---

## 🔄 How It Works

The donation flow is designed to be secure and straightforward:

1. **👤 Donor Entry**: Donor enters their Name + Email or WhatsApp number.
2. **🔐 OTP Verification**: A One-Time Password is sent to verify their contact.
3. **💳 UPI Reveal**: Upon successful verification, the UPI ID is revealed.
4. **📝 UTR Submission**: Donor makes the payment and submits the UTR (Transaction Reference Number).
5. **✅ Admin Approval**: Admin verifies the UTR against the bank statement and approves it.
6. **🧾 Receipt & Wall**: An automated PDF receipt is sent to the donor, and their name is added to the public donor wall (if not anonymous).

---

## 🛠️ Tech Stack

- **Runtime**: Node.js (18+)
- **Database**: Firebase Firestore (or local JSON fallback)
- **Messaging**: Nodemailer (SMTP) & Meta WhatsApp Cloud API (Optional)
- **Hosting**: Render, Railway, or any Node.js compatible platform


---

## ⚡ Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- npm or yarn

### Installation

**Step 1 — Clone the repository**

    git clone https://github.com/sayanlofi/donation-tracker.git
    cd donation-tracker

**Step 2 — Install dependencies**

    npm install

**Step 3 — Configure environment variables**

    cp .env.example .env

Open `.env` and fill in your details (UPI ID, admin password, SMTP credentials).

> 💡 **Tip:** With no SMTP set, OTPs and receipts print to the console for local testing.

**Step 4 — Customize your community**

Edit `config.json` with your committee name.

**Step 5 — Start the server**

    npm start

Once it's running, open the public page at `http://localhost:3000` and the admin panel at `http://localhost:3000/admin.html`.

---

## 📱 WhatsApp Integration (Optional)

Uses the **Meta WhatsApp Cloud API** for OTPs and receipts.

**You need:**
- A Meta business account
- A registered phone number
- Two approved message templates (see `.env.example`)

> ⚠️ **Heads up:** WhatsApp messages may cost money, and Meta's pricing and approval rules change — check their docs. 10‑digit numbers are assumed to be Indian (+91). Without WhatsApp configured, email works on its own, and WhatsApp OTPs/receipts just print to the console. This code path was written from Meta's documented API and has not been tested against a live account.


---

## 🔍 Transparency & Best Practices

We believe in being honest about the system's limits:

- 🏦 **Manual UTR Verification**: Bank payments cannot be confirmed automatically for free. The admin must verify each UTR against the bank statement. 
- 🏪 **Scaling Up**: For shops or large-scale events, consider integrating a payment gateway (e.g., Razorpay, Cashfree). They charge ~2% but confirm payments instantly. This is a great first contribution for developers!
- 🧾 **Receipt Purpose**: Generated receipts are *acknowledgements of payment*, not official tax-exemption certificates.
- 🛡️ **Security Warning**: Never commit `.env`, the `data/` folder, or your Firebase service account key to version control.

---

## 🌐 Free Deployment Guide (Render + Firebase)

Get your donation tracker live for free in a few steps:

1. **Firebase Setup**:
   - Create a project in the [Firebase Console](https://console.firebase.google.com/).
   - Go to **Build > Firestore Database > Create Database** (start in production mode).
   - Navigate to **Project Settings > Service Accounts > Generate new private key**.

2. **Render Setup**:
   - Create a **New Web Service** on [Render](https://render.com/) and connect your forked repository.
   - Set the Root Directory if the app is in a subfolder.
   - Build Command: `npm install`
   - Start Command: `npm start`

3. **Environment Variables**:
   - Add all variables from `.env.example` in Render's dashboard.
   - Paste the entire Firebase key JSON into the `FIREBASE_SERVICE_ACCOUNT` variable.

4. **Go Live**:
   - Open your provided `onrender.com` URL. 
   - Access the admin panel at `/admin.html`.

> ⏳ *Note: Free-tier instances sleep when idle, so the first visit may take a few seconds to wake up. Always check current free limits on Render and Firebase.*

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information.

---

<div align="center">
  <p>Made with ❤️ by <a href="https://github.com/sayanlofi">@sayanlofi</a></p>
  <p>⭐ Star this repository if you found it helpful!</p>
</div>
