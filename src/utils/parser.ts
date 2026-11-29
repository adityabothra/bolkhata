import type { Customer, ParsedEntry, TransactionType } from '../types';

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Converts Devanagari and Bengali numerals to ASCII digits.
 */
export function normalizeNumerals(input: string): string {
  let out = '';
  for (const ch of input) {
    const devIdx = DEVANAGARI_DIGITS.indexOf(ch);
    if (devIdx !== -1) {
      out += String(devIdx);
      continue;
    }
    const benIdx = BENGALI_DIGITS.indexOf(ch);
    if (benIdx !== -1) {
      out += String(benIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

const NUMBER_WORDS: Record<string, number> = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000,

  // Hindi / Hinglish (Romanized)
  ek: 1, do: 2, teen: 3, tin: 3, chaar: 4, char: 4, paanch: 5, panch: 5,
  chhe: 6, che: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20,
  pachis: 25, pachees: 25, tees: 30, tis: 30, chaalis: 40, chalis: 40,
  pachaas: 50, pachas: 50, saath: 60, sath: 60, sattar: 70, assi: 80, nabbe: 90,
  sau: 100, so: 100, hazaar: 1000, hajar: 1000,

  // Hindi (Devanagari)
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
  'छह': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50,
  'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
  'सौ': 100, 'हजार': 1000, 'हज़ार': 1000,

  // Bengali (Romanized)
  dui: 2, pich: 5, chhoy: 6, shat: 7, aat: 8, noy: 9, dosh: 10,
  kuri: 20, tirish: 30, chollish: 40, ponchas: 50, shat_bn: 60,
  shottor: 70, ashi: 80, nobboi: 90,
  eksho: 100, duisho: 200, tinsho: 300, charsho: 400, panchsho: 500, paanchsho: 500,
  sho: 100,

  // Bengali (Script)
  'এক': 1, 'দুই': 2, 'তিন': 3, 'চার': 4, 'পাঁচ': 5,
  'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'দশ': 10,
  'কুড়ি': 20, 'পঁচিশ': 25, 'তিরিশ': 30, 'চল্লিশ': 40, 'পঞ্চাশ': 50,
  'একশো': 100, 'দুশো': 200, 'তিনশো': 300, 'চারশো': 400, 'পাঁচশো': 500,
  'শো': 100, 'হাজার': 1000,
};

const SPECIAL_FRACTION_PHRASES: Array<{ pattern: RegExp; value: number }> = [
  { pattern: /\b(dedh|derh|डेढ़|দেড়)\s*(sau|so|sho|सौ|শো)?\b/i, value: 150 },
  { pattern: /\b(dhai|dhaai|ढाई|আড়াই)\s*(sau|so|sho|सौ|শো)?\b/i, value: 250 },
  { pattern: /\b(sawa|सावा|সোয়া)\s*(sau|so|sho|सौ|শো)\b/i, value: 125 },
  { pattern: /\b(saade|sade|साढ़े|সাড়ে)\s*(sau|so|sho|सौ|শো)\b/i, value: 150 },
];

/**
 * Extracts numeric amount from digits or Hindi/Bengali/English number words.
 */
export function extractAmount(raw: string): { amount: number | null; matchedText: string | null } {
  const normalized = normalizeNumerals(raw);

  // 1. Direct numeric match (e.g. "200", "1,500", "250.50")
  const digitMatch = normalized.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  if (digitMatch) {
    const num = parseFloat(digitMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(num) && num > 0) {
      return { amount: num, matchedText: digitMatch[0] };
    }
  }

  // 2. Special Indian fraction phrases (dedh sau = 150, dhai sau = 250)
  for (const { pattern, value } of SPECIAL_FRACTION_PHRASES) {
    const m = normalized.match(pattern);
    if (m) {
      return { amount: value, matchedText: m[0] };
    }
  }

  // 3. Token-by-token number word parser (e.g. "do sau pachaas" -> 250)
  const tokens = normalized
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let foundAny = false;
  const matchedTokens: string[] = [];

  for (const token of tokens) {
    const val = NUMBER_WORDS[token];
    if (val === undefined) {
      if (foundAny) break;
      continue;
    }
    foundAny = true;
    matchedTokens.push(token);

    if (val === 100) {
      current = (current === 0 ? 1 : current) * 100;
    } else if (val === 1000) {
      current = (current === 0 ? 1 : current) * 1000;
      total += current;
      current = 0;
    } else {
      current += val;
    }
  }

  const finalVal = total + current;
  if (foundAny && finalVal > 0) {
    return { amount: finalVal, matchedText: matchedTokens.join(' ') };
  }

  return { amount: null, matchedText: null };
}

const CREDIT_KEYWORDS = [
  'udhaar', 'udhar', 'baki', 'baaki', 'bakiya', 'liya', 'liye', 'le gaya', 'le gayi',
  'likh do', 'likho', 'khata mein', 'dena hai', 'dhar', 'nilo', 'niyeche', 'baki ache',
  'credit', 'due', 'owed', 'owes',
  'उधार', 'बाकी', 'लिया', 'लिए', 'ले गया', 'लिख दो', 'लिखो', 'खाते में',
  'ধার', 'বাকি', 'নিল', 'নিয়েছে', 'লিখে দাও',
];

const PAYMENT_KEYWORDS = [
  'jama', 'diya', 'diye', 'de gaya', 'de gayi', 'wapas', 'vaapas', 'chukta', 'chuka',
  'mila', 'mile', 'paid', 'pay', 'payment', 'received', 'settled',
  'diyechhe', 'dilo', 'shodh', 'joma', 'ferot',
  'जमा', 'दिया', 'दिए', 'दे गया', 'वापस', 'चुकता', 'मिला', 'मिले',
  'জমা', 'দিল', 'দিয়েছে', 'শোধ', 'ফেরত',
];

/**
 * Classifies whether the utterance is credit (udhaar) or payment (jama).
 */
export function detectTransactionType(raw: string): TransactionType | null {
  const lower = raw.toLowerCase();

  // Disambiguate "ko diya" (shopkeeper gave credit to customer) vs "ne diya" (customer paid shopkeeper)
  let creditScore = 0;
  let paymentScore = 0;

  if (/\bko\b.*\b(diya|diye|दिया)\b/i.test(lower) || /\bকে\b.*\b(দিল|দিয়েছে)\b/i.test(lower)) {
    creditScore += 2;
  }
  if (/\bne\b.*\b(diya|diye|दिया)\b/i.test(lower)) {
    paymentScore += 2;
  }

  for (const kw of CREDIT_KEYWORDS) {
    if (lower.includes(kw)) creditScore += 1;
  }
  for (const kw of PAYMENT_KEYWORDS) {
    if (lower.includes(kw)) paymentScore += 1;
  }

  if (creditScore > paymentScore) return 'credit';
  if (paymentScore > creditScore) return 'payment';
  return null;
}

const STOP_WORDS = new Set([
  'ne', 'ka', 'ke', 'ki', 'ko', 'se', 'mein', 'me', 'pe', 'par', 'er', 'ta', 'te',
  'rupaye', 'rupaya', 'rupees', 'rs', 'inr', 'taka', 'toka', 'ka', 'rupay',
  'aaj', 'abhi', 'khata', 'ledger', 'entry', 'karo', 'kardo', 'kar', 'do', 'dena', 'hai',
  'haan', 'ji', 'bhai', 'sahab', 'da', 'di', 'theke', 'kache',
  'ने', 'का', 'के', 'की', 'को', 'से', 'में', 'रुपये', 'रुपए', 'रुपया', 'आज', 'अभी', 'है', 'कर', 'दो',
  'এর', 'কে', 'থেকে', 'টাকা', 'আজ', 'এখন', 'করে', 'দাও',
]);

/**
 * Extracts likely customer name by stripping amount, keywords, and postpositions.
 */
export function extractCustomerName(raw: string, matchedAmountText: string | null): string {
  let cleaned = normalizeNumerals(raw);

  if (matchedAmountText) {
    cleaned = cleaned.replace(matchedAmountText, ' ');
  }

  // Remove any remaining standalone digits or currency symbols
  cleaned = cleaned.replace(/[₹\d,]+/g, ' ');

  // Remove known credit/payment phrases (longest first)
  const allKeywords = [...CREDIT_KEYWORDS, ...PAYMENT_KEYWORDS].sort((a, b) => b.length - a.length);
  for (const kw of allKeywords) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$|[.,!?।])`, 'gi'), ' ');
  }

  // Split into words and remove stop words
  const words = cleaned
    .replace(/[.,!?।\-_:;"'()]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w.toLowerCase()));

  if (words.length === 0) return '';

  // Keep up to 3 words as customer name, title-cased for Latin scripts
  return words
    .slice(0, 3)
    .map((w) => (/^[a-zA-Z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

function phoneticNormalize(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/ph/g, 'f')
    .replace(/v/g, 'b')
    .replace(/w/g, 'b')
    .replace(/sh/g, 's')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/(.)\1+/g, '$1')
    .replace(/[^a-z0-9\u0900-\u097F\u0980-\u09FF\s]/g, '');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * Fuzzy matches an extracted name against existing customers.
 */
export function matchCustomer(
  extractedName: string,
  customers: Customer[]
): { matchedCustomer: Customer | null; confidence: number; suggestions: Customer[] } {
  if (!extractedName || customers.length === 0) {
    return { matchedCustomer: null, confidence: 0, suggestions: [] };
  }

  const targetNorm = phoneticNormalize(extractedName);
  const scored = customers.map((customer) => {
    const custNorm = phoneticNormalize(customer.name);
    const maxLen = Math.max(targetNorm.length, custNorm.length, 1);
    const dist = levenshtein(targetNorm, custNorm);
    let score = 1 - dist / maxLen;

    // Boost prefix or substring match (e.g. "Ramesh" vs "Ramesh Sharma")
    if (custNorm.startsWith(targetNorm) || targetNorm.startsWith(custNorm)) {
      score = Math.max(score, 0.85);
    }
    return { customer, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const suggestions = scored.filter((s) => s.score >= 0.45).slice(0, 3).map((s) => s.customer);

  if (top && top.score >= 0.62) {
    return {
      matchedCustomer: top.customer,
      confidence: Number(top.score.toFixed(2)),
      suggestions,
    };
  }

  return { matchedCustomer: null, confidence: top ? Number(top.score.toFixed(2)) : 0, suggestions };
}

/**
 * Full pipeline: parses a Hindi / Bengali / Hinglish voice transcript into a structured ledger entry.
 * Never silently guesses when critical fields are missing or uncertain.
 */
export function parseVoiceUtterance(rawTranscript: string, customers: Customer[]): ParsedEntry {
  const trimmed = rawTranscript.trim();
  const { amount, matchedText } = extractAmount(trimmed);
  const type = detectTransactionType(trimmed);
  const customerName = extractCustomerName(trimmed, matchedText);
  const { matchedCustomer, confidence, suggestions } = matchCustomer(customerName, customers);

  const clarificationReasons: string[] = [];
  if (!customerName) {
    clarificationReasons.push('Customer name was not clear');
  } else if (matchedCustomer && confidence < 0.85) {
    clarificationReasons.push(`Matched "${customerName}" to existing customer "${matchedCustomer.name}"`);
  }
  if (amount === null) {
    clarificationReasons.push('Amount was not clear');
  }
  if (type === null) {
    clarificationReasons.push('Unclear if Udhaar (credit) or Jama (payment)');
  }

  return {
    rawTranscript: trimmed,
    customerName: matchedCustomer ? matchedCustomer.name : customerName,
    matchedCustomer,
    matchConfidence: confidence,
    nameSuggestions: suggestions,
    amount,
    type,
    needsClarification: clarificationReasons.length > 0,
    clarificationReasons,
  };
}

const YES_WORDS = ['haan', 'ha', 'han', 'yes', 'ok', 'okay', 'theek', 'thik', 'save', 'sahi', 'हाँ', 'हां', 'ठीक', 'হ্যাঁ', 'ঠিক'];
const NO_WORDS = ['nahi', 'nahin', 'na', 'no', 'cancel', 'galat', 'badlo', 'नहीं', 'ना', 'না', 'ভুল'];

export function isConfirmationYes(transcript: string): boolean {
  const lower = transcript.toLowerCase().trim();
  return YES_WORDS.some((w) => lower.includes(w));
}

export function isConfirmationNo(transcript: string): boolean {
  const lower = transcript.toLowerCase().trim();
  return NO_WORDS.some((w) => lower.includes(w));
}
