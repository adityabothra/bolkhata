import type { LanguageMode, ShopUser } from '../types';

const USERS_KEY = 'bolkhata_users_v1';
const SESSION_KEY = 'bolkhata_session_v1';

export const DEMO_SHOP: ShopUser = {
  id: 'demo_kirana',
  shopName: 'Shree Ganesh Kirana (Demo)',
  ownerName: 'Rajesh Gupta',
  phone: '9999999999',
  pinHash: 'demo',
  preferredLang: 'en-IN',
  isDemo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/**
 * Hashes a PIN/password using SHA-256 (Web Crypto) with a deterministic fallback for non-secure contexts.
 */
export async function hashSecret(secret: string): Promise<string> {
  const salted = `bolkhata_salt_v1:${secret.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple FNV-1a fallback if crypto.subtle is unavailable (e.g. plain HTTP non-localhost)
  let hash = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

export function loadRegisteredShops(): ShopUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as ShopUser[]) : [];
  } catch {
    return [];
  }
}

function saveRegisteredShops(users: ShopUser[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore quota errors
  }
}

export function getActiveShop(): ShopUser | null {
  try {
    const sessionId = localStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      // First-time visit: start in Demo Shop so main screen is immediately usable without API keys
      localStorage.setItem(SESSION_KEY, DEMO_SHOP.id);
      return DEMO_SHOP;
    }
    if (sessionId === 'logged_out') return null;
    if (sessionId === DEMO_SHOP.id) return DEMO_SHOP;
    const users = loadRegisteredShops();
    return users.find((u) => u.id === sessionId) ?? DEMO_SHOP;
  } catch {
    return DEMO_SHOP;
  }
}

export function setActiveShopSession(shopId: string | null): void {
  try {
    localStorage.setItem(SESSION_KEY, shopId ?? 'logged_out');
  } catch {
    // ignore
  }
}

export async function registerShop(params: {
  shopName: string;
  ownerName: string;
  phone: string;
  pin: string;
  preferredLang: LanguageMode;
}): Promise<{ ok: true; user: ShopUser } | { ok: false; error: string }> {
  const shopName = params.shopName.trim();
  const ownerName = params.ownerName.trim();
  const phone = params.phone.replace(/\D/g, '').slice(-10);
  const pin = params.pin.trim();

  if (shopName.length < 2) return { ok: false, error: 'Please enter a valid shop name.' };
  if (ownerName.length < 2) return { ok: false, error: 'Please enter owner name.' };
  if (phone.length !== 10) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  if (pin.length < 4) return { ok: false, error: 'PIN / Password must be at least 4 characters.' };

  const existing = loadRegisteredShops();
  if (existing.some((u) => u.phone === phone)) {
    return { ok: false, error: 'This mobile number is already registered. Please log in.' };
  }

  const pinHash = await hashSecret(pin);
  const newUser: ShopUser = {
    id: `shop_${Date.now()}`,
    shopName,
    ownerName,
    phone,
    pinHash,
    preferredLang: params.preferredLang,
    createdAt: new Date().toISOString(),
  };

  saveRegisteredShops([newUser, ...existing]);
  setActiveShopSession(newUser.id);
  return { ok: true, user: newUser };
}

export async function loginShop(
  phoneInput: string,
  pinInput: string
): Promise<{ ok: true; user: ShopUser } | { ok: false; error: string }> {
  const phone = phoneInput.replace(/\D/g, '').slice(-10);
  const pin = pinInput.trim();

  if (phone.length !== 10) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  if (!pin) return { ok: false, error: 'Please enter your PIN / Password.' };

  const users = loadRegisteredShops();
  const found = users.find((u) => u.phone === phone);
  if (!found) {
    return { ok: false, error: 'No shop found with this mobile number. Please register first.' };
  }

  const pinHash = await hashSecret(pin);
  if (found.pinHash !== pinHash) {
    return { ok: false, error: 'Incorrect PIN / Password.' };
  }

  setActiveShopSession(found.id);
  return { ok: true, user: found };
}
