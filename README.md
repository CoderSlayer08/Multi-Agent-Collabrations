# AgentForge Studio — Multi-Agent Collaboration Platform

A full-stack **Multi-Agent Collaboration Platform** powered by **Google Agent Development Kit (`@google/adk`)**, **Express.js**, **React (Vite + Tailwind CSS)**, and **Supabase PostgreSQL**.

AgentForge Studio automates complex research, quantitative modeling, drafting, editorial review, and Human-in-the-Loop (HITL) publishing with real-time Server-Sent Events (SSE) execution traces.

---

## 1. Problem Statement & Solution

### Problem Statement
Single-prompt LLM workflows struggle with complex, multi-step knowledge work:
- Mixing planning, tool retrieval, quantitative calculation, and final writing in one prompt leads to skipped verification steps, arithmetic hallucinations, and brittle formatting.
- Autonomous agents that write directly to production databases without human oversight introduce irreversible data integrity risks.
- Users lack observability into *how* an AI arrived at a deliverable (which tools were called, what observations returned, and how drafts were critiqued).

### Solution Description
**AgentForge Studio** separates responsibilities into specialized `@google/adk` agents orchestrated deterministically via `SequentialAgent` and `LoopAgent`, persists every step to Supabase PostgreSQL, streams live traces over SSE, and enforces a strict **Human-in-the-Loop (HITL) Approval Gate** before executing the irreversible `publish_artifact_tool`.

---

## 2. `@google/adk` Multi-Agent Architecture

```mermaid
flowchart LR
    U[User Goal + Max Turns] --> G{Clarity Guard}
    G -- "< 10 chars or vague" --> Q[422 UNCERTAIN_INPUT + Clarifying Questions]
    G -- "Valid Goal" --> S[SequentialAgent: orchestrator]

    subgraph ADK["@google/adk Runner + InMemorySessionService"]
        S --> P["1. planner (LlmAgent)<br/>gemini-2.5-flash<br/>Writes session.state.plan"]
        P --> R["2. researcher (LlmAgent)<br/>gemini-2.5-flash<br/>Writes session.state.research_notes"]
        R --> L["3. draft_review_loop (LoopAgent, maxIterations <= 4)"]

        subgraph Tools["Researcher FunctionTools"]
            T1[web_search_tool]
            T2[supabase_knowledge_tool]
            T3[data_calculator_tool]
        end
        R <--> Tools

        subgraph Loop["Iterative Refinement"]
            W["writer (LlmAgent)<br/>Writes session.state.current_draft"] --> RV["reviewer (LlmAgent)<br/>Audits & scores 1-10"]
            RV -- "score < 8 or gaps" --> W
            RV -- "approved && score >= 8<br/>calls exit_loop (escalate=true)" --> DONE((Loop Exit))
        end
        L --- Loop
    end

    DONE --> HITL["HITL Gate: status = AWAITING_APPROVAL<br/>Emits approval_required SSE"]
    HITL -- "User clicks Approve & Publish" --> PUB["publish_artifact_tool<br/>Inserts into published_artifacts<br/>status = COMPLETED"]
    HITL -- "User clicks Reject" --> REJ["status = REJECTED"]
```

### Shared ADK `session.state` Keys
- `plan`: Structured JSON execution plan (`goal_summary`, `deliverables`, `research_steps`, `success_criteria`) produced by `planner`.
- `research_notes`: Verified citations, workspace context, and exact calculated figures gathered by `researcher`.
- `current_draft`: Latest Markdown deliverable produced by `writer`.
- `review_feedback`: JSON critique (`{ approved, score, feedback }`) passed from `reviewer` back to `writer` when `score < 8`.

### 4 Real ADK `FunctionTool` Modules
1. `web_search_tool` (`server/src/tools/webSearchTool.js`): Queries Tavily REST API (`TAVILY_API_KEY`) with automatic fallback to DuckDuckGo Instant Answer + Wikipedia APIs.
2. `supabase_knowledge_tool` (`server/src/tools/supabaseKnowledgeTool.js`): Queries Supabase `published_artifacts` and `agent_runs` for workspace context.
3. `data_calculator_tool` (`server/src/tools/calculatorTool.js`): Safe recursive-descent math parser supporting expressions, ROI, CAGR, TCO projections, and statistics.
4. `publish_artifact_tool` (`server/src/tools/publishTool.js`): Risky/irreversible action strictly gated behind `POST /api/runs/:id/approve`.

---

## 3. Project Structure

```text
/
├── supabase/
│   └── schema.sql              # PostgreSQL tables, indexes, triggers, and RLS policies
├── server/                     # Node.js (ESM) + Express + @google/adk backend
│   ├── src/
│   │   ├── agents/             # plannerAgent.js, researcherAgent.js, writerAgent.js, reviewerAgent.js, rootWorkflow.js
│   │   ├── tools/              # webSearchTool.js, supabaseKnowledgeTool.js, calculatorTool.js, publishTool.js
│   │   ├── config/             # env.js, supabaseClient.js
│   │   ├── services/           # runExecutor.js (ADK Runner + SSE emitter + trace persistence)
│   │   ├── routes/             # authRoutes.js, agentRoutes.js
│   │   ├── middleware/         # authMiddleware.js, validate.js, errorHandler.js
│   │   ├── utils/              # retry.js
│   │   └── index.js
│   └── tests/                  # Node test runner unit tests
└── client/                     # React + Vite + Tailwind CSS v4 frontend
    └── src/
        ├── components/         # AgentBadge, TraceTimeline, ApprovalGate, MarkdownViewer, ArchitectureModal, Navbar
        ├── context/            # AuthContext
        ├── pages/              # StudioDashboard, History, Login, Register
        └── services/           # Axios client & SSE stream subscriber
```

---

## 4. Local Setup Instructions

### Prerequisites
- Node.js 20+ (tested on Node v24)
- A **Supabase** project
- A **Google Gemini API Key** (`GEMINI_API_KEY`)

### Step 1: Provision Supabase Database
1. Open your Supabase project dashboard &rarr; **SQL Editor**.
2. Paste and run the entire contents of [`supabase/schema.sql`](supabase/schema.sql).
3. Copy your **Project URL** and **Service Role Key** from **Project Settings &rarr; API**.

### Step 2: Configure & Start the Backend (`/server`)
```bash
cd server
npm install
cp .env.example .env
```
Edit `server/.env`:
```env
PORT=5000
CLIENT_URL=http://localhost:5173
JWT_SECRET=your-64-char-random-secret
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
GEMINI_API_KEY=your-gemini-api-key
TAVILY_API_KEY= # optional; falls back to DuckDuckGo + Wikipedia if empty
```
Run tests and start the dev server:
```bash
npm test
npm run dev
```

### Step 3: Configure & Start the Frontend (`/client`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`, register an account, and launch a preset or custom workflow!

---

## 5. Deployment Guide (Supabase + Render + Vercel)

1. **Database (Supabase):**
   - Run `supabase/schema.sql` in your production Supabase SQL Editor.
2. **Backend (Render Web Service):**
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Environment Variables: `PORT=10000`, `NODE_ENV=production`, `CLIENT_URL=https://your-vercel-app.vercel.app`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and optional `TAVILY_API_KEY`.
3. **Frontend (Vercel):**
   - Root Directory: `client`
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variable: `VITE_API_URL=https://your-render-service.onrender.com/api`
