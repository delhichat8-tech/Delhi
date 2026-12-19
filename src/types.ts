export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'Cash' | 'UPI';

export type PaymentStatus =
  | 'pending'
  | 'pending_verification'
  | 'verified'
  | 'rejected';

export interface ShopSettings {
  shopName: string;
  isOpen: boolean;
  tagline: string;
  notice: string;
  openHours: string;
  address: string;
  phone: string;
  upiId: string;
  upiName: string;
  deliveryFee: number;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  description: string;
  category: string;
  isAvailable: boolean;
  isVeg: boolean;
  imageUrl: string;
  sortOrder: number;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
}

export interface OrderLineItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: string;
  customerId: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerLat: number | null;
  customerLng: number | null;
  customerAddress: string;
  items: OrderLineItem[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiTransactionId: string;
  status: OrderStatus;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Feedback {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  comment: string;
  orderId?: string;
  createdAtMs: number;
}

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: 'Delhi Chaat',
  isOpen: true,
  tagline: 'Hand-crafted Old Delhi street chaat, chutneys ground fresh daily.',
  notice: '',
  openHours: '11:00 AM – 10:30 PM',
  address: 'Main Market, Delhi Chaat Counter',
  phone: '+91 98765 43210',
  upiId: 'delhichat8@okicici',
  upiName: 'Delhi Chaat',
  deliveryFee: 0,
};

export const MENU_IMAGES: Record<string, string> = {
  'samosa chaat': '/src/assets/images/samosa_chaat_1797431439976.jpg',
  'tikki chaat': '/src/assets/images/tikki_chaat_1797431439978.jpg',
  'aloo tikki chaat': '/src/assets/images/tikki_chaat_1797431439978.jpg',
  'tomato chaat': '/src/assets/images/tomato_chaat_1797431440225.jpg',
  'cutlet chaat': '/src/assets/images/cutlet_chaat_1797431440293.jpg',
  'dahi wada': '/src/assets/images/dahi_wada_1797431441597.jpg',
  'dahi vada': '/src/assets/images/dahi_wada_1797431441597.jpg',
  'dahi bhalla': '/src/assets/images/dahi_wada_1797431441597.jpg',
  'pani bottle': '/src/assets/images/pani_bottle_1797431442173.jpg',
  'water bottle': '/src/assets/images/pani_bottle_1797431442173.jpg',
};

export const DEFAULT_MENU_ITEMS: MenuItem[] = [
  {
    id: 'samosa_chaat',
    name: 'Samosa Chaat',
    price: 80,
    description:
      'Crisp crushed samosa layered with spiced chole, chilled curd, tamarind & mint chutneys, sev, and pomegranate.',
    category: 'Chaat',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['samosa chaat'],
    sortOrder: 1,
  },
  {
    id: 'tikki_chaat',
    name: 'Tikki Chaat',
    price: 80,
    description:
      'Golden griddle-seared aloo tikkis topped with slow-cooked chickpeas, whipped dahi, twin chutneys, and ginger.',
    category: 'Chaat',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['tikki chaat'],
    sortOrder: 2,
  },
  {
    id: 'tomato_chaat',
    name: 'Tomato Chaat',
    price: 80,
    description:
      'Tangy slow-simmered spiced tomato mash served warm with crisp namakpara, roasted cumin, sev, and fresh lime.',
    category: 'Chaat',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['tomato chaat'],
    sortOrder: 3,
  },
  {
    id: 'cutlet_chaat',
    name: 'Cutlet Chaat',
    price: 80,
    description:
      'Crunchy spiced vegetable cutlets broken over warm ragda, finished with curd, sweet-tangy chutneys, and sev.',
    category: 'Chaat',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['cutlet chaat'],
    sortOrder: 4,
  },
  {
    id: 'dahi_wada',
    name: 'Dahi Wada',
    price: 60,
    description:
      'Soft lentil dumplings soaked in velvety chilled yogurt, dusted with roasted jeera, chili, and sweet tamarind glaze.',
    category: 'Chaat',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['dahi wada'],
    sortOrder: 5,
  },
  {
    id: 'pani_bottle',
    name: 'Pani Bottle',
    price: 20,
    description: 'Chilled sealed packaged drinking water bottle.',
    category: 'Beverages',
    isAvailable: true,
    isVeg: true,
    imageUrl: MENU_IMAGES['pani bottle'],
    sortOrder: 6,
  },
];

export function resolveMenuImage(name: string, imageUrl?: string): string {
  const cleaned = (imageUrl ?? '').trim();
  if (cleaned.startsWith('/src/assets/') || cleaned.startsWith('https://')) {
    return cleaned;
  }
  const key = name.trim().toLowerCase();
  if (MENU_IMAGES[key]) {
    return MENU_IMAGES[key];
  }
  for (const [pattern, path] of Object.entries(MENU_IMAGES)) {
    if (key.includes(pattern) || pattern.includes(key)) {
      return path;
    }
  }
  return MENU_IMAGES['samosa chaat'];
}

export function normalizeOrderStatus(raw?: string): OrderStatus {
  const val = (raw ?? 'pending').trim().toLowerCase().replace(/\s+/g, '_');
  if (val === 'confirmed' || val === 'accepted') return 'confirmed';
  if (val === 'preparing' || val === 'cooking') return 'preparing';
  if (val === 'out_for_delivery' || val === 'dispatched' || val === 'on_the_way') {
    return 'out_for_delivery';
  }
  if (val === 'delivered' || val === 'completed') return 'delivered';
  if (val === 'cancelled' || val === 'canceled') return 'cancelled';
  return 'pending';
}

export function normalizePaymentMethod(raw?: string): PaymentMethod {
  return (raw ?? '').trim().toLowerCase() === 'upi' ? 'UPI' : 'Cash';
}

export function normalizePaymentStatus(raw?: string): PaymentStatus {
  const val = (raw ?? 'pending').trim().toLowerCase().replace(/\s+/g, '_');
  if (val === 'verified' || val === 'paid' || val === 'completed') return 'verified';
  if (val === 'pending_verification' || val === 'awaiting_verification' || val === 'submitted') {
    return 'pending_verification';
  }
  if (val === 'rejected' || val === 'failed') return 'rejected';
  return 'pending';
}

export function extractTimestampMs(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}
