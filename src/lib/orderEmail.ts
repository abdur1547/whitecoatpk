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

export interface OrderEmailPayload {
  adminEmail: string;
  gmail: GmailCredentials;
  emailJs?: EmailJsCredentials;
  orderId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  orderNotes: string;
  items: CartItem[];
  totalAmount: number;
  placedAt: string;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: 'gmail-api' | 'emailjs' | 'none';
  error?: string;
}

export function formatOrderLines(items: CartItem[]): string {
  return items
    .map((item, index) => {
      const variantPart = item.variantName ? ` | Variant: ${item.variantName}` : '';
      const salePart =
        item.originalPrice && item.originalPrice > item.price
          ? ` (Sale from ${formatPKR(item.originalPrice)} to ${formatPKR(item.price)})`
          : ` (${formatPKR(item.price)} each)`;
      const uuidPart = item.variantId
        ? `UUID: ${item.id} | Variant UUID: ${item.variantId}`
        : `UUID: ${item.id}`;

      return `${index + 1}. ${item.title} | Code: ${item.code}${variantPart} | Size: ${item.size} | Qty: ${item.quantity}${salePart} — Line Total: ${formatPKR(
        item.price * item.quantity
      )}\n   ${uuidPart}`;
    })
    .join('\n');
}

export function compileOrderEmailBody(payload: OrderEmailPayload): string {
  return [
    `NEW CASH ON DELIVERY ORDER — WHITECOAT`,
    `========================================`,
    `Order Reference: ${payload.orderId}`,
    `Placed At: ${payload.placedAt}`,
    ``,
    `CUSTOMER DETAILS`,
    `Name: ${payload.customerName}`,
    `Phone: ${payload.customerPhone || 'Not provided'}`,
    `Delivery Address: ${payload.deliveryAddress}`,
    `Order Notes: ${payload.orderNotes || 'None'}`,
    ``,
    `ITEMS ORDERED`,
    formatOrderLines(payload.items),
    ``,
    `Payment Method: Cash on Delivery (COD)`,
    `Total Payable: ${formatPKR(payload.totalAmount)}`,
  ].join('\n');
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

function compileRawMimeEmail(payload: OrderEmailPayload): string {
  const subject = `New COD Order ${payload.orderId} — ${payload.customerName}`;
  const encodedSubject = `=?UTF-8?B?${btoa(
    String.fromCharCode(...new TextEncoder().encode(subject))
  )}?=`;

  const rawMessage = [
    `From: WhiteCoat Orders <${payload.gmail.user}>`,
    `To: ${payload.adminEmail}`,
    `Subject: ${encodedSubject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    compileOrderEmailBody(payload),
  ].join('\r\n');

  return encodeBase64Url(rawMessage);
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

async function sendViaGmailApi(payload: OrderEmailPayload): Promise<void> {
  const accessToken = await fetchGmailAccessToken(payload.gmail);
  const raw = compileRawMimeEmail(payload);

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

async function sendViaEmailJs(payload: OrderEmailPayload): Promise<void> {
  if (!payload.emailJs) return;
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: payload.emailJs.serviceId,
      template_id: payload.emailJs.templateId,
      user_id: payload.emailJs.publicKey,
      template_params: {
        to_email: payload.adminEmail,
        order_id: payload.orderId,
        customer_name: payload.customerName,
        customer_phone: payload.customerPhone || 'Not provided',
        delivery_address: payload.deliveryAddress,
        order_notes: payload.orderNotes || 'None',
        order_items: formatOrderLines(payload.items),
        total_amount: formatPKR(payload.totalAmount),
        payment_method: 'Cash on Delivery (COD)',
        placed_at: payload.placedAt,
        message: compileOrderEmailBody(payload),
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `EmailJS error (HTTP ${res.status})`);
  }
}

/**
 * Compiles the order email in browser JS (including product UUIDs and readable codes)
 * and dispatches it via Gmail OAuth2 REST API (or EmailJS) using ENV credentials.
 */
export async function sendAdminOrderEmail(
  payload: OrderEmailPayload
): Promise<EmailDispatchResult> {
  const recipient = payload.adminEmail.trim();
  if (!recipient) {
    return {
      sent: false,
      provider: 'none',
      error: 'PUBLIC_ADMIN_EMAIL is not configured in .env.',
    };
  }

  const hasGmailCreds =
    Boolean(payload.gmail.user.trim()) &&
    Boolean(payload.gmail.clientId.trim()) &&
    Boolean(payload.gmail.clientSecret.trim()) &&
    Boolean(payload.gmail.refreshToken.trim());

  if (hasGmailCreds) {
    try {
      await sendViaGmailApi(payload);
      return { sent: true, provider: 'gmail-api' };
    } catch (err) {
      return {
        sent: false,
        provider: 'gmail-api',
        error:
          err instanceof Error
            ? err.message
            : 'Failed to send email via Gmail API.',
      };
    }
  }

  const hasEmailJs =
    Boolean(payload.emailJs?.serviceId.trim()) &&
    Boolean(payload.emailJs?.templateId.trim()) &&
    Boolean(payload.emailJs?.publicKey.trim());

  if (hasEmailJs) {
    try {
      await sendViaEmailJs(payload);
      return { sent: true, provider: 'emailjs' };
    } catch (err) {
      return {
        sent: false,
        provider: 'emailjs',
        error:
          err instanceof Error ? err.message : 'Failed to send email via EmailJS.',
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
