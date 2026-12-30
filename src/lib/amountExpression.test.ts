import { describe, it, expect } from 'vitest';
import {
  normalizeDecimalInput,
  hasMathOperator,
  parseAmountExpression,
  applyDivideByTwo,
} from './amountExpression';

describe('amountExpression', () => {
  describe('normalizeDecimalInput', () => {
    it('trims spaces, converts comma to dot, and maps Unicode math symbols', () => {
      expect(normalizeDecimalInput('  12,50 × 2 − 3,00 ÷ 1,5  ')).toBe('12.50 * 2 - 3.00 / 1.5');
    });

    it('returns empty string for whitespace-only input', () => {
      expect(normalizeDecimalInput('   \t ')).toBe('');
    });
  });

  describe('hasMathOperator', () => {
    it('returns false for empty strings and bare numbers', () => {
      expect(hasMathOperator('')).toBe(false);
      expect(hasMathOperator('   ')).toBe(false);
      expect(hasMathOperator('12')).toBe(false);
      expect(hasMathOperator('12.50')).toBe(false);
      expect(hasMathOperator('12,50')).toBe(false);
      expect(hasMathOperator('-5')).toBe(false);
      expect(hasMathOperator('+')).toBe(false);
    });

    it('returns true when an operator follows a numeric term', () => {
      expect(hasMathOperator('12+')).toBe(true);
      expect(hasMathOperator('12,50 + 4,20')).toBe(true);
      expect(hasMathOperator('20−5')).toBe(true);
      expect(hasMathOperator('3×4')).toBe(true);
      expect(hasMathOperator('10÷2')).toBe(true);
    });
  });

  describe('parseAmountExpression', () => {
    it('parses integers, dot decimals, and Bulgarian comma decimals', () => {
      expect(parseAmountExpression('42')).toBe(42);
      expect(parseAmountExpression('12.50')).toBe(12.5);
      expect(parseAmountExpression('12,50')).toBe(12.5);
      expect(parseAmountExpression('.5')).toBe(0.5);
      expect(parseAmountExpression(',75')).toBe(0.75);
      expect(parseAmountExpression('0')).toBe(0);
      expect(parseAmountExpression('-5')).toBe(-5);
    });

    it('evaluates compound expressions with standard operator precedence', () => {
      expect(parseAmountExpression('12,50 + 4,20')).toBe(16.7);
      expect(parseAmountExpression('10 + 2 * 5')).toBe(20);
      expect(parseAmountExpression('100 - 20 - 5.5')).toBe(74.5);
      expect(parseAmountExpression('20 − 4 × 2 + 6 ÷ 3')).toBe(14);
      expect(parseAmountExpression('10 / 3')).toBe(3.33);
      expect(parseAmountExpression('5 - 10')).toBe(-5);
      expect(parseAmountExpression('5 - 5')).toBe(0);
    });

    it('returns null for empty, malformed, non-numeric, or division-by-zero inputs', () => {
      expect(parseAmountExpression('')).toBeNull();
      expect(parseAmountExpression('   ')).toBeNull();
      expect(parseAmountExpression('abc')).toBeNull();
      expect(parseAmountExpression('12+')).toBeNull();
      expect(parseAmountExpression('12++')).toBeNull();
      expect(parseAmountExpression('12++5')).toBeNull();
      expect(parseAmountExpression('12+-5')).toBeNull();
      expect(parseAmountExpression('12*')).toBeNull();
      expect(parseAmountExpression('12/')).toBeNull();
      expect(parseAmountExpression('+12')).toBeNull();
      expect(parseAmountExpression('1.2.3')).toBeNull();
      expect(parseAmountExpression('12.')).toBeNull();
      expect(parseAmountExpression('10 / 0')).toBeNull();
      expect(parseAmountExpression('10 ÷ 0.00')).toBeNull();
      expect(parseAmountExpression('12 34')).toBeNull();
      expect(parseAmountExpression('10 + (2)')).toBeNull();
      expect(parseAmountExpression('1e309')).toBeNull();
      expect(parseAmountExpression('9'.repeat(308))).toBeNull();
      expect(parseAmountExpression(`${'9'.repeat(160)}*${'9'.repeat(160)}`)).toBeNull();
    });
  });

  describe('applyDivideByTwo', () => {
    it('divides positive numbers and expressions by 2 with 2-decimal formatting', () => {
      expect(applyDivideByTwo('38,40')).toBe('19.20');
      expect(applyDivideByTwo('12+26')).toBe('19.00');
      expect(applyDivideByTwo('10')).toBe('5.00');
      expect(applyDivideByTwo('10.01')).toBe('5.01');
      expect(applyDivideByTwo('0.01')).toBe('0.01');
    });

    it('returns null for zero, negative, or invalid inputs', () => {
      expect(applyDivideByTwo('0')).toBeNull();
      expect(applyDivideByTwo('-10')).toBeNull();
      expect(applyDivideByTwo('12+')).toBeNull();
      expect(applyDivideByTwo('abc')).toBeNull();
      expect(applyDivideByTwo('10 / 0')).toBeNull();
    });
  });
});
