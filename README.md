# FirstMerge

A web app that helps beginners find and evaluate open-source GitHub issues worth picking up, and gives them a step-by-step roadmap to start contributing.

## Features

- **Find & Rank Repository Issues (`POST /api/find-issues`)**: Paste a GitHub repository URL (`https://github.com/owner/repo` or `/issues`) to fetch up to 30 open issues (excluding PRs), prioritize beginner labels (`good first issue`, `help wanted`), and view the top 10 ranked by opportunity score with a 5-minute in-memory cache.
- **Opportunity Score (`0–100`)**: Calculated deterministically in code (`35A + 25M + 20R + 20B`):
  - **Availability (35%)**: Unassigned status, open linked PRs from timeline events, and recent claim comments.
  - **Maintainer Responsiveness (25%)**: Average issue response/update time (`≤1d: 1.0`, `≤3d: 0.7`, `≤7d: 0.4`, `>7d: 0.2`, default `0.5` when insufficient data).
  - **Repository Activity (20%)**: Commit frequency over the last 30 days.
  - **Beginner Suitability (20%)**: Beginner-friendly labels, description quality, and reproduction details.
- **Relevant Files & Functions**: Keyword-based GitHub code search combined with `web-tree-sitter` JavaScript function parsing and line ranges.
- **LLM Explanation & 8-Step Roadmap (`POST /api/analyze`)**: Uses Groq (`mixtral-8x7b-32768`) to generate a plain-language summary and a tailored 8-step contribution roadmap, validates referenced files/lines against parsed code, treats all issue/repo content as literal data, and automatically falls back to built-in templates if `GROQ_API_KEY` is missing or an API error occurs.

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS
- **Backend**: Node.js, Express, Octokit
- **Parsing**: `web-tree-sitter` (JavaScript)
- **LLM**: `groq-sdk` (`mixtral-8x7b-32768`, optional with template fallback)

## Setup

### 1. Install Dependencies

```powershell
cd server
npm install

cd ..\client
npm install
```

### 2. Configure Environment

Create `server/.env` from `.env.example` (or edit `server/.env` directly):

```env
GITHUB_TOKEN=ghp_your_token_here
GROQ_API_KEY=gsk_your_key_here
PORT=3001
```

- **GitHub token** (recommended; 5,000 req/hr vs 60 req/hr unauthenticated): https://github.com/settings/tokens (`public_repo` scope).
- **Groq API key** (optional; falls back to template explanations/roadmaps when omitted): https://console.groq.com.

### 3. Run Locally

**Terminal 1 – Server (`http://localhost:3001`):**
```powershell
cd server
npm run dev
```

**Terminal 2 – Client (`http://localhost:5173`):**
```powershell
cd client
npm run dev
```

Open http://localhost:5173 in your browser.

## Usage

- **Find issues in a repo**: Paste `https://github.com/owner/repo` (or `https://github.com/owner/repo/issues`), click **Find Issues**, and click any ranked issue to run a full analysis.
- **Analyze a single issue**: Paste `https://github.com/owner/repo/issues/123` and click **Analyse Issue** to view the score breakdown, explanation, relevant files/functions, and 8-step roadmap.

## API Endpoints

- `GET /health` — Health check (`{ "status": "ok" }`)
- `POST /api/find-issues` — Body `{ "url": "https://github.com/owner/repo" }`; returns top 10 ranked open issues.
- `POST /api/analyze` — Body `{ "url": "https://github.com/owner/repo/issues/123" }`; returns `score`, `factors`, `closed`, `explanation`, `roadmap`, `files`, `issueTitle`, `issueUrl`, `repositoryName`, and `llmStatus` (`usingFallback`, `fileValidationErrors`).

## Testing

```powershell
cd server
npm test
```

Runs the Node test suite (`node --test tests/*.js`, 59 tests across `finder.test.js`, `github-timeline.test.js`, `github.test.js`, `llm.test.js`, and `scoring.test.js`).

## Limitations

- Public repositories only.
- Function parsing supports JavaScript files only (code search/parsing is best-effort; scoring and roadmaps still work if parsing fails).
- Subject to GitHub API and Groq API rate limits.

## Project Structure

```text
firstmerge/
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── routes/
│   │   │   └── analyze.js
│   │   ├── services/
│   │   │   ├── finder.js
│   │   │   ├── github.js
│   │   │   ├── llm.js
│   │   │   ├── parser.js
│   │   │   └── scoring.js
│   │   └── index.js
│   ├── tests/
│   │   ├── finder.test.js
│   │   ├── github-timeline.test.js
│   │   ├── github.test.js
│   │   ├── llm.test.js
│   │   └── scoring.test.js
│   └── package.json
├── .env.example
├── .gitignore
└── README.md
```
