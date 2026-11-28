import type { CoatSize } from '../data/products';

export interface CartItem {
  id: string; // Product UUID
  code: string; // Readable unique product/variant code
  title: string;
  variantId?: string;
  variantName?: string;
  size: CoatSize;
  price: number; // Effective unit price (after-sale if on sale)
  originalPrice?: number; // Before-sale unit price if on sale
  quantity: number;
  image?: string;
}

const STORAGE_KEY = 'whitecoatpk_cart_v2';
export const CART_UPDATED_EVENT = 'whitecoat:cart-updated';

export function formatPKR(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-PK')}`;
}

function getItemKey(item: Pick<CartItem, 'id' | 'code' | 'variantId' | 'size'>): string {
  return `${item.id}::${item.variantId || ''}::${item.code}::${item.size}`;
}

export function getCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail: { items } }));
}

export function addToCart(
  product: Omit<CartItem, 'quantity'>,
  qty = 1
): CartItem[] {
  const cart = getCart();
  const targetKey = getItemKey(product);
  const existing = cart.find((item) => getItemKey(item) === targetKey);

  if (existing) {
    existing.quantity += qty;
  } else {
    cart.push({ ...product, quantity: qty });
  }

  saveCart(cart);
  return cart;
}

export function updateCartItemQty(
  itemKeyTarget: Pick<CartItem, 'id' | 'code' | 'variantId' | 'size'>,
  delta: number
): CartItem[] {
  const targetKey = getItemKey(itemKeyTarget);
  const next = getCart()
    .map((item) =>
      getItemKey(item) === targetKey
        ? { ...item, quantity: item.quantity + delta }
        : item
    )
    .filter((item) => item.quantity > 0);

  saveCart(next);
  return next;
}

export function removeCartItem(
  itemKeyTarget: Pick<CartItem, 'id' | 'code' | 'variantId' | 'size'>
): CartItem[] {
  const targetKey = getItemKey(itemKeyTarget);
  const next = getCart().filter((item) => getItemKey(item) !== targetKey);
  saveCart(next);
  return next;
}

export function clearCart(): void {
  saveCart([]);
}

export function getCartCount(items: CartItem[] = getCart()): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function getCartTotal(items: CartItem[] = getCart()): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}
