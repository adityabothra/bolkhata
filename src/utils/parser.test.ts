import { describe, expect, it } from 'vitest';
import {
  detectTransactionType,
  extractAmount,
  isConfirmationNo,
  isConfirmationYes,
  parseVoiceUtterance,
} from './parser';
import type { Customer } from '../types';

const SAMPLE_CUSTOMERS: Customer[] = [
  { id: '1', name: 'Ramesh', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: '2', name: 'Sunita Devi', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: '3', name: 'Rahim Mia', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: '4', name: 'Bikash', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
];

describe('BolKhata multilingual voice parser', () => {
  it('parses Hinglish credit utterance with digits', () => {
    const res = parseVoiceUtterance('Ramesh ne 200 ka udhaar liya', SAMPLE_CUSTOMERS);
    expect(res.customerName).toBe('Ramesh');
    expect(res.amount).toBe(200);
    expect(res.type).toBe('credit');
    expect(res.needsClarification).toBe(false);
  });

  it('parses Hindi number words and Devanagari script', () => {
    const res = parseVoiceUtterance('रमेश ने दो सौ पचास रुपये उधार लिए', SAMPLE_CUSTOMERS);
    expect(res.amount).toBe(250);
    expect(res.type).toBe('credit');
  });

  it('parses Indian fraction phrases like dedh sau and dhai sau', () => {
    expect(extractAmount('dedh sau rupaye').amount).toBe(150);
    expect(extractAmount('dhai sau taka').amount).toBe(250);
  });

  it('parses Bengali payment utterance with Bengali numerals', () => {
    const res = parseVoiceUtterance('রহিম মিয়া ৫০০ টাকা জমা দিল', SAMPLE_CUSTOMERS);
    expect(res.amount).toBe(500);
    expect(res.type).toBe('payment');
  });

  it('fuzzy matches slightly misheard customer names (Vikash -> Bikash)', () => {
    const res = parseVoiceUtterance('Vikash ne 300 jama kiya', SAMPLE_CUSTOMERS);
    expect(res.matchedCustomer?.name).toBe('Bikash');
    expect(res.amount).toBe(300);
    expect(res.type).toBe('payment');
  });

  it('flags clarification when amount or type is missing (never guesses)', () => {
    const res = parseVoiceUtterance('Ramesh ka khata', SAMPLE_CUSTOMERS);
    expect(res.needsClarification).toBe(true);
    expect(res.amount).toBeNull();
    expect(res.type).toBeNull();
    expect(res.clarificationReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('detects voice confirmation yes/no in Hindi, Bengali, and Hinglish', () => {
    expect(isConfirmationYes('haan save karo')).toBe(true);
    expect(isConfirmationYes('হ্যাঁ')).toBe(true);
    expect(isConfirmationYes('हाँ ठीक है')).toBe(true);
    expect(isConfirmationNo('nahi galat hai')).toBe(true);
    expect(isConfirmationNo('না')).toBe(true);
  });

  it('detects credit vs payment keywords accurately', () => {
    expect(detectTransactionType('500 ka baki likho')).toBe('credit');
    expect(detectTransactionType('500 wapas diya')).toBe('payment');
    expect(detectTransactionType('300 taka shodh dilo')).toBe('payment');
    expect(detectTransactionType('Ramesh ko 500 diya')).toBe('credit');
    expect(detectTransactionType('Ramesh ne 500 diya')).toBe('payment');
  });
});
