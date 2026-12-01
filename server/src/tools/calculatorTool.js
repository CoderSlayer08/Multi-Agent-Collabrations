import { FunctionTool } from '@google/adk';
import { z } from 'zod';

/**
 * Safe recursive-descent arithmetic expression evaluator (no eval / Function).
 * Supports +, -, *, /, %, ^, parentheses, and numeric literals.
 */
export function evaluateSafeExpression(expr) {
  const input = String(expr || '').trim();
  if (!input) {
    throw new Error('Expression cannot be empty.');
  }

  let pos = 0;

  function skipWhitespace() {
    while (pos < input.length && /\s/.test(input[pos])) pos++;
  }

  function parseExpression() {
    let value = parseTerm();
    skipWhitespace();
    while (pos < input.length && (input[pos] === '+' || input[pos] === '-')) {
      const op = input[pos++];
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
      skipWhitespace();
    }
    return value;
  }

  function parseTerm() {
    let value = parsePower();
    skipWhitespace();
    while (pos < input.length && (input[pos] === '*' || input[pos] === '/' || input[pos] === '%')) {
      const op = input[pos++];
      const right = parsePower();
      if (op === '*') value *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero.');
        value /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero.');
        value %= right;
      }
      skipWhitespace();
    }
    return value;
  }

  function parsePower() {
    const base = parseUnary();
    skipWhitespace();
    if (pos < input.length && input[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    skipWhitespace();
    if (input[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (input[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    skipWhitespace();
    if (input[pos] === '(') {
      pos++;
      const inner = parseExpression();
      skipWhitespace();
      if (input[pos] !== ')') {
        throw new Error('Mismatched parentheses in expression.');
      }
      pos++;
      return inner;
    }

    const start = pos;
    let hasDot = false;
    while (pos < input.length && (/[0-9]/.test(input[pos]) || (input[pos] === '.' && !hasDot))) {
      if (input[pos] === '.') hasDot = true;
      pos++;
    }

    if (pos === start) {
      throw new Error(`Unexpected token "${input[pos] || 'EOF'}" at position ${pos}.`);
    }

    const num = Number(input.slice(start, pos));
    if (!Number.isFinite(num)) {
      throw new Error('Evaluated number is not finite.');
    }
    return num;
  }

  const result = parseExpression();
  skipWhitespace();
  if (pos < input.length) {
    throw new Error(`Unexpected trailing character "${input[pos]}" at position ${pos}.`);
  }
  return result;
}

function computeStats(values) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('values array must contain at least one number.');
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / values.length;
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  const stdev = Math.sqrt(variance);

  return {
    count: values.length,
    sum: Number(sum.toFixed(6)),
    mean: Number(mean.toFixed(6)),
    median: Number(median.toFixed(6)),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdev: Number(stdev.toFixed(6)),
  };
}

export const dataCalculatorTool = new FunctionTool({
  name: 'data_calculator_tool',
  description:
    'Safely evaluates mathematical formulas, ROI/cost projections, CAGR, and statistical metrics (sum, mean, median, stdev) for quantitative analysis.',
  parameters: z.object({
    operation: z
      .enum(['expression', 'roi', 'cagr', 'statistics', 'tco_projection'])
      .describe('The quantitative calculation mode to execute.'),
    expression: z
      .string()
      .optional()
      .describe('Arithmetic formula when operation="expression", e.g., "(1200 * 12) + (450 * 12)".'),
    values: z
      .array(z.number())
      .optional()
      .describe('Numeric array when operation="statistics".'),
    investment: z.number().optional().describe('Initial cost/investment for ROI or TCO.'),
    totalReturn: z.number().optional().describe('Total expected return/savings for ROI.'),
    beginningValue: z.number().optional().describe('Starting value for CAGR.'),
    endingValue: z.number().optional().describe('Ending value for CAGR.'),
    years: z.number().optional().describe('Positive number of years for CAGR or TCO projection.'),
    monthlyCost: z.number().optional().describe('Recurring monthly cost for TCO projection.'),
    oneTimeSetupCost: z.number().optional().default(0).describe('Upfront setup cost for TCO.'),
  }),
  execute: async (input) => {
    switch (input.operation) {
      case 'expression': {
        if (!input.expression) {
          throw new Error('`expression` is required when operation is "expression".');
        }
        const value = evaluateSafeExpression(input.expression);
        return {
          operation: 'expression',
          expression: input.expression,
          result: Number(value.toFixed(6)),
        };
      }

      case 'roi': {
        const inv = input.investment ?? 0;
        const ret = input.totalReturn ?? 0;
        if (inv <= 0) {
          throw new Error('`investment` must be greater than 0 for ROI calculation.');
        }
        const netProfit = ret - inv;
        const roiPercent = (netProfit / inv) * 100;
        return {
          operation: 'roi',
          investment: inv,
          totalReturn: ret,
          netProfit: Number(netProfit.toFixed(2)),
          roiPercent: Number(roiPercent.toFixed(2)),
        };
      }

      case 'cagr': {
        const start = input.beginningValue ?? 0;
        const end = input.endingValue ?? 0;
        const yrs = input.years ?? 1;
        if (yrs <= 0) {
          throw new Error('`years` must be greater than 0 for CAGR.');
        }
        if (start <= 0 || end <= 0) {
          throw new Error('`beginningValue` and `endingValue` must be > 0 for CAGR.');
        }
        const cagr = (Math.pow(end / start, 1 / yrs) - 1) * 100;
        return {
          operation: 'cagr',
          beginningValue: start,
          endingValue: end,
          years: yrs,
          cagrPercent: Number(cagr.toFixed(2)),
        };
      }

      case 'statistics': {
        return {
          operation: 'statistics',
          ...computeStats(input.values),
        };
      }

      case 'tco_projection': {
        const monthly = input.monthlyCost ?? 0;
        const setup = input.oneTimeSetupCost ?? 0;
        const yrs = input.years ?? 1;
        if (yrs <= 0) {
          throw new Error('`years` must be greater than 0 for TCO projection.');
        }
        const months = Math.round(yrs * 12);
        const totalCost = setup + monthly * months;
        return {
          operation: 'tco_projection',
          oneTimeSetupCost: setup,
          monthlyCost: monthly,
          years: yrs,
          months,
          annualRecurringCost: Number((monthly * 12).toFixed(2)),
          totalCostOfOwnership: Number(totalCost.toFixed(2)),
        };
      }

      default:
        throw new Error(`Unsupported operation: ${input.operation}`);
    }
  },
});
