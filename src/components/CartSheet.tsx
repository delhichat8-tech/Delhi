import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Banknote,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CartItem,
  formatINR,
  PaymentMethod,
  ShopSettings,
} from '../types';

interface CartSheetProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  shopSettings: ShopSettings;
  user: User | null;
  onSignIn: () => Promise<void>;
  onAdd: (item: CartItem['item']) => void;
  onRemove: (itemId: string) => void;
  onClearCart: () => void;
  onOrderPlaced: (orderId: string) => void;
}

export const CartSheet: React.FC<CartSheetProps> = ({
  isOpen,
  onClose,
  cartItems,
  shopSettings,
  user,
  onSignIn,
  onAdd,
  onRemove,
  onClearCart,
  onOrderPlaced,
}) => {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiTransactionId, setUpiTransactionId] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
  }, [user?.displayName, customerName]);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce(
    (sum, entry) => sum + entry.item.price * entry.quantity,
    0
  );
  const deliveryFee = cartItems.length > 0 ? Number(shopSettings.deliveryFee || 0) : 0;
  const totalAmount = subtotal + deliveryFee;

  const upiId = (shopSettings.upiId || 'delhichat8@okicici').trim();
  const upiPayLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    shopSettings.upiName || shopSettings.shopName || 'Delhi Chaat'
  )}&am=${totalAmount}&cu=INR&tn=${encodeURIComponent('Delhi Chaat Order')}`;

  const captureGPS = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('Location services are unavailable in this browser. Enter your address below.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setCustomerLat(lat);
        setCustomerLng(lng);

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { headers: { Accept: 'application/json' } }
          );
          if (response.ok) {
            const data = (await response.json()) as { display_name?: string };
            if (data.display_name && !customerAddress.trim()) {
              setCustomerAddress(data.display_name);
            }
          }
        } catch {
          if (!customerAddress.trim()) {
            setCustomerAddress(`GPS Pin (${lat}, ${lng})`);
          }
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Please enable GPS or type your full delivery address.');
        } else {
          setGpsError('Unable to detect GPS coordinates right now. Please enter your delivery address.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!shopSettings.isOpen) {
      setFormError('Delhi Chaat is currently closed for orders.');
      return;
    }
    if (cartItems.length === 0) {
      setFormError('Your cart is empty.');
      return;
    }
    if (!user) {
      setFormError('Please sign in with Google first to place and track your order.');
      return;
    }
    if (!customerName.trim()) {
      setFormError('Please enter your name.');
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 8) {
      setFormError('Please enter a valid contact phone number.');
      return;
    }
    if (!customerAddress.trim()) {
      setFormError('Please enter your delivery address or capture your GPS location.');
      return;
    }
    if (paymentMethod === 'UPI' && upiTransactionId.trim().length < 6) {
      setFormError('Please enter your UPI Transaction / UTR reference ID (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const orderPayload = {
        customerId: user.uid,
        userId: user.uid,
        customerName: customerName.trim().slice(0, 120),
        customerEmail: (user.email || '').slice(0, 160),
        customerPhone: customerPhone.trim().slice(0, 30),
        customerLat: customerLat,
        customerLng: customerLng,
        customerAddress: customerAddress.trim().slice(0, 400),
        items: cartItems.map((entry) => ({
          itemId: entry.item.id,
          name: entry.item.name,
          price: Number(entry.item.price),
          quantity: entry.quantity,
          subtotal: Number(entry.item.price) * entry.quantity,
        })),
        totalAmount,
        paymentMethod,
        paymentStatus: paymentMethod === 'UPI' ? 'pending_verification' : 'pending',
        upiTransactionId: paymentMethod === 'UPI' ? upiTransactionId.trim().slice(0, 80) : '',
        status: 'pending',
        notes: notes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, 'orders'), orderPayload);
      onClearCart();
      setUpiTransactionId('');
      setNotes('');
      onOrderPlaced(docRef.id);
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
        handleFirestoreError(error, OperationType.CREATE, 'orders');
      }
      setFormError(
        error instanceof Error ? error.message : 'Failed to place order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-sheet-title"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-stone-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4 pt-safe">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-red-800" />
            <h2 id="cart-sheet-title" className="font-display text-xl font-semibold text-stone-900">
              Your Order
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cart"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {cartItems.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
              <ShoppingBag className="mx-auto h-10 w-10 text-stone-300" />
              <h3 className="mt-3 text-base font-semibold text-stone-900">Your cart is empty</h3>
              <p className="mt-1 text-sm text-stone-600">
                Add Samosa Chaat, Tikki Chaat, Dahi Wada, or chilled Pani from the menu to get started.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 min-h-[44px] rounded-xl bg-red-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-900"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-6">
              {/* Cart Items */}
              <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
                {cartItems.map(({ item, quantity }) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-stone-900 truncate">{item.name}</p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-stone-500">
                        {formatINR(item.price)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        aria-label={`Decrease ${item.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums text-stone-900">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAdd(item)}
                        aria-label={`Increase ${item.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="w-16 text-right font-mono text-sm font-semibold tabular-nums text-stone-900 shrink-0">
                      {formatINR(item.price * quantity)}
                    </div>
                  </div>
                ))}

                <div className="bg-stone-50/70 px-4 py-3 space-y-1.5 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>Items Subtotal</span>
                    <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
                  </div>
                  {deliveryFee > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>Delivery Fee</span>
                      <span className="font-mono tabular-nums">{formatINR(deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-stone-200 font-semibold text-stone-900 text-base">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums">{formatINR(totalAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Delivery Details & GPS Capture */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-stone-900">Delivery Location</h3>
                  <button
                    type="button"
                    onClick={captureGPS}
                    disabled={gpsLoading}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {gpsLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Crosshair className="h-3.5 w-3.5" />
                    )}
                    <span>{gpsLoading ? 'Locating...' : 'Capture GPS'}</span>
                  </button>
                </div>

                {customerLat !== null && customerLng !== null && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="font-mono truncate tabular-nums">
                        GPS: {customerLat}, {customerLng}
                      </span>
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${customerLat},${customerLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline shrink-0"
                    >
                      <span>View</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {gpsError && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    {gpsError}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="checkout-name" className="block text-xs font-medium text-stone-700 mb-1">
                      Full Name
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-phone" className="block text-xs font-medium text-stone-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      required
                      maxLength={20}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-medium text-stone-700 mb-1">
                    Delivery Address & Landmark
                  </label>
                  <textarea
                    id="checkout-address"
                    required
                    rows={2}
                    maxLength={400}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="House / Flat no., Street, Nearby landmark (or tap Capture GPS)"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="checkout-notes" className="block text-xs font-medium text-stone-700 mb-1">
                    Spice / Chutney Note (optional)
                  </label>
                  <input
                    id="checkout-notes"
                    type="text"
                    maxLength={300}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Extra spicy green chutney, less sweet"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                  />
                </div>
              </div>

              {/* Payment Method: UPI or Cash */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
                <h3 className="text-base font-semibold text-stone-900">Payment Method</h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'UPI'
                        ? 'border-red-800 bg-red-50 text-red-900'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <Smartphone className="h-4 w-4" />
                    <span>Pay via UPI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Cash')}
                    className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'Cash'
                        ? 'border-red-800 bg-red-50 text-red-900'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <Banknote className="h-4 w-4" />
                    <span>Cash on Delivery</span>
                  </button>
                </div>

                {paymentMethod === 'UPI' ? (
                  <div className="space-y-3 rounded-xl bg-stone-50 border border-stone-200 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-stone-500">Pay to Delhi Chaat UPI ID</p>
                        <p className="font-mono text-sm font-semibold text-stone-900 truncate">
                          {upiId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 shrink-0"
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <a
                      href={upiPayLink}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-800/30 bg-white px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-50 transition-colors"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>Open UPI App to Pay {formatINR(totalAmount)}</span>
                    </a>

                    <div>
                      <label htmlFor="upi-txn-id" className="block text-xs font-medium text-stone-700 mb-1">
                        UPI Transaction / UTR Reference ID
                      </label>
                      <input
                        id="upi-txn-id"
                        type="text"
                        required
                        maxLength={80}
                        value={upiTransactionId}
                        onChange={(e) => setUpiTransactionId(e.target.value)}
                        placeholder="e.g., 432198765432"
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 font-mono text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-stone-500">
                        Enter the 12-digit UTR / Transaction ID after completing payment. The owner verifies it before dispatch.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-stone-600 rounded-xl bg-stone-50 border border-stone-200 px-3.5 py-3">
                    Pay {formatINR(totalAmount)} in cash when your Delhi Chaat order arrives.
                  </p>
                )}
              </div>

              {formError && (
                <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
                  {formError}
                </div>
              )}
            </form>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="border-t border-stone-200 bg-white p-4 pb-safe">
            {!user ? (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="min-h-[48px] w-full rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white hover:bg-stone-800 transition-colors"
              >
                Sign in with Google to Place Order · {formatINR(totalAmount)}
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting || !shopSettings.isOpen}
                className="min-h-[48px] w-full flex items-center justify-center gap-2 rounded-xl bg-red-800 px-4 py-3 text-sm font-semibold text-white hover:bg-red-900 transition-colors disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {!shopSettings.isOpen
                    ? 'Store Currently Closed'
                    : submitting
                    ? 'Placing Order...'
                    : `Place Order · ${formatINR(totalAmount)}`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
