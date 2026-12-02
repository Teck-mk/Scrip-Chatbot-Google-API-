import { FunctionDeclaration, Type } from '@google/genai';

export const evaluateMathDeclaration: FunctionDeclaration = {
  name: 'evaluate_math_expression',
  description:
    'Berechnet präzise numerische und zahlentheoretische Ausdrücke zur unabhängigen Kontrolle (z. B. Arithmetik, Potenzen, Wurzeln, Trigonometrie, Logarithmen, Fakultäten, Primzahlprüfung, ggT/gcd, Kombinatorik nCr). Kein Ersatz für formale Beweise.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      expression: {
        type: Type.STRING,
        description:
          'Mathematischer Ausdruck, z. B. "1^3 + 12^3", "isPrime(1729)", "gcd(1729, 1001)", "nCr(12, 5)", "sin(pi/6) + sqrt(2)"',
      },
    },
    required: ['expression'],
  },
};

function isPrime(n: number): number {
  if (!Number.isInteger(n) || n < 2) return 0;
  if (n === 2 || n === 3) return 1;
  if (n % 2 === 0 || n % 3 === 0) return 0;
  const limit = Math.floor(Math.sqrt(n));
  for (let i = 5; i <= limit; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return 0;
  }
  return 1;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) {
    throw new Error('Fakultät nur für ganze Zahlen 0..170 definiert');
  }
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function nCr(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n || n > 170) {
    throw new Error('Ungültige Parameter für nCr');
  }
  const r = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= r; i++) {
    res = (res * (n - r + i)) / i;
  }
  return Math.round(res);
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.eE]/.test(expr[i])) {
        if ((expr[i] === 'e' || expr[i] === 'E') && (expr[i + 1] === '+' || expr[i + 1] === '-')) {
          numStr += expr[i] + expr[i + 1];
          i += 2;
          continue;
        }
        numStr += expr[i];
        i++;
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error(`Ungültige Zahl: ${numStr}`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        id += expr[i];
        i++;
      }
      tokens.push({ type: 'id', value: id });
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if ('+-*/^%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Nicht unterstütztes Zeichen: ${ch}`);
  }
  return tokens;
}

export function safeEvaluateMath(expression: string): {
  ok: boolean;
  result?: number | string;
  error?: string;
} {
  try {
    if (!expression || expression.length > 500) {
      return { ok: false, error: 'Ausdruck fehlt oder überschreitet 500 Zeichen.' };
    }
    const tokens = tokenize(expression);
    let pos = 0;

    const peek = (): Token | undefined => tokens[pos];
    const consume = (): Token => tokens[pos++];

    const parseExpression = (): number => parseAddSub();

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { value: string }).value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[*/%]$/)) {
        const op = (consume() as { value: string }).value;
        const right = parsePower();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division durch Null');
          left /= right;
        } else {
          left %= right;
        }
      }
      return left;
    };

    const parsePower = (): number => {
      const base = parseUnary();
      if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      if (peek()?.type === 'op' && ((peek() as { value: string }).value === '-' || (peek() as { value: string }).value === '+')) {
        const op = (consume() as { value: string }).value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) throw new Error('Unerwartetes Ende des Ausdrucks');

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }

      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseExpression();
        const close = consume();
        if (!close || close.type !== 'paren' || close.value !== ')') {
          throw new Error('Schließende Klammer erwartet');
        }
        return val;
      }

      if (tok.type === 'id') {
        consume();
        const name = tok.value.toLowerCase();
        // Constants
        if (peek()?.type !== 'paren' || (peek() as { value: string }).value !== '(') {
          if (name === 'pi') return Math.PI;
          if (name === 'e') return Math.E;
          if (name === 'phi') return (1 + Math.sqrt(5)) / 2;
          throw new Error(`Unbekannte Konstante: ${tok.value}`);
        }
        // Function call
        consume(); // '('
        const args: number[] = [];
        if (!(peek()?.type === 'paren' && (peek() as { value: string }).value === ')')) {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        const close = consume();
        if (!close || close.type !== 'paren' || close.value !== ')') {
          throw new Error(`Schließende Klammer nach ${tok.value}(...) erwartet`);
        }

        switch (name) {
          case 'sqrt':
            return Math.sqrt(args[0]);
          case 'cbrt':
            return Math.cbrt(args[0]);
          case 'abs':
            return Math.abs(args[0]);
          case 'sin':
            return Math.sin(args[0]);
          case 'cos':
            return Math.cos(args[0]);
          case 'tan':
            return Math.tan(args[0]);
          case 'asin':
            return Math.asin(args[0]);
          case 'acos':
            return Math.acos(args[0]);
          case 'atan':
            return Math.atan(args[0]);
          case 'ln':
          case 'log':
            return args.length === 2 ? Math.log(args[0]) / Math.log(args[1]) : Math.log(args[0]);
          case 'log10':
            return Math.log10(args[0]);
          case 'log2':
            return Math.log2(args[0]);
          case 'exp':
            return Math.exp(args[0]);
          case 'floor':
            return Math.floor(args[0]);
          case 'ceil':
            return Math.ceil(args[0]);
          case 'round':
            return Math.round(args[0]);
          case 'pow':
            return Math.pow(args[0], args[1]);
          case 'min':
            return Math.min(...args);
          case 'max':
            return Math.max(...args);
          case 'factorial':
          case 'fact':
            return factorial(args[0]);
          case 'gcd':
          case 'ggt':
            return gcd(args[0], args[1]);
          case 'isprime':
            return isPrime(args[0]);
          case 'ncr':
          case 'binom':
            return nCr(args[0], args[1]);
          default:
            throw new Error(`Unbekannte Funktion: ${tok.value}`);
        }
      }

      throw new Error('Unerwartetes Token im Ausdruck');
    };

    const result = parseExpression();
    if (pos < tokens.length) {
      throw new Error('Überzählige Zeichen am Ende des Ausdrucks');
    }
    return { ok: true, result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Berechnungsfehler',
    };
  }
}
