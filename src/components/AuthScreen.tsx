import { useState } from 'react';
import { Lock, LogIn, Store, UserPlus } from 'lucide-react';
import type { LanguageMode, ShopUser } from '../types';
import { DEMO_SHOP, loginShop, registerShop, setActiveShopSession } from '../utils/auth';

interface AuthScreenProps {
  onSuccess: (user: ShopUser) => void;
  onCancel?: () => void;
  initialMode?: 'login' | 'register';
}

export function AuthScreen({ onSuccess, onCancel, initialMode = 'login' }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [preferredLang, setPreferredLang] = useState<LanguageMode>('en-IN');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await loginShop(phone, pin);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onSuccess(res.user);
      } else {
        const res = await registerShop({ shopName, ownerName, phone, pin, preferredLang });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onSuccess(res.user);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = () => {
    setActiveShopSession(DEMO_SHOP.id);
    onSuccess(DEMO_SHOP);
  };

  return (
    <div className="app-shell" style={{ justifyContent: 'center' }}>
      <div className="auth-card">
        <div className="brand" style={{ justifyContent: 'center', marginBottom: 6 }}>
          <div className="brand-icon">बो</div>
          <div>
            <div className="brand-title">BolKhata</div>
            <div className="brand-sub">Voice-First Kirana Udhaar Ledger</div>
          </div>
        </div>

        <div className="tabs" style={{ marginTop: 8 }}>
          <button
            type="button"
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            <LogIn size={14} style={{ display: 'inline', marginRight: 5 }} />
            Login
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            <UserPlus size={14} style={{ display: 'inline', marginRight: 5 }} />
            Register Shop
          </button>
        </div>

        {error && <div className="clarify-alert">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <>
              <div className="field-group">
                <label className="field-label">Kirana Shop Name</label>
                <input
                  className="field-input"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Gupta Kirana Store"
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label">Owner Name</label>
                <input
                  className="field-input"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Ramesh Gupta"
                  required
                />
              </div>
            </>
          )}

          <div className="field-group">
            <label className="field-label">Mobile Number (10 digits)</label>
            <input
              className="field-input"
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">4+ Digit PIN / Password</label>
            <input
              className="field-input"
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              required
            />
          </div>

          {mode === 'register' && (
            <div className="field-group">
              <label className="field-label">Preferred Voice Language</label>
              <div className="lang-pills" style={{ justifyContent: 'space-between' }}>
                {(
                  [
                    ['en-IN', 'Hinglish'],
                    ['hi-IN', 'हिंदी'],
                    ['bn-IN', 'বাংলা'],
                  ] as Array<[LanguageMode, string]>
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    className={`lang-pill ${preferredLang === code ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setPreferredLang(code)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button type="submit" className="btn-save" disabled={submitting} style={{ marginTop: 4 }}>
            <Lock size={16} />
            {mode === 'login' ? 'Login to Khata' : 'Create Shop Khata'}
          </button>
        </form>

        <div className="auth-divider">or</div>

        <button type="button" className="btn-cancel" onClick={handleDemoLogin}>
          <Store size={16} /> Continue with Demo Shop
        </button>

        {onCancel && (
          <button type="button" className="text-link" onClick={onCancel} style={{ marginTop: 4 }}>
            Back to current khata
          </button>
        )}

        <p style={{ fontSize: 11.5, color: '#78716c', textAlign: 'center' }}>
          100% offline-first: your shop account and ledger are stored securely on your device.
        </p>
      </div>
    </div>
  );
}
