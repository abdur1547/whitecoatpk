# WhiteCoat

Static Astro + Tailwind CSS storefront for medical coats with Cash on Delivery (COD) checkout and zero backend.

## Product Catalog JSON (`src/data/products.json`)

All products are managed statically in [`src/data/products.json`](src/data/products.json) so you can add, edit, or toggle sales without changing any page or component code. Product images live inside `public/images/products/` and are referenced by path (e.g., `/images/products/apex-1.jpg`).

### JSON Shape & Field Reference

Each entry in the root JSON array follows this structure:

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` (UUID v4) | Yes | Unique UUID for the product (sent in order emails). |
| `code` | `string` | Yes | Readable unique product code/SKU (e.g., `WC-APEX-37`), displayed on cards/details and sent in order emails. |
| `slug` | `string` | Optional | URL path segment for `/products/<slug>`. Falls back to lowercased `code` if omitted. |
| `title` | `string` | Yes | Product display name. |
| `description` | `string` | Yes | Product description shown on cards and the details page. |
| `sizes` | `string[]` | Yes | Available sizes, e.g. `["S", "M", "L", "XL"]`. |
| `price` | `number` | Yes | Regular unit price (before sale) in PKR. |
| `sale` | `object \| null` | Optional | When provided with `enabled !== false` and `price < product.price`, renders a sale icon badge on cards/details and shows both before-sale and after-sale prices. |
| `sale.enabled` | `boolean` | Optional | Defaults to `true` if `sale` object is provided. Set `false` (or `sale: null`) to disable. |
| `sale.price` | `number` | Yes (when `sale` set) | Discounted after-sale price in PKR. |
| `sale.label` | `string` | Optional | Badge text next to the sale icon (defaults to `"Sale"`). |
| `pictures` | `string[]` | Yes | Array of image paths under `public/`, e.g. `["/images/products/apex-1.jpg", ...]`. Card shows `pictures[0]` (and `pictures[1]` on hover); the details page displays all pictures in a grid. |
| `variants` | `Variant[]` | Optional | Optional array of variant options rendered in the product details sidebar. Omit or set `[]` if the product has no variants. |

#### Optional `variants[]` Item Shape

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` (UUID v4) | Yes | Unique UUID for the variant (sent in order emails). |
| `code` | `string` | Yes | Readable unique variant code (e.g., `WC-APEX-37-CLN`), sent in order emails instead of the base product code when selected. |
| `name` | `string` | Yes | Variant label shown in the details sidebar and cart (e.g., `"Classic Cotton-Twill"`). |
| `price` | `number` | Optional | Overrides product `price` when this variant is selected. |
| `sale` | `object \| null` | Optional | Overrides product `sale` when this variant is selected. |
| `sizes` | `string[]` | Optional | Overrides product `sizes` when this variant is selected. |
| `pictures` | `string[]` | Optional | Overrides the details page photo grid when this variant is selected. |

### Example `src/data/products.json` Entry

```json
[
  {
    "id": "c7b3a91e-4d28-4f5a-9b1e-100000000001",
    "code": "WC-APEX-37",
    "slug": "apex-37-tailored-white-coat",
    "title": "Apex 37\" Tailored White Coat",
    "description": "Structured full-length clinical white coat...",
    "sizes": ["S", "M", "L", "XL"],
    "price": 5400,
    "sale": {
      "enabled": true,
      "price": 4800,
      "label": "Sale"
    },
    "pictures": [
      "/images/products/apex-1.jpg",
      "/images/products/apex-2.jpg",
      "/images/products/apex-3.jpg",
      "/images/products/apex-4.jpg"
    ],
    "variants": [
      {
        "id": "c7b3a91e-4d28-4f5a-9b1e-100000000101",
        "code": "WC-APEX-37-CLN",
        "name": "Classic Cotton-Twill",
        "price": 5400,
        "sale": { "enabled": true, "price": 4800, "label": "Sale" },
        "sizes": ["S", "M", "L", "XL"],
        "pictures": [
          "/images/products/apex-1.jpg",
          "/images/products/apex-2.jpg"
        ]
      }
    ]
  }
]
```

---

## Environment Configuration

Create or edit `.env` (see `.env.example`) before running `npm run build`:

```env
PUBLIC_ADMIN_EMAIL=recipient@example.com
PUBLIC_GMAIL_USER=sender@gmail.com
PUBLIC_GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
PUBLIC_GMAIL_CLIENT_SECRET=your-client-secret
PUBLIC_GMAIL_REFRESH_TOKEN=your-refresh-token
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
