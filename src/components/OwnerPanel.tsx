import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_MENU_ITEMS,
  extractTimestampMs,
  Feedback,
  formatINR,
  MenuItem,
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizePaymentStatus,
  Order,
  OrderStatus,
  PaymentStatus,
  ShopSettings,
} from '../types';

interface OwnerPanelProps {
  shopSettings: ShopSettings;
  menuItems: MenuItem[];
  feedbacks: Feedback[];
}

type OwnerTab = 'orders' | 'menu' | 'reviews' | 'shop';
type OrderFilter = 'all' | 'active' | 'upi_pending' | 'completed';

const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const OwnerPanel: React.FC<OwnerPanelProps> = ({
  shopSettings,
  menuItems,
  feedbacks,
}) => {
  const [activeTab, setActiveTab] = useState<OwnerTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Menu editing state
  const [editingPrices, setEditingPrices] = useState<Record<string, string>>({});
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Chaat');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [menuBusy, setMenuBusy] = useState(false);
  const [menuMessage, setMenuMessage] = useState('');

  // Reviews filter
  const [starFilter, setStarFilter] = useState<number>(0);

  // Shop settings form
  const [shopForm, setShopForm] = useState<ShopSettings>(shopSettings);
  const [shopSaving, setShopSaving] = useState(false);
  const [shopSavedMsg, setShopSavedMsg] = useState('');

  useEffect(() => {
    setShopForm(shopSettings);
  }, [shopSettings]);

  useEffect(() => {
    const q = query(collection(db, 'orders'), limit(80));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            customerId: String(data.customerId || data.userId || ''),
            userId: String(data.userId || data.customerId || ''),
            customerName: String(data.customerName || 'Customer'),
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
        setOrders(list.slice(0, 80));
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (orderFilter === 'active') {
        return !['delivered', 'cancelled'].includes(order.status);
      }
      if (orderFilter === 'upi_pending') {
        return (
          order.paymentMethod === 'UPI' &&
          order.paymentStatus !== 'verified' &&
          order.status !== 'cancelled'
        );
      }
      if (orderFilter === 'completed') {
        return order.status === 'delivered' || order.status === 'cancelled';
      }
      return true;
    });
  }, [orders, orderFilter]);

  const metrics = useMemo(() => {
    const activeCount = orders.filter(
      (o) => !['delivered', 'cancelled'].includes(o.status)
    ).length;
    const upiPendingCount = orders.filter(
      (o) =>
        o.paymentMethod === 'UPI' &&
        o.paymentStatus !== 'verified' &&
        o.status !== 'cancelled'
    ).length;
    const revenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    return { activeCount, upiPendingCount, revenue };
  }, [orders]);

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    setActionBusyId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const updatePaymentStatus = async (
    orderId: string,
    paymentStatus: PaymentStatus
  ) => {
    setActionBusyId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const toggleMenuAvailability = async (item: MenuItem) => {
    setMenuBusy(true);
    setMenuMessage('');
    try {
      const next = !item.isAvailable;
      await updateDoc(doc(db, 'menu_items', item.id), {
        isAvailable: next,
        available: next,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `menu_items/${item.id}`);
    } finally {
      setMenuBusy(false);
    }
  };

  const saveMenuPrice = async (item: MenuItem) => {
    const parsed = Number(editingPrices[item.id]);
    if (Number.isNaN(parsed) || parsed <= 0) return;
    setMenuBusy(true);
    setMenuMessage('');
    try {
      await updateDoc(doc(db, 'menu_items', item.id), {
        price: parsed,
        updatedAt: serverTimestamp(),
      });
      setEditingPrices((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      setMenuMessage(`Updated ${item.name} price to ${formatINR(parsed)}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `menu_items/${item.id}`);
    } finally {
      setMenuBusy(false);
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(newItemPrice);
    if (!newItemName.trim() || Number.isNaN(priceNum) || priceNum <= 0) return;
    setMenuBusy(true);
    setMenuMessage('');
    try {
      const slug = newItemName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const docId = slug || `item_${Date.now()}`;
      await setDoc(doc(db, 'menu_items', docId), {
        name: newItemName.trim().slice(0, 120),
        price: priceNum,
        category: newItemCategory.trim() || 'Chaat',
        description: newItemDesc.trim().slice(0, 320),
        isAvailable: true,
        available: true,
        isVeg: true,
        sortOrder: menuItems.length + 1,
        updatedAt: serverTimestamp(),
      });
      setNewItemName('');
      setNewItemPrice('');
      setNewItemDesc('');
      setMenuMessage(`Added ${newItemName.trim()} to menu.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'menu_items');
    } finally {
      setMenuBusy(false);
    }
  };

  const handleDeleteMenuItem = async (item: MenuItem) => {
    setMenuBusy(true);
    setMenuMessage('');
    try {
      await deleteDoc(doc(db, 'menu_items', item.id));
      setMenuMessage(`Removed ${item.name}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `menu_items/${item.id}`);
    } finally {
      setMenuBusy(false);
    }
  };

  const handleSyncDefaultMenu = async () => {
    setMenuBusy(true);
    setMenuMessage('');
    try {
      const batch = writeBatch(db);
      for (const item of DEFAULT_MENU_ITEMS) {
        batch.set(
          doc(db, 'menu_items', item.id),
          {
            name: item.name,
            price: item.price,
            description: item.description,
            category: item.category,
            isAvailable: item.isAvailable,
            available: item.isAvailable,
            isVeg: true,
            imageUrl: item.imageUrl,
            sortOrder: item.sortOrder,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();
      setMenuMessage('Synced all 6 Delhi Chaat items to Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'menu_items');
    } finally {
      setMenuBusy(false);
    }
  };

  const handleSaveShopSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setShopSaving(true);
    setShopSavedMsg('');
    try {
      await setDoc(
        doc(db, 'shop_settings', 'delhi_chaat'),
        {
          shopName: shopForm.shopName.trim().slice(0, 120) || 'Delhi Chaat',
          isOpen: Boolean(shopForm.isOpen),
          open: Boolean(shopForm.isOpen),
          tagline: shopForm.tagline.trim().slice(0, 240),
          notice: shopForm.notice.trim().slice(0, 240),
          openHours: shopForm.openHours.trim().slice(0, 120),
          address: shopForm.address.trim().slice(0, 300),
          phone: shopForm.phone.trim().slice(0, 40),
          upiId: shopForm.upiId.trim().slice(0, 120),
          upiName: shopForm.upiName.trim().slice(0, 120),
          deliveryFee: Number(shopForm.deliveryFee || 0),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setShopSavedMsg('Storefront settings saved live.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'shop_settings/delhi_chaat');
    } finally {
      setShopSaving(false);
    }
  };

  const filteredReviews = useMemo(() => {
    if (starFilter === 0) return feedbacks;
    if (starFilter === 3) return feedbacks.filter((f) => f.rating <= 3);
    return feedbacks.filter((f) => f.rating === starFilter);
  }, [feedbacks, starFilter]);

  return (
    <section aria-labelledby="owner-heading" className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-red-800">
            <ShieldCheck className="h-4 w-4" />
            <span>Owner Console · delhichat8@gmail.com</span>
          </div>
          <h2 id="owner-heading" className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            Delhi Chaat Operations
          </h2>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-stone-200/75 p-1 overflow-x-auto max-w-full">
          {(
            [
              { id: 'orders', label: `Orders (${orders.length})` },
              { id: 'menu', label: `Menu (${menuItems.length})` },
              { id: 'reviews', label: `Reviews (${feedbacks.length})` },
              { id: 'shop', label: 'Shop Info' },
            ] as { id: OwnerTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">Active Orders</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-900">
            {metrics.activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">UPI Checks</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-800">
            {metrics.upiPendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">Order Total</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-900">
            {formatINR(metrics.revenue)}
          </p>
        </div>
      </div>

      {/* TAB 1: ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-200/70 p-1 w-fit">
            {(
              [
                { id: 'all', label: 'All Orders' },
                { id: 'active', label: 'Active' },
                { id: 'upi_pending', label: 'UPI To Verify' },
                { id: 'completed', label: 'Completed' },
              ] as { id: OrderFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  orderFilter === f.id
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {ordersLoading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-48 rounded-2xl border border-stone-200 bg-white animate-pulse" />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
              <p className="text-sm text-stone-600">No orders match this filter.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const busy = actionBusyId === order.id;
                const hasGPS =
                  order.customerLat !== null && order.customerLng !== null;
                const mapsUrl = hasGPS
                  ? `https://www.google.com/maps?q=${order.customerLat},${order.customerLng}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      order.customerAddress
                    )}`;

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-stone-100 pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                          <span className="font-mono font-semibold text-stone-900">
                            #{order.id.slice(-6).toUpperCase()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{new Date(order.createdAtMs).toLocaleString()}</span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-stone-900">
                          {order.customerName}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-stone-600">
                          {order.customerPhone && (
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="inline-flex items-center gap-1 font-medium text-stone-800 hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5 text-red-800" />
                              <span>{order.customerPhone}</span>
                            </a>
                          )}
                          {order.customerEmail && <span>{order.customerEmail}</span>}
                        </div>
                      </div>

                      <div className="flex flex-col sm:items-end gap-1">
                        <span className="font-mono text-lg font-semibold tabular-nums text-stone-900">
                          {formatINR(order.totalAmount)}
                        </span>
                        <span className="text-xs text-stone-600">
                          {order.paymentMethod} ·{' '}
                          <strong
                            className={
                              order.paymentStatus === 'verified'
                                ? 'text-emerald-800'
                                : order.paymentStatus === 'rejected'
                                ? 'text-red-800'
                                : 'text-amber-800'
                            }
                          >
                            {order.paymentStatus === 'verified'
                              ? 'Verified'
                              : order.paymentStatus === 'pending_verification'
                              ? 'Verify UPI'
                              : order.paymentStatus === 'rejected'
                              ? 'Rejected'
                              : 'Pending'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Items & Notes */}
                    <div className="space-y-1 text-sm text-stone-700">
                      {order.items.map((line, i) => (
                        <div key={`${order.id}-line-${i}`} className="flex justify-between">
                          <span>
                            <span className="font-mono text-xs text-stone-500">{line.quantity}×</span>{' '}
                            {line.name}
                          </span>
                          <span className="font-mono tabular-nums">{formatINR(line.subtotal)}</span>
                        </div>
                      ))}
                      {order.notes && (
                        <p className="pt-1 text-xs text-amber-900">
                          Note: {order.notes}
                        </p>
                      )}
                    </div>

                    {/* Location + Google Maps Action */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-stone-50 border border-stone-200 p-3">
                      <div className="flex items-start gap-2 min-w-0 text-xs text-stone-700">
                        <MapPin className="h-4 w-4 shrink-0 text-red-800 mt-0.5" />
                        <div className="min-w-0">
                          <p className="break-words font-medium">{order.customerAddress}</p>
                          {hasGPS && (
                            <p className="mt-0.5 font-mono text-[11px] text-stone-500 tabular-nums">
                              {order.customerLat}, {order.customerLng}
                            </p>
                          )}
                        </div>
                      </div>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 text-xs font-semibold text-white hover:bg-stone-800 shrink-0 whitespace-nowrap"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    {/* UPI Verification + Status Update */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-2 border-t border-stone-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {order.paymentMethod === 'UPI' && (
                          <>
                            <span className="font-mono text-xs text-stone-700">
                              UTR: <strong>{order.upiTransactionId || 'None'}</strong>
                            </span>
                            {order.paymentStatus !== 'verified' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void updatePaymentStatus(order.id, 'verified')
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Verify UPI</span>
                              </button>
                            )}
                            {order.paymentStatus !== 'rejected' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void updatePaymentStatus(order.id, 'rejected')
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-red-300 bg-white px-3 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </>
                        )}
                        {order.paymentMethod === 'Cash' && order.paymentStatus !== 'verified' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updatePaymentStatus(order.id, 'verified')
                            }
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-700 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Mark Cash Collected</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`status-${order.id}`}
                          className="text-xs font-medium text-stone-600 shrink-0"
                        >
                          Order Status:
                        </label>
                        <select
                          id={`status-${order.id}`}
                          disabled={busy}
                          value={order.status}
                          onChange={(e) =>
                            void updateOrderStatus(
                              order.id,
                              e.target.value as OrderStatus
                            )
                          }
                          className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900 focus:border-red-800 focus:outline-none"
                        >
                          {ORDER_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MENU MANAGER */}
      {activeTab === 'menu' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-stone-200 bg-white p-4">
            <div>
              <h3 className="text-base font-semibold text-stone-900">Menu Catalog</h3>
              <p className="text-xs text-stone-600">
                Toggle item availability, edit prices, or sync the 6 standard Delhi Chaat items.
              </p>
            </div>
            <button
              type="button"
              disabled={menuBusy}
              onClick={() => void handleSyncDefaultMenu()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-4 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${menuBusy ? 'animate-spin' : ''}`} />
              <span>Sync Default 6 Items</span>
            </button>
          </div>

          {menuMessage && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              {menuMessage}
            </p>
          )}

          <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
            {menuItems.map((item) => {
              const draftPrice = editingPrices[item.id];
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={item.isAvailable ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                        {item.isAvailable ? 'In Stock' : 'Sold Out'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-stone-900">{item.name}</p>
                    <p className="text-xs text-stone-500 line-clamp-1">{item.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-stone-500">₹</span>
                      <input
                        type="number"
                        min={1}
                        aria-label={`Price for ${item.name}`}
                        value={draftPrice !== undefined ? draftPrice : String(item.price)}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="min-h-[40px] w-20 rounded-xl border border-stone-300 px-2.5 font-mono text-sm tabular-nums text-stone-900"
                      />
                      {draftPrice !== undefined && Number(draftPrice) !== item.price && (
                        <button
                          type="button"
                          disabled={menuBusy}
                          onClick={() => void saveMenuPrice(item)}
                          className="min-h-[40px] rounded-xl bg-stone-900 px-3 text-xs font-semibold text-white hover:bg-stone-800"
                        >
                          Save
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={menuBusy}
                      onClick={() => void toggleMenuAvailability(item)}
                      className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                        item.isAvailable
                          ? 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {item.isAvailable ? 'Mark Sold Out' : 'Mark Available'}
                    </button>

                    <button
                      type="button"
                      disabled={menuBusy}
                      onClick={() => void handleDeleteMenuItem(item)}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:bg-red-50 hover:text-red-800"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add New Item Form */}
          <form
            onSubmit={handleAddMenuItem}
            className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 text-red-800" />
              <h3 className="text-base font-semibold text-stone-900">Add New Menu Item</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                maxLength={120}
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Item name (e.g., Papdi Chaat)"
                className="min-h-[44px] rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
              <input
                type="number"
                required
                min={1}
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                placeholder="Price (₹)"
                className="min-h-[44px] rounded-xl border border-stone-300 px-3.5 font-mono text-sm text-stone-900"
              />
              <input
                type="text"
                maxLength={60}
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value)}
                placeholder="Category (Chaat / Beverages)"
                className="min-h-[44px] rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
            </div>
            <input
              type="text"
              maxLength={320}
              value={newItemDesc}
              onChange={(e) => setNewItemDesc(e.target.value)}
              placeholder="Short description of ingredients and chutneys"
              className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
            />
            <button
              type="submit"
              disabled={menuBusy}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-800 px-5 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Add Item</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-200/70 p-1 w-fit">
            {[
              { val: 0, label: 'All Stars' },
              { val: 5, label: '5 Stars' },
              { val: 4, label: '4 Stars' },
              { val: 3, label: '3 Stars & Below' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setStarFilter(opt.val)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  starFilter === opt.val
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
              <p className="text-sm text-stone-600">No reviews in this rating filter yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReviews.map((fb) => (
                <article
                  key={fb.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">{fb.customerName}</p>
                      <p className="text-xs text-stone-500">
                        {fb.customerEmail || 'Customer'} ·{' '}
                        {new Date(fb.createdAtMs).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= fb.rating ? 'fill-amber-500 text-amber-500' : 'text-stone-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-stone-700">{fb.comment}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SHOP SETTINGS */}
      {activeTab === 'shop' && (
        <form
          onSubmit={handleSaveShopSettings}
          className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-stone-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Store className="h-5 w-5 text-red-800" />
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  Live Storefront Settings (shop_settings/delhi_chaat)
                </h3>
                <p className="text-xs text-stone-500">
                  Changes update the customer storefront immediately.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setShopForm((prev) => ({ ...prev, isOpen: !prev.isOpen }))
              }
              className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                shopForm.isOpen
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-red-800 text-white hover:bg-red-900'
              }`}
            >
              {shopForm.isOpen ? 'Store is OPEN (Tap to Close)' : 'Store is CLOSED (Tap to Open)'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Shop Name</label>
              <input
                type="text"
                required
                value={shopForm.shopName}
                onChange={(e) => setShopForm((p) => ({ ...p, shopName: e.target.value }))}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Open Hours</label>
              <input
                type="text"
                value={shopForm.openHours}
                onChange={(e) => setShopForm((p) => ({ ...p, openHours: e.target.value }))}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">UPI ID (VPA)</label>
              <input
                type="text"
                value={shopForm.upiId}
                onChange={(e) => setShopForm((p) => ({ ...p, upiId: e.target.value }))}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 font-mono text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">UPI Display Name</label>
              <input
                type="text"
                value={shopForm.upiName}
                onChange={(e) => setShopForm((p) => ({ ...p, upiName: e.target.value }))}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Contact Phone</label>
              <input
                type="text"
                value={shopForm.phone}
                onChange={(e) => setShopForm((p) => ({ ...p, phone: e.target.value }))}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Delivery Fee (₹)</label>
              <input
                type="number"
                min={0}
                value={shopForm.deliveryFee}
                onChange={(e) =>
                  setShopForm((p) => ({ ...p, deliveryFee: Number(e.target.value || 0) }))
                }
                className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 font-mono text-sm text-stone-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Shop Address</label>
            <input
              type="text"
              value={shopForm.address}
              onChange={(e) => setShopForm((p) => ({ ...p, address: e.target.value }))}
              className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Tagline</label>
            <input
              type="text"
              value={shopForm.tagline}
              onChange={(e) => setShopForm((p) => ({ ...p, tagline: e.target.value }))}
              className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Live Announcement / Notice Banner (optional)
            </label>
            <input
              type="text"
              value={shopForm.notice}
              onChange={(e) => setShopForm((p) => ({ ...p, notice: e.target.value }))}
              placeholder="e.g., Rainy evening delivery may take 10 extra minutes"
              className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 text-sm text-stone-900"
            />
          </div>

          {shopSavedMsg && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              {shopSavedMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={shopSaving}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-800 px-6 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50"
          >
            {shopSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{shopSaving ? 'Saving...' : 'Save Shop Settings'}</span>
          </button>
        </form>
      )}
    </section>
  );
};
