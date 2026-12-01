import { FunctionTool } from '@google/adk';
import { z } from 'zod';
import { getSupabaseClient } from '../config/supabaseClient.js';
import { withRetry } from '../utils/retry.js';

export const publishArtifactSchema = z.object({
  runId: z.string().uuid().describe('UUID of the completed agent_runs record.'),
  userId: z.string().uuid().describe('UUID of the owning user.'),
  title: z.string().min(3).max(200).describe('Title of the final published report.'),
  contentMarkdown: z
    .string()
    .min(20)
    .describe('Approved final Markdown report content to persist to published_artifacts.'),
});

/**
 * HITL-gated publish tool.
 * IMPORTANT: This FunctionTool is NEVER attached to an unsupervised ADK agent.
 * It is executed strictly after the user approves the draft via POST /api/runs/:id/approve.
 */
export const publishArtifactTool = new FunctionTool({
  name: 'publish_artifact_tool',
  description:
    'Irreversibly publishes an approved Markdown artifact into the Supabase published_artifacts table. Requires explicit human-in-the-loop approval.',
  parameters: publishArtifactSchema,
  execute: async ({ runId, userId, title, contentMarkdown }) => {
    return withRetry(
      async () => {
        const supabase = getSupabaseClient();

        const { data: artifact, error } = await supabase
          .from('published_artifacts')
          .insert({
            run_id: runId,
            user_id: userId,
            title,
            content_markdown: contentMarkdown,
          })
          .select('id, run_id, user_id, title, content_markdown, published_at')
          .single();

        if (error) {
          throw error;
        }

        return {
          published: true,
          artifact,
        };
      },
      { maxRetries: 2, baseDelayMs: 400 }
    );
  },
});
