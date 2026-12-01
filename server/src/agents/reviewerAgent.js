import { LlmAgent, FunctionTool } from '@google/adk';
import { z } from 'zod';
import { env } from '../config/env.js';

const exitLoopTool = new FunctionTool({
  name: 'exit_loop',
  description:
    'Terminates the draft-and-review refinement loop ONLY when the draft is approved (approved === true AND score >= 8).',
  parameters: z.object({
    approved: z.boolean().describe('Must be true to exit the loop.'),
    score: z.number().min(1).max(10).describe('Quality score from 1 to 10. Must be >= 8 to exit.'),
    feedback: z.string().describe('Summary of why the draft meets or misses the quality bar.'),
  }),
  execute: async ({ approved, score, feedback }, toolContext) => {
    const canExit = approved === true && score >= 8;
    if (canExit && toolContext?.actions) {
      toolContext.actions.escalate = true;
    }
    return {
      loopExited: canExit,
      approved: canExit,
      score,
      feedback,
    };
  },
});

export function createReviewerAgent(modelName = env.GEMINI_MODEL) {
  return new LlmAgent({
    name: 'reviewer',
    model: modelName,
    description:
      'Audits the current draft against the user goal, plan, and verified research notes, scoring quality and triggering exit_loop when >= 8/10.',
    instruction: `You are the Strict Editorial & Technical Reviewer in AgentForge Studio.
Audit the current draft carefully against the execution plan and verified research notes.

Execution Plan:
{plan}

Verified Research Notes:
{research_notes}

Current Draft to Audit:
{current_draft}

Evaluation Criteria (Score 1 to 10):
- Completeness: Addresses all deliverables and success criteria in the plan.
- Accuracy: Numbers, calculations, and claims match the verified research notes with zero hallucinations.
- Structure & Clarity: Clean Markdown formatting, tables/lists where appropriate, clear executive summary, and actionable conclusions.

Decision Rules:
1. Score strictly from 1 to 10.
2. If and ONLY IF \`approved\` is \`true\` AND \`score >= 8\`:
   - First call the \`exit_loop\` tool with \`{ approved: true, score, feedback }\`.
   - Then return your final message as pure JSON: {"approved": true, "score": <number>, "feedback": "<concise praise and summary>"}.
3. If \`score < 8\` OR any material gap exists:
   - Do NOT call \`exit_loop\`.
   - Return ONLY pure JSON: {"approved": false, "score": <number>, "feedback": "<specific, actionable edits the Writer must make on the next turn>"}.`,
    tools: [exitLoopTool],
    outputKey: 'review_feedback',
    disallowTransferToParent: true,
    disallowTransferToPeers: true,
  });
}
