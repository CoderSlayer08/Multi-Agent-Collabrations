import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSafeExpression, dataCalculatorTool } from '../src/tools/calculatorTool.js';
import { assessGoalClarity } from '../src/services/runExecutor.js';
import { createAgentForgeWorkflow } from '../src/agents/rootWorkflow.js';
import { withRetry } from '../src/utils/retry.js';

test('evaluateSafeExpression computes arithmetic with precedence and parentheses', () => {
  assert.equal(evaluateSafeExpression('(1200 * 12) + (450 * 12)'), 19800);
  assert.equal(evaluateSafeExpression('2 ^ 3 + 4 * 5'), 28);
  assert.throws(() => evaluateSafeExpression('10 / 0'), /Division by zero/);
  assert.throws(() => evaluateSafeExpression('process.exit(1)'), /Unexpected token/);
});

test('dataCalculatorTool computes ROI, CAGR, TCO, and statistics', async () => {
  const roi = await dataCalculatorTool.execute({
    operation: 'roi',
    investment: 10000,
    totalReturn: 14500,
  });
  assert.equal(roi.netProfit, 4500);
  assert.equal(roi.roiPercent, 45);

  const stats = await dataCalculatorTool.execute({
    operation: 'statistics',
    values: [10, 20, 30, 40],
  });
  assert.equal(stats.mean, 25);
  assert.equal(stats.median, 25);
  assert.equal(stats.sum, 100);
});

test('assessGoalClarity catches short or vague prompts before starting ADK Runner', () => {
  const shortRes = assessGoalClarity('hi');
  assert.ok(shortRes);
  assert.equal(shortRes.questions.length, 3);

  const vagueRes = assessGoalClarity('do research');
  assert.ok(vagueRes);

  const goodRes = assessGoalClarity(
    'Compare Postgres on Supabase vs AWS RDS for a 50k MAU SaaS app including 3-year TCO projection.'
  );
  assert.equal(goodRes, null);
});

test('createAgentForgeWorkflow builds @google/adk SequentialAgent + LoopAgent hierarchy', () => {
  const { rootWorkflow, loopMaxIterations, clampedTurns } = createAgentForgeWorkflow({ maxTurns: 6 });
  assert.equal(clampedTurns, 6);
  assert.equal(loopMaxIterations, 4);
  assert.equal(rootWorkflow.name, 'orchestrator');
  assert.equal(rootWorkflow.subAgents.length, 3);
  assert.equal(rootWorkflow.subAgents[0].name, 'planner');
  assert.equal(rootWorkflow.subAgents[1].name, 'researcher');
  assert.equal(rootWorkflow.subAgents[2].name, 'draft_review_loop');
  assert.equal(rootWorkflow.subAgents[2].subAgents.length, 2);
  assert.equal(rootWorkflow.subAgents[2].subAgents[0].name, 'writer');
  assert.equal(rootWorkflow.subAgents[2].subAgents[1].name, 'reviewer');
});

test('withRetry retries transient errors with backoff and resolves', async () => {
  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('Transient 503 error');
      }
      return 'ok';
    },
    { maxRetries: 2, baseDelayMs: 10 }
  );
  assert.equal(result, 'ok');
  assert.equal(attempts, 3);
});
