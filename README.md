# DBS Safety

Shop safety app for **Drawer Box Specialties** (drawer boxes, cabinets, and doors).

There is no set meeting day. Catch a department when you have time.

1. **Safety Topic** — months start empty. Tap a month to open the talks on the **right**. Choose an existing talk or drop one or more PDFs. A month can hold several talk files. **Add a file** puts another on the open month. **Remove this talk** takes that file off the month. Trash on a talk in **Choose a talk** removes it from the list permanently.
2. **Sign this sheet** — opens the roster in the same window. **Find a name** narrows the on-screen list. **Next to sign** opens the next person in that view who has not signed. Print and the PDF still include everyone. **Upload scanned sheet** files a paper sign-in for that month and topic when the crew signed on paper. That scan, and a safety topic file you drop on a month, are the safety files sent to Google Drive, under **DBS Safety / Safety Meetings / year / month**. The first send in a browser session may open a Google sign-in. **Save progress** keeps signatures on **that month only** and does not upload a generated sign-in or talk PDF. Add or remove people and the new list is the default for later months; past months stay as they were. **Email PDF** attaches the sheet. **Packet** goes back to the talk.
3. **Who’s left** — glows unsigned names on the same sign-in sheet. No extra page.

Each topic has its own running sheet for the month. Signatures stay on that list until the next month starts a clean sheet.

**Forklift** is a separate tab. File documentation, training packets, and completed sign-in sheets there. **Sign-in sheet** opens an empty forklift roster: choose each employee and department from the lists, then sign. **Save list** keeps those names for the next sheet. **Use saved list** puts them back. **Clear list** removes the names from this sheet. **Upload paper sign-in** files a scanned sheet when operators signed by hand. Documentation, training, that paper sheet, and the saved on-screen sheet go to **DBS Safety / Forklift / year / month**, in a folder for that kind of file. It does not change the monthly safety list.

## Keep records for compliance

The live Pages site stores work in this browser only. That is not a permanent archive.

After people sign, tap **Save progress**. The signatures stay on that month in this browser. **Email PDF** or **Print** makes a copy. Google Drive receives a safety topic file you upload, a safety sign-in sheet you upload by hand, and forklift documentation, training, and sign-in sheets:

```
DBS Safety/
  Safety Meetings/
    2026/
      September/
        September 2026 PPE talk.pdf
        September 2026 PPE scanned sign-in.pdf
  Forklift/
    2026/
      September/
        Documentation/
        Training/
        Sign-in sheets/
```

Adding pages to a scanned sign-in keeps the pages already on file and updates that same Drive file. Uploading the same topic file again replaces that file. The first upload in a browser session may open a Google sign-in popup for the shop Gmail.

Open a month and tap **Email this month**. The message sends from the Gmail account you sign in with. It attaches every topic file for that month, including each one saved in that month’s Drive folder, and each uploaded sign-in sheet. The first send asks Google for permission to send mail. Turn on the Gmail API in the same Google Cloud project as Drive. On the day before the month ends, if that Gmail is still signed in and an address is saved, the month sends on its own. If the app is closed that day, it sends the next time the app is opened. The address is remembered.

Do not rely on Chrome cache, Vercel cron, or clearing-site-data-safe storage for OSHA records.

### Google Drive setup (build time)

The live Pages site needs a **Web application** OAuth client ID baked into the build. There is no in-app setup screen.

1. Open [Google Cloud Console](https://console.cloud.google.com/) with the shop Gmail.
2. Enable **Google Drive API**.
3. Create an **OAuth client ID** (Web application). Authorized JavaScript origins (no path):
   - `http://127.0.0.1:43151`
   - `http://localhost:43151`
   - `https://drawerboxspecialties-ops.github.io`
4. Add the client ID to GitHub Actions secret `GOOGLE_CLIENT_ID` (the workflow sets `NEXT_PUBLIC_GOOGLE_CLIENT_ID`). For local dev, copy `.env.example` to `.env.local` and paste the same ID.

Safety files go to **DBS Safety / Safety Meetings / year / month**. Safety Meetings is folder `11E67WkJF0_hJ8xzf694FhTmGSdShd6mK`. Forklift files go to **DBS Safety / Forklift / year / month**. Do not put a client secret in this repo.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43151](http://127.0.0.1:43151).

## Operations Hub

The shop launcher is [ops-dashboard](https://drawerboxspecialties-ops.github.io/ops-dashboard/).

Create the GitHub repo as **`drawerboxspecialties-ops/dbs-safety`** and enable GitHub Pages. The workflow in `.github/workflows/github-pages.yml` publishes the app, and the hub lists Pages repos automatically.

To nest the app under the hub instead (legacy `/ops-dashboard/safety/` path):

```bash
git clone https://github.com/drawerboxspecialties-ops/ops-dashboard.git ../ops-dashboard
./scripts/publish-ops-dashboard.sh ../ops-dashboard
```

The hub auto-lists GitHub Pages repos. **Do not** also add a manual `dbs-safety` entry in `VERCEL_APPS` — that creates a duplicate card. Use `APP_EXTRA_LINKS` and `PAGE_APP_OVERRIDES` in `ops-dashboard/index.html` instead (see `scripts/ops-dashboard-card.js`).

## GitHub and Vercel

1. In Cursor, click **Create repo** and name it `dbs-safety` under **drawerboxspecialties-ops**.
2. Clone that repo on the shop computer, then `npm install` and `npm run dev`.
3. On [vercel.com/new](https://vercel.com/new), import `dbs-safety`. Framework: Next.js.

### Shared crew list and monthly topics

The shop store keeps the default employee list and a **one-topic-a-month** plan.

- Local: `data/dbs-safety-store.json`
- Vercel: add a Blob store and set `BLOB_READ_WRITE_TOKEN` so every tablet shares the same list
- Cron: on the 1st of each month (`0 15 1 * *` UTC) `/api/cron/monthly-topic` sets this month’s topic. It does not schedule a meeting date.

Optional: set `CRON_SECRET` and Vercel will send it as `Authorization: Bearer …`.

Odd months default to PPE. Even months default to material handling. Change the year plan on Meeting setup.

Add a packet from **HR** or an **AI draft** on Meeting setup: title and a PDF. Those topics join the monthly plan and the talk page. PDFs store next to the shop file locally, or in Vercel Blob when that token is set.

On sign-in, **Save progress** writes that topic’s signatures on this device so the same list is there when you open the topic again. **Move** and **Remove** (and **Restore original**) ask for the shop password. **Save as default list** writes the employee lineup to the shop store and this browser.

## Printable PDFs

Also in this repo (and in `/public` for download from the app):

- `OSHA_Safety_Meeting_PPE.pdf`
- `OSHA_Safety_Meeting_Material_Handling.pdf`
- `Safety_Meeting_Sign_In.pdf`

Reprint PDFs with:

```bash
pip install -r requirements.txt
python3 generate_safety_sheets.py
python3 generate_signin_sheet.py
```

The sign-in sheet can add or remove employees and **Save as default list**. That list stays in this browser for the next meeting. **Restore original** brings back the payroll seed in `src/lib/employees.ts` (also in `employees.csv`).
