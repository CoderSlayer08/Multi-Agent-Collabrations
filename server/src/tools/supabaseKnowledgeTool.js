import { FunctionTool } from '@google/adk';
import { z } from 'zod';
import { getSupabaseClient } from '../config/supabaseClient.js';
import { withRetry } from '../utils/retry.js';

export const supabaseKnowledgeTool = new FunctionTool({
  name: 'supabase_knowledge_tool',
  description:
    'Queries Supabase PostgreSQL (published_artifacts and agent_runs tables) to retrieve relevant past published reports, workspace context, and completed research.',
  parameters: z.object({
    searchTerm: z
      .string()
      .describe('Keyword or phrase to search across past published artifacts and agent runs.'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .default(5)
      .describe('Maximum number of records to return per table (1-10).'),
  }),
  execute: async ({ searchTerm, limit = 5 }, toolContext) => {
    return withRetry(
      async () => {
        const supabase = getSupabaseClient();
        const userId = toolContext?.state?.get?.('user_id') ?? toolContext?.state?.user_id;
        const cleanTerm = String(searchTerm || '').trim().replace(/[%_]/g, '');

        let artifactsQuery = supabase
          .from('published_artifacts')
          .select('id, run_id, title, content_markdown, published_at')
          .order('published_at', { ascending: false })
          .limit(limit);

        let runsQuery = supabase
          .from('agent_runs')
          .select('id, goal, status, final_output, created_at')
          .in('status', ['COMPLETED', 'AWAITING_APPROVAL'])
          .order('created_at', { ascending: false })
          .limit(limit);

        if (userId) {
          artifactsQuery = artifactsQuery.eq('user_id', userId);
          runsQuery = runsQuery.eq('user_id', userId);
        }

        if (cleanTerm.length >= 2) {
          artifactsQuery = artifactsQuery.or(
            `title.ilike.%${cleanTerm}%,content_markdown.ilike.%${cleanTerm}%`
          );
          runsQuery = runsQuery.or(`goal.ilike.%${cleanTerm}%,final_output.ilike.%${cleanTerm}%`);
        }

        const [{ data: artifacts, error: artErr }, { data: runs, error: runErr }] =
          await Promise.all([artifactsQuery, runsQuery]);

        if (artErr) throw artErr;
        if (runErr) throw runErr;

        return {
          query: cleanTerm,
          published_artifacts: (artifacts || []).map((a) => ({
            id: a.id,
            run_id: a.run_id,
            title: a.title,
            excerpt: a.content_markdown?.slice(0, 600) || '',
            published_at: a.published_at,
          })),
          related_runs: (runs || []).map((r) => ({
            id: r.id,
            goal: r.goal,
            status: r.status,
            excerpt: r.final_output?.slice(0, 400) || '',
            created_at: r.created_at,
          })),
          total_matches: (artifacts?.length || 0) + (runs?.length || 0),
        };
      },
      { maxRetries: 2, baseDelayMs: 400 }
    );
  },
});
