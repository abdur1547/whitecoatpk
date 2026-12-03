/**
 * Loads the product catalog from a CSV file, in the browser, at page load.
 *
 * Source: `PUBLIC_PRODUCTS_CSV_URL` env var. It must be a URL the browser is
 * allowed to read from another site (CORS), e.g. a Google Sheet published with
 * File → Share → Publish to web → CSV. Plain Google Drive file links are blocked
 * by the browser. There is no local fallback: without this variable the
 * site shows its "couldn't load products" message.
 *
 * CSV columns (header row required, order does not matter):
 *   id, code, parent_code, slug, title, description, sizes, price,
 *   sale_price, sale_label, sale_enabled, pictures
 *
 * - `sizes` and `pictures` hold several values separated by `|`.
 * - `pictures` are full image URLs; Google Drive share links are converted.
 * - A row whose `parent_code` is set is a variant of the product with that
 *   `code`; its `title` is used as the variant name, and empty sizes/pictures/
 *   price fall back to the parent product.
 */
import { parseCsvRecords } from './csv';
import { toCsvDownloadUrl, toImageUrl } from './googleDrive';
import { getProductSlug, type CoatProduct, type ProductSale, type ProductVariant } from '../data/products';

const CSV_URL = (import.meta.env.PUBLIC_PRODUCTS_CSV_URL ?? '').trim();

async function loadCsvText(): Promise<string> {
  if (!CSV_URL) {
    throw new Error('PUBLIC_PRODUCTS_CSV_URL is not set, so there is no product catalog to load.');
  }

  const downloadUrl = toCsvDownloadUrl(CSV_URL);
  let response: Response;
  try {
    response = await fetch(downloadUrl);
  } catch (err) {
    // A network error here is almost always the browser blocking a site
    // that does not allow cross-site reads (e.g. a plain Google Drive link).
    throw new Error(
      `Could not read the products CSV. If it is a Google Drive file link, publish it as a ` +
        `Google Sheet instead (File → Share → Publish to web → CSV). URL: ${downloadUrl}`,
      { cause: err }
    );
  }
  if (!response.ok) {
    throw new Error(`Products CSV request failed (${response.status}): ${downloadUrl}`);
  }

  const text = await response.text();
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error(
      `The products CSV link returned a web page instead of CSV. Check that it is published/shared publicly. URL: ${downloadUrl}`
    );
  }
  return text;
}

const splitList = (value: string) =>
  value
    .split('|')
    .map((v) => v.trim())
    .filter(Boolean);

function parseNumber(value: string, field: string, rowCode: string): number | undefined {
  if (!value) return undefined;
  const num = Number(value.replace(/[,\s]/g, ''));
  if (Number.isNaN(num)) {
    throw new Error(`Invalid ${field} "${value}" for product "${rowCode}"`);
  }
  return num;
}

function parseSale(row: Record<string, string>): ProductSale | null | undefined {
  const salePrice = parseNumber(row.sale_price, 'sale_price', row.code);
  const enabledRaw = row.sale_enabled?.toLowerCase();
  const enabled =
    enabledRaw === '' || enabledRaw === undefined
      ? undefined
      : ['true', 'yes', '1', 'y'].includes(enabledRaw);

  if (salePrice === undefined) {
    // An explicit "false" with no price turns sales off for the whole product.
    return enabled === false ? { enabled: false, price: 0 } : undefined;
  }
  return {
    price: salePrice,
    ...(row.sale_label ? { label: row.sale_label } : {}),
    ...(enabled !== undefined ? { enabled } : {}),
  };
}

export function buildProducts(records: Record<string, string>[]): CoatProduct[] {
  const products: CoatProduct[] = [];
  const byCode = new Map<string, CoatProduct>();

  for (const row of records.filter((r) => !r.parent_code)) {
    if (!row.code || !row.title) {
      console.warn('[products] Skipping row without "code" or "title":', row);
      continue;
    }
    const price = parseNumber(row.price, 'price', row.code);
    if (price === undefined) {
      console.warn(`[products] Skipping "${row.code}": missing price`);
      continue;
    }
    const sale = parseSale(row);
    const product: CoatProduct = {
      id: row.id || row.code,
      code: row.code,
      ...(row.slug ? { slug: row.slug } : {}),
      title: row.title,
      description: row.description ?? '',
      sizes: splitList(row.sizes ?? ''),
      price,
      ...(sale !== undefined ? { sale } : {}),
      pictures: splitList(row.pictures ?? '').map(toImageUrl),
    };
    products.push(product);
    byCode.set(product.code, product);
  }

  for (const row of records.filter((r) => r.parent_code)) {
    const parent = byCode.get(row.parent_code);
    if (!parent) {
      console.warn(`[products] Variant "${row.code}" has unknown parent_code "${row.parent_code}"`);
      continue;
    }
    const sale = parseSale(row);
    const variant: ProductVariant = {
      id: row.id || row.code,
      code: row.code,
      name: row.title || row.code,
      ...(row.price ? { price: parseNumber(row.price, 'price', row.code) } : {}),
      ...(sale !== undefined ? { sale } : {}),
      ...(row.sizes ? { sizes: splitList(row.sizes) } : {}),
      ...(row.pictures ? { pictures: splitList(row.pictures).map(toImageUrl) } : {}),
    };
    (parent.variants ??= []).push(variant);
  }

  return products;
}

let productsPromise: Promise<CoatProduct[]> | null = null;

/** Fetches and parses the catalog once per page load. */
export function loadProducts(): Promise<CoatProduct[]> {
  productsPromise ??= loadCsvText().then((text) => buildProducts(parseCsvRecords(text)));
  return productsPromise;
}

export async function findProductBySlug(slug: string): Promise<CoatProduct | undefined> {
  const products = await loadProducts();
  const target = slug.trim().toLowerCase();
  return products.find((p) => getProductSlug(p).toLowerCase() === target);
}
