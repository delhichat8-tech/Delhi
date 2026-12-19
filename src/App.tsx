import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  LogOut,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import {
  auth,
  db,
  isOwnerUser,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  CartItem,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SHOP_SETTINGS,
  extractTimestampMs,
  Feedback,
  formatINR,
  MenuItem,
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizePaymentStatus,
  Order,
  resolveMenuImage,
  ShopSettings,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MenuGrid } from './components/MenuGrid';
import { CartSheet } from './components/CartSheet';
import { OrdersView } from './components/OrdersView';
import { ReviewsView } from './components/ReviewsView';
import { OwnerPanel } from './components/OwnerPanel';

type ActiveSection = 'menu' | 'orders' | 'reviews' | 'owner';

function DelhiChaatApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeSection, setActiveSection] = useState<ActiveSection>('menu');
  const [cartOpen, setCartOpen] = useState(false);
  const [orderBannerId, setOrderBannerId] = useState<string | null>(null);

  const [shopSettings, setShopSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [feedbacksLoading, setFeedbacksLoading] = useState(true);
  const [userOrders, setUserOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [cart, setCart] = useState<Record<string, CartItem>>(() => {
    try {
      const saved = localStorage.getItem('delhi_chaat_cart_v1');
      if (saved) {
        return JSON.parse(saved) as Record<string, CartItem>;
      }
    } catch {
      // Ignore storage error
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem('delhi_chaat_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage error
    }
  }, [cart]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Subscribe to live shop_settings/delhi_chaat
  useEffect(() => {
    const ref = doc(db, 'shop_settings', 'delhi_chaat');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        setShopSettings({
          shopName: String(data.shopName || data.name || DEFAULT_SHOP_SETTINGS.shopName),
          isOpen:
            typeof data.isOpen === 'boolean'
              ? data.isOpen
              : typeof data.open === 'boolean'
              ? data.open
              : true,
          tagline: String(data.tagline || DEFAULT_SHOP_SETTINGS.tagline),
          notice: String(data.notice || data.announcement || ''),
          openHours: String(data.openHours || data.timings || DEFAULT_SHOP_SETTINGS.openHours),
          address: String(data.address || data.shopAddress || DEFAULT_SHOP_SETTINGS.address),
          phone: String(data.phone || data.contactPhone || DEFAULT_SHOP_SETTINGS.phone),
          upiId: String(data.upiId || DEFAULT_SHOP_SETTINGS.upiId),
          upiName: String(data.upiName || DEFAULT_SHOP_SETTINGS.upiName),
          deliveryFee: Number(data.deliveryFee || 0),
        });
      },
      (err) => {
        console.warn('shop_settings listener error:', err.message);
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  // Subscribe to live menu_items
  useEffect(() => {
    const q = query(collection(db, 'menu_items'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (snapshot.empty) {
          setMenuItems(DEFAULT_MENU_ITEMS);
          return;
        }
        const loaded: MenuItem[] = snapshot.docs.map((d, index) => {
          const data = d.data() as Record<string, unknown>;
          const name = String(data.name || 'Chaat Item');
          return {
            id: d.id,
            name,
            price: Number(data.price || 0),
            description: String(data.description || ''),
            category: String(data.category || 'Chaat'),
            isAvailable:
              typeof data.isAvailable === 'boolean'
                ? data.isAvailable
                : typeof data.available === 'boolean'
                ? data.available
                : true,
            isVeg: typeof data.isVeg === 'boolean' ? data.isVeg : true,
            imageUrl: resolveMenuImage(name, typeof data.imageUrl === 'string' ? data.imageUrl : ''),
            sortOrder: Number(data.sortOrder ?? data.order ?? index + 1),
          };
        });
        setMenuItems(loaded);
      },
      (err) => {
        console.warn('menu_items listener error:', err.message);
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  // Subscribe to feedbacks
  useEffect(() => {
    const q = query(collection(db, 'feedbacks'), limit(40));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Feedback[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: String(data.userId || data.customerId || ''),
            customerName: String(data.customerName || 'Guest'),
            customerEmail: String(data.customerEmail || ''),
            rating: Math.max(1, Math.min(5, Number(data.rating || 5))),
            comment: String(data.comment || ''),
            orderId: typeof data.orderId === 'string' ? data.orderId : '',
            createdAtMs: extractTimestampMs(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFeedbacks(list);
        setFeedbacksLoading(false);
      },
      (err) => {
        setFeedbacksLoading(false);
        console.warn('feedbacks listener error:', err.message);
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  // Subscribe to signed-in user's orders
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setUserOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      where('customerId', '==', user.uid),
      limit(30)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            customerId: String(data.customerId || data.userId || ''),
            userId: String(data.userId || data.customerId || ''),
            customerName: String(data.customerName || ''),
            customerEmail: String(data.customerEmail || ''),
            customerPhone: String(data.customerPhone || ''),
            customerLat:
              typeof data.customerLat === 'number' ? data.customerLat : null,
            customerLng:
              typeof data.customerLng === 'number' ? data.customerLng : null,
            customerAddress: String(data.customerAddress || ''),
            items: Array.isArray(data.items)
              ? data.items.map((item: unknown) => {
                  const row = (item || {}) as Record<string, unknown>;
                  const price = Number(row.price || 0);
                  const quantity = Number(row.quantity || 1);
                  return {
                    itemId: String(row.itemId || row.id || ''),
                    name: String(row.name || 'Item'),
                    price,
                    quantity,
                    subtotal: Number(row.subtotal ?? price * quantity),
                  };
                })
              : [],
            totalAmount: Number(data.totalAmount || 0),
            paymentMethod: normalizePaymentMethod(String(data.paymentMethod || 'Cash')),
            paymentStatus: normalizePaymentStatus(String(data.paymentStatus || 'pending')),
            upiTransactionId: String(data.upiTransactionId || ''),
            status: normalizeOrderStatus(String(data.status || 'pending')),
            notes: String(data.notes || ''),
            createdAtMs: extractTimestampMs(data.createdAt),
            updatedAtMs: extractTimestampMs(data.updatedAt),
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setUserOrders(list);
        setOrdersLoading(false);
      },
      (err) => {
        setOrdersLoading(false);
        console.warn('user orders listener error:', err.message);
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  const ownerAccess = isOwnerUser(user?.email);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.'
      );
    }
  };

  const handleAddToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          item,
          quantity: (existing?.quantity ?? 0) + 1,
        },
      };
    });
  };

  const handleRemoveFromCart = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return {
        ...prev,
        [itemId]: {
          ...existing,
          quantity: existing.quantity - 1,
        },
      };
    });
  };

  const cartItems = useMemo(() => Object.values(cart), [cart]);
  const cartCount = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartItems]
  );
  const cartTotal = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cartItems]
  );

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col">
      {/* Top Bar: 3-Zone Contract on Desktop + Compact Mobile App Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setActiveSection('menu')}
            className="font-display text-xl font-bold tracking-tight text-red-900 whitespace-nowrap shrink-0 text-left"
          >
            {shopSettings.shopName}
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600"
          >
            <button
              type="button"
              onClick={() => setActiveSection('menu')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeSection === 'menu'
                  ? 'text-stone-950 font-semibold underline decoration-red-800 decoration-2 underline-offset-8'
                  : 'hover:text-stone-950'
              }`}
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('orders')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeSection === 'orders'
                  ? 'text-stone-950 font-semibold underline decoration-red-800 decoration-2 underline-offset-8'
                  : 'hover:text-stone-950'
              }`}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('reviews')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeSection === 'reviews'
                  ? 'text-stone-950 font-semibold underline decoration-red-800 decoration-2 underline-offset-8'
                  : 'hover:text-stone-950'
              }`}
            >
              Reviews
            </button>
            {ownerAccess && (
              <button
                type="button"
                onClick={() => setActiveSection('owner')}
                className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                  activeSection === 'owner'
                    ? 'text-red-900 font-semibold underline decoration-red-800 decoration-2 underline-offset-8'
                    : 'text-red-800 hover:text-red-950'
                }`}
              >
                Owner Panel
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action + Install/Auth */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-900 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {cartCount > 0 ? `${cartCount} · ${formatINR(cartTotal)}` : 'Cart'}
              </span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={`Signed in as ${user.email || 'User'} — Tap to sign out`}
                aria-label="Sign out"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-100 shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-8">
        {authError && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            {authError}
          </div>
        )}

        {orderBannerId && (
          <div
            role="status"
            className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-950"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              <span>
                Order <strong className="font-mono">#{orderBannerId.slice(-6).toUpperCase()}</strong> placed! You can track live status below.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOrderBannerId(null)}
              className="self-end sm:self-auto text-xs font-semibold text-emerald-800 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Storefront Status & Hero Banner (shown on Menu view) */}
        {activeSection === 'menu' && (
          <section className="rounded-3xl border border-stone-200 bg-white overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-stone-600">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        shopSettings.isOpen ? 'text-emerald-800' : 'text-red-800'
                      }`}
                    >
                      <Store className="h-3.5 w-3.5" />
                      <span>{shopSettings.isOpen ? 'Open Now' : 'Currently Closed'}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-stone-400" />
                      <span>{shopSettings.openHours}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Cash &amp; UPI</span>
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-stone-900 text-balance">
                    Authentic Old Delhi Chaat, Plated Fresh to Order
                  </h1>
                  <p className="text-sm sm:text-base text-stone-600 max-w-xl leading-relaxed">
                    {shopSettings.tagline}
                  </p>

                  {shopSettings.notice && (
                    <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                      {shopSettings.notice}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#menu-heading"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-red-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-900 transition-colors whitespace-nowrap"
                  >
                    Order Chaat Now
                  </a>
                  <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                    <MapPin className="h-3.5 w-3.5 text-stone-400" />
                    <span>{shopSettings.address}</span>
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-stone-100">
                <img
                  src="/src/assets/images/samosa_chaat_1797431439976.jpg"
                  alt="Delhi Chaat signature Samosa Chaat"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </section>
        )}

        {activeSection === 'menu' && (
          <MenuGrid
            items={menuItems}
            cart={cart}
            shopIsOpen={shopSettings.isOpen}
            onAdd={handleAddToCart}
            onRemove={handleRemoveFromCart}
          />
        )}

        {activeSection === 'orders' && (
          <OrdersView
            user={user}
            orders={userOrders}
            loading={ordersLoading}
            onSignIn={handleGoogleSignIn}
            onGoToMenu={() => setActiveSection('menu')}
          />
        )}

        {activeSection === 'reviews' && (
          <ReviewsView
            user={user}
            feedbacks={feedbacks}
            userOrders={userOrders}
            loading={feedbacksLoading}
            onSignIn={handleGoogleSignIn}
          />
        )}

        {activeSection === 'owner' && ownerAccess && (
          <OwnerPanel
            shopSettings={shopSettings}
            menuItems={menuItems}
            feedbacks={feedbacks}
          />
        )}
      </main>

      {/* Desktop Footer */}
      <footer className="hidden md:block border-t border-stone-200 bg-white py-6 px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between text-xs text-stone-500">
          <span>
            {shopSettings.shopName} · {shopSettings.address} · {shopSettings.phone}
          </span>
          <span>
            {user ? `Signed in as ${user.email}` : 'Sign in with Google to track orders & reviews'}
          </span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur-md pb-safe"
      >
        <div
          className={`grid h-16 items-center ${
            ownerAccess ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveSection('menu')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'menu' ? 'text-red-800 font-semibold' : 'text-stone-500'
            }`}
          >
            <UtensilsCrossed className="h-5 w-5" />
            <span>Menu</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('orders')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'orders' ? 'text-red-800 font-semibold' : 'text-stone-500'
            }`}
          >
            <ClipboardList className="h-5 w-5" />
            <span>Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('reviews')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'reviews' ? 'text-red-800 font-semibold' : 'text-stone-500'
            }`}
          >
            <Star className="h-5 w-5" />
            <span>Reviews</span>
          </button>

          {ownerAccess && (
            <button
              type="button"
              onClick={() => setActiveSection('owner')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                activeSection === 'owner' ? 'text-red-800 font-semibold' : 'text-stone-500'
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
              <span>Owner</span>
            </button>
          )}
        </div>
      </nav>

      {/* Cart & Checkout Drawer */}
      <CartSheet
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cartItems={cartItems}
        shopSettings={shopSettings}
        user={user}
        onSignIn={handleGoogleSignIn}
        onAdd={handleAddToCart}
        onRemove={handleRemoveFromCart}
        onClearCart={() => setCart({})}
        onOrderPlaced={(id) => {
          setCartOpen(false);
          setOrderBannerId(id);
          setActiveSection('orders');
        }}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DelhiChaatApp />
    </ErrorBoundary>
  );
}
