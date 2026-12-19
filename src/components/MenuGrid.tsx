import React, { useMemo, useState } from 'react';
import { Minus, Plus, UtensilsCrossed } from 'lucide-react';
import { CartItem, formatINR, MenuItem, resolveMenuImage } from '../types';

interface MenuGridProps {
  items: MenuItem[];
  cart: Record<string, CartItem>;
  shopIsOpen: boolean;
  onAdd: (item: MenuItem) => void;
  onRemove: (itemId: string) => void;
}

export const MenuGrid: React.FC<MenuGridProps> = ({
  items,
  cart,
  shopIsOpen,
  onAdd,
  onRemove,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const categories = useMemo(() => {
    const unique = Array.from(new Set(items.map((item) => item.category || 'Chaat')));
    return ['All', ...unique];
  }, [items]);

  const filteredItems = useMemo(() => {
    const sorted = [...items].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
    if (selectedCategory === 'All') return sorted;
    return sorted.filter((item) => (item.category || 'Chaat') === selectedCategory);
  }, [items, selectedCategory]);

  return (
    <section aria-labelledby="menu-heading" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="menu-heading" className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            Fresh Chaat Menu
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {items.length} signature items prepared fresh with house chutneys.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter menu by category"
          className="inline-flex items-center gap-1 rounded-xl bg-stone-200/70 p-1 self-start"
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-stone-700">No items available in this category right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const qty = cart[item.id]?.quantity ?? 0;
            const imgSrc = resolveMenuImage(item.name, item.imageUrl);
            const hasImgError = failedImages[item.id];
            const canOrder = shopIsOpen && item.isAvailable;

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                  {!hasImgError ? (
                    <img
                      src={imgSrc}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className={`h-full w-full object-cover transition-transform duration-300 ${
                        !item.isAvailable ? 'grayscale opacity-65' : ''
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 p-4 text-stone-500">
                      <UtensilsCrossed className="h-8 w-8 text-red-800/70" />
                      <span className="mt-2 text-xs font-medium text-stone-700">{item.name}</span>
                    </div>
                  )}

                  {!item.isAvailable && (
                    <div className="absolute inset-0 flex items-center justify-center bg-stone-950/45">
                      <span className="rounded-lg bg-stone-900/90 px-3 py-1.5 text-xs font-semibold text-white">
                        Sold Out Today
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span
                        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-emerald-700"
                        aria-label="Vegetarian"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" />
                      </span>
                      <span>{item.category || 'Chaat'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.isAvailable ? 'Available' : 'Unavailable'}</span>
                    </div>

                    <div className="mt-1.5 flex items-baseline justify-between gap-3">
                      <h3 className="text-base font-semibold text-stone-900 leading-snug">
                        {item.name}
                      </h3>
                      <span className="font-mono text-base font-semibold tabular-nums text-stone-900 shrink-0">
                        {formatINR(item.price)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm text-stone-600 leading-relaxed line-clamp-2">
                      {item.description || 'Prepared fresh to order with Delhi Chaat spice blend.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={!canOrder}
                        onClick={() => onAdd(item)}
                        className={`min-h-[44px] w-full rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                          canOrder
                            ? 'bg-red-800 text-white hover:bg-red-900 active:scale-[0.99]'
                            : 'bg-stone-100 text-stone-400 cursor-not-allowed'
                        }`}
                      >
                        {!shopIsOpen
                          ? 'Shop Closed'
                          : !item.isAvailable
                          ? 'Unavailable'
                          : 'Add to Cart'}
                      </button>
                    ) : (
                      <div className="flex w-full items-center justify-between rounded-xl border border-red-800/20 bg-red-50/60 p-1">
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          aria-label={`Remove one ${item.name}`}
                          className="inline-flex min-h-[40px] min-w-[44px] items-center justify-center rounded-lg bg-white text-red-900 shadow-xs hover:bg-red-100 transition-colors"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="font-mono text-sm font-semibold tabular-nums text-red-950">
                          {qty} in cart
                        </span>
                        <button
                          type="button"
                          disabled={!canOrder}
                          onClick={() => onAdd(item)}
                          aria-label={`Add one more ${item.name}`}
                          className="inline-flex min-h-[40px] min-w-[44px] items-center justify-center rounded-lg bg-red-800 text-white hover:bg-red-900 transition-colors disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
