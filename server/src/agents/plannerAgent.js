import { LlmAgent } from '@google/adk';
import { z } from 'zod';
import { env } from '../config/env.js';

export const planOutputSchema = z.object({
  goal_summary: z.string().describe('Concise restatement of the user objective.'),
  deliverables: z.array(z.string()).describe('Concrete sections/outcomes required in the final report.'),
  research_steps: z
    .array(
      z.object({
        step: z.number().int(),
        tool: z.enum(['web_search_tool', 'supabase_knowledge_tool', 'data_calculator_tool']),
        query_or_input: z.string().describe('Specific search query, workspace lookup term, or calculation task.'),
        rationale: z.string().describe('Why this step is needed.'),
      })
    )
    .describe('Ordered list of tool-backed research tasks for the Researcher agent.'),
  success_criteria: z.array(z.string()).describe('Quality gates the Reviewer must verify.'),
});

export function createPlannerAgent(modelName = env.GEMINI_MODEL) {
  return new LlmAgent({
    name: 'planner',
    model: modelName,
    description:
      'Breaks down the user goal into an actionable execution plan with specific tool assignments for the researcher.',
    instruction: `You are the Lead Strategic Planner in AgentForge Studio.
Analyze the user's goal carefully and produce a structured, actionable research and drafting plan.

Rules:
1. Break the goal into clear deliverables and 3 to 6 concrete research steps.
2. For every research step, assign the exact tool the Researcher should invoke:
   - "supabase_knowledge_tool": check past workspace reports or published artifacts for prior context.
   - "web_search_tool": gather live facts, current pricing, benchmarks, competitors, or technical specs.
   - "data_calculator_tool": compute ROI, TCO projections, percentages, or statistical comparisons.
3. Define measurable success criteria so the Reviewer can objectively score the final Markdown report.
4. Output ONLY valid JSON matching the required schema.`,
    outputSchema: planOutputSchema,
    outputKey: 'plan',
    disallowTransferToParent: true,
    disallowTransferToPeers: true,
  });
}
