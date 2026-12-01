import { SequentialAgent, LoopAgent, InMemorySessionService, Runner } from '@google/adk';
import { createPlannerAgent } from './plannerAgent.js';
import { createResearcherAgent } from './researcherAgent.js';
import { createWriterAgent } from './writerAgent.js';
import { createReviewerAgent } from './reviewerAgent.js';

export const APP_NAME = 'agentforge_studio';

/**
 * Builds the @google/adk SequentialAgent + LoopAgent hierarchy.
 *
 * Pipeline:
 *   1. planner (LlmAgent) -> session.state.plan
 *   2. researcher (LlmAgent + web_search_tool, supabase_knowledge_tool, data_calculator_tool) -> session.state.research_notes
 *   3. draft_review_loop (LoopAgent, capped at maxIterations <= 4):
 *      - writer (LlmAgent) -> session.state.current_draft
 *      - reviewer (LlmAgent + exit_loop) -> session.state.review_feedback (escalates when approved && score >= 8)
 */
export function createAgentForgeWorkflow({ maxTurns = 6, modelName } = {}) {
  const clampedTurns = Math.max(3, Math.min(6, Number(maxTurns) || 6));
  const loopMaxIterations = Math.max(1, Math.min(4, clampedTurns - 2));

  const planner = createPlannerAgent(modelName);
  const researcher = createResearcherAgent(modelName);
  const writer = createWriterAgent(modelName);
  const reviewer = createReviewerAgent(modelName);

  const draftReviewLoop = new LoopAgent({
    name: 'draft_review_loop',
    description:
      'Iteratively drafts and critiques the deliverable until approved with score >= 8/10 or max iterations reached.',
    subAgents: [writer, reviewer],
    maxIterations: loopMaxIterations,
  });

  const rootWorkflow = new SequentialAgent({
    name: 'orchestrator',
    description:
      'End-to-end AgentForge Studio workflow orchestrating Planner -> Researcher -> Draft/Review Loop.',
    subAgents: [planner, researcher, draftReviewLoop],
  });

  return {
    rootWorkflow,
    loopMaxIterations,
    clampedTurns,
  };
}

export function createWorkflowRunner({ maxTurns = 6, modelName } = {}) {
  const sessionService = new InMemorySessionService();
  const { rootWorkflow, loopMaxIterations, clampedTurns } = createAgentForgeWorkflow({
    maxTurns,
    modelName,
  });

  const runner = new Runner({
    appName: APP_NAME,
    agent: rootWorkflow,
    sessionService,
  });

  return {
    runner,
    sessionService,
    loopMaxIterations,
    clampedTurns,
  };
}
