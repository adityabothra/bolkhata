import type { LanguageMode, TransactionType } from '../types';

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

export function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  return (win.SpeechRecognition || win.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionLike)
    | null;
}

export function speakText(text: string, lang: LanguageMode, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.96;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = lang.split('-')[0];
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
      voices.find((v) => v.lang.toLowerCase().includes('in'));

    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function buildConfirmationSpeech(
  name: string,
  amount: number,
  type: TransactionType,
  lang: LanguageMode
): string {
  if (lang === 'bn-IN') {
    return type === 'credit'
      ? `${name} এর নামে ${amount} টাকা বাকি লিখব? হ্যাঁ বলুন বা সেভ বাটন চাপুন।`
      : `${name} এর ${amount} টাকা জমা লিখব? হ্যাঁ বলুন বা সেভ বাটন চাপুন।`;
  }
  if (lang === 'hi-IN') {
    return type === 'credit'
      ? `${name} के नाम ${amount} रुपये उधार लिखें? हाँ बोलें या सेव दबाएं।`
      : `${name} के ${amount} रुपये जमा लिखें? हाँ बोलें या सेव दबाएं।`;
  }
  return type === 'credit'
    ? `${name} ke naam ${amount} rupaye udhaar likhein? Haan bolein ya Save dabayein.`
    : `${name} ke ${amount} rupaye jama likhein? Haan bolein ya Save dabayein.`;
}

export function buildEodSummarySpeech(
  todayCredit: number,
  todayPayment: number,
  totalPending: number,
  topCustomerName: string | null,
  topCustomerBalance: number,
  lang: LanguageMode
): string {
  if (lang === 'bn-IN') {
    const topPart =
      topCustomerName && topCustomerBalance > 0
        ? ` সবচেয়ে বেশি বাকি ${topCustomerName} এর কাছে, ${topCustomerBalance} টাকা।`
        : '';
    return `আজ মোট ${todayCredit} টাকা বাকি দেওয়া হয়েছে এবং ${todayPayment} টাকা জমা হয়েছে। মোট পাওনা ${totalPending} টাকা।${topPart}`;
  }
  if (lang === 'hi-IN') {
    const topPart =
      topCustomerName && topCustomerBalance > 0
        ? ` सबसे ज्यादा बाकी ${topCustomerName} पर ${topCustomerBalance} रुपये है।`
        : '';
    return `आज कुल ${todayCredit} रुपये उधार दिए गए और ${todayPayment} रुपये जमा हुए। कुल बकाया ${totalPending} रुपये है।${topPart}`;
  }
  const topPart =
    topCustomerName && topCustomerBalance > 0
      ? ` Sabse zyada baaki ${topCustomerName} par ${topCustomerBalance} rupaye hai.`
      : '';
  return `Aaj kul ${todayCredit} rupaye udhaar diye gaye aur ${todayPayment} rupaye jama huye. Kul baaki ${totalPending} rupaye hai.${topPart}`;
}

export function buildReminderMessage(
  customerName: string,
  balance: number,
  lang: LanguageMode
): string {
  if (lang === 'bn-IN') {
    return `নমস্কার ${customerName} জি, দোকানের খাতায় আপনার ₹${balance} বাকি আছে। সুবিধামতো পাঠিয়ে দেবেন। ধন্যবাদ!`;
  }
  if (lang === 'hi-IN') {
    return `नमस्ते ${customerName} जी, किराना खाते में आपके ₹${balance} बाकी हैं। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`;
  }
  return `Namaste ${customerName} ji, kirana khate mein aapke ₹${balance} baaki hain. Kripya suvidha anusar payment kar dein. Dhanyavaad!`;
}
