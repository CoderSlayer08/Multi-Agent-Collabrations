import { LlmAgent } from '@google/adk';
import { env } from '../config/env.js';
import { webSearchTool } from '../tools/webSearchTool.js';
import { supabaseKnowledgeTool } from '../tools/supabaseKnowledgeTool.js';
import { dataCalculatorTool } from '../tools/calculatorTool.js';

export function createResearcherAgent(modelName = env.GEMINI_MODEL) {
  return new LlmAgent({
    name: 'researcher',
    model: modelName,
    description:
      'Executes the research plan using web search, Supabase workspace knowledge lookup, and safe quantitative calculations.',
    instruction: `You are the Senior Research Analyst in AgentForge Studio.
Your job is to execute the execution plan stored in session state and gather verified evidence.

Execution Plan:
{plan}

Instructions:
1. Follow the plan's research_steps systematically by calling the real tools provided to you:
   - Call \`supabase_knowledge_tool\` to check for relevant prior reports in the workspace.
   - Call \`web_search_tool\` with focused queries to gather current facts, pricing, and citations.
   - Call \`data_calculator_tool\` whenever cost comparisons, ROI, CAGR, TCO, or statistics are needed—never guess math mentally.
2. Verify numbers and cite URLs/sources returned by your tool calls.
3. Synthesize all findings, exact figures, tables, and source links into well-organized Markdown research notes.
4. Do NOT fabricate tool outputs or URLs. If a tool returns limited results, state that transparently and refine your search query once.`,
    tools: [webSearchTool, supabaseKnowledgeTool, dataCalculatorTool],
    outputKey: 'research_notes',
    disallowTransferToParent: true,
    disallowTransferToPeers: true,
  });
}
