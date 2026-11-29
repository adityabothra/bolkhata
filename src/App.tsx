import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Keyboard,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Search,
  Store,
  Trash2,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CustomerModal } from './components/CustomerModal';
import type { Customer, LanguageMode, ParsedEntry, ShopUser, Transaction, TransactionType } from './types';
import { getActiveShop, setActiveShopSession } from './utils/auth';
import { isConfirmationNo, isConfirmationYes, parseVoiceUtterance } from './utils/parser';
import {
  buildConfirmationSpeech,
  buildEodSummarySpeech,
  buildReminderMessage,
  getSpeechRecognitionConstructor,
  speakText,
  stopSpeaking,
  type SpeechRecognitionLike,
} from './utils/speech';
import {
  buildCustomerSummaries,
  clearAllLedgerData,
  exportLedgerCsv,
  getTodayStats,
  loadLedger,
  resetToDemoData,
  saveLedger,
} from './utils/storage';

const SAMPLE_PHRASES: Record<LanguageMode, string[]> = {
  'en-IN': [
    'Ramesh ne 200 ka udhaar liya',
    'Sunita Devi ne 150 jama kiya',
    'Mohanlal dedh sau baki',
  ],
  'hi-IN': [
    'रमेश ने 200 का उधार लिया',
    'सुनीता देवी ने दो सौ पचास जमा किए',
    'मोहनलाल 150 बाकी लिखो',
  ],
  'bn-IN': [
    'রহিম মিয়া ৩০০ টাকা বাকি নিল',
    'বিকাশ ২০০ টাকা জমা দিল',
    'রমেশ ১৫০ টাকা ধার',
  ],
};

const LANG_LABELS: Record<LanguageMode, string> = {
  'en-IN': 'Hinglish',
  'hi-IN': 'हिंदी',
  'bn-IN': 'বাংলা',
};

export default function App() {
  const [activeShop, setActiveShop] = useState<ShopUser | null>(() => getActiveShop());
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);

  const shopId = activeShop?.id ?? 'demo_kirana';
  const [customers, setCustomers] = useState<Customer[]>(() => loadLedger(shopId).customers);
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadLedger(shopId).transactions);
  const [lang, setLang] = useState<LanguageMode>(() => activeShop?.preferredLang ?? 'en-IN');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Voice & confirmation state
  const [isListening, setIsListening] = useState(false);
  const [isListeningConfirm, setIsListeningConfirm] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [typedPhrase, setTypedPhrase] = useState('');
  const [voiceErrorNote, setVoiceErrorNote] = useState<string | null>(null);
  const [pendingEntry, setPendingEntry] = useState<ParsedEntry | null>(null);
  const [editName, setEditName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editType, setEditType] = useState<TransactionType>('credit');

  // Manual fallback state
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualType, setManualType] = useState<TransactionType>('credit');

  // Ledger UI state
  const [activeTab, setActiveTab] = useState<'customers' | 'history'>('customers');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = useMemo(() => getSpeechRecognitionConstructor() !== null, []);

  // Persist ledger changes locally per shop (100% offline-first)
  useEffect(() => {
    if (!activeShop) return;
    saveLedger(customers, transactions, activeShop.id);
  }, [activeShop, customers, transactions]);

  const switchShop = (user: ShopUser) => {
    setActiveShop(user);
    setAuthModalMode(null);
    const data = loadLedger(user.id);
    setCustomers(data.customers);
    setTransactions(data.transactions);
    setLang(user.preferredLang);
    setPendingEntry(null);
    setSelectedCustomerId(null);
    showToast(`Switched to ${user.shopName}`);
  };

  const handleLogout = () => {
    stopSpeaking();
    setActiveShopSession(null);
    setActiveShop(null);
    setAuthModalMode('login');
  };

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const summaries = useMemo(
    () => buildCustomerSummaries(customers, transactions),
    [customers, transactions]
  );

  const totalPending = useMemo(
    () => summaries.reduce((sum, s) => sum + Math.max(0, s.balance), 0),
    [summaries]
  );

  const todayStats = useMemo(() => getTodayStats(transactions), [transactions]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter((s) => s.customer.name.toLowerCase().includes(q));
  }, [summaries, searchQuery]);

  const commitTransaction = useCallback(
    (name: string, amount: number, type: TransactionType, rawTranscript: string, source: 'voice' | 'manual') => {
      const cleanName = name.trim();
      if (!cleanName || !Number.isFinite(amount) || amount <= 0) return;

      const now = new Date().toISOString();
      const existing = customers.find(
        (c) => c.name.toLowerCase() === cleanName.toLowerCase()
      );

      let customerId: string;
      let customerName: string;

      if (existing) {
        customerId = existing.id;
        customerName = existing.name;
        setCustomers((prev) =>
          prev.map((c) => (c.id === existing.id ? { ...c, updatedAt: now } : c))
        );
      } else {
        customerId = `cust_${Date.now()}`;
        customerName = cleanName;
        setCustomers((prev) => [
          { id: customerId, name: customerName, createdAt: now, updatedAt: now },
          ...prev,
        ]);
      }

      const newTx: Transaction = {
        id: `tx_${Date.now()}`,
        customerId,
        customerName,
        amount,
        type,
        rawTranscript,
        source,
        createdAt: now,
      };

      setTransactions((prev) => [newTx, ...prev]);
      showToast(
        `${customerName}: ₹${amount} ${type === 'credit' ? 'Udhaar' : 'Jama'} saved!`
      );
    },
    [customers, showToast]
  );

  const cancelPending = useCallback(() => {
    stopSpeaking();
    recognitionRef.current?.abort();
    setIsListeningConfirm(false);
    setPendingEntry(null);
    setLiveTranscript('');
  }, []);

  const confirmPending = useCallback(() => {
    const parsedAmt = parseFloat(editAmount);
    if (!editName.trim() || Number.isNaN(parsedAmt) || parsedAmt <= 0) {
      showToast('Please enter a valid customer name and amount');
      return;
    }
    commitTransaction(
      editName,
      parsedAmt,
      editType,
      pendingEntry?.rawTranscript || '',
      'voice'
    );
    stopSpeaking();
    recognitionRef.current?.abort();
    setIsListeningConfirm(false);
    setPendingEntry(null);
    setLiveTranscript('');
  }, [commitTransaction, editAmount, editName, editType, pendingEntry, showToast]);

  // Listen for "haan" / "nahi" after reading back the entry
  const listenForConfirmation = useCallback(
    (name: string, amt: number, type: TransactionType, raw: string) => {
      const Rec = getSpeechRecognitionConstructor();
      if (!Rec) return;

      try {
        const rec = new Rec();
        recognitionRef.current = rec;
        rec.lang = lang;
        rec.interimResults = false;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        setIsListeningConfirm(true);

        rec.onresult = (event) => {
          const reply = event.results[0]?.[0]?.transcript || '';
          setLiveTranscript(`"${reply}"`);
          if (isConfirmationYes(reply)) {
            commitTransaction(name, amt, type, raw, 'voice');
            setPendingEntry(null);
            setIsListeningConfirm(false);
          } else if (isConfirmationNo(reply)) {
            setPendingEntry(null);
            setIsListeningConfirm(false);
            showToast('Cancelled. Tap mic to speak again.');
          }
        };

        rec.onerror = () => setIsListeningConfirm(false);
        rec.onend = () => setIsListeningConfirm(false);
        rec.start();
      } catch {
        setIsListeningConfirm(false);
      }
    },
    [commitTransaction, lang, showToast]
  );

  const handleParsedTranscript = useCallback(
    (transcript: string) => {
      setLiveTranscript(transcript);
      const parsed = parseVoiceUtterance(transcript, customers);
      setPendingEntry(parsed);
      setEditName(parsed.customerName);
      setEditAmount(parsed.amount !== null ? String(parsed.amount) : '');
      setEditType(parsed.type ?? 'credit');

      if (!parsed.needsClarification && parsed.amount !== null && parsed.type !== null) {
        const prompt = buildConfirmationSpeech(
          parsed.customerName,
          parsed.amount,
          parsed.type,
          lang
        );
        speakText(prompt, lang, () => {
          if (speechSupported) {
            listenForConfirmation(
              parsed.customerName,
              parsed.amount!,
              parsed.type!,
              parsed.rawTranscript
            );
          }
        });
      } else {
        const clarifySpeech =
          lang === 'bn-IN'
            ? 'দয়া করে নাম ও টাকা পরিষ্কার করে বলুন বা নিচে ঠিক করুন।'
            : lang === 'hi-IN'
              ? 'कृपया नाम और रुपये साफ बोलें या नीचे ठीक करें।'
              : 'Kripya naam aur rupaye saaf bolein ya neeche theek karein.';
        speakText(clarifySpeech, lang);
      }
    },
    [customers, lang, listenForConfirmation, speechSupported]
  );

  const startVoiceCapture = () => {
    stopSpeaking();
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Rec = getSpeechRecognitionConstructor();
    if (!Rec) {
      showToast('Mic speech recognition unavailable here — try demo chips or keypad!');
      setShowManual(true);
      return;
    }

    try {
      const rec = new Rec();
      recognitionRef.current = rec;
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      setPendingEntry(null);
      setLiveTranscript('');
      setVoiceErrorNote(null);
      setIsListening(true);

      let finalTranscript = '';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            finalTranscript += item[0].transcript + ' ';
          } else {
            interim += item[0].transcript;
          }
        }
        setLiveTranscript((finalTranscript + interim).trim());
      };

      rec.onerror = (ev) => {
        setIsListening(false);
        if (ev.error === 'not-allowed') {
          setVoiceErrorNote('Microphone permission denied. Allow mic access or type/use keypad below.');
          showToast('Microphone permission denied.');
          setShowManual(true);
        } else if (ev.error === 'network') {
          setVoiceErrorNote(
            'Browser speech service returned a network error (common in Edge, Brave, or offline). Try Google Chrome with internet, or type/tap a phrase below.'
          );
          showToast('Speech service offline/blocked — type or tap a sample below.');
        } else if (ev.error !== 'aborted') {
          setVoiceErrorNote(`Voice error (${ev.error}). Try again or type/use keypad below.`);
          showToast(`Voice error (${ev.error}). Try again or use keypad.`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
        const text = finalTranscript.trim();
        if (text) {
          handleParsedTranscript(text);
        }
      };

      rec.start();
    } catch {
      setIsListening(false);
      showToast('Could not start microphone. Use keypad fallback.');
    }
  };

  const handleSpeakEodSummary = () => {
    const top = summaries[0];
    const speech = buildEodSummarySpeech(
      todayStats.todayCredit,
      todayStats.todayPayment,
      totalPending,
      top ? top.customer.name : null,
      top ? top.balance : 0,
      lang
    );
    speakText(speech, lang);
    showToast('Speaking End-of-Day Summary...');
  };

  const handleSendReminder = (name: string, balance: number, phone?: string) => {
    const msg = buildReminderMessage(name, balance, lang);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    const encoded = encodeURIComponent(msg);
    const waUrl = phone
      ? `https://wa.me/91${phone.replace(/\D/g, '').slice(-10)}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showToast(`Reminder copied & WhatsApp opened for ${name}`);
  };

  const handleKeypadDigit = (d: string) => {
    if (d === 'C') {
      setManualAmount('');
    } else if (d === '⌫') {
      setManualAmount((prev) => prev.slice(0, -1));
    } else {
      setManualAmount((prev) => (prev.length < 7 ? prev + d : prev));
    }
  };

  const handleManualSubmit = () => {
    const amt = parseFloat(manualAmount);
    if (!manualName.trim() || Number.isNaN(amt) || amt <= 0) {
      showToast('Enter customer name and valid amount');
      return;
    }
    commitTransaction(manualName, amt, manualType, `${manualName} ${amt} ${manualType}`, 'manual');
    setManualName('');
    setManualAmount('');
    setShowManual(false);
  };

  const handleDeleteTransaction = (txId: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
    showToast('Entry removed');
  };

  if (!activeShop || authModalMode) {
    return (
      <AuthScreen
        initialMode={authModalMode ?? 'login'}
        onSuccess={switchShop}
        onCancel={activeShop ? () => setAuthModalMode(null) : undefined}
      />
    );
  }

  const selectedSummary = selectedCustomerId
    ? summaries.find((s) => s.customer.id === selectedCustomerId) ?? null
    : null;

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">बो</div>
          <div>
            <div className="brand-title">BolKhata</div>
            <div className="brand-sub">
              <span className="offline-dot" /> Offline Voice Udhaar Ledger
            </div>
          </div>
        </div>

        <div className="lang-pills" role="group" aria-label="Language selection">
          {(Object.keys(LANG_LABELS) as LanguageMode[]).map((code) => (
            <button
              key={code}
              type="button"
              className={`lang-pill ${lang === code ? 'active' : ''}`}
              onClick={() => setLang(code)}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>
      </header>

      {/* Shop Account Strip */}
      <div className="shop-bar">
        <div className="shop-meta">
          <Store size={16} color="#c2410c" style={{ flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div className="shop-name">{activeShop.shopName}</div>
            <div className="shop-owner">Owner: {activeShop.ownerName}</div>
          </div>
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="mini-btn add"
            onClick={() => setAuthModalMode(activeShop.isDemo ? 'register' : 'login')}
          >
            <UserPlus size={12} /> {activeShop.isDemo ? 'Register / Login' : 'Switch'}
          </button>
          <button type="button" className="mini-btn" onClick={handleLogout} title="Logout">
            <LogOut size={12} />
          </button>
        </div>
      </div>

      {/* Balance & EOD Summary */}
      <section className="summary-card">
        <div className="summary-top">
          <div>
            <div className="summary-label">Kul Baaki (Total Pending Udhaar)</div>
            <div className="summary-amount">₹{totalPending.toLocaleString('en-IN')}</div>
          </div>
          <button type="button" className="eod-btn" onClick={handleSpeakEodSummary}>
            <Volume2 size={16} />
            EOD Summary
          </button>
        </div>

        <div className="summary-grid">
          <div className="summary-stat">
            <div className="summary-stat-label">Aaj Udhaar (Given Today)</div>
            <div className="summary-stat-val">₹{todayStats.todayCredit.toLocaleString('en-IN')}</div>
          </div>
          <div className="summary-stat">
            <div className="summary-stat-label">Aaj Jama (Received Today)</div>
            <div className="summary-stat-val">₹{todayStats.todayPayment.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </section>

      {/* Voice Input & Confirmation */}
      <section className="voice-card">
        <div className="mic-wrapper">
          {isListening && <div className="mic-pulse" />}
          <button
            type="button"
            className={`mic-btn ${isListening ? 'listening' : ''}`}
            onClick={startVoiceCapture}
            aria-label={isListening ? 'Stop listening' : 'Tap to speak'}
          >
            {isListening ? <MicOff size={36} /> : <Mic size={36} />}
          </button>
        </div>

        <div className="mic-caption">
          <div className="mic-title">
            {isListening
              ? 'Sun rahe hain... Bolein (Listening...)'
              : isListeningConfirm
                ? 'Confirm karne ke liye "Haan" bolein...'
                : 'Mic dabayein aur bolein'}
          </div>
          <div className="mic-hint">
            e.g. &ldquo;{SAMPLE_PHRASES[lang][0]}&rdquo;
          </div>
        </div>

        {liveTranscript && (
          <div className="transcript-box">
            <strong>Heard:</strong> {liveTranscript}
          </div>
        )}

        {/* Confirmation / Clarification Card */}
        {pendingEntry && (
          <div className="confirm-card">
            <div className="confirm-header">
              <span className="confirm-badge">
                <Volume2 size={13} />
                {pendingEntry.needsClarification ? 'Check & Confirm' : 'Confirm Entry ("Haan" or Tap)'}
              </span>
              {pendingEntry.matchedCustomer && (
                <span style={{ fontSize: 11, color: '#15803d', fontWeight: 700 }}>
                  Matched: {pendingEntry.matchedCustomer.name}
                </span>
              )}
            </div>

            {pendingEntry.needsClarification && (
              <div className="clarify-alert">
                {pendingEntry.clarificationReasons.map((reason, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={13} />
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="confirm-fields">
              <div className="field-group full">
                <label className="field-label">Customer Name</label>
                <input
                  className="field-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Customer name"
                />
                {pendingEntry.nameSuggestions.length > 0 && (
                  <div className="demo-chips" style={{ justifyContent: 'flex-start', marginTop: 4 }}>
                    {pendingEntry.nameSuggestions.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        className="demo-chip"
                        onClick={() => setEditName(cust.name)}
                      >
                        {cust.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="field-group">
                <label className="field-label">Amount (₹)</label>
                <input
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="field-group">
                <label className="field-label">Type</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-btn ${editType === 'credit' ? 'credit-active' : ''}`}
                    onClick={() => setEditType('credit')}
                  >
                    Udhaar
                  </button>
                  <button
                    type="button"
                    className={`type-btn ${editType === 'payment' ? 'payment-active' : ''}`}
                    onClick={() => setEditType('payment')}
                  >
                    Jama
                  </button>
                </div>
              </div>
            </div>

            <div className="confirm-actions">
              <button
                type="button"
                className="btn-save"
                onClick={confirmPending}
                disabled={!editName.trim() || !editAmount || parseFloat(editAmount) <= 0}
              >
                <Check size={17} /> Haan, Save Karein
              </button>
              <button type="button" className="btn-cancel" onClick={cancelPending}>
                <X size={17} /> Cancel
              </button>
            </div>
          </div>
        )}

        {/* Quick Voice Simulation Chips & Inline Phrase Input */}
        {voiceErrorNote && (
          <div className="clarify-alert" style={{ width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{voiceErrorNote}</span>
            </div>
          </div>
        )}

        {!pendingEntry && (
          <>
            <div className="demo-chips" aria-label="Try sample voice phrases">
              {SAMPLE_PHRASES[lang].map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  className="demo-chip"
                  onClick={() => {
                    setVoiceErrorNote(null);
                    handleParsedTranscript(phrase);
                  }}
                >
                  ▶ {phrase}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!typedPhrase.trim()) return;
                setVoiceErrorNote(null);
                handleParsedTranscript(typedPhrase.trim());
                setTypedPhrase('');
              }}
              style={{ width: '100%', display: 'flex', gap: 6 }}
            >
              <input
                className="field-input"
                style={{ fontSize: 13, padding: '8px 10px' }}
                value={typedPhrase}
                onChange={(e) => setTypedPhrase(e.target.value)}
                placeholder="Or type phrase: e.g. Ramesh ne 200 udhaar liya"
              />
              <button
                type="submit"
                className="btn-save"
                style={{ padding: '8px 14px', fontSize: 13, whiteSpace: 'nowrap' }}
              >
                Parse
              </button>
            </form>
          </>
        )}

        <button
          type="button"
          className="fallback-toggle"
          onClick={() => setShowManual((v) => !v)}
        >
          <Keyboard size={15} />
          {showManual ? 'Hide Keypad / Typing' : 'Noisy shop? Type or use Keypad'}
        </button>

        {showManual && (
          <div className="manual-card">
            <div className="field-group">
              <label className="field-label">Customer Name</label>
              <input
                className="field-input"
                list="customer-names-list"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Type name (e.g. Ramesh)"
              />
              <datalist id="customer-names-list">
                {customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div className="field-group">
              <label className="field-label">Amount (₹)</label>
              <input
                className="field-input"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="₹ 0"
                inputMode="numeric"
              />
            </div>

            <div className="keypad-grid">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                <button
                  key={key}
                  type="button"
                  className="keypad-btn"
                  onClick={() => handleKeypadDigit(key)}
                >
                  {key}
                </button>
              ))}
            </div>

            <div className="type-toggle">
              <button
                type="button"
                className={`type-btn ${manualType === 'credit' ? 'credit-active' : ''}`}
                onClick={() => setManualType('credit')}
              >
                Udhaar (Credit)
              </button>
              <button
                type="button"
                className={`type-btn ${manualType === 'payment' ? 'payment-active' : ''}`}
                onClick={() => setManualType('payment')}
              >
                Jama (Payment)
              </button>
            </div>

            <button type="button" className="btn-save" onClick={handleManualSubmit}>
              <Check size={17} /> Save Entry
            </button>
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'customers' ? 'active' : ''}`}
          onClick={() => setActiveTab('customers')}
        >
          Customers ({customers.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          Recent Entries ({transactions.length})
        </button>
      </div>

      {/* Customer List */}
      {activeTab === 'customers' ? (
        <>
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer..."
            />
          </div>

          <div className="list-stack">
            {filteredSummaries.length === 0 ? (
              <div className="customer-row" style={{ justifyContent: 'center', color: '#78716c' }}>
                No customers found. Tap the mic to add your first udhaar!
              </div>
            ) : (
              filteredSummaries.map(({ customer, balance, transactionCount }) => (
                <div
                  key={customer.id}
                  className="customer-row"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedCustomerId(customer.id)}
                >
                  <div className="customer-info">
                    <div className="customer-name">{customer.name}</div>
                    <div className="customer-meta">
                      {transactionCount} {transactionCount === 1 ? 'entry' : 'entries'} • Tap for khata
                    </div>
                  </div>

                  <div className="customer-right" onClick={(e) => e.stopPropagation()}>
                    <div className={`balance-badge ${balance > 0 ? 'balance-due' : 'balance-clear'}`}>
                      {balance > 0 ? `₹${balance.toLocaleString('en-IN')} due` : 'Settled ✓'}
                    </div>
                    <div className="row-actions">
                      {balance > 0 && (
                        <button
                          type="button"
                          className="mini-btn whatsapp"
                          onClick={() => handleSendReminder(customer.name, balance, customer.phone)}
                        >
                          <MessageCircle size={12} /> Remind
                        </button>
                      )}
                      <button
                        type="button"
                        className="mini-btn add"
                        onClick={() => {
                          setManualName(customer.name);
                          setManualType(balance > 0 ? 'payment' : 'credit');
                          setShowManual(true);
                          window.scrollTo({ top: 180, behavior: 'smooth' });
                        }}
                      >
                        <Plus size={12} /> {balance > 0 ? 'Jama' : 'Add'}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="list-stack">
          {transactions.length === 0 ? (
            <div className="customer-row" style={{ justifyContent: 'center', color: '#78716c' }}>
              No entries yet.
            </div>
          ) : (
            transactions.map((tx) => (
              <div key={tx.id} className="customer-row">
                <div className="customer-info">
                  <div className="customer-name">{tx.customerName}</div>
                  <div className="customer-meta">
                    {tx.source === 'voice' ? '🎙️ Voice' : '⌨️ Keypad'} •{' '}
                    {new Date(tx.createdAt).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div className="customer-right" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <div className={`balance-badge ${tx.type === 'credit' ? 'balance-due' : 'balance-clear'}`}>
                    {tx.type === 'credit' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                  </div>
                  <button
                    type="button"
                    className="mini-btn"
                    aria-label="Delete entry"
                    onClick={() => handleDeleteTransaction(tx.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Footer Demo & Export Controls */}
      <footer className="footer-tools">
        <button
          type="button"
          className="text-link"
          onClick={() => {
            exportLedgerCsv(activeShop.shopName, transactions);
            showToast('Exported CSV backup');
          }}
        >
          <Download size={11} style={{ display: 'inline', marginRight: 4 }} />
          Export CSV
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            const demo = resetToDemoData(activeShop.id);
            setCustomers(demo.customers);
            setTransactions(demo.transactions);
            showToast('Demo data restored');
          }}
        >
          <RotateCcw size={11} style={{ display: 'inline', marginRight: 4 }} />
          Reset Demo Data
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            const empty = clearAllLedgerData(activeShop.id);
            setCustomers(empty.customers);
            setTransactions(empty.transactions);
            showToast('All local data cleared');
          }}
        >
          Clear All
        </button>
      </footer>

      {selectedSummary && (
        <CustomerModal
          summary={selectedSummary}
          transactions={transactions}
          onClose={() => setSelectedCustomerId(null)}
          onRemind={handleSendReminder}
          onQuickAdd={(name, defaultType) => {
            setManualName(name);
            setManualType(defaultType);
            setShowManual(true);
            window.scrollTo({ top: 180, behavior: 'smooth' });
          }}
          onDeleteTx={handleDeleteTransaction}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
