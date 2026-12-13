# Orders, login, payments and tracking: how they work and what you set up

## Where an order goes

When a company presses **Send order**:

- **Now (no setup):** the order opens as a ready WhatsApp message to +971 50 375 7978 (company, TRN, emirate, phone, every item, subtotal, how they want to pay, reference number). The buyer just presses send.
- **After the order inbox setup (step 1):** the order is also saved in a Google Sheet and emailed to sanaa@runsafety.ae, even if the buyer never opens WhatsApp. The buyer sees "Order received" with the reference number and a button to also send it on WhatsApp.

How the buyer can pay (chosen at checkout):

| Choice | What happens |
|---|---|
| Cash on delivery | Nothing more to do. |
| Invoice by email | Only for logged-in buyers with a confirmed email. The order inbox emails them a **proforma** invoice (PDF) with prices from the website's own price list. The tax invoice comes with the delivery. |
| Card (online) | If you set a card payment link (step 4), the buyer gets a "Pay by card now" button. If not, they see "We send you a secure card payment link after we confirm the price", and you send one. |

Nothing is live until you push the site to GitHub and switch on GitHub Pages.

## 1. Order inbox (Google Sheet + email), about 10 minutes

1. Sign in to Google as **sanaa@runsafety.ae** and create a Google Sheet called **RUN Website Orders**.
2. **Extensions → Apps Script**. Delete what is there, paste everything from `orders/Code.gs`.
3. In Project Settings > Script properties, add `SELLER_TRN` (your company TRN) and `SELLER_BANK` (bank name, account name, IBAN). These go on the invoices; no code change needed.
4. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy, and allow the permissions (write to the sheet, send email, fetch the price list).
5. Copy the **Web app URL** (ends in `/exec`) into Pages CMS → **Contacts, delivery & company → Order inbox address**.

## 2. Login (Firebase), about 15 minutes, free

1. Go to console.firebase.google.com with the company Google account → **Add project** (e.g. `runsafety`). Google Analytics in Firebase: not needed.
2. **Build → Authentication → Get started**. Turn on **Email/Password** and **Google**.
3. **Authentication → Settings → Authorized domains**: add `runsafety.ae`. Remove `localhost` when the site is live.
4. **Authentication → Settings → User actions**: turn on **Email enumeration protection**.
5. **Project settings → General → Your apps → Web app (</>)**. Copy `apiKey`, `authDomain`, `projectId`, `appId` into Pages CMS → **Contacts, delivery & company → Login (Firebase)**.
6. **Lock the key** (console.cloud.google.com → APIs & Services → Credentials → the "Browser key"): Application restriction = **Websites**: `https://runsafety.ae/*` and `https://YOUR-PROJECT.firebaseapp.com/*`. API restriction = **Identity Toolkit API** and **Token Service API**.
7. **A second key for the order inbox**: in the same Credentials page, **Create credentials → API key**. Restrict its API to **Identity Toolkit API** only (no website restriction: the inbox runs on Google's servers). In Apps Script → **Project Settings → Script properties**, add `FIREBASE_API_KEY` = this second key. (It is kept there, not in the code.)

Apple login was not added: it needs a paid Apple Developer account ($99/year). It can be added later in the same Firebase screen.

## 3. Visitor statistics (Google Analytics 4), about 5 minutes

1. analytics.google.com → create a property for runsafety.ae → **Web data stream** → copy the **Measurement ID** (`G-...`).
2. Paste it in Pages CMS → **Contacts, delivery & company → Google Analytics 4 ID**.
3. In GA: **Admin → Data collection**: leave **Google signals off**. **Admin → Data retention**: 14 months.

The cookie banner shows on every page. Tracking starts only once the ID is set AND the visitor presses **Accept** (a choice is asked again after 12 months).
Events you will see: page views, `add_to_cart`, `begin_checkout`, `purchase` (an order sent, with its value and how they pay), `kit_to_order`, `whatsapp_click`, `login`, `sign_up`.
Monthly check: Reports → Engagement → Pages (which pages people leave), Monetization/Events (how many start checkout vs send), Tech (phone vs laptop).

## Admin dashboard (sales, orders, customers, logins, visitors)

A private back office that only your Google account can open. Setup: `orders/admin/ADMIN-SETUP.md` (kept on this computer, not in GitHub).

## 4. Card payment link (when you choose a payment company)

Create a payment link at Stripe, Telr or Network International (a link where the buyer can enter the amount, or one per invoice). Paste it in Pages CMS → **Card payment link**. For Stripe links the website adds the order reference and email automatically.

## 5. Security steps only you can do (before going live)

- **2-step login** on: the GitHub account, the Google Workspace account (sanaa@runsafety.ae), and the Firebase/Google Cloud account. Pages CMS uses your GitHub login, so GitHub 2-step covers it.
- **GitHub repository**: Settings → Pages → tick **Enforce HTTPS** (GitHub then always sends visitors to https). Settings → Actions → General → Workflow permissions: **Read repository contents** (the build asks for write itself). Settings → Branches: protect `main` (no force-push).
- **Stop domain takeover**: GitHub → your profile Settings → Pages → **Add a verified domain** → runsafety.ae (add the TXT record it shows). Don't use a wildcard (`*`) DNS record.
- **Email spoofing** (people faking emails "from" runsafety.ae): in your domain's DNS, make sure there are SPF (`v=spf1 include:_spf.google.com ~all`), DKIM (Google Admin → Apps → Gmail → Authenticate email) and DMARC (`_dmarc` TXT: `v=DMARC1; p=quarantine; rua=mailto:sanaa@runsafety.ae`) records.
- **Private notes**: `.gitignore` keeps `MARKETING-PLAN.md` and the FABLE notes out of GitHub. If the repository was already pushed with them, they are still in its history: make the repository private, or ask Claude to help remove them from the history.
- Have a lawyer read **Terms** and **Privacy** (content/legal.json, editable in Pages CMS).

Privacy: the order sheet is only visible to people you share it with. Logins are kept by Google Firebase; the website never sees a password.
