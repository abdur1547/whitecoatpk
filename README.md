# WhiteCoat

Static Astro + Tailwind CSS storefront for medical coats with Cash on Delivery (COD) checkout and zero backend.

## Product Catalog (Google Sheet → CSV)

Products are not stored in this repository. The site reads them **in the browser on every page load** from a CSV whose link is set in `PUBLIC_PRODUCTS_CSV_URL`, so editing the sheet updates the site without a rebuild (Google caches the published file for about 5 minutes).

### Setting up the sheet

1. Create a Google Sheet whose first row is the column headers below.
2. **File → Share → Publish to web**, pick the products sheet and **Comma-separated values (.csv)**, then **Publish**.
3. Put the link it gives you in `.env` (and in your hosting provider's environment variables):
   ```env
   PUBLIC_PRODUCTS_CSV_URL=https://docs.google.com/spreadsheets/d/e/<ID>/pub?gid=0&single=true&output=csv
   ```

A plain Google Drive file link does not work: browsers are not allowed to read Drive files from another website. If the link is missing or cannot be read, the home page shows a "couldn't load products" message.

### Columns

| Column | Required | Description |
| :--- | :--- | :--- |
| `id` | Yes | Unique ID for the product (sent in order emails). Falls back to `code` if empty. |
| `code` | Yes | Readable unique product code/SKU (e.g. `WC-APEX-37`), shown on cards and sent in order emails. |
| `parent_code` | Optional | Leave empty for a product. Set it to a product's `code` to make this row a **variant** of that product. |
| `slug` | Optional | Product page address: `/product/?slug=<slug>`. Falls back to the lowercased `code`. Must be unique. |
| `title` | Yes | Product name (for a variant row: the variant name, e.g. `Classic Cotton-Twill`). |
| `description` | Yes | Shown on cards and the product page. |
| `sizes` | Yes | Sizes separated by `\|`, e.g. `S\|M\|L\|XL`. |
| `price` | Yes | Regular unit price in PKR. |
| `sale_price` | Optional | Discounted price in PKR. Shown as a sale when it is lower than `price`. |
| `sale_label` | Optional | Badge text (defaults to `Sale`). |
| `sale_enabled` | Optional | `false` turns the sale off without deleting `sale_price`. |
| `pictures` | Yes | Image URLs separated by `\|`. Google Drive share links are converted automatically; each file must be shared as "Anyone with the link". |

For a variant row, empty `price`, `sizes` and `pictures` fall back to the parent product's values.

> Google Drive rate-limits images loaded by other websites, so some pictures may occasionally fail to show. An image host (e.g. Cloudinary, ImageKit) is more reliable.

### Example

| id | code | parent_code | slug | title | description | sizes | price | sale_price | sale_label | sale_enabled | pictures |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| c7b3…0001 | WC-APEX-37 | | apex-37-white-coat | Apex 37" White Coat | Structured full-length… | S\|M\|L\|XL | 5400 | 4800 | Sale | | https://…/1.jpg\|https://…/2.jpg |
| c7b3…0101 | WC-APEX-37-CLN | WC-APEX-37 | | Classic Cotton-Twill | | | 5400 | | | | |

---

## Environment Configuration

Create or edit `.env` (see `.env.example`) before running `npm run build`:

```env
PUBLIC_ADMIN_EMAIL=recipient@example.com
PUBLIC_GMAIL_USER=sender@gmail.com
PUBLIC_GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
PUBLIC_GMAIL_CLIENT_SECRET=your-client-secret
PUBLIC_GMAIL_REFRESH_TOKEN=your-refresh-token
PUBLIC_PRODUCTS_CSV_URL=https://docs.google.com/spreadsheets/d/e/<ID>/pub?gid=0&single=true&output=csv
```

> Because Astro outputs a fully static site (`output: 'static'`), `PUBLIC_*` variables are embedded at build time. Whenever you update `.env`, restart `npm run dev` or re-run `npm run build`.

---

## How to Get Gmail Credentials from Google Cloud Console

Web browsers cannot connect directly to SMTP (`smtp.gmail.com:465/587`), so the checkout compiles the email in JavaScript and sends it through Google's **Gmail OAuth2 REST API**.

### Step 1: Enable the Gmail API
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → Library**.
3. Search for **Gmail API**, open it, and click **Enable**.

### Step 2: Configure the OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
2. Choose **External** as the User Type (unless you are using a Google Workspace organization account).
3. Fill in the App name (e.g., `WhiteCoat Orders`), User support email, and Developer contact email.
4. Under **Scopes** (or **Data Access**), add the scope:
   - `https://www.googleapis.com/auth/gmail.send`
5. Under **Test users**, add your sender Gmail address (`PUBLIC_GMAIL_USER`).
   - *Note: While your app is in **Testing** mode, Google expires refresh tokens after 7 days. Switch the app's publishing status to **In production** (or **Publish App**) if you want long-lived refresh tokens.*

### Step 3: Create Client ID & Client Secret
1. Go to **APIs & Services → Credentials**.
2. Click **+ Create Credentials → OAuth client ID**.
3. Select **Web application** as the Application type.
4. Under **Authorized redirect URIs**, add:
   - `https://developers.google.com/oauthplayground`
5. Click **Create**, then copy:
   - **Client ID** → `PUBLIC_GMAIL_CLIENT_ID`
   - **Client secret** → `PUBLIC_GMAIL_CLIENT_SECRET`

### Step 4: Generate `PUBLIC_GMAIL_REFRESH_TOKEN`
1. Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
2. Click the **Settings (gear icon)** in the top-right corner.
3. Check **Use your own OAuth credentials**, then paste your **OAuth Client ID** and **OAuth Client secret**.
4. In **Step 1 (Select & authorize APIs)**, paste this scope into the input box at the bottom and click **Authorize APIs**:
   - `https://www.googleapis.com/auth/gmail.send`
5. Sign in with your sender Gmail account (`PUBLIC_GMAIL_USER`) and approve access.
6. In **Step 2**, click **Exchange authorization code for tokens**.
7. Copy the **Refresh token** value and set it as `PUBLIC_GMAIL_REFRESH_TOKEN` in `.env`.

---

## Alternative: EmailJS (No Google OAuth Setup)

If you prefer connecting Gmail through [EmailJS](https://www.emailjs.com/) instead of managing Google OAuth tokens, set these in `.env`:

```env
PUBLIC_ADMIN_EMAIL=recipient@example.com
PUBLIC_EMAILJS_SERVICE_ID=your-service-id
PUBLIC_EMAILJS_TEMPLATE_ID=your-template-id
PUBLIC_EMAILJS_PUBLIC_KEY=your-public-key
```

---

## Commands

```bash
npm install
npm run dev      # Start local dev server
npm run build    # Output fully static site into ./dist
npm run preview  # Preview the static build locally
```
