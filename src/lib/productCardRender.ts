/**
 * Browser-side rendering of product cards for the home page grid
 * (image carousel, badges, price, size swatches and Add to Cart).
 */
import { addToCart } from './cart';
import { formatPKR } from './format';
import { getProductHref, resolveProductPricing, type CoatProduct } from '../data/products';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const svg = (paths: string, cls = 'h-4 w-4') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICONS = {
  tag: (cls?: string) =>
    svg(
      '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />',
      cls
    ),
  chevronLeft: () => svg('<path d="m15 18-6-6 6-6" />'),
  chevronRight: () => svg('<path d="m9 18 6-6-6-6" />'),
};

export function saleBadgeHtml(label: string): string {
  return `<span class="inline-flex h-6 items-center gap-1.5 rounded-full bg-navy-900 px-3 text-[10px] font-medium tracking-[0.2px] text-white">${ICONS.tag(
    'w-3 h-3 shrink-0'
  )}<span>${escapeHtml(label)}</span></span>`;
}

const ACTIVE_PILL = ['bg-navy-900', 'text-white', 'border-navy-900'];
const INACTIVE_PILL = ['bg-white', 'text-navy-900', 'border-navy-900/20'];

/** Toggles the navy "selected" style on a pill button. */
export function setPillActive(btn: HTMLElement, active: boolean): void {
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  ACTIVE_PILL.forEach((c) => btn.classList.toggle(c, active));
  INACTIVE_PILL.forEach((c) => btn.classList.toggle(c, !active));
}

const NAV_BTN_CLASS =
  'carousel-nav-btn absolute top-1/2 z-20 -translate-y-1/2 inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white/95 text-navy-900 shadow-md ring-1 ring-navy-900/15 backdrop-blur-sm transition-all duration-200 hover:bg-navy-900 hover:text-white hover:scale-105 active:scale-95 cursor-pointer';

function carouselHtml(title: string, pictures: string[], href: string, overlay: string): string {
  const t = escapeHtml(title);
  const slides = pictures
    .map(
      (pic, i) =>
        `<img src="${escapeHtml(pic)}" alt="${t} — view ${i + 1}" loading="${i === 0 ? 'eager' : 'lazy'}" referrerpolicy="no-referrer" data-carousel-slide="${i}" class="absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 ${
          i === 0 ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
        }" />`
    )
    .join('');

  const controls =
    pictures.length > 1
      ? `
    <button type="button" data-carousel-prev aria-label="Previous photo of ${t}" title="Previous photo" class="${NAV_BTN_CLASS} carousel-nudge-left left-2.5">${ICONS.chevronLeft()}</button>
    <button type="button" data-carousel-next aria-label="Next photo of ${t}" title="Next photo" class="${NAV_BTN_CLASS} carousel-nudge-right right-2.5">${ICONS.chevronRight()}</button>
    <div class="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
      <div class="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 shadow-md ring-1 ring-navy-900/10 backdrop-blur-sm">
        <div class="flex items-center gap-1.5" role="group" aria-label="Photos for ${t}">
          ${pictures
            .map(
              (_, i) =>
                `<button type="button" data-carousel-dot="${i}" aria-label="View photo ${i + 1} of ${pictures.length}" aria-current="${
                  i === 0 ? 'true' : 'false'
                }" class="h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                  i === 0 ? 'w-4 bg-navy-900' : 'w-1.5 bg-navy-900/30 hover:bg-navy-900/60'
                }"></button>`
            )
            .join('')}
        </div>
        <span data-carousel-counter class="text-[11px] font-semibold tabular-nums text-navy-900">1 / ${pictures.length}</span>
        <span data-carousel-hint class="border-l border-navy-900/15 pl-2 text-[10px] font-medium tracking-[0.2px] text-navy-900/75">Use arrows</span>
      </div>
    </div>`
      : '';

  return `
  <div data-carousel class="relative w-full overflow-hidden bg-navy-900/[0.04] aspect-[321/393]">
    <a href="${escapeHtml(href)}" aria-label="View ${t} details" class="block h-full w-full">${slides}</a>
    ${overlay}
    ${controls}
  </div>`;
}

function priceTagHtml(effective: number, original: number, isOnSale: boolean): string {
  const main = `<span class="text-[15px] font-semibold tracking-[0.2px] text-navy-900">${formatPKR(effective)}</span>`;
  if (!isOnSale) return main;
  return `<div class="flex items-center justify-end gap-2">${main}<span class="text-[13px] text-navy-900/50 line-through">${formatPKR(
    original
  )}</span></div>`;
}

function sizeSwatchesHtml(sizes: string[], label: string): string {
  const defaultIdx = sizes.length === 1 ? 0 : 1;
  return `<div class="flex items-center gap-1.5" role="radiogroup" aria-label="${escapeHtml(label)}" data-size-selector>
    ${sizes
      .map((size, i) => {
        const active = i === defaultIdx;
        return `<button type="button" data-size="${escapeHtml(size)}" aria-pressed="${active}" class="size-btn w-9 h-9 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
          active ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-navy-900 border-navy-900/20 hover:border-navy-900'
        }">${escapeHtml(size)}</button>`;
      })
      .join('')}
  </div>`;
}

export function productCardHtml(product: CoatProduct): string {
  const defaultVariant = product.variants?.[0];
  const pricing = resolveProductPricing(product, defaultVariant);
  const pictures = product.pictures.filter(Boolean);
  const href = getProductHref(product);
  const variantCount = product.variants?.length ?? 0;
  const t = escapeHtml(product.title);

  const overlay = `
    <div class="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-3">
      ${pricing.isOnSale ? saleBadgeHtml(pricing.saleLabel) : '<span></span>'}
      <span class="inline-flex h-6 items-center rounded-full bg-white/90 px-2.5 text-[10px] font-medium tracking-[0.2px] text-navy-900 backdrop-blur-sm">${escapeHtml(
        product.code
      )}</span>
    </div>`;

  return `
  <article data-product-card class="product-card relative flex w-full flex-col gap-4">
    ${carouselHtml(product.title, pictures, href, overlay)}
    <div class="flex flex-col gap-3 px-0.5">
      <div class="flex items-start justify-between gap-4">
        <div>
          <a href="${escapeHtml(href)}" class="text-[16px] leading-snug font-medium tracking-[0.2px] text-navy-900 hover:underline underline-offset-4">${t}</a>
          ${variantCount > 0 ? `<p class="text-[12px] text-navy-900/60 mt-0.5">${variantCount} variant options available</p>` : ''}
        </div>
        <div class="text-right whitespace-nowrap">${priceTagHtml(pricing.effectivePrice, pricing.originalPrice, pricing.isOnSale)}</div>
      </div>
      <p class="text-[13px] leading-relaxed text-navy-900/75 line-clamp-2">${escapeHtml(product.description)}</p>
      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
        ${sizeSwatchesHtml(product.sizes, `Size for ${product.title}`)}
        <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <a href="${escapeHtml(href)}" class="inline-flex h-10 items-center justify-center rounded-full border border-navy-900/25 px-4 text-[12px] font-medium tracking-[0.2px] text-navy-900 transition-colors hover:border-navy-900">Details</a>
          <button type="button" class="add-to-cart-btn inline-flex h-10 items-center justify-center rounded-full bg-navy-900 px-5 text-[13px] font-medium tracking-[0.2px] text-white transition-colors hover:bg-navy-700 cursor-pointer">Add to Cart</button>
        </div>
      </div>
    </div>
  </article>`;
}

export function initCarousel(carousel: HTMLElement): void {
  const slides = carousel.querySelectorAll<HTMLImageElement>('[data-carousel-slide]');
  const total = slides.length;
  if (total <= 1) return;

  const dots = carousel.querySelectorAll<HTMLButtonElement>('[data-carousel-dot]');
  const counter = carousel.querySelector<HTMLElement>('[data-carousel-counter]');
  const hint = carousel.querySelector<HTMLElement>('[data-carousel-hint]');
  let activeIndex = 0;

  function goTo(index: number) {
    activeIndex = ((index % total) + total) % total;
    slides.forEach((slide, idx) => {
      const on = idx === activeIndex;
      slide.classList.toggle('opacity-100', on);
      slide.classList.toggle('z-[1]', on);
      slide.classList.toggle('opacity-0', !on);
      slide.classList.toggle('z-0', !on);
      slide.classList.toggle('pointer-events-none', !on);
    });
    dots.forEach((dot, idx) => {
      const on = idx === activeIndex;
      dot.setAttribute('aria-current', on ? 'true' : 'false');
      dot.classList.toggle('w-4', on);
      dot.classList.toggle('bg-navy-900', on);
      dot.classList.toggle('w-1.5', !on);
      dot.classList.toggle('bg-navy-900/30', !on);
      dot.classList.toggle('hover:bg-navy-900/60', !on);
    });
    if (counter) counter.textContent = `${activeIndex + 1} / ${total}`;
    if (carousel.dataset.interacted !== 'true') {
      carousel.dataset.interacted = 'true';
      hint?.classList.add('hidden');
    }
  }

  const handle = (target: () => number) => (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    goTo(target());
  };

  carousel.querySelector('[data-carousel-prev]')?.addEventListener('click', handle(() => activeIndex - 1));
  carousel.querySelector('[data-carousel-next]')?.addEventListener('click', handle(() => activeIndex + 1));
  dots.forEach((dot, idx) => dot.addEventListener('click', handle(() => idx)));
  carousel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(activeIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goTo(activeIndex + 1);
    }
  });
}

/** Wires up carousel, size swatches and Add to Cart on a rendered card. */
export function initProductCard(card: HTMLElement, product: CoatProduct): void {
  const carousel = card.querySelector<HTMLElement>('[data-carousel]');
  if (carousel) initCarousel(carousel);

  const sizeBtns = card.querySelectorAll<HTMLButtonElement>('.size-btn');
  sizeBtns.forEach((btn) =>
    btn.addEventListener('click', () => sizeBtns.forEach((b) => setPillActive(b, b === btn)))
  );

  const addBtn = card.querySelector<HTMLButtonElement>('.add-to-cart-btn');
  addBtn?.addEventListener('click', () => {
    const variant = product.variants?.[0];
    const pricing = resolveProductPricing(product, variant);
    const size =
      card.querySelector<HTMLButtonElement>('.size-btn[aria-pressed="true"]')?.dataset.size || 'M';

    addToCart(
      {
        id: product.id,
        code: variant?.code || product.code,
        title: product.title,
        variantId: variant?.id,
        variantName: variant?.name,
        size,
        price: pricing.effectivePrice,
        originalPrice: pricing.isOnSale ? pricing.originalPrice : undefined,
        image: product.pictures[0],
      },
      1
    );

    addBtn.textContent = `Added (${size}) ✓`;
    addBtn.classList.add('bg-navy-700');
    window.setTimeout(() => {
      addBtn.textContent = 'Add to Cart';
      addBtn.classList.remove('bg-navy-700');
    }, 1200);
  });
}
