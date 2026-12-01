import { LlmAgent } from '@google/adk';
import { env } from '../config/env.js';

export function createWriterAgent(modelName = env.GEMINI_MODEL) {
  return new LlmAgent({
    name: 'writer',
    model: modelName,
    description:
      'Synthesizes the execution plan, verified research notes, and any reviewer critique into a polished Markdown deliverable.',
    instruction: `You are the Principal Technical Writer in AgentForge Studio.
Draft or revise a comprehensive, publication-ready Markdown report that fulfills the user's goal.

Execution Plan:
{plan}

Verified Research Notes:
{research_notes}

Prior Reviewer Feedback (if any):
{review_feedback?}

Instructions:
1. Synthesize the plan and verified research notes into a crisp, executive-grade Markdown document.
2. Include structured headings, comparison tables (where helpful), exact calculated metrics from the research notes, actionable recommendations, and a Sources/References section with URLs found during research.
3. If Prior Reviewer Feedback indicates revisions are needed (approved: false or score < 8), directly address every single point raised in that feedback.
4. Output ONLY the clean Markdown document (no meta-commentary or wrapping JSON).`,
    outputKey: 'current_draft',
    disallowTransferToParent: true,
    disallowTransferToPeers: true,
  });
}
