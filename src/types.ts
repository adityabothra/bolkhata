export type LanguageMode = 'hi-IN' | 'bn-IN' | 'en-IN';

export type TransactionType = 'credit' | 'payment';

export interface ShopUser {
  id: string;
  shopName: string;
  ownerName: string;
  phone: string;
  pinHash: string;
  preferredLang: LanguageMode;
  isDemo?: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  type: TransactionType;
  note?: string;
  rawTranscript?: string;
  source: 'voice' | 'manual';
  createdAt: string;
}

export interface ParsedEntry {
  rawTranscript: string;
  customerName: string;
  matchedCustomer: Customer | null;
  matchConfidence: number; // 0 to 1
  nameSuggestions: Customer[];
  amount: number | null;
  type: TransactionType | null;
  needsClarification: boolean;
  clarificationReasons: string[];
}

export interface CustomerSummary {
  customer: Customer;
  balance: number; // positive = customer owes shopkeeper
  totalCredit: number;
  totalPayment: number;
  lastTransactionAt: string | null;
  transactionCount: number;
}
