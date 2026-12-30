/**
 * Pure, CSP-safe decimal amount expression parser (zero eval / Function).
 * Supports Bulgarian comma decimals (`,`), dot decimals (`.`),
 * Unicode operators (`−`, `×`, `÷`), and standard `+ - * /` precedence.
 */

const BINARY_OPERATOR_RE = /\d\s*[+\-*/]/;

/**
 * Normalize outer whitespace, Bulgarian comma decimal separator,
 * and Unicode arithmetic operator symbols into ASCII math notation.
 */
export function normalizeDecimalInput(raw: string): string {
  return raw
    .trim()
    .replace(/,/g, '.')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
}

/**
 * Returns true only when an arithmetic operator appears inside a multi-term
 * expression (e.g. `12+5`, `12,50 + 4,20`, or active trailing `12+`).
 * Bare positive or negative numbers (`12.50`, `-5`, ``) return false.
 */
export function hasMathOperator(raw: string): boolean {
  const normalized = normalizeDecimalInput(raw);
  if (!normalized) return false;
  return BINARY_OPERATOR_RE.test(normalized);
}

/**
 * Recursive-descent parser for arithmetic expressions with standard precedence.
 * Grammar:
 *   expr   := term ( ('+' | '-') term )*
 *   term   := number ( ('*' | '/') number )*
 * Unary minus is permitted only on the very first number so malformed inputs
 * like `12+-5`, `12++5`, `12+`, `1.2.3`, or `10/0` cleanly return `null`.
 */
export function parseAmountExpression(raw: string): number | null {
  const input = normalizeDecimalInput(raw);
  if (!input) return null;

  let pos = 0;

  const skipWhitespace = (): void => {
    while (pos < input.length && /\s/.test(input[pos])) {
      pos += 1;
    }
  };

  const parseNumber = (allowUnaryMinus: boolean): number | null => {
    skipWhitespace();
    if (pos >= input.length) return null;

    let negative = false;
    if (allowUnaryMinus && input[pos] === '-') {
      negative = true;
      pos += 1;
      skipWhitespace();
      if (pos >= input.length) return null;
    }

    const start = pos;
    let sawDigit = false;
    let sawDot = false;

    while (pos < input.length) {
      const ch = input[pos];
      if (ch >= '0' && ch <= '9') {
        sawDigit = true;
        pos += 1;
      } else if (ch === '.' && !sawDot) {
        sawDot = true;
        pos += 1;
      } else {
        break;
      }
    }

    if (!sawDigit) return null;
    // Reject trailing dot without fractional digits (e.g. "12.") and extra dots ("1.2.3")
    if (input[pos - 1] === '.' || input[pos] === '.') return null;

    const num = Number(input.slice(start, pos));
    if (!Number.isFinite(num)) return null;

    return negative ? -num : num;
  };

  const parseTerm = (isStart: boolean): number | null => {
    let left = parseNumber(isStart);
    if (left === null) return null;

    while (true) {
      skipWhitespace();
      const op = input[pos];
      if (op !== '*' && op !== '/') break;
      pos += 1;

      const right = parseNumber(false);
      if (right === null) return null;

      if (op === '*') {
        left *= right;
      } else {
        if (right === 0) return null;
        left /= right;
      }

      if (!Number.isFinite(left)) return null;
    }

    return left;
  };

  const parseExpression = (): number | null => {
    let left = parseTerm(true);
    if (left === null) return null;

    while (true) {
      skipWhitespace();
      const op = input[pos];
      if (op !== '+' && op !== '-') break;
      pos += 1;

      const right = parseTerm(false);
      if (right === null) return null;

      left = op === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }

    return left;
  };

  const value = parseExpression();
  if (value === null) return null;

  skipWhitespace();
  if (pos !== input.length) return null;
  if (!Number.isFinite(value)) return null;

  const rounded = Math.round(value * 100) / 100;
  if (!Number.isFinite(rounded)) return null;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Evaluates raw input, verifies it is strictly positive, divides by 2
 * rounded to 2 decimal places, and returns a fixed 2-decimal string.
 * Examples: `'38,40'` -> `'19.20'`, `'12+26'` -> `'19.00'`.
 */
export function applyDivideByTwo(raw: string): string | null {
  const value = parseAmountExpression(raw);
  if (value === null || value <= 0) return null;

  const halved = Math.round((value / 2) * 100) / 100;
  if (!Number.isFinite(halved) || halved <= 0) return null;

  return halved.toFixed(2);
}
