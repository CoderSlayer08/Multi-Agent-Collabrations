import { FunctionTool } from '@google/adk';
import { z } from 'zod';
import { env } from '../config/env.js';
import { withRetry } from '../utils/retry.js';

async function searchWithTavily(query, maxResults) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: env.TAVILY_API_KEY,
      query,
      max_results: maxResults,
      include_answer: true,
      search_depth: 'basic',
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`Tavily API error (${response.status}): ${errText}`);
    err.statusCode = response.status;
    throw err;
  }

  const data = await response.json();
  return {
    provider: 'tavily',
    query,
    answer: data.answer || null,
    results: (data.results || []).slice(0, maxResults).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.content,
      score: r.score,
    })),
  };
}

async function searchWithFallback(query, maxResults) {
  const results = [];

  // 1. DuckDuckGo Instant Answer API
  try {
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const ddgRes = await fetch(ddgUrl, {
      headers: { 'User-Agent': 'AgentForgeStudio/1.0' },
    });
    if (ddgRes.ok) {
      const ddg = await ddgRes.json();
      if (ddg.AbstractText) {
        results.push({
          title: ddg.Heading || query,
          url: ddg.AbstractURL || 'https://duckduckgo.com',
          snippet: ddg.AbstractText,
          source: ddg.AbstractSource || 'DuckDuckGo',
        });
      }
      if (Array.isArray(ddg.RelatedTopics)) {
        for (const topic of ddg.RelatedTopics) {
          if (results.length >= maxResults) break;
          if (topic.Text && topic.FirstURL) {
            results.push({
              title: topic.Text.split(' - ')[0]?.slice(0, 100) || query,
              url: topic.FirstURL,
              snippet: topic.Text,
              source: 'DuckDuckGo',
            });
          }
        }
      }
    }
  } catch {
    // Continue to Wikipedia fallback
  }

  // 2. Wikipedia OpenSearch + Summary fallback
  if (results.length < maxResults) {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=${maxResults}&format=json&origin=*`;
    const wikiRes = await fetch(wikiUrl, {
      headers: { 'User-Agent': 'AgentForgeStudio/1.0' },
    });

    if (wikiRes.ok) {
      const wiki = await wikiRes.json();
      const hits = wiki?.query?.search || [];
      for (const hit of hits) {
        if (results.length >= maxResults) break;
        const cleanSnippet = String(hit.snippet || '').replace(/<[^>]*>/g, '');
        results.push({
          title: hit.title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
          snippet: cleanSnippet,
          source: 'Wikipedia',
        });
      }
    }
  }

  return {
    provider: 'duckduckgo+wikipedia',
    query,
    answer: results[0]?.snippet || null,
    results: results.slice(0, maxResults),
    note:
      results.length === 0
        ? 'No instant web snippets matched this exact query; try broader keywords.'
        : undefined,
  };
}

export const webSearchTool = new FunctionTool({
  name: 'web_search_tool',
  description:
    'Searches the live web for up-to-date facts, benchmarks, pricing, documentation, and market context. Uses Tavily when configured or falls back to DuckDuckGo + Wikipedia.',
  parameters: z.object({
    query: z.string().min(2).describe('Concise, specific web search query.'),
    maxResults: z
      .number()
      .int()
      .min(1)
      .max(8)
      .optional()
      .default(5)
      .describe('Maximum number of search results to return (1-8).'),
  }),
  execute: async ({ query, maxResults = 5 }) => {
    return withRetry(
      async () => {
        if (env.isTavilyConfigured) {
          return await searchWithTavily(query, maxResults);
        }
        return await searchWithFallback(query, maxResults);
      },
      { maxRetries: 2, baseDelayMs: 500 }
    );
  },
});
