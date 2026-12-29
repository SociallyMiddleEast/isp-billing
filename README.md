# ISP Billing

This repo holds two things:
- **The public website** (`index.html` at the root) at `https://<user>.github.io/isp-billing/`, with packages, coverage and a contact form that opens WhatsApp. Its **Staff login** button opens the app.
- **The billing app** in `app/` at `https://<user>.github.io/isp-billing/app/`.

To change the packages or villages shown on the website, edit the `PLANS` and `AREAS` lists near the bottom of `index.html`.

A web app for a local internet provider. It runs on **GitHub Pages**, and **Google Sheets** is the database.

- **Admins** see the dashboard and KPIs, manage customers and their configuration, define subscription types and packages (monthly or yearly), manage users, generate receipts, and see what each worker has collected.
- **Workers** see the receipts (only for their areas, if you assign areas), print them, and mark them as **paid**. Every payment records who collected it, when, the amount and the method.
- Works on phones (bottom tab bar) and on laptops (sidebar).

```
Browser (GitHub Pages)  ──HTTPS──▶  Google Apps Script web app  ──▶  Google Sheet
app/index.html, app/assets/*        apps-script/Code.gs + Core.gs     Users, Plans, Customers,
                                                                      Receipts, Settings, Log
```

The website holds no data and no passwords. Every request goes to your Apps Script, which checks the user's sign-in token before it reads or writes the sheet.

---

## 1. Connect your Google Sheet

### 2.1 Prepare the sheet
Open the Google Sheet that holds your users. If you don't have one yet, create a new sheet.

The app uses these tabs. `setup()` creates any tab or column that is missing, so you only need to get the **Users** tab right.

**Users** (one row per person who can sign in)

| Username | Password | Role | FullName | Phone | Areas | Active |
|---|---|---|---|---|---|---|
| admin | MyStrongPass | admin | Miguel | 03… | | TRUE |
| karim | Karim2026 | worker | Karim Haddad | 03… | Achrafieh, Badaro | TRUE |

- **Role**: `admin` or `worker`.
- **Areas** (workers only): a comma-separated list. Leave it empty to let the worker see all areas.
- **Active**: `FALSE` blocks sign-in immediately.
- **Passwords** can be typed in plain text. When a password is changed in the app, it is saved as a SHA-256 hash (`sha256:…`). For better security, have users change their password after their first sign-in.
- Header names are not case-sensitive. Extra columns you add are left alone.

> If your users are in a *different* spreadsheet, put that file's ID in `CONFIG.USERS_SPREADSHEET_ID` at the top of `Code.gs`. The ID is the long code in the URL between `/d/` and `/edit`.

### 2.2 Add the backend script
1. In the sheet, go to **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with `apps-script/Code.gs` from this repo.
3. Click **+ → Script** and name the new file `Core`. Paste the contents of `apps-script/Core.gs` into it. (`Core.gs` is identical to `app/assets/core.js`; the browser also uses it for shared helpers.)
4. Choose the function **`setup`** and click **Run**. Approve the permissions. The script then creates the missing tabs, adds the default settings and, **only if there is no admin user**, creates `admin` / `admin123`.
5. **Deploy → New deployment → ⚙ → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).

> "Anyone" only means the URL can be called. Every action except sign-in needs a valid token, and the token is signed with a secret key that stays in your script.

> **Self-updating backend.** `Code.gs` loads `apps-script/Core.gs` from this GitHub repo (cached for 10 minutes), so changes to the business rules go live without pasting code again. If GitHub can't be reached, the copy of Core.gs inside the Apps Script project is used. Run `checkVersion` in the editor to see which version is active. To turn this off, set `CORE_URL` to `''` at the top of `Code.gs`. Only give push access to this repo to people you trust: anyone who can push can change what runs on your sheet.

### 2.3 Point the website at it
Edit `app/config.js`:
```js
window.APP_CONFIG = { API_URL: 'https://script.google.com/macros/s/XXXX/exec' };
```

### 2.4 (Optional) Automatic monthly receipts
In Apps Script, run **`installMonthlyTrigger`** once. On the 1st of every month at about 06:00 it creates that month's receipts. You can turn it off with **Settings → Billing**. You can also generate receipts by hand at any time with **Receipts → Generate**.

---

## 2. Publish on GitHub Pages
1. Create a repository (for example `isp-billing`) and upload every file in this folder (keep the `app/` and `apps-script/` folders).
2. Open **Settings → Pages → Build and deployment**, set **Deploy from a branch**, choose `main` / `(root)`, and save.
3. The app will be at `https://<your-user>.github.io/isp-billing/`. On phones, use **Add to Home Screen** to open it like an app.

**When you change the backend:** after editing `Code.gs` / `Core.gs`, go to **Deploy → Manage deployments → ✏ → Version: New version → Deploy**. The URL stays the same.

---

## 3. How it works

### Settings (admin)
- **Company & receipts**: name, phone, address, currency symbol, receipt size (80 mm thermal / A5 / A4) and footer text.
- **Subscription setup**: subscription types (Fiber, Wireless…), **customer configuration fields** (PPPoE username, IP, MAC, router, VLAN, or anything else you need), areas and payment methods. Each item is a comma-separated list.
- **Packages**: name, type, speed, **monthly price** and **yearly price**.
- **Users**: add workers and admins, assign areas, reset passwords, deactivate accounts.
- **Billing**: generate receipts for a month and turn automatic billing on or off.

### Customers (admin)
Each customer has a package and a **Monthly** or **Yearly** cycle. You can set an optional **custom price**, a status (Active / Suspended / Cancelled), the configuration fields and notes. Adding a customer can create the first receipt right away. Click a customer to see their configuration and full receipt history.

### Receipts and billing periods
- **Monthly** customers get one receipt per calendar month.
- **Yearly** customers get one receipt every year, in the month they started (for example *Mar 2026 – Feb 2027*).
- Generating receipts is safe to repeat, because a customer never gets two receipts for the same period.
- Admins can change the amount on an unpaid receipt, void it, or undo a payment.

### Collecting payments (worker)
On **Receipts → Unpaid**, the worker taps **Collect**, confirms the amount and method, and can then print the receipt. The sheet records `CollectedBy`, `PaidAt`, `AmountPaid` and `Method`. If two workers try to collect the same receipt, the second one gets an "Already paid by …" message.

### Tracking workers (admin)
- **Dashboard → Collections by worker** shows each worker's payments and amount for the month, today's total, and the cash they are **holding**.
- **Collections** lets you filter by date range and worker and export to CSV. When a worker hands in cash, press **Received cash**. Their holding balance goes to zero and the receipts are marked `Settled`.

### Bill messages on WhatsApp (free)
After **Generate**, press **Send bill messages on WhatsApp**. You can also go to **Receipts → Bill messages**, which uses the current filters (for example Unpaid + December). Each tap opens WhatsApp with the message already written, and you press Send. Set the pickup day, country code and message text in **Settings → Notifications**, using the placeholders `{name} {amount} {package} {period} {pickup_date} {company} {phone} {receipt}`. Sent messages are recorded in the `NotifiedAt` / `NotifiedBy` columns of the Receipts sheet.

### Bluetooth receipt printer
Every receipt has a **Bluetooth** button that prints directly to a 58 mm or 80 mm ESC/POS thermal printer (most cheap receipt printers use ESC/POS). This works in **Chrome** on Android or a laptop, and in the free **Bluefy** browser on iPhone/iPad. Safari can't connect to Bluetooth printers. You choose the printer once per session; after that each print goes straight to it. Line width is 32 characters for 58 mm and 48 for 80 mm, taken from the receipt size setting.

### Customer accounts and online payments
- Customers log in at `/account/` (the **My account** button on the website) with their **customer number or phone** and a password.
- To give a customer access: **Customers → (customer) → Set up online account**. The app suggests a password and lets you send the login on WhatsApp.
- In their account, customers see their package, amount due and all bills. They can **pay with Whish, NEO, MyMonty or another method** you set up under **Settings → Online payments**. They send the money, tap **I've sent the payment**, and the bill shows under **Receipts → Paid online** with a notice on the dashboard. You check your account, then press **Confirm payment** or **Not received**.
- Customers' passwords are stored hashed in the `PortalPassword` column of Customers. A customer can only see their own bills.
- A **Daily usage** card is reserved on the customer dashboard for later.

### Dashboard KPIs
Active customers, new customers, monthly recurring revenue, amount billed for the month, collection rate, cash collected, total outstanding, cash held by workers, a 6-month billed-vs-collected chart, customers per package, and the latest payments.

---

## 4. Sheet reference
| Tab | Columns |
|---|---|
| Users | Username, Password, Role, FullName, Phone, Areas, Active |
| Plans | PlanID, Name, Type, Speed, MonthlyPrice, YearlyPrice, Description, Active |
| Customers | CustomerID, FullName, Phone, Area, Address, PlanID, Cycle, CustomPrice, StartDate, Status, Config (JSON), Notes, CreatedAt |
| Receipts | ReceiptID, CustomerID, CustomerName, Phone, Area, PlanName, Cycle, PeriodKey, PeriodLabel, PeriodStart, PeriodEnd, Amount, Status, CreatedAt, PaidAt, CollectedBy, CollectedByName, AmountPaid, Method, PaymentNotes, Settled, SettledAt, SettledBy |
| Settings | Key, Value |
| Log | Timestamp, User, Action, Details (an audit trail of every change) |

You can read the sheet and filter it freely. Avoid editing IDs, or the `Status` and `CollectedBy` columns, by hand.

## 5. Limits worth knowing
- Google Apps Script answers in about 1–2 seconds per action. That is fine for an office plus a few field workers.
- The app loads unpaid receipts plus about the last 14 months of history. Older receipts stay in the sheet.
- Sign-in lasts 12 hours, then the user must sign in again.


## Reseller panel (PROradius) — lines, status and daily usage

The app can read your lines from the reseller panel (pi.mobi.net.lb). It **only reads**: it never renews, cuts or changes a line.

1. Apps Script → **Project Settings → Script properties** → add `RADIUS_USER` and `RADIUS_PASS` (your reseller login). Optional: `RADIUS_URL` (default `https://pi.mobi.net.lb`).
2. Run **testRadius** once and allow access. The log shows how many lines it found.
3. Run **installRadiusTrigger** to sync every 30 minutes.

Each sync updates the **Lines** tab (one row per line) and the **Usage** tab (one row per line per day, kept 120 days). Customers are linked to lines through the `RadiusUser` column: automatically when exactly one line matches the phone number (or, failing that, the name), otherwise from the **Lines** page in the staff app. Linked customers see their status, today's usage, renewal date and a 30-day usage chart in **My account**.
