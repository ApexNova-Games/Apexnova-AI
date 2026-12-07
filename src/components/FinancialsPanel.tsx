import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  IndianRupee,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { OwnerBackendPanel } from './OwnerBackendPanel';
import {
  fetchCryptoPayoutConfig,
  fetchFinancialTransactions,
  ownerConfirmUpiTransaction,
  recordCryptoWalletTransactionApi,
  saveOwnerCryptoPayoutConfigApi,
  saveOwnerPayoutConfig,
  verifyUpiGatewayStatus,
  type CryptoPayoutConfigResponse,
  type FinancialsTransactionsResponse,
  type SupportedCryptoChainInfo,
  type UpiGatewayVerificationResult,
} from '../lib/aiClient';
import { APEX_EASE } from './MotionPrimitives';

interface Eip1193Provider {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

interface FinancialsPanelProps {
  idToken: string | null;
  isOwnerAdmin: boolean;
  onRequireSignIn?: () => void;
}

const CRYPTO_CHECKOUT_PRESETS = [
  { id: 'plan-pro-monthly', name: 'APEXNOVA Pro Monthly', inr: 799 },
  { id: 'plan-ultra-monthly', name: 'APEXNOVA Ultra Monthly', inr: 1999 },
  { id: 'credits-pack-2500', name: '2,500 Priority AI Credits', inr: 499 },
  { id: 'custom-crypto-payment', name: 'Custom Amount', inr: 250 },
];

function decimalToHexWei(amountStr: string): string {
  const cleaned = amountStr.trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Enter a valid positive decimal crypto amount.');
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const paddedFrac = fracPart.slice(0, 18).padEnd(18, '0');
  const wei = BigInt(wholePart || '0') * 10n ** 18n + BigInt(paddedFrac || '0');
  if (wei <= 0n) {
    throw new Error('Transfer amount must be greater than 0.');
  }
  return `0x${wei.toString(16)}`;
}

function formatHexWeiToEth(hexWei: string): string {
  try {
    const wei = BigInt(hexWei);
    const whole = wei / 10n ** 18n;
    const rem = wei % 10n ** 18n;
    const frac = rem.toString().padStart(18, '0').slice(0, 4);
    return `${whole.toString()}.${frac}`;
  } catch {
    return '0.0000';
  }
}

function shortenHash(val: string): string {
  const trimmed = val.trim();
  if (trimmed.length <= 18) return trimmed;
  return `${trimmed.slice(0, 10)}…${trimmed.slice(-6)}`;
}

function getExplorerUrlForTx(
  txHash: string,
  chainName?: string | null,
  chains?: SupportedCryptoChainInfo[]
): string | null {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return null;
  const list = chains || [];
  const matched = chainName
    ? list.find((c) => c.name.toLowerCase() === chainName.toLowerCase())
    : list[0];
  const base = matched?.explorerTxBase || 'https://polygonscan.com/tx/';
  return `${base}${txHash.toLowerCase()}`;
}

export const FinancialsPanel: React.FC<FinancialsPanelProps> = ({
  idToken,
  isOwnerAdmin,
  onRequireSignIn,
}) => {
  const [activeRail, setActiveRail] = useState<'backend' | 'upi' | 'crypto'>(
    isOwnerAdmin ? 'backend' : 'upi'
  );
  const [ledger, setLedger] = useState<FinancialsTransactionsResponse | null>(null);
  const [cryptoConfig, setCryptoConfig] = useState<CryptoPayoutConfigResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending_owner_confirmation'>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | 'upi' | 'crypto'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedTxId, setHighlightedTxId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  // Verify Payment component state (supports both UPI UTR & 0x Crypto Tx Hash)
  const [verifyTxId, setVerifyTxId] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<UpiGatewayVerificationResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [manualAmountInr, setManualAmountInr] = useState('');
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);

  // Owner encrypted UPI payout handle vault state
  const [showVaultEditor, setShowVaultEditor] = useState(false);
  const [upiInput, setUpiInput] = useState('');
  const [payeeNameInput] = useState('ApexNova AI');
  const [vaultSaving, setVaultSaving] = useState(false);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);

  // Owner Web3 Crypto Receiving Wallet config state
  const [showCryptoOwnerEditor, setShowCryptoOwnerEditor] = useState(false);
  const [ownerWalletInput, setOwnerWalletInput] = useState('');
  const [ownerWalletChainId, setOwnerWalletChainId] = useState<number>(137);
  const [ownerWalletSaving, setOwnerWalletSaving] = useState(false);
  const [ownerWalletNotice, setOwnerWalletNotice] = useState<string | null>(null);

  // Client Web3 Wallet (MetaMask / EIP-1193 + WalletConnect QR + Manual Hash Submit)
  const [walletMode, setWalletMode] = useState<'browser' | 'walletconnect'>('browser');
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null);
  const [connectedChainId, setConnectedChainId] = useState<number>(137);
  const [walletBalance, setWalletBalance] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(CRYPTO_CHECKOUT_PRESETS[0].id);
  const [cryptoInrInput, setCryptoInrInput] = useState<string>(String(CRYPTO_CHECKOUT_PRESETS[0].inr));
  const [cryptoAmountInput, setCryptoAmountInput] = useState<string>('19.02');
  const [selectedChainId, setSelectedChainId] = useState<number>(137);
  const [walletConnectQrUrl, setWalletConnectQrUrl] = useState<string | null>(null);
  const [copiedWalletAddr, setCopiedWalletAddr] = useState(false);

  // Manual 0x tx hash submission (for WalletConnect / mobile wallet transfers)
  const [manualHashInput, setManualHashInput] = useState('');
  const [manualSenderInput, setManualSenderInput] = useState('');
  const [manualCryptoBusy, setManualCryptoBusy] = useState(false);

  const hasBrowserWallet = typeof window !== 'undefined' && Boolean(window.ethereum);

  const supportedChains = useMemo<SupportedCryptoChainInfo[]>(() => {
    if (cryptoConfig?.supportedChains?.length) return cryptoConfig.supportedChains;
    if (ledger?.cryptoPayout?.supportedChains?.length) return ledger.cryptoPayout.supportedChains;
    return [
      {
        chainId: 137,
        hexChainId: '0x89',
        name: 'Polygon PoS',
        symbol: 'POL',
        explorerTxBase: 'https://polygonscan.com/tx/',
        approxInrPerNative: 42,
      },
      {
        chainId: 8453,
        hexChainId: '0x2105',
        name: 'Base',
        symbol: 'ETH',
        explorerTxBase: 'https://basescan.org/tx/',
        approxInrPerNative: 280000,
      },
      {
        chainId: 1,
        hexChainId: '0x1',
        name: 'Ethereum Mainnet',
        symbol: 'ETH',
        explorerTxBase: 'https://etherscan.io/tx/',
        approxInrPerNative: 280000,
      },
    ];
  }, [cryptoConfig, ledger]);

  const activeChain = useMemo(() => {
    return (
      supportedChains.find((c) => c.chainId === selectedChainId) ||
      supportedChains[0]
    );
  }, [supportedChains, selectedChainId]);

  const triggerHighlight = useCallback((txId: string) => {
    setHighlightedTxId(txId.toLowerCase());
    window.setTimeout(() => {
      setHighlightedTxId((prev) => (prev === txId.toLowerCase() ? null : prev));
    }, 3600);
  }, []);

  const loadLedger = useCallback(async () => {
    if (!idToken) return;
    setLoading(true);
    setError(null);
    try {
      const [data, cryptoCfg] = await Promise.all([
        fetchFinancialTransactions({
          idToken,
          status: statusFilter,
          method: methodFilter,
          search: searchQuery,
        }),
        fetchCryptoPayoutConfig().catch(() => null),
      ]);
      setLedger(data);
      const resolvedCrypto = cryptoCfg || data.cryptoPayout || null;
      if (resolvedCrypto) {
        setCryptoConfig(resolvedCrypto);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load financial transactions.');
    } finally {
      setLoading(false);
    }
  }, [idToken, statusFilter, methodFilter, searchQuery]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  // Recalculate estimated native token amount whenever INR or selected network changes
  useEffect(() => {
    const inr = Number(cryptoInrInput);
    if (!Number.isFinite(inr) || inr <= 0 || !activeChain) return;
    const est = inr / activeChain.approxInrPerNative;
    const formatted = est < 0.05 ? est.toFixed(5) : est.toFixed(3);
    setCryptoAmountInput(formatted.replace(/\.?0+$/, ''));
  }, [cryptoInrInput, activeChain]);

  // Generate local EIP-681 QR code for WalletConnect / Mobile Wallets
  useEffect(() => {
    if (activeRail !== 'crypto' || !cryptoConfig?.configured || !cryptoConfig.walletAddress) {
      setWalletConnectQrUrl(null);
      return;
    }
    let active = true;
    let uri = `ethereum:${cryptoConfig.walletAddress}@${activeChain.chainId}`;
    try {
      const weiBigInt = BigInt(decimalToHexWei(cryptoAmountInput));
      uri += `?value=${weiBigInt.toString(10)}`;
    } catch {
      // fallback without value if amount is mid-edit
    }
    void QRCode.toDataURL(uri, {
      width: 210,
      margin: 2,
      color: { dark: '#0A1122', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setWalletConnectQrUrl(url);
      })
      .catch(() => {
        if (active) setWalletConnectQrUrl(null);
      });
    return () => {
      active = false;
    };
  }, [activeRail, cryptoConfig?.configured, cryptoConfig?.walletAddress, activeChain.chainId, cryptoAmountInput]);

  // Subscribe to MetaMask / EIP-1193 account & network changes
  useEffect(() => {
    const eth = typeof window !== 'undefined' ? window.ethereum : undefined;
    if (!eth?.on) return;
    const handleAccounts = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const next = typeof list[0] === 'string' ? list[0] : null;
      setConnectedAddress(next);
      if (!next) setWalletBalance(null);
    };
    const handleChain = (hexId: unknown) => {
      if (typeof hexId === 'string') {
        const parsed = parseInt(hexId, 16);
        if (Number.isFinite(parsed)) {
          setConnectedChainId(parsed);
          if (supportedChains.some((c) => c.chainId === parsed)) {
            setSelectedChainId(parsed);
          }
        }
      }
    };
    eth.on('accountsChanged', handleAccounts);
    eth.on('chainChanged', handleChain);
    return () => {
      eth.removeListener?.('accountsChanged', handleAccounts);
      eth.removeListener?.('chainChanged', handleChain);
    };
  }, [supportedChains]);

  const refreshWalletBalance = useCallback(async (addr: string) => {
    if (!window.ethereum) return;
    try {
      const hexBal = (await window.ethereum.request({
        method: 'eth_getBalance',
        params: [addr, 'latest'],
      })) as string;
      setWalletBalance(formatHexWeiToEth(hexBal));
    } catch {
      setWalletBalance(null);
    }
  }, []);

  const handleConnectBrowserWallet = async () => {
    setWalletError(null);
    setWalletNotice(null);
    if (!window.ethereum) {
      setWalletError(
        'No browser Web3 wallet detected (MetaMask, Coinbase Wallet, Rabby, or Brave Wallet). Switch to WalletConnect / Mobile QR below to pay from any mobile wallet.'
      );
      setWalletMode('walletconnect');
      return;
    }
    setWalletBusy(true);
    try {
      const accounts = (await window.ethereum.request({
        method: 'eth_requestAccounts',
      })) as string[];
      const addr = accounts?.[0];
      if (!addr) throw new Error('Wallet connection returned no account.');
      setConnectedAddress(addr);
      setManualSenderInput(addr);
      const hexChain = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
      const numericChain = parseInt(hexChain, 16);
      if (Number.isFinite(numericChain)) {
        setConnectedChainId(numericChain);
        if (supportedChains.some((c) => c.chainId === numericChain)) {
          setSelectedChainId(numericChain);
        }
      }
      await refreshWalletBalance(addr);
      setWalletNotice(`Connected wallet ${shortenHash(addr)}. Ready for direct Web3 transfer.`);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Wallet connection was rejected.');
    } finally {
      setWalletBusy(false);
    }
  };

  const handleSwitchChain = async (chain: SupportedCryptoChainInfo) => {
    setSelectedChainId(chain.chainId);
    setWalletError(null);
    if (!window.ethereum || !connectedAddress) return;
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chain.hexChainId }],
      });
      setConnectedChainId(chain.chainId);
      await refreshWalletBalance(connectedAddress);
    } catch (err) {
      setWalletNotice(
        `Switched selection to ${chain.name}. If your wallet stayed on another network, confirm the switch inside your wallet extension.`
      );
      if (err instanceof Error && /rejected/i.test(err.message)) {
        setWalletError('Network switch cancelled in wallet.');
      }
    }
  };

  const handleSendViaConnectedWallet = async () => {
    if (!idToken || !connectedAddress || !window.ethereum) return;
    if (!cryptoConfig?.configured || !cryptoConfig.walletAddress) {
      setWalletError('Owner receiving crypto wallet is not configured yet.');
      return;
    }
    setWalletError(null);
    setWalletNotice(null);
    setWalletBusy(true);
    try {
      const hexValue = decimalToHexWei(cryptoAmountInput);
      // Ensure wallet is on selected chain before signing
      if (connectedChainId !== activeChain.chainId) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: activeChain.hexChainId }],
          });
          setConnectedChainId(activeChain.chainId);
        } catch {
          // Proceed if user chooses to stay on current wallet chain
        }
      }

      const txHash = (await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: connectedAddress,
            to: cryptoConfig.walletAddress,
            value: hexValue,
          },
        ],
      })) as string;

      if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
        throw new Error('Wallet did not return a valid 0x transaction hash.');
      }

      const preset = CRYPTO_CHECKOUT_PRESETS.find((p) => p.id === selectedPresetId);
      const recorded = await recordCryptoWalletTransactionApi({
        idToken,
        txHash,
        walletAddress: connectedAddress,
        chainId: activeChain.chainId,
        tokenSymbol: activeChain.symbol,
        cryptoAmount: cryptoAmountInput,
        amountInrRupees: Math.max(1, Number(cryptoInrInput) || 1),
        itemId: preset?.id || 'crypto-wallet-payment',
        itemName: preset?.name || `Web3 Payment (${activeChain.name})`,
      });

      setWalletNotice(
        `Transaction ${shortenHash(txHash)} recorded in Financials! ${recorded.onChain.note}`
      );
      triggerHighlight(txHash);
      await loadLedger();
      await refreshWalletBalance(connectedAddress);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Crypto wallet transaction cancelled or failed.');
    } finally {
      setWalletBusy(false);
    }
  };

  const handleManualCryptoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !manualHashInput.trim()) return;
    setWalletError(null);
    setWalletNotice(null);
    setManualCryptoBusy(true);
    try {
      const sender = (manualSenderInput.trim() || connectedAddress || cryptoConfig?.walletAddress || '').trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(sender)) {
        throw new Error('Enter your sender 0x wallet address (42 characters) so the ledger can attribute this transfer.');
      }
      const preset = CRYPTO_CHECKOUT_PRESETS.find((p) => p.id === selectedPresetId);
      const recorded = await recordCryptoWalletTransactionApi({
        idToken,
        txHash: manualHashInput.trim(),
        walletAddress: sender,
        chainId: activeChain.chainId,
        tokenSymbol: activeChain.symbol,
        cryptoAmount: cryptoAmountInput,
        amountInrRupees: Math.max(1, Number(cryptoInrInput) || 1),
        itemId: preset?.id || 'crypto-wallet-payment',
        itemName: preset?.name || `Web3 Payment (${activeChain.name})`,
      });
      setManualHashInput('');
      setWalletNotice(`Crypto transaction recorded! ${recorded.onChain.note}`);
      triggerHighlight(recorded.transaction.transactionId);
      await loadLedger();
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Unable to record crypto transaction hash.');
    } finally {
      setManualCryptoBusy(false);
    }
  };

  const handleSaveOwnerCryptoWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !isOwnerAdmin || !ownerWalletInput.trim()) return;
    setOwnerWalletSaving(true);
    setOwnerWalletNotice(null);
    try {
      const saved = await saveOwnerCryptoPayoutConfigApi({
        idToken,
        walletAddress: ownerWalletInput.trim(),
        preferredChainId: ownerWalletChainId,
      });
      setCryptoConfig(saved);
      setOwnerWalletInput('');
      setShowCryptoOwnerEditor(false);
      setOwnerWalletNotice(`Owner Web3 receiving wallet active: ${saved.maskedWallet}`);
      await loadLedger();
    } catch (err) {
      setOwnerWalletNotice(err instanceof Error ? err.message : 'Unable to save Owner crypto wallet.');
    } finally {
      setOwnerWalletSaving(false);
    }
  };

  const handleVerifyPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !verifyTxId.trim()) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    setConfirmMessage(null);
    try {
      const result = await verifyUpiGatewayStatus({
        idToken,
        transactionId: verifyTxId.trim(),
        chainId: selectedChainId,
      });
      setVerifyResult(result);
      if (result.found && result.transactionId) {
        triggerHighlight(result.transactionId);
        await loadLedger();
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to check payment verification status.');
    } finally {
      setVerifying(false);
    }
  };

  const handleOwnerConfirm = async (
    txId: string,
    nextStatus: 'completed' | 'rejected',
    fallbackAmount?: number
  ) => {
    if (!idToken || !isOwnerAdmin) return;
    setConfirmBusy(true);
    setConfirmMessage(null);
    try {
      await ownerConfirmUpiTransaction({
        idToken,
        transactionId: txId,
        status: nextStatus,
        amountInrRupees: fallbackAmount || (Number(manualAmountInr) > 0 ? Number(manualAmountInr) : undefined),
      });
      setConfirmMessage(
        nextStatus === 'completed'
          ? `Transaction ${shortenHash(txId)} marked Completed and recorded in history.`
          : `Transaction ${shortenHash(txId)} marked Rejected.`
      );
      triggerHighlight(txId);
      await loadLedger();
      const refreshed = await verifyUpiGatewayStatus({ idToken, transactionId: txId });
      setVerifyResult(refreshed);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Could not update transaction status.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSaveVaultUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !isOwnerAdmin || !upiInput.trim()) return;
    setVaultSaving(true);
    setVaultNotice(null);
    try {
      const saved = await saveOwnerPayoutConfig({
        idToken,
        upiId: upiInput.trim(),
        payeeName: payeeNameInput.trim() || 'ApexNova AI',
        enforceUpiOnly: true,
      });
      setUpiInput('');
      setShowVaultEditor(false);
      setVaultNotice(`Encrypted UPI payout account active: ${saved.maskedUpi} (100% Direct · 0% Fee)`);
      await loadLedger();
    } catch (err) {
      setVaultNotice(err instanceof Error ? err.message : 'Unable to save UPI payout vault.');
    } finally {
      setVaultSaving(false);
    }
  };

  if (!idToken) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-8 text-center space-y-3">
        <div className="flex items-center justify-center gap-2 text-[#2E7BFF]">
          <IndianRupee className="w-7 h-7" />
          <Wallet className="w-7 h-7" />
        </div>
        <div className="text-sm font-bold">Sign In to View Financials, UPI &amp; Crypto Payments</div>
        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-sm mx-auto">
          Access your unified UPI and Web3 crypto wallet transaction ledger, connect MetaMask or WalletConnect, and verify payments securely.
        </p>
        {onRequireSignIn && (
          <button
            type="button"
            onClick={onRequireSignIn}
            className="h-9 px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
          >
            Sign In
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Unified Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
            Completed Payouts
          </div>
          <div className="text-lg font-bold tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
            ₹{ledger?.summary.completedTotalInr || '0.00'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 tabular-nums">
            {ledger?.summary.completedCount ?? 0} verified · {ledger?.summary.upiCount ?? 0} UPI · {ledger?.summary.cryptoCount ?? 0} Crypto
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
            Awaiting Confirmation
          </div>
          <div className="text-lg font-bold tabular-nums mt-0.5 text-amber-600 dark:text-amber-400">
            ₹{ledger?.summary.pendingTotalInr || '0.00'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 tabular-nums">
            {ledger?.summary.pendingCount ?? 0} pending settlement
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
              Active Settlement Rails
            </span>
            <Lock className="w-3.5 h-3.5 text-[#2E7BFF]" />
          </div>
          <div className="text-xs font-bold font-mono truncate mt-1">
            UPI: {ledger?.payout.configured ? ledger.payout.maskedUpi : 'Not linked'}
          </div>
          <div className="text-[11px] font-mono text-slate-600 dark:text-[#94A3C2] truncate mt-0.5">
            Web3: {cryptoConfig?.configured ? cryptoConfig.maskedWallet : 'Not linked'}
          </div>
        </div>
      </div>

      {/* Payment & Owner Backend Switcher */}
      <div
        className={`grid ${
          isOwnerAdmin ? 'grid-cols-3' : 'grid-cols-2'
        } gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1C2742]`}
      >
        {isOwnerAdmin && (
          <button
            type="button"
            onClick={() => setActiveRail('backend')}
            className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeRail === 'backend'
                ? 'bg-[#2E7BFF] text-white shadow-xs'
                : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Users &amp; Subscriptions</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveRail('upi')}
          className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            activeRail === 'upi'
              ? 'bg-[#2E7BFF] text-white shadow-xs'
              : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <IndianRupee className="w-3.5 h-3.5" />
          <span>UPI Direct · 0% Fee</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveRail('crypto')}
          className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            activeRail === 'crypto'
              ? 'bg-[#2E7BFF] text-white shadow-xs'
              : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          <span>Crypto Wallet · Web3</span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeRail === 'backend' && isOwnerAdmin ? (
          <motion.div
            key="rail-backend"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: APEX_EASE }}
          >
            <OwnerBackendPanel idToken={idToken} />
          </motion.div>
        ) : activeRail === 'upi' ? (
          <motion.div
            key="rail-upi"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: APEX_EASE }}
            className="space-y-3"
          >
            {isOwnerAdmin ? (
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Confidential Owner UPI Payout Vault (AES-256-GCM)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      100% direct settlement with 0% platform fee. Stored encrypted on server only.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVaultEditor((v) => !v)}
                    className="h-8 px-3 rounded-lg border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold"
                  >
                    {showVaultEditor ? 'Cancel' : ledger?.payout.configured ? 'Update UPI Handle' : 'Link UPI Account'}
                  </button>
                </div>

                {vaultNotice && (
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    {vaultNotice}
                  </div>
                )}

                {showVaultEditor && (
                  <form onSubmit={handleSaveVaultUpi} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <input
                      type="password"
                      autoComplete="off"
                      required
                      value={upiInput}
                      onChange={(e) => setUpiInput(e.target.value)}
                      placeholder="Enter confidential UPI ID (handle@bank)"
                      className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
                    />
                    <button
                      type="submit"
                      disabled={vaultSaving}
                      className="h-9 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      {vaultSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Encrypted</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 text-xs text-slate-600 dark:text-[#9AA9C6] flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Direct 0%-Fee UPI Checkout Active
                  </div>
                  <p className="mt-0.5">
                    Pay directly from any UPI app in Shop, then paste your 12-digit UTR below to check real-time settlement status.
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {ledger?.payout.configured ? ledger.payout.maskedUpi : 'Active'}
                </span>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="rail-crypto"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: APEX_EASE }}
            className="space-y-3"
          >
            {/* Owner Web3 Receiving Wallet Config */}
            {isOwnerAdmin && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Owner Web3 Receiving Wallet (0% Platform Fee)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      {cryptoConfig?.configured
                        ? `Receiving direct EVM transfers at ${cryptoConfig.maskedWallet}`
                        : 'Link your 0x EVM address (MetaMask / Ledger / Safe) to accept crypto payments directly.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCryptoOwnerEditor((v) => !v)}
                    className="h-8 px-3 rounded-lg border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold"
                  >
                    {showCryptoOwnerEditor
                      ? 'Cancel'
                      : cryptoConfig?.configured
                      ? 'Update 0x Wallet'
                      : 'Set 0x Receiving Wallet'}
                  </button>
                </div>

                {ownerWalletNotice && (
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    {ownerWalletNotice}
                  </div>
                )}

                {showCryptoOwnerEditor && (
                  <form onSubmit={handleSaveOwnerCryptoWallet} className="space-y-2 pt-1">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={ownerWalletInput}
                        onChange={(e) => setOwnerWalletInput(e.target.value)}
                        placeholder="0x... (42-character EVM wallet address)"
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
                      />
                      <select
                        value={ownerWalletChainId}
                        onChange={(e) => setOwnerWalletChainId(Number(e.target.value))}
                        className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
                      >
                        {supportedChains.map((c) => (
                          <option key={c.chainId} value={c.chainId}>
                            Default: {c.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={ownerWalletSaving}
                        className="h-9 px-3.5 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {ownerWalletSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Save Wallet</span>
                      </button>
                    </div>
                    {connectedAddress && (
                      <button
                        type="button"
                        onClick={() => setOwnerWalletInput(connectedAddress)}
                        className="text-[11px] font-semibold text-[#2E7BFF] hover:underline"
                      >
                        Use currently connected MetaMask address ({shortenHash(connectedAddress)})
                      </button>
                    )}
                  </form>
                )}
              </div>
            )}

            {/* Main Web3 Crypto Payment Panel */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#2E7BFF]" />
                    <span>Pay with Crypto Wallet (MetaMask / WalletConnect)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                    Direct wallet-to-wallet settlement automatically logged in the Financials history table below.
                  </p>
                </div>

                {/* Browser Wallet vs Mobile WalletConnect QR mode */}
                <div className="flex items-center gap-1 p-0.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E]">
                  <button
                    type="button"
                    onClick={() => setWalletMode('browser')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      walletMode === 'browser'
                        ? 'bg-[#2E7BFF] text-white'
                        : 'text-slate-600 dark:text-[#94A3C2]'
                    }`}
                  >
                    MetaMask / Browser
                  </button>
                  <button
                    type="button"
                    onClick={() => setWalletMode('walletconnect')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      walletMode === 'walletconnect'
                        ? 'bg-[#2E7BFF] text-white'
                        : 'text-slate-600 dark:text-[#94A3C2]'
                    }`}
                  >
                    <QrCode className="w-3 h-3" />
                    <span>WalletConnect QR</span>
                  </button>
                </div>
              </div>

              {/* Network & Plan / Amount Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] mb-1">
                    Network
                  </label>
                  <select
                    value={selectedChainId}
                    onChange={(e) => {
                      const found = supportedChains.find((c) => c.chainId === Number(e.target.value));
                      if (found) void handleSwitchChain(found);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-medium"
                  >
                    {supportedChains.map((c) => (
                      <option key={c.chainId} value={c.chainId}>
                        {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] mb-1">
                    Plan / Item
                  </label>
                  <select
                    value={selectedPresetId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedPresetId(nextId);
                      const found = CRYPTO_CHECKOUT_PRESETS.find((p) => p.id === nextId);
                      if (found) setCryptoInrInput(String(found.inr));
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-medium"
                  >
                    {CRYPTO_CHECKOUT_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (₹{p.inr})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] mb-1">
                      Value (₹)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cryptoInrInput}
                      onChange={(e) => setCryptoInrInput(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] mb-1">
                      {activeChain.symbol} Amount
                    </label>
                    <input
                      type="text"
                      value={cryptoAmountInput}
                      onChange={(e) => setCryptoAmountInput(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {walletMode === 'browser' ? (
                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] p-3.5 space-y-3">
                  {!connectedAddress ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-600 dark:text-[#94A3C2]">
                        {hasBrowserWallet
                          ? 'Browser Web3 wallet detected. Connect MetaMask or any EIP-1193 wallet to sign and auto-record your payment.'
                          : 'No MetaMask extension found in this browser. Connect a browser wallet or switch to WalletConnect QR for mobile wallets.'}
                      </div>
                      <button
                        type="button"
                        disabled={walletBusy}
                        onClick={() => void handleConnectBrowserWallet()}
                        className="h-9 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {walletBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wallet className="w-3.5 h-3.5" />}
                        <span>Connect MetaMask</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="font-mono font-semibold">{shortenHash(connectedAddress)}</span>
                          {walletBalance !== null && (
                            <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                              · {walletBalance} {activeChain.symbol}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setConnectedAddress(null);
                            setWalletBalance(null);
                          }}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          Disconnect
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1C2742]">
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                          {cryptoConfig?.configured ? (
                            <>
                              Recipient: <span className="font-mono font-semibold text-slate-700 dark:text-[#D9E3F5]">{cryptoConfig.maskedWallet}</span> · {activeChain.name}
                            </>
                          ) : (
                            'Owner receiving wallet must be linked above before sending.'
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={walletBusy || !cryptoConfig?.configured}
                          onClick={() => void handleSendViaConnectedWallet()}
                          className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                        >
                          {walletBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Coins className="w-3.5 h-3.5" />}
                          <span>
                            Send {cryptoAmountInput} {activeChain.symbol}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] p-3.5 flex flex-col sm:flex-row items-center gap-4">
                  {walletConnectQrUrl ? (
                    <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">
                      <img
                        src={walletConnectQrUrl}
                        alt="EIP-681 Crypto Wallet Payment QR Code"
                        className="w-32 h-32 block"
                      />
                    </div>
                  ) : (
                    <div className="w-36 h-36 rounded-xl border border-dashed border-slate-300 dark:border-[#243459] flex flex-col items-center justify-center text-center p-3 text-[11px] text-slate-500 dark:text-[#8E9FBE] shrink-0">
                      <QrCode className="w-6 h-6 mb-1 opacity-60" />
                      <span>Set Owner 0x wallet to enable QR</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0 w-full space-y-2 text-xs">
                    <div className="font-semibold">Scan with MetaMask Mobile, Trust Wallet, Rainbow, or Coinbase Wallet</div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      Send <strong>{cryptoAmountInput} {activeChain.symbol}</strong> on <strong>{activeChain.name}</strong>, then paste your transaction hash below to record &amp; verify it in Financials.
                    </p>
                    {cryptoConfig?.configured && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-2.5 py-1.5">
                        <code className="text-[11px] font-mono truncate flex-1">
                          {cryptoConfig.walletAddress}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(cryptoConfig.walletAddress);
                            setCopiedWalletAddr(true);
                            window.setTimeout(() => setCopiedWalletAddr(false), 1800);
                          }}
                          className="px-2 py-1 rounded bg-white dark:bg-[#090F1E] border border-slate-200 dark:border-[#243459] text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          {copiedWalletAddr ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedWalletAddr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Record Existing Crypto Tx Hash (WalletConnect / Mobile / Hardware Wallets) */}
              <form onSubmit={handleManualCryptoSubmit} className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-[#1C2742]">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-[#A5B4CF]">
                  Already sent via WalletConnect or Mobile Wallet? Record Transaction Hash:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={manualHashInput}
                    onChange={(e) => setManualHashInput(e.target.value)}
                    placeholder="0x... (66-char Tx Hash)"
                    className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={manualSenderInput}
                    onChange={(e) => setManualSenderInput(e.target.value)}
                    placeholder="Sender 0x Wallet Address"
                    className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={manualCryptoBusy || !manualHashInput.trim()}
                    className="h-9 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {manualCryptoBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Record Tx</span>
                  </button>
                </div>
              </form>

              {walletError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-600 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{walletError}</span>
                </div>
              )}

              {walletNotice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  {walletNotice}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Verify Payment Component (UPI UTR + 0x Crypto Tx Hash) */}
      <div className="rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/5 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#2E7BFF]" />
            <span>Verify Payment (UPI Gateway &amp; On-Chain Crypto Check)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
            Enter a 12-digit UPI UTR, Order Reference, or 0x Crypto Transaction Hash to verify settlement status.
          </p>
        </div>

        <form onSubmit={handleVerifyPayment} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={verifyTxId}
            onChange={(e) => setVerifyTxId(e.target.value)}
            placeholder="12-digit UPI UTR or 0x... Crypto Tx Hash"
            maxLength={70}
            className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-xs sm:text-sm font-mono focus:outline-none focus:border-[#2E7BFF]"
          />
          <button
            type="submit"
            disabled={!verifyTxId.trim() || verifying}
            className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Verify Status</span>
          </button>
        </form>

        <AnimatePresence mode="wait">
          {verifyError && (
            <motion.div
              key="verify-err"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: APEX_EASE }}
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{verifyError}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {confirmMessage && (
            <motion.div
              key="confirm-msg"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: APEX_EASE }}
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300"
            >
              {confirmMessage}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {verifyResult && (
            <motion.div
              key={verifyResult.transactionId + verifyResult.status}
              initial={{ opacity: 0, y: 8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={{ duration: 0.22, ease: APEX_EASE }}
              className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1120] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {verifyResult.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : verifyResult.status === 'pending_owner_confirmation' ? (
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                  )}
                  <span className="text-xs font-bold font-mono truncate">
                    {shortenHash(verifyResult.transactionId)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                    · {verifyResult.paymentMethod === 'crypto' ? `Crypto (${verifyResult.chainName || 'Web3'})` : 'UPI Direct'}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-md ${
                    verifyResult.status === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : verifyResult.status === 'pending_owner_confirmation'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-slate-200 dark:bg-[#192544] text-slate-600 dark:text-[#9AA9C6]'
                  }`}
                >
                  {verifyResult.status.replace(/_/g, ' ')}
                </span>
              </div>

              {verifyResult.found && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Item</span>
                    <span className="font-semibold">{verifyResult.itemName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Amount</span>
                    <span className="font-bold tabular-nums">
                      {verifyResult.amountInrRupees ? `₹${verifyResult.amountInrRupees}` : '—'}
                      {verifyResult.cryptoAmount && verifyResult.tokenSymbol
                        ? ` (${verifyResult.cryptoAmount} ${verifyResult.tokenSymbol})`
                        : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Payout Account</span>
                    <span className="font-mono">{verifyResult.payoutAccountMasked}</span>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-600 dark:text-[#9AA9C6]">
                {verifyResult.gatewayStatusNote || verifyResult.message}
              </p>

              {verifyResult.explorerUrl && (
                <a
                  href={verifyResult.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7BFF] hover:underline"
                >
                  <span>Inspect on Block Explorer</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              {/* Owner Reconciliation Action */}
              {isOwnerAdmin &&
                verifyResult.status !== 'completed' &&
                verifyResult.status !== 'invalid_format' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#1C2742] flex flex-wrap items-center gap-2">
                    {!verifyResult.found && (
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        value={manualAmountInr}
                        onChange={(e) => setManualAmountInr(e.target.value)}
                        placeholder="Amount (₹ INR)"
                        className="h-8 w-28 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs tabular-nums"
                      />
                    )}
                    <button
                      type="button"
                      disabled={confirmBusy}
                      onClick={() => handleOwnerConfirm(verifyResult.transactionId, 'completed')}
                      className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {confirmBusy
                        ? 'Updating…'
                        : verifyResult.paymentMethod === 'crypto'
                        ? 'Confirm Received in Wallet'
                        : 'Confirm Received in Bank'}
                    </button>
                    <button
                      type="button"
                      disabled={confirmBusy}
                      onClick={() => handleOwnerConfirm(verifyResult.transactionId, 'rejected')}
                      className="h-8 px-3 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Unified UPI + Crypto Transaction History Table with Framer Motion Row Entry/Exit Animations */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-700 dark:text-[#D9E3F5]">
            Transaction History (UPI &amp; Crypto)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search UTR / 0x Hash…"
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs w-36"
            />
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | 'upi' | 'crypto')}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-medium"
            >
              <option value="all">All Methods</option>
              <option value="upi">UPI Only</option>
              <option value="crypto">Crypto Only</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'completed' | 'pending_owner_confirmation')
              }
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed Only</option>
              <option value="pending_owner_confirmation">Pending</option>
            </select>
            <button
              type="button"
              onClick={() => void loadLedger()}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#1E2B4A] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#141F3A]"
              aria-label="Refresh transactions"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {loading && !ledger ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
          </div>
        ) : !ledger || ledger.transactions.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: APEX_EASE }}
            className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-8 text-center text-xs text-slate-500 dark:text-[#8E9FBE]"
          >
            No matching UPI or crypto wallet transactions yet. Completed payouts and newly recorded Web3 transfers appear here with live animations.
          </motion.div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1C2742]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0E162B] border-b border-slate-200 dark:border-[#1C2742] text-slate-500 dark:text-[#8E9FBE]">
                  <th className="py-2.5 px-3 font-semibold">Transaction ID</th>
                  <th className="py-2.5 px-3 font-semibold">Rail</th>
                  <th className="py-2.5 px-3 font-semibold">Item</th>
                  <th className="py-2.5 px-3 font-semibold">Amount</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-[#1C2742]">
                <AnimatePresence mode="popLayout" initial={false}>
                  {ledger.transactions.map((tx) => {
                    const isCrypto = tx.paymentMethod === 'crypto';
                    const isHighlighted =
                      highlightedTxId !== null &&
                      tx.transactionId.toLowerCase() === highlightedTxId;
                    const explorerUrl = isCrypto
                      ? getExplorerUrlForTx(tx.transactionId, tx.chainName, supportedChains)
                      : null;

                    return (
                      <motion.tr
                        key={tx.id}
                        layout
                        initial={{ opacity: 0, y: -12, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 24, scale: 0.97 }}
                        transition={{ duration: 0.24, ease: APEX_EASE }}
                        className={`transition-colors ${
                          isHighlighted
                            ? 'bg-[#2E7BFF]/12 dark:bg-[#2E7BFF]/18'
                            : 'hover:bg-slate-50/80 dark:hover:bg-[#111B33]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span title={tx.transactionId}>{shortenHash(tx.transactionId)}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(tx.transactionId);
                                setCopiedTxId(tx.id);
                                window.setTimeout(() => setCopiedTxId(null), 1500);
                              }}
                              className="text-slate-400 hover:text-slate-800 dark:hover:text-white"
                              aria-label="Copy transaction ID"
                            >
                              {copiedTxId === tx.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            {explorerUrl && (
                              <a
                                href={explorerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#2E7BFF] hover:text-[#1D64E8]"
                                aria-label="View on block explorer"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-medium">
                            {isCrypto ? (
                              <>
                                <Wallet className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                                <span>{tx.chainName || 'Web3'}</span>
                              </>
                            ) : (
                              <>
                                <IndianRupee className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span>UPI</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium">{tx.itemName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{tx.orderRef}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                          <div className="font-bold">₹{tx.amountInrRupees}</div>
                          {isCrypto && tx.cryptoAmount && (
                            <div className="text-[10px] font-mono text-slate-500 dark:text-[#8E9FBE]">
                              {tx.cryptoAmount} {tx.tokenSymbol || tx.currency}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              tx.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : tx.status === 'pending_owner_confirmation'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                : 'bg-red-500/15 text-red-500'
                            }`}
                          >
                            {tx.status === 'completed'
                              ? 'Completed'
                              : tx.status === 'pending_owner_confirmation'
                              ? 'Pending'
                              : 'Rejected'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-[#8E9FBE] whitespace-nowrap tabular-nums">
                          {new Date(tx.verifiedAt || tx.createdAt).toLocaleDateString()}
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
