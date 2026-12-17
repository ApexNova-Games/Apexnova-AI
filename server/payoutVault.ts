import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import { DEFAULT_SHOP_ITEMS, type ShopBillingCycle } from '../src/types/apex.ts';
import {
  computeYearlyPriceWith14Off,
  convertUsdCentsToRegion,
  formatRegionalMoney,
} from '../src/lib/regionalPricing.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const PAYOUT_VAULT_FILE = path.join(DATA_DIR, 'payout-vault.json');
const PAYOUT_KEY_FILE = path.join(DATA_DIR, '.payout-vault.key');
const PAYMENT_INTENTS_FILE = path.join(DATA_DIR, 'payment-intents.json');

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
const VALID_BILLING_CYCLES = new Set<ShopBillingCycle>(['monthly', 'yearly', 'one_time', 'lifetime']);

interface EncryptedPayoutVaultRecord {
  version: 1;
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
  maskedUpi: string;
  payeeName: string;
  enforceUpiOnly: boolean;
  updatedAt: number;
  updatedBy: string;
}

interface DecryptedPayoutConfig {
  upiId: string;
  payeeName: string;
  enforceUpiOnly: boolean;
  source: 'env' | 'vault';
  updatedAt: number;
}

export interface PublicUpiStatus {
  ok: true;
  upiConfigured: boolean;
  payoutMode: 'upi_direct_100';
  payeeDisplayName: string;
  feePercent: 0;
  enforceUpiOnly: boolean;
}

export interface OwnerPayoutSummary {
  configured: boolean;
  maskedUpi: string;
  payeeName: string;
  enforceUpiOnly: boolean;
  source: 'env' | 'vault' | 'none';
  updatedAt: number | null;
}

interface PaymentIntentRecord {
  intentId: string;
  orderRef: string;
  buyerUid: string;
  itemId: string;
  itemName: string;
  billingCycle: ShopBillingCycle;
  quantity: number;
  expectedInrPaise: number;
  priceSource: 'catalog_verified' | 'custom_store_item';
  submittedUtr?: string;
  submittedAt?: number;
  createdAt: number;
}

interface PaymentIntentsStore {
  version: 1;
  intents: PaymentIntentRecord[];
  usedUtrs: Record<string, { orderRef: string; buyerUid: string; submittedAt: number }>;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function getPayoutMasterKey(): Buffer {
  const envSecret = (
    process.env.PAYOUT_VAULT_SECRET ||
    process.env.PLUGIN_VAULT_SECRET ||
    ''
  ).trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(`apexnova-payout-v1:${envSecret}`).digest();
  }
  ensureDataDir();
  if (fs.existsSync(PAYOUT_KEY_FILE)) {
    const hex = fs.readFileSync(PAYOUT_KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      return Buffer.from(hex, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(PAYOUT_KEY_FILE, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  return generated;
}

export function isValidUpiId(raw: string): boolean {
  const cleaned = raw.trim();
  return UPI_VPA_REGEX.test(cleaned);
}

export function maskUpiId(upiId: string): string {
  const trimmed = upiId.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '••••@upi';
  const local = trimmed.slice(0, atIndex);
  const handle = trimmed.slice(atIndex);
  if (local.length <= 3) {
    return `${local[0]}***${handle}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-2)}${handle}`;
}

function readEncryptedVaultFile(): EncryptedPayoutVaultRecord | null {
  try {
    if (!fs.existsSync(PAYOUT_VAULT_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(PAYOUT_VAULT_FILE, 'utf8')) as EncryptedPayoutVaultRecord;
    if (raw && raw.version === 1 && raw.ivHex && raw.authTagHex && raw.ciphertextHex) {
      return raw;
    }
  } catch {
    // ignore corrupt vault file
  }
  return null;
}

function resolveActivePayoutConfigInternal(): DecryptedPayoutConfig | null {
  const envUpi = (process.env.MERCHANT_UPI_ID || '').trim();
  const envPayee = (process.env.MERCHANT_PAYEE_NAME || '').trim();
  if (envUpi && isValidUpiId(envUpi)) {
    return {
      upiId: envUpi,
      payeeName: envPayee || 'ApexNova Games',
      enforceUpiOnly: true,
      source: 'env',
      updatedAt: Date.now(),
    };
  }

  const record = readEncryptedVaultFile();
  if (!record) return null;

  try {
    const key = getPayoutMasterKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(record.ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(record.authTagHex, 'hex'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(record.ciphertextHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
    if (!isValidUpiId(plaintext)) return null;
    return {
      upiId: plaintext,
      payeeName: record.payeeName || 'ApexNova Games',
      enforceUpiOnly: record.enforceUpiOnly !== false,
      source: 'vault',
      updatedAt: record.updatedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveEncryptedOwnerPayoutConfig(params: {
  upiId: string;
  payeeName?: string;
  enforceUpiOnly?: boolean;
  updatedBy: string;
}): OwnerPayoutSummary {
  const cleanedUpi = params.upiId.trim();
  if (!isValidUpiId(cleanedUpi)) {
    throw new Error('Please enter a valid UPI ID (for example: name@bankhandle).');
  }
  const payeeName = (params.payeeName || 'ApexNova Games').trim().slice(0, 80) || 'ApexNova Games';
  const enforceUpiOnly = params.enforceUpiOnly !== false;

  ensureDataDir();
  const key = getPayoutMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(cleanedUpi, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const updatedAt = Date.now();
  const maskedUpi = maskUpiId(cleanedUpi);

  const record: EncryptedPayoutVaultRecord = {
    version: 1,
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextHex: ciphertext.toString('hex'),
    maskedUpi,
    payeeName,
    enforceUpiOnly,
    updatedAt,
    updatedBy: params.updatedBy.slice(0, 120),
  };

  fs.writeFileSync(PAYOUT_VAULT_FILE, JSON.stringify(record, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });

  return {
    configured: true,
    maskedUpi,
    payeeName,
    enforceUpiOnly,
    source: 'vault',
    updatedAt,
  };
}

function resolvePublicMerchantPayeeName(rawPayeeName?: string | null): string {
  const cleaned = (rawPayeeName || '').trim();
  if (!cleaned || /^vansh\s+khamesra$/i.test(cleaned) || /^apexnova\s+ai$/i.test(cleaned)) {
    return 'ApexNova Games';
  }
  return cleaned;
}

export function getPublicUpiStatus(): PublicUpiStatus {
  const active = resolveActivePayoutConfigInternal();
  return {
    ok: true,
    upiConfigured: Boolean(active),
    payoutMode: 'upi_direct_100',
    payeeDisplayName: resolvePublicMerchantPayeeName(active?.payeeName),
    feePercent: 0,
    enforceUpiOnly: active?.enforceUpiOnly !== false,
  };
}

export function getOwnerPayoutSummary(): OwnerPayoutSummary {
  const active = resolveActivePayoutConfigInternal();
  if (!active) {
    return {
      configured: false,
      maskedUpi: '',
      payeeName: 'ApexNova Games',
      enforceUpiOnly: true,
      source: 'none',
      updatedAt: null,
    };
  }
  return {
    configured: true,
    maskedUpi: maskUpiId(active.upiId),
    payeeName: active.payeeName,
    enforceUpiOnly: active.enforceUpiOnly,
    source: active.source,
    updatedAt: active.updatedAt,
  };
}

function readPaymentIntentsStore(): PaymentIntentsStore {
  try {
    if (fs.existsSync(PAYMENT_INTENTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PAYMENT_INTENTS_FILE, 'utf8')) as PaymentIntentsStore;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.intents) && parsed.usedUtrs) {
        return parsed;
      }
    }
  } catch {
    // start fresh if unreadable
  }
  return { version: 1, intents: [], usedUtrs: {} };
}

function writePaymentIntentsStore(store: PaymentIntentsStore) {
  ensureDataDir();
  // Keep latest 1000 intents so the file stays fast and bounded
  if (store.intents.length > 1000) {
    store.intents = store.intents.slice(-1000);
  }
  fs.writeFileSync(PAYMENT_INTENTS_FILE, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function generateOrderRef(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APX${ts}${rand}`;
}

export const CREATOR_PROMO_CATALOG: Record<
  string,
  { id: string; name: string; inrPaise: number; usdCents: number }
> = {
  creator_promo_boost_starter: {
    id: 'creator_promo_boost_starter',
    name: 'Starter Creator Video Boost (48 Hours)',
    inrPaise: 9900,
    usdCents: 119,
  },
  creator_promo_boost_pro: {
    id: 'creator_promo_boost_pro',
    name: 'Pro Creator Video Boost (7 Days)',
    inrPaise: 29900,
    usdCents: 359,
  },
  creator_promo_boost_viral: {
    id: 'creator_promo_boost_viral',
    name: 'Viral Featured Sponsor Boost (30 Days)',
    inrPaise: 79900,
    usdCents: 959,
  },
};

export async function buildVerifiedUpiCheckoutIntent(params: {
  buyerUid: string;
  itemId: string;
  itemName?: string;
  billingCycle: ShopBillingCycle;
  quantity: number;
  customItemUsdCents?: number;
}): Promise<{
  ok: true;
  intentId: string;
  orderRef: string;
  amountInrPaise: number;
  amountInrRupees: string;
  formattedInr: string;
  payeeName: string;
  upiUri: string;
  qrDataUrl: string;
  priceSource: 'catalog_verified' | 'custom_store_item';
  feePercent: 0;
}> {
  const active = resolveActivePayoutConfigInternal();
  if (!active) {
    throw new Error('Direct UPI payout is not configured on the server yet.');
  }

  const itemId = String(params.itemId || '').trim();
  if (!itemId || itemId.length > 128) {
    throw new Error('Invalid shop item selected.');
  }

  const billingCycle: ShopBillingCycle = VALID_BILLING_CYCLES.has(params.billingCycle)
    ? params.billingCycle
    : 'one_time';

  const quantity = Math.floor(Number(params.quantity || 1));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
    throw new Error('Quantity must be between 1 and 20.');
  }

  // Strictly enforce official server catalog price for all built-in APEXNOVA plans, packs & Creator Promo boosts
  const catalogItem = DEFAULT_SHOP_ITEMS.find((i) => i.id === itemId && i.active);
  const promoItem = CREATOR_PROMO_CATALOG[itemId];
  let unitUsdCents: number;
  let resolvedItemName: string;
  let isSubscription: boolean;
  let priceSource: 'catalog_verified' | 'custom_store_item';
  let fixedPromoInrPaise: number | null = null;

  if (catalogItem) {
    unitUsdCents = catalogItem.priceCents;
    resolvedItemName = catalogItem.name;
    isSubscription = catalogItem.category === 'subscription';
    priceSource = 'catalog_verified';
  } else if (promoItem) {
    unitUsdCents = promoItem.usdCents;
    resolvedItemName = promoItem.name;
    isSubscription = false;
    priceSource = 'catalog_verified';
    fixedPromoInrPaise = promoItem.inrPaise;
  } else if (
    typeof params.customItemUsdCents === 'number' &&
    Number.isFinite(params.customItemUsdCents) &&
    params.customItemUsdCents >= 100 &&
    params.customItemUsdCents <= 100_000_000
  ) {
    unitUsdCents = Math.round(params.customItemUsdCents);
    resolvedItemName = String(params.itemName || 'APEXNOVA Custom Item').trim().slice(0, 80);
    isSubscription = billingCycle === 'monthly' || billingCycle === 'yearly';
    priceSource = 'custom_store_item';
  } else {
    throw new Error('Unknown or invalid catalog item. Checkout rejected for your protection.');
  }

  const monthlyInrPaise =
    fixedPromoInrPaise !== null
      ? fixedPromoInrPaise
      : catalogItem && typeof catalogItem.fixedInrPaise === 'number' && catalogItem.fixedInrPaise > 0
      ? Math.round(catalogItem.fixedInrPaise)
      : convertUsdCentsToRegion(unitUsdCents, 'IN');
  const unitInrPaise =
    isSubscription && billingCycle === 'yearly'
      ? computeYearlyPriceWith14Off(monthlyInrPaise, 'IN')
      : monthlyInrPaise;
  const amountInrPaise = unitInrPaise * quantity;

  if (amountInrPaise < 100) {
    throw new Error('Calculated UPI payment amount is invalid.');
  }

  const amountInrRupees = (amountInrPaise / 100).toFixed(2);
  const formattedInr = formatRegionalMoney(amountInrPaise, 'IN');
  const intentId = `upi_${crypto.randomBytes(8).toString('hex')}`;
  const orderRef = generateOrderRef();
  const note = `APEXNOVA ${orderRef} ${resolvedItemName}`.replace(/[^\w\s.\-]/g, '').slice(0, 60);

  const publicPayeeName = resolvePublicMerchantPayeeName(active.payeeName);

  // Official NPCI UPI 2.0 deep-link URI (routes 100% of INR directly with 0% fee)
  const upiUri =
    `upi://pay?pa=${encodeURIComponent(active.upiId)}` +
    `&pn=${encodeURIComponent(publicPayeeName)}` +
    `&am=${encodeURIComponent(amountInrRupees)}` +
    `&cu=INR` +
    `&tr=${encodeURIComponent(orderRef)}` +
    `&tn=${encodeURIComponent(note)}` +
    `&mode=02`;

  // Generate QR code 100% locally inside our server (never sends UPI ID to external QR services)
  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: 'M',
    width: 280,
    margin: 2,
    color: {
      dark: '#0B1224',
      light: '#FFFFFF',
    },
  });

  const store = readPaymentIntentsStore();
  store.intents.push({
    intentId,
    orderRef,
    buyerUid: params.buyerUid,
    itemId,
    itemName: resolvedItemName,
    billingCycle,
    quantity,
    expectedInrPaise: amountInrPaise,
    priceSource,
    createdAt: Date.now(),
  });
  writePaymentIntentsStore(store);

  return {
    ok: true,
    intentId,
    orderRef,
    amountInrPaise,
    amountInrRupees,
    formattedInr,
    payeeName: publicPayeeName,
    upiUri,
    qrDataUrl,
    priceSource,
    feePercent: 0,
  };
}

const OBVIOUS_FAKE_UTRS = new Set([
  '000000000000',
  '111111111111',
  '123456789012',
  '999999999999',
  '987654321098',
  'TEST12345678',
]);

export function verifyAndLockUtrSubmission(params: {
  buyerUid: string;
  intentId: string;
  utr: string;
}): {
  ok: true;
  normalizedUtr: string;
  orderRef: string;
  itemId: string;
  itemName: string;
  expectedInrPaise: number;
  formattedInr: string;
  isStandard12DigitUtr: boolean;
  maskedUpi: string;
} {
  const normalizedUtr = String(params.utr || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();

  if (normalizedUtr.length < 10 || normalizedUtr.length > 35 || !/^[A-Z0-9._-]+$/.test(normalizedUtr)) {
    throw new Error(
      'Enter the real 12-digit UPI UTR / Transaction Reference from your payment app (10–35 letters/numbers).'
    );
  }

  if (OBVIOUS_FAKE_UTRS.has(normalizedUtr) || /^(\d)\1{9,}$/.test(normalizedUtr)) {
    throw new Error('That transaction reference looks invalid. Please enter the real UTR from your UPI receipt.');
  }

  const store = readPaymentIntentsStore();
  const existingUsage = store.usedUtrs[normalizedUtr];
  if (existingUsage) {
    throw new Error(
      'This UPI UTR / Transaction ID has already been submitted for another order. Each payment requires a unique UTR.'
    );
  }

  const intent = store.intents.find(
    (item) => item.intentId === params.intentId && item.buyerUid === params.buyerUid
  );
  if (!intent) {
    throw new Error('Checkout session expired or not found. Please refresh the UPI QR code and try again.');
  }
  if (intent.submittedUtr) {
    throw new Error('A payment proof was already submitted for this checkout session.');
  }

  const now = Date.now();
  intent.submittedUtr = normalizedUtr;
  intent.submittedAt = now;
  store.usedUtrs[normalizedUtr] = {
    orderRef: intent.orderRef,
    buyerUid: params.buyerUid,
    submittedAt: now,
  };
  writePaymentIntentsStore(store);

  const summary = getOwnerPayoutSummary();

  return {
    ok: true,
    normalizedUtr,
    orderRef: intent.orderRef,
    itemId: intent.itemId,
    itemName: intent.itemName,
    expectedInrPaise: intent.expectedInrPaise,
    formattedInr: formatRegionalMoney(intent.expectedInrPaise, 'IN'),
    isStandard12DigitUtr: /^\d{12}$/.test(normalizedUtr),
    maskedUpi: summary.maskedUpi,
  };
}

export function validateUpiTransactionIdFormat(rawTxId: string): {
  valid: boolean;
  normalized: string;
  isStandard12DigitUtr: boolean;
  reason?: string;
} {
  const normalized = String(rawTxId || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
  if (normalized.length < 10 || normalized.length > 35 || !/^[A-Z0-9._-]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      isStandard12DigitUtr: false,
      reason: 'Transaction ID must be 10–35 alphanumeric characters (standard UPI UTR is 12 digits).',
    };
  }
  if (OBVIOUS_FAKE_UTRS.has(normalized) || /^(\d)\1{9,}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      isStandard12DigitUtr: false,
      reason: 'Blocked placeholder or repeated-digit Transaction ID.',
    };
  }
  return {
    valid: true,
    normalized,
    isStandard12DigitUtr: /^\d{12}$/.test(normalized),
  };
}

export function lookupPaymentIntentByTransactionOrRef(queryId: string): PaymentIntentRecord | null {
  const normalized = String(queryId || '').trim().toUpperCase();
  if (!normalized) return null;
  const store = readPaymentIntentsStore();
  return (
    store.intents.find(
      (item) =>
        item.submittedUtr?.toUpperCase() === normalized ||
        item.orderRef.toUpperCase() === normalized ||
        item.intentId.toUpperCase() === normalized
    ) ?? null
  );
}

// ============================================================================
// Web3 Crypto Wallet Payout Vault & On-Chain Transaction Verification
// ============================================================================
const CRYPTO_PAYOUT_CONFIG_FILE = path.join(DATA_DIR, 'crypto-payout-config.json');
const EVM_ADDRESS_REGEX = /^0x[0-9a-fA-F]{40}$/;
const EVM_TX_HASH_REGEX = /^0x[0-9a-fA-F]{64}$/;

export interface SupportedCryptoChain {
  chainId: number;
  hexChainId: string;
  name: string;
  symbol: string;
  explorerTxBase: string;
  rpcUrl: string;
  approxInrPerNative: number;
}

export const SUPPORTED_CRYPTO_CHAINS: SupportedCryptoChain[] = [
  {
    chainId: 137,
    hexChainId: '0x89',
    name: 'Polygon PoS',
    symbol: 'POL',
    explorerTxBase: 'https://polygonscan.com/tx/',
    rpcUrl: 'https://polygon-bor-rpc.publicnode.com',
    approxInrPerNative: 42,
  },
  {
    chainId: 8453,
    hexChainId: '0x2105',
    name: 'Base',
    symbol: 'ETH',
    explorerTxBase: 'https://basescan.org/tx/',
    rpcUrl: 'https://base-rpc.publicnode.com',
    approxInrPerNative: 280000,
  },
  {
    chainId: 42161,
    hexChainId: '0xa4b1',
    name: 'Arbitrum One',
    symbol: 'ETH',
    explorerTxBase: 'https://arbiscan.io/tx/',
    rpcUrl: 'https://arbitrum-one-rpc.publicnode.com',
    approxInrPerNative: 280000,
  },
  {
    chainId: 1,
    hexChainId: '0x1',
    name: 'Ethereum Mainnet',
    symbol: 'ETH',
    explorerTxBase: 'https://etherscan.io/tx/',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    approxInrPerNative: 280000,
  },
  {
    chainId: 56,
    hexChainId: '0x38',
    name: 'BNB Smart Chain',
    symbol: 'BNB',
    explorerTxBase: 'https://bscscan.com/tx/',
    rpcUrl: 'https://bsc-rpc.publicnode.com',
    approxInrPerNative: 52000,
  },
  {
    chainId: 11155111,
    hexChainId: '0xaa36a7',
    name: 'Ethereum Sepolia',
    symbol: 'SepoliaETH',
    explorerTxBase: 'https://sepolia.etherscan.io/tx/',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    approxInrPerNative: 280000,
  },
];

export const ALLOWED_CRYPTO_TOKENS = new Set([
  'ETH',
  'POL',
  'MATIC',
  'BNB',
  'USDC',
  'USDT',
  'SepoliaETH',
]);

export function getSupportedCryptoChain(chainId?: number | string | null): SupportedCryptoChain {
  const numeric = typeof chainId === 'string' && chainId.startsWith('0x')
    ? parseInt(chainId, 16)
    : Number(chainId);
  return (
    SUPPORTED_CRYPTO_CHAINS.find((c) => c.chainId === numeric) || SUPPORTED_CRYPTO_CHAINS[0]
  );
}

export function getSupportedCryptoChainByName(name?: string | null): SupportedCryptoChain | null {
  if (!name) return null;
  const lower = name.trim().toLowerCase();
  return (
    SUPPORTED_CRYPTO_CHAINS.find(
      (c) => c.name.toLowerCase() === lower || c.symbol.toLowerCase() === lower
    ) ?? null
  );
}

export function isValidEvmAddress(raw: string): boolean {
  return EVM_ADDRESS_REGEX.test(String(raw || '').trim());
}

export function isValidCryptoTxHash(raw: string): boolean {
  return EVM_TX_HASH_REGEX.test(String(raw || '').trim());
}

export function maskWalletAddress(addr: string): string {
  const cleaned = String(addr || '').trim();
  if (!isValidEvmAddress(cleaned)) return '0x••••…••••';
  return `${cleaned.slice(0, 6)}…${cleaned.slice(-4)}`;
}

interface StoredCryptoPayoutConfig {
  version: 1;
  walletAddress: string;
  label: string;
  preferredChainId: number;
  updatedAt: number;
  updatedBy: string;
}

export interface CryptoPayoutPublicConfig {
  configured: boolean;
  walletAddress: string;
  maskedWallet: string;
  label: string;
  preferredChainId: number;
  source: 'env' | 'file' | 'none';
  updatedAt: number | null;
  supportedChains: Array<{
    chainId: number;
    hexChainId: string;
    name: string;
    symbol: string;
    explorerTxBase: string;
    approxInrPerNative: number;
  }>;
}

export function getOwnerCryptoPayoutConfig(): CryptoPayoutPublicConfig {
  const publicChains = SUPPORTED_CRYPTO_CHAINS.map(
    ({ chainId, hexChainId, name, symbol, explorerTxBase, approxInrPerNative }) => ({
      chainId,
      hexChainId,
      name,
      symbol,
      explorerTxBase,
      approxInrPerNative,
    })
  );

  const envWallet = (process.env.MERCHANT_CRYPTO_WALLET || '').trim();
  if (envWallet && isValidEvmAddress(envWallet)) {
    return {
      configured: true,
      walletAddress: envWallet,
      maskedWallet: maskWalletAddress(envWallet),
      label: (process.env.MERCHANT_PAYEE_NAME || 'APEXNOVA Treasury').trim(),
      preferredChainId: 137,
      source: 'env',
      updatedAt: Date.now(),
      supportedChains: publicChains,
    };
  }

  try {
    if (fs.existsSync(CRYPTO_PAYOUT_CONFIG_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(CRYPTO_PAYOUT_CONFIG_FILE, 'utf8')
      ) as StoredCryptoPayoutConfig;
      if (parsed && parsed.version === 1 && isValidEvmAddress(parsed.walletAddress)) {
        return {
          configured: true,
          walletAddress: parsed.walletAddress,
          maskedWallet: maskWalletAddress(parsed.walletAddress),
          label: parsed.label || 'APEXNOVA Treasury',
          preferredChainId: parsed.preferredChainId || 137,
          source: 'file',
          updatedAt: parsed.updatedAt || null,
          supportedChains: publicChains,
        };
      }
    }
  } catch {
    // ignore corrupt config
  }

  return {
    configured: false,
    walletAddress: '',
    maskedWallet: '',
    label: 'APEXNOVA Treasury',
    preferredChainId: 137,
    source: 'none',
    updatedAt: null,
    supportedChains: publicChains,
  };
}

export function saveOwnerCryptoPayoutConfig(params: {
  walletAddress: string;
  label?: string;
  preferredChainId?: number;
  updatedBy: string;
}): CryptoPayoutPublicConfig {
  const cleaned = String(params.walletAddress || '').trim();
  if (!isValidEvmAddress(cleaned)) {
    throw new Error(
      'Enter a valid EVM wallet address starting with 0x followed by 40 hexadecimal characters.'
    );
  }
  const chain = getSupportedCryptoChain(params.preferredChainId ?? 137);
  const label = (params.label || 'APEXNOVA Treasury').trim().slice(0, 80) || 'APEXNOVA Treasury';
  const record: StoredCryptoPayoutConfig = {
    version: 1,
    walletAddress: cleaned,
    label,
    preferredChainId: chain.chainId,
    updatedAt: Date.now(),
    updatedBy: params.updatedBy.slice(0, 120),
  };

  ensureDataDir();
  fs.writeFileSync(CRYPTO_PAYOUT_CONFIG_FILE, JSON.stringify(record, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });

  return getOwnerCryptoPayoutConfig();
}

export async function verifyCryptoTxOnChain(params: {
  txHash: string;
  chainId?: number;
  expectedRecipient?: string | null;
}): Promise<{
  checked: boolean;
  confirmed: boolean;
  reverted: boolean;
  blockNumber: string | null;
  explorerUrl: string;
  chainName: string;
  note: string;
}> {
  const normalizedHash = params.txHash.trim().toLowerCase();
  const chain = getSupportedCryptoChain(params.chainId ?? 137);
  const explorerUrl = `${chain.explorerTxBase}${normalizedHash}`;

  if (!isValidCryptoTxHash(normalizedHash)) {
    return {
      checked: false,
      confirmed: false,
      reverted: false,
      blockNumber: null,
      explorerUrl,
      chainName: chain.name,
      note: 'Invalid transaction hash format.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    // RPC URL is strictly selected from our static allowlisted SUPPORTED_CRYPTO_CHAINS map
    const rpcRes = await fetch(chain.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getTransactionReceipt',
        params: [normalizedHash],
      }),
    });

    if (!rpcRes.ok) {
      return {
        checked: false,
        confirmed: false,
        reverted: false,
        blockNumber: null,
        explorerUrl,
        chainName: chain.name,
        note: `Transaction recorded for ${chain.name}. Public RPC check returned HTTP ${rpcRes.status}; awaiting Owner or block-explorer confirmation.`,
      };
    }

    const payload = (await rpcRes.json()) as {
      result?: {
        status?: string;
        blockNumber?: string;
        to?: string;
      } | null;
    };

    const receipt = payload?.result;
    if (!receipt) {
      return {
        checked: true,
        confirmed: false,
        reverted: false,
        blockNumber: null,
        explorerUrl,
        chainName: chain.name,
        note: `Transaction hash not yet finalized on ${chain.name} public RPC. It may still be confirming or on another network.`,
      };
    }

    const statusHex = String(receipt.status || '').toLowerCase();
    const blockNumber = receipt.blockNumber ? String(parseInt(receipt.blockNumber, 16)) : null;

    if (statusHex === '0x0') {
      return {
        checked: true,
        confirmed: false,
        reverted: true,
        blockNumber,
        explorerUrl,
        chainName: chain.name,
        note: `On-chain receipt on ${chain.name} (block #${blockNumber || '?'}) shows this transaction REVERTED.`,
      };
    }

    if (statusHex === '0x1') {
      const expected = params.expectedRecipient?.trim().toLowerCase() || '';
      const actualTo = String(receipt.to || '').trim().toLowerCase();
      if (!expected || !isValidEvmAddress(expected)) {
        return {
          checked: true,
          confirmed: false,
          reverted: false,
          blockNumber,
          explorerUrl,
          chainName: chain.name,
          note: `Confirmed on ${chain.name} (block #${blockNumber || '?'}), but Owner receiving wallet is not configured yet. Pending Owner verification.`,
        };
      }
      if (!actualTo || actualTo !== expected) {
        return {
          checked: true,
          confirmed: false,
          reverted: false,
          blockNumber,
          explorerUrl,
          chainName: chain.name,
          note: `Confirmed on ${chain.name} (block #${blockNumber || '?'}), but recipient (${actualTo ? maskWalletAddress(actualTo) : 'unknown'}) does NOT match Owner receiving wallet (${maskWalletAddress(expected)}). Blocked from auto-settlement.`,
        };
      }
      return {
        checked: true,
        confirmed: true,
        reverted: false,
        blockNumber,
        explorerUrl,
        chainName: chain.name,
        note: `Verified on-chain on ${chain.name} (block #${blockNumber || 'confirmed'}) directly to Owner wallet (${maskWalletAddress(expected)}). Direct Web3 settlement complete.`,
      };
    }

    return {
      checked: true,
      confirmed: false,
      reverted: false,
      blockNumber,
      explorerUrl,
      chainName: chain.name,
      note: `Receipt found on ${chain.name}; awaiting Owner confirmation.`,
    };
  } catch {
    return {
      checked: false,
      confirmed: false,
      reverted: false,
      blockNumber: null,
      explorerUrl,
      chainName: chain.name,
      note: `Recorded on ${chain.name}. Live RPC timed out; verify anytime on the block explorer or via Owner confirmation.`,
    };
  } finally {
    clearTimeout(timer);
  }
}
