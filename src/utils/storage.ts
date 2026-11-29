import type { Customer, CustomerSummary, Transaction } from '../types';

function customersKey(shopId: string): string {
  return `bolkhata_customers_v2_${shopId}`;
}

function transactionsKey(shopId: string): string {
  return `bolkhata_transactions_v2_${shopId}`;
}

function seededKey(shopId: string): string {
  return `bolkhata_seeded_v2_${shopId}`;
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function getSeedData(): { customers: Customer[]; transactions: Transaction[] } {
  const customers: Customer[] = [
    { id: 'cust_ramesh', name: 'Ramesh', phone: '9876543210', createdAt: isoHoursAgo(120), updatedAt: isoHoursAgo(3) },
    { id: 'cust_sunita', name: 'Sunita Devi', phone: '9823456789', createdAt: isoHoursAgo(96), updatedAt: isoHoursAgo(5) },
    { id: 'cust_rahim', name: 'Rahim Mia', phone: '9831122334', createdAt: isoHoursAgo(72), updatedAt: isoHoursAgo(2) },
    { id: 'cust_bikash', name: 'Bikash', phone: '9830011223', createdAt: isoHoursAgo(48), updatedAt: isoHoursAgo(8) },
    { id: 'cust_mohan', name: 'Mohanlal', phone: '9811122233', createdAt: isoHoursAgo(24), updatedAt: isoHoursAgo(1) },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx_1',
      customerId: 'cust_ramesh',
      customerName: 'Ramesh',
      amount: 450,
      type: 'credit',
      note: 'Atta, dal & oil',
      rawTranscript: 'Ramesh ne 450 ka udhaar liya',
      source: 'voice',
      createdAt: isoHoursAgo(3),
    },
    {
      id: 'tx_2',
      customerId: 'cust_sunita',
      customerName: 'Sunita Devi',
      amount: 600,
      type: 'credit',
      rawTranscript: 'Sunita Devi 600 udhaar',
      source: 'voice',
      createdAt: isoHoursAgo(26),
    },
    {
      id: 'tx_3',
      customerId: 'cust_sunita',
      customerName: 'Sunita Devi',
      amount: 250,
      type: 'payment',
      rawTranscript: 'Sunita Devi ne 250 jama kiya',
      source: 'voice',
      createdAt: isoHoursAgo(5),
    },
    {
      id: 'tx_4',
      customerId: 'cust_rahim',
      customerName: 'Rahim Mia',
      amount: 320,
      type: 'credit',
      rawTranscript: 'Rahim Mia 320 taka baki nilo',
      source: 'voice',
      createdAt: isoHoursAgo(2),
    },
    {
      id: 'tx_5',
      customerId: 'cust_bikash',
      customerName: 'Bikash',
      amount: 500,
      type: 'credit',
      rawTranscript: 'Bikash 500 baki',
      source: 'manual',
      createdAt: isoHoursAgo(30),
    },
    {
      id: 'tx_6',
      customerId: 'cust_bikash',
      customerName: 'Bikash',
      amount: 500,
      type: 'payment',
      rawTranscript: 'Bikash 500 shodh dilo',
      source: 'voice',
      createdAt: isoHoursAgo(8),
    },
    {
      id: 'tx_7',
      customerId: 'cust_mohan',
      customerName: 'Mohanlal',
      amount: 180,
      type: 'credit',
      rawTranscript: 'Mohanlal 180 ka udhaar',
      source: 'voice',
      createdAt: isoHoursAgo(1),
    },
  ];

  return { customers, transactions };
}

export function loadLedger(shopId = 'demo_kirana'): { customers: Customer[]; transactions: Transaction[] } {
  try {
    const seeded = localStorage.getItem(seededKey(shopId));
    const rawCustomers = localStorage.getItem(customersKey(shopId));
    const rawTx = localStorage.getItem(transactionsKey(shopId));

    if (!seeded) {
      // Only seed demo shop with sample customers; newly registered shops start clean
      const initial = shopId === 'demo_kirana' ? getSeedData() : { customers: [], transactions: [] };
      saveLedger(initial.customers, initial.transactions, shopId);
      localStorage.setItem(seededKey(shopId), '1');
      return initial;
    }

    return {
      customers: rawCustomers ? (JSON.parse(rawCustomers) as Customer[]) : [],
      transactions: rawTx ? (JSON.parse(rawTx) as Transaction[]) : [],
    };
  } catch {
    return shopId === 'demo_kirana' ? getSeedData() : { customers: [], transactions: [] };
  }
}

export function saveLedger(customers: Customer[], transactions: Transaction[], shopId = 'demo_kirana'): void {
  try {
    localStorage.setItem(customersKey(shopId), JSON.stringify(customers));
    localStorage.setItem(transactionsKey(shopId), JSON.stringify(transactions));
    localStorage.setItem(seededKey(shopId), '1');
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function resetToDemoData(shopId = 'demo_kirana'): { customers: Customer[]; transactions: Transaction[] } {
  const seed = getSeedData();
  saveLedger(seed.customers, seed.transactions, shopId);
  return seed;
}

export function clearAllLedgerData(shopId = 'demo_kirana'): { customers: Customer[]; transactions: Transaction[] } {
  const empty = { customers: [], transactions: [] };
  saveLedger([], [], shopId);
  return empty;
}

export function buildCustomerSummaries(
  customers: Customer[],
  transactions: Transaction[]
): CustomerSummary[] {
  return customers
    .map((customer) => {
      const custTx = transactions.filter((t) => t.customerId === customer.id);
      let totalCredit = 0;
      let totalPayment = 0;
      let lastTransactionAt: string | null = null;

      for (const tx of custTx) {
        if (tx.type === 'credit') totalCredit += tx.amount;
        else totalPayment += tx.amount;
        if (!lastTransactionAt || tx.createdAt > lastTransactionAt) {
          lastTransactionAt = tx.createdAt;
        }
      }

      return {
        customer,
        balance: totalCredit - totalPayment,
        totalCredit,
        totalPayment,
        lastTransactionAt,
        transactionCount: custTx.length,
      };
    })
    .sort((a, b) => b.balance - a.balance || (b.lastTransactionAt ?? '').localeCompare(a.lastTransactionAt ?? ''));
}

export function getTodayStats(transactions: Transaction[]): {
  todayCredit: number;
  todayPayment: number;
  todayCount: number;
} {
  const todayStr = new Date().toISOString().slice(0, 10);
  let todayCredit = 0;
  let todayPayment = 0;
  let todayCount = 0;

  for (const tx of transactions) {
    if (tx.createdAt.slice(0, 10) === todayStr) {
      todayCount += 1;
      if (tx.type === 'credit') todayCredit += tx.amount;
      else todayPayment += tx.amount;
    }
  }

  return { todayCredit, todayPayment, todayCount };
}

export function exportLedgerCsv(shopName: string, transactions: Transaction[]): void {
  const header = 'Date,Customer,Type,Amount (INR),Source,Transcript\n';
  const rows = transactions
    .map((tx) => {
      const safeName = `"${tx.customerName.replace(/"/g, '""')}"`;
      const safeRaw = `"${(tx.rawTranscript || '').replace(/"/g, '""')}"`;
      return `${tx.createdAt},${safeName},${tx.type === 'credit' ? 'Udhaar' : 'Jama'},${tx.amount},${tx.source},${safeRaw}`;
    })
    .join('\n');

  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-khata.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
