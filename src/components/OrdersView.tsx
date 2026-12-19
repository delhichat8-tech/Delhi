import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  PackageCheck,
  Truck,
  Utensils,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { formatINR, Order, OrderStatus } from '../types';

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  loading: boolean;
  onSignIn: () => Promise<void>;
  onGoToMenu: () => void;
}

const PROGRESS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Placed' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'out_for_delivery', label: 'On the Way' },
  { key: 'delivered', label: 'Delivered' },
];

function getStepIndex(status: OrderStatus): number {
  const idx = PROGRESS_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

function statusDisplay(status: OrderStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'confirmed':
      return { label: 'Confirmed', colorClass: 'text-sky-800' };
    case 'preparing':
      return { label: 'Preparing Chaat', colorClass: 'text-amber-800' };
    case 'out_for_delivery':
      return { label: 'Out for Delivery', colorClass: 'text-indigo-800' };
    case 'delivered':
      return { label: 'Delivered', colorClass: 'text-emerald-800' };
    case 'cancelled':
      return { label: 'Cancelled', colorClass: 'text-red-800' };
    default:
      return { label: 'Pending Confirmation', colorClass: 'text-stone-700' };
  }
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  user,
  orders,
  loading,
  onSignIn,
  onGoToMenu,
}) => {
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const handleCancelOrder = async (orderId: string) => {
    setErrorMessage('');
    setCancellingId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setConfirmCancelId(null);
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      }
      setErrorMessage('Could not cancel this order. Please contact the shop directly.');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <section className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <Clock className="mx-auto h-10 w-10 text-stone-400" />
        <h2 className="mt-3 font-display text-2xl font-semibold text-stone-900">
          Track Your Orders
        </h2>
        <p className="mt-1.5 text-sm text-stone-600 max-w-md mx-auto">
          Sign in with Google to view live order preparation status, UPI verification, and cancel pending orders.
        </p>
        <button
          type="button"
          onClick={() => void onSignIn()}
          className="mt-5 min-h-[44px] rounded-xl bg-red-800 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-900 transition-colors"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="orders-heading" className="space-y-5">
      <div>
        <h2 id="orders-heading" className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
          Your Orders
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Live status updates from the Delhi Chaat kitchen.
        </p>
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl border border-stone-200 bg-white animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <Utensils className="mx-auto h-10 w-10 text-stone-300" />
          <h3 className="mt-3 text-base font-semibold text-stone-900">No orders yet</h3>
          <p className="mt-1 text-sm text-stone-600">
            Your placed orders will appear here with live kitchen tracking.
          </p>
          <button
            type="button"
            onClick={onGoToMenu}
            className="mt-5 min-h-[44px] rounded-xl bg-red-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-900"
          >
            Order Chaat Now
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const { label, colorClass } = statusDisplay(order.status);
            const activeStep = getStepIndex(order.status);
            const isCancellable = order.status === 'pending' || order.status === 'confirmed';

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-stone-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono">Order #{order.id.slice(-6).toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(order.createdAtMs).toLocaleString()}</span>
                    </div>
                    <p className={`mt-1 text-base font-semibold ${colorClass}`}>{label}</p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-mono text-lg font-semibold tabular-nums text-stone-900">
                      {formatINR(order.totalAmount)}
                    </p>
                    <p className="text-xs text-stone-600">
                      {order.paymentMethod}
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium">
                        {order.paymentStatus === 'verified'
                          ? 'Payment Verified'
                          : order.paymentStatus === 'pending_verification'
                          ? 'Awaiting UPI Check'
                          : order.paymentStatus === 'rejected'
                          ? 'Payment Rejected'
                          : 'Payment Pending'}
                      </span>
                    </p>
                  </div>
                </div>

                {order.status !== 'cancelled' && (
                  <div className="grid grid-cols-5 gap-1.5" aria-label="Order progress">
                    {PROGRESS_STEPS.map((step, index) => {
                      const reached = index <= activeStep;
                      return (
                        <div key={step.key} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              reached ? 'bg-red-800' : 'bg-stone-200'
                            }`}
                          />
                          <p
                            className={`text-[11px] leading-tight truncate ${
                              reached ? 'font-semibold text-stone-900' : 'text-stone-400'
                            }`}
                          >
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5 text-sm text-stone-700">
                  {order.items.map((line, i) => (
                    <div key={`${order.id}-${i}`} className="flex justify-between gap-2">
                      <span>
                        <span className="font-mono text-xs text-stone-500">{line.quantity}×</span>{' '}
                        {line.name}
                      </span>
                      <span className="font-mono tabular-nums text-stone-900">
                        {formatINR(line.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-stone-100 flex flex-col gap-2 text-xs text-stone-600 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <MapPin className="h-4 w-4 shrink-0 text-stone-400 mt-0.5" />
                    <span className="break-words">{order.customerAddress}</span>
                  </div>
                  {order.customerLat !== null && order.customerLng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${order.customerLat},${order.customerLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-red-800 hover:underline shrink-0"
                    >
                      <span>Map Pin</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {order.upiTransactionId && (
                  <p className="text-xs text-stone-600 font-mono">
                    UPI Ref: {order.upiTransactionId}
                  </p>
                )}

                {isCancellable && (
                  <div className="pt-2 flex items-center justify-end gap-2">
                    {confirmCancelId === order.id ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-stone-700 font-medium">Cancel this order?</span>
                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={() => void handleCancelOrder(order.id)}
                          className="min-h-[40px] rounded-xl bg-red-800 px-3.5 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
                        >
                          {cancellingId === order.id ? 'Cancelling...' : 'Yes, Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          Keep Order
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <XCircle className="h-4 w-4 text-red-700" />
                        <span>Cancel Order</span>
                      </button>
                    )}
                  </div>
                )}

                {order.status === 'delivered' && (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Order delivered — enjoy your Delhi Chaat!</span>
                  </div>
                )}

                {order.status === 'out_for_delivery' && (
                  <div className="flex items-center gap-2 text-xs font-medium text-indigo-800">
                    <Truck className="h-4 w-4" />
                    <span>Rider is on the way to your location.</span>
                  </div>
                )}

                {order.status === 'preparing' && (
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                    <PackageCheck className="h-4 w-4" />
                    <span>Fresh chaat is being plated right now.</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
