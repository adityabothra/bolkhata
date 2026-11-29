import { MessageCircle, Plus, Trash2, X } from 'lucide-react';
import type { CustomerSummary, Transaction } from '../types';

interface CustomerModalProps {
  summary: CustomerSummary;
  transactions: Transaction[];
  onClose: () => void;
  onRemind: (name: string, balance: number, phone?: string) => void;
  onQuickAdd: (name: string, defaultType: 'credit' | 'payment') => void;
  onDeleteTx: (txId: string) => void;
}

export function CustomerModal({
  summary,
  transactions,
  onClose,
  onRemind,
  onQuickAdd,
  onDeleteTx,
}: CustomerModalProps) {
  const { customer, balance, totalCredit, totalPayment } = summary;
  const custTx = transactions.filter((t) => t.customerId === customer.id);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="customer-name" style={{ fontSize: 18 }}>{customer.name}</div>
            <div className="customer-meta">
              Total Udhaar: ₹{totalCredit.toLocaleString('en-IN')} • Jama: ₹{totalPayment.toLocaleString('en-IN')}
            </div>
          </div>
          <button type="button" className="mini-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-balance-box">
          <span style={{ fontSize: 12, color: '#57534e' }}>Net Balance</span>
          <span className={`balance-badge ${balance > 0 ? 'balance-due' : 'balance-clear'}`} style={{ fontSize: 22 }}>
            {balance > 0 ? `₹${balance.toLocaleString('en-IN')} due` : 'Settled ✓'}
          </span>
        </div>

        <div className="row-actions" style={{ justifyContent: 'stretch' }}>
          <button
            type="button"
            className="mini-btn add"
            style={{ flex: 1, justifyContent: 'center', padding: '10px' }}
            onClick={() => {
              onClose();
              onQuickAdd(customer.name, 'credit');
            }}
          >
            <Plus size={14} /> Add Udhaar
          </button>
          <button
            type="button"
            className="mini-btn whatsapp"
            style={{ flex: 1, justifyContent: 'center', padding: '10px' }}
            onClick={() => {
              onClose();
              onQuickAdd(customer.name, 'payment');
            }}
          >
            <Plus size={14} /> Record Jama
          </button>
          {balance > 0 && (
            <button
              type="button"
              className="mini-btn whatsapp"
              style={{ padding: '10px 12px' }}
              onClick={() => onRemind(customer.name, balance, customer.phone)}
            >
              <MessageCircle size={14} /> Remind
            </button>
          )}
        </div>

        <div className="list-stack" style={{ maxHeight: 280, overflowY: 'auto' }}>
          {custTx.length === 0 ? (
            <div className="customer-meta" style={{ textAlign: 'center', padding: 16 }}>
              No transactions yet.
            </div>
          ) : (
            custTx.map((tx) => (
              <div key={tx.id} className="customer-row" style={{ padding: '10px 12px' }}>
                <div className="customer-info">
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {tx.type === 'credit' ? 'Udhaar (Credit)' : 'Jama (Payment)'}
                  </div>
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
                <div className="customer-right" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <span className={`balance-badge ${tx.type === 'credit' ? 'balance-due' : 'balance-clear'}`}>
                    {tx.type === 'credit' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => onDeleteTx(tx.id)}
                    aria-label="Delete"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
