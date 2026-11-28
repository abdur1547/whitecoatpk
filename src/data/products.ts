import rawProducts from './products.json';

export type CoatSize = string;

export interface ProductSale {
  enabled?: boolean;
  price: number;
  label?: string;
}

export interface ProductVariant {
  id: string;
  code: string;
  name: string;
  price?: number;
  sale?: ProductSale | null;
  sizes?: CoatSize[];
  pictures?: string[];
}

export interface CoatProduct {
  id: string;
  code: string;
  slug?: string;
  title: string;
  description: string;
  sizes: CoatSize[];
  price: number;
  sale?: ProductSale | null;
  pictures: string[];
  variants?: ProductVariant[];
}

export const HERO_MEDIA = {
  desktopImage: '/images/hero/hero-desktop.jpg',
  mobileImage: '/images/hero/hero-mobile.jpg',
  alt: 'Medical professionals wearing tailored clinical apparel',
};

export const PRODUCTS: CoatProduct[] = rawProducts as CoatProduct[];

export function getProductSlug(product: CoatProduct): string {
  return product.slug?.trim() || product.code.toLowerCase();
}

export function getProductHref(product: CoatProduct): string {
  return `/products/${getProductSlug(product)}`;
}

export function getEffectivePricing(
  basePrice: number,
  sale?: ProductSale | null
): {
  isOnSale: boolean;
  originalPrice: number;
  effectivePrice: number;
  saleLabel: string;
} {
  const isOnSale =
    Boolean(sale) &&
    sale?.enabled !== false &&
    typeof sale?.price === 'number' &&
    sale.price >= 0 &&
    sale.price < basePrice;

  return {
    isOnSale,
    originalPrice: basePrice,
    effectivePrice: isOnSale && sale ? sale.price : basePrice,
    saleLabel: sale?.label?.trim() || 'Sale',
  };
}

/**
 * Resolves pricing for a product (and optional selected variant).
 * If `product.sale?.enabled === false`, sale pricing is disabled across the product.
 */
export function resolveProductPricing(
  product: Pick<CoatProduct, 'price' | 'sale'>,
  variant?: Pick<ProductVariant, 'price' | 'sale'> | null
) {
  const basePrice = variant?.price ?? product.price;

  if (product.sale && product.sale.enabled === false) {
    return getEffectivePricing(basePrice, null);
  }

  const activeSale =
    variant && variant.sale !== undefined ? variant.sale : product.sale;

  return getEffectivePricing(basePrice, activeSale);
}

export function formatPKR(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-PK')}`;
}
