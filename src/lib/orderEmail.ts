import type { CartItem } from './cart';
import { formatPKR } from './cart';

export interface GmailCredentials {
  user: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export interface EmailJsCredentials {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

export interface EmailTransport {
  gmail: GmailCredentials;
  emailJs?: EmailJsCredentials;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
  /** Extra variables forwarded to the EmailJS template (ignored by Gmail). */
  templateParams?: Record<string, string>;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: 'gmail-api' | 'emailjs' | 'none';
  error?: string;
}

export interface OrderDetails {
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  orderNotes: string;
  items: CartItem[];
  totalAmount: number;
  placedAt: string;
}

export interface OrderEmailPayload extends OrderDetails, EmailTransport {
  adminEmail: string;
}

export interface OrderEmailResults {
  admin: EmailDispatchResult;
  customer: EmailDispatchResult;
}

/* ------------------------------------------------------------------ */
/* Order email content                                                 */
/* ------------------------------------------------------------------ */

/**
 * Formats ordered items. `includeInternal` adds product/variant UUIDs, which are
 * internal identifiers meant only for the admin copy.
 */
export function formatOrderLines(items: CartItem[], includeInternal = true): string {
  return items
    .map((item, index) => {
      const variantPart = item.variantName ? ` | Variant: ${item.variantName}` : '';
      const salePart =
        item.originalPrice && item.originalPrice > item.price
          ? ` (Sale from ${formatPKR(item.originalPrice)} to ${formatPKR(item.price)})`
          : ` (${formatPKR(item.price)} each)`;
      const line = `${index + 1}. ${item.title} | Code: ${item.code}${variantPart} | Size: ${item.size} | Qty: ${item.quantity}${salePart} — Line Total: ${formatPKR(
        item.price * item.quantity
      )}`;

      if (!includeInternal) return line;

      const uuidPart = item.variantId
        ? `UUID: ${item.id} | Variant UUID: ${item.variantId}`
        : `UUID: ${item.id}`;
      return `${line}\n   ${uuidPart}`;
    })
    .join('\n');
}

export function compileAdminOrderEmailBody(order: OrderDetails): string {
  return [
    `NEW CASH ON DELIVERY ORDER — WHITECOAT`,
    `========================================`,
    `Order Reference: ${order.orderId}`,
    `Placed At: ${order.placedAt}`,
    ``,
    `CUSTOMER DETAILS`,
    `Name: ${order.customerName}`,
    `Email: ${order.customerEmail || 'Not provided'}`,
    `Phone: ${order.customerPhone || 'Not provided'}`,
    `Delivery Address: ${order.deliveryAddress}`,
    `Order Notes: ${order.orderNotes || 'None'}`,
    ``,
    `ITEMS ORDERED`,
    formatOrderLines(order.items, true),
    ``,
    `Payment Method: Cash on Delivery (COD)`,
    `Total Payable: ${formatPKR(order.totalAmount)}`,
  ].join('\n');
}

/** Customer-facing copy: no internal UUIDs or admin-only details. */
export function compileCustomerOrderEmailBody(order: OrderDetails): string {
  return [
    `Dear ${order.customerName},`,
    ``,
    `Thank you for your order with WhiteCoat! We have received it and will be in touch soon to arrange delivery.`,
    ``,
    `ORDER SUMMARY`,
    `========================================`,
    `Order Reference: ${order.orderId}`,
    `Placed At: ${order.placedAt}`,
    ``,
    `ITEMS`,
    formatOrderLines(order.items, false),
    ``,
    `Payment Method: Cash on Delivery (COD)`,
    `Total Payable: ${formatPKR(order.totalAmount)}`,
    ``,
    `DELIVERY DETAILS`,
    `Name: ${order.customerName}`,
    `Phone: ${order.customerPhone || 'Not provided'}`,
    `Delivery Address: ${order.deliveryAddress}`,
    `Order Notes: ${order.orderNotes || 'None'}`,
    ``,
    `Please keep the exact amount ready in cash when your order arrives.`,
    `If any of the details above are incorrect, simply reply to this email.`,
    ``,
    `— Team WhiteCoat`,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Generic email sending                                               */
/* ------------------------------------------------------------------ */

/** Strips CR/LF so user-supplied values can't inject extra MIME headers. */
function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function encodeMimeHeader(text: string): string {
  return `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}?=`;
}

function compileRawMimeEmail(from: string, options: SendEmailOptions): string {
  const headers = [
    `From: WhiteCoat Orders <${sanitizeHeader(from)}>`,
    `To: ${sanitizeHeader(options.to)}`,
  ];
  if (options.replyTo) headers.push(`Reply-To: ${sanitizeHeader(options.replyTo)}`);
  headers.push(
    `Subject: ${encodeMimeHeader(sanitizeHeader(options.subject))}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`
  );

  return encodeBase64Url([...headers, ``, options.body].join('\r\n'));
}

async function fetchGmailAccessToken(gmail: GmailCredentials): Promise<string> {
  const params = new URLSearchParams({
    client_id: gmail.clientId,
    client_secret: gmail.clientSecret,
    refresh_token: gmail.refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        'Failed to obtain Gmail OAuth2 access token.'
    );
  }
  return data.access_token as string;
}

async function sendViaGmailApi(
  gmail: GmailCredentials,
  options: SendEmailOptions
): Promise<void> {
  const accessToken = await fetchGmailAccessToken(gmail);
  const raw = compileRawMimeEmail(gmail.user, options);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message || `Gmail API error (HTTP ${res.status})`
    );
  }
}

async function sendViaEmailJs(
  emailJs: EmailJsCredentials,
  options: SendEmailOptions
): Promise<void> {
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: emailJs.serviceId,
      template_id: emailJs.templateId,
      user_id: emailJs.publicKey,
      template_params: {
        ...options.templateParams,
        to_email: options.to,
        reply_to: options.replyTo || '',
        subject: options.subject,
        message: options.body,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `EmailJS error (HTTP ${res.status})`);
  }
}

function hasGmailCredentials(gmail: GmailCredentials): boolean {
  return Boolean(
    gmail.user.trim() &&
      gmail.clientId.trim() &&
      gmail.clientSecret.trim() &&
      gmail.refreshToken.trim()
  );
}

function hasEmailJsCredentials(emailJs?: EmailJsCredentials): emailJs is EmailJsCredentials {
  return Boolean(
    emailJs?.serviceId.trim() && emailJs?.templateId.trim() && emailJs?.publicKey.trim()
  );
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/**
 * Sends a single plain-text email via Gmail OAuth2 REST API, falling back to
 * EmailJS when Gmail credentials aren't configured.
 */
export async function sendEmail(
  transport: EmailTransport,
  options: SendEmailOptions
): Promise<EmailDispatchResult> {
  if (!options.to.trim()) {
    return { sent: false, provider: 'none', error: 'Recipient email address is empty.' };
  }

  if (hasGmailCredentials(transport.gmail)) {
    try {
      await sendViaGmailApi(transport.gmail, options);
      return { sent: true, provider: 'gmail-api' };
    } catch (err) {
      return {
        sent: false,
        provider: 'gmail-api',
        error: errorMessage(err, 'Failed to send email via Gmail API.'),
      };
    }
  }

  if (hasEmailJsCredentials(transport.emailJs)) {
    try {
      await sendViaEmailJs(transport.emailJs, options);
      return { sent: true, provider: 'emailjs' };
    } catch (err) {
      return {
        sent: false,
        provider: 'emailjs',
        error: errorMessage(err, 'Failed to send email via EmailJS.'),
      };
    }
  }

  return {
    sent: false,
    provider: 'none',
    error:
      'Gmail credentials (PUBLIC_GMAIL_USER, PUBLIC_GMAIL_CLIENT_ID, PUBLIC_GMAIL_CLIENT_SECRET, PUBLIC_GMAIL_REFRESH_TOKEN) are not set in .env.',
  };
}

/* ------------------------------------------------------------------ */
/* Order emails                                                        */
/* ------------------------------------------------------------------ */

/**
 * Sends the order notification to the admin (full details incl. UUIDs) and a
 * confirmation to the customer (no internal identifiers), in parallel.
 */
export async function sendOrderEmails(
  payload: OrderEmailPayload
): Promise<OrderEmailResults> {
  const { adminEmail, gmail, emailJs, ...order } = payload;
  const transport: EmailTransport = { gmail, emailJs };

  const sharedParams = {
    order_id: order.orderId,
    customer_name: order.customerName,
    total_amount: formatPKR(order.totalAmount),
    payment_method: 'Cash on Delivery (COD)',
    placed_at: order.placedAt,
  };

  const adminPromise: Promise<EmailDispatchResult> = adminEmail.trim()
    ? sendEmail(transport, {
        to: adminEmail.trim(),
        replyTo: order.customerEmail || undefined,
        subject: `New COD Order ${order.orderId} — ${order.customerName}`,
        body: compileAdminOrderEmailBody(order),
        templateParams: {
          ...sharedParams,
          customer_email: order.customerEmail || 'Not provided',
          customer_phone: order.customerPhone || 'Not provided',
          delivery_address: order.deliveryAddress,
          order_notes: order.orderNotes || 'None',
          order_items: formatOrderLines(order.items, true),
        },
      })
    : Promise.resolve({
        sent: false,
        provider: 'none',
        error: 'PUBLIC_ADMIN_EMAIL is not configured in .env.',
      });

  const customerPromise: Promise<EmailDispatchResult> = order.customerEmail.trim()
    ? sendEmail(transport, {
        to: order.customerEmail.trim(),
        replyTo: adminEmail.trim() || undefined,
        subject: `Your WhiteCoat Order ${order.orderId} is Confirmed`,
        body: compileCustomerOrderEmailBody(order),
        templateParams: {
          ...sharedParams,
          customer_phone: order.customerPhone || 'Not provided',
          delivery_address: order.deliveryAddress,
          order_notes: order.orderNotes || 'None',
          order_items: formatOrderLines(order.items, false),
        },
      })
    : Promise.resolve({
        sent: false,
        provider: 'none',
        error: 'Customer email address was not provided.',
      });

  const [admin, customer] = await Promise.all([adminPromise, customerPromise]);
  return { admin, customer };
}
