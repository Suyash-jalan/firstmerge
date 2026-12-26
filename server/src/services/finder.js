import { Octokit } from 'octokit';
import { calculateScore } from './scoring.js';

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN
});

// In-memory cache for repository data
const repoCache = new Map();

/**
 * Parse repository URL - accepts both /repo and /repo/issues formats
 * @param {string} url
 * @returns {{ owner: string, repo: string } | null}
 */
export function parseRepoUrl(url) {
  try {
    const parsed = new URL(url);

    if (parsed.hostname !== 'github.com') {
      return null;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);

    // Expected: /owner/repo or /owner/repo/issues
    if (parts.length < 2) {
      return null;
    }

    const [owner, repo] = parts;

    // Validate format
    if (!owner || !repo) {
      return null;
    }

    return { owner, repo };
  } catch {
    return null;
  }
}

/**
 * Fetch repository and prioritized issues
 * @param {string} owner
 * @param {string} repo
 * @returns {Object} Repository data and issue list
 */
export async function fetchRepositoryIssues(owner, repo) {
  const cacheKey = `${owner}/${repo}`;
  
  // Check cache
  if (repoCache.has(cacheKey)) {
    const cached = repoCache.get(cacheKey);
    if (Date.now() - cached.timestamp < 300000) { // 5 minute cache
      return cached.data;
    }
  }

  try {
    // Fetch repository info
    const { data: repository } = await octokit.rest.repos.get({
      owner,
      repo
    });

    // Fetch open issues (exclude PRs)
    const { data: issues } = await octokit.rest.issues.listForRepo({
      owner,
      repo,
      state: 'open',
      per_page: 100,
      sort: 'updated',
      direction: 'desc'
    });

    // Filter out PRs
    const nonPRIssues = issues.filter(issue => !issue.pull_request);

    // Fetch recent commits for activity score
    const since = new Date();
    since.setDate(since.getDate() - 30);

    let commits = [];
    try {
      const { data: commitList } = await octokit.rest.repos.listCommits({
        owner,
        repo,
        since: since.toISOString(),
        per_page: 100
      });
      commits = commitList;
    } catch (e) {
      // Repository may be empty
    }

    // Fetch recent issues for responsiveness
    const { data: recentIssues } = await octokit.rest.issues.listForRepo({
      owner,
      repo,
      state: 'all',
      per_page: 30
    });

    // Calculate repository-level metrics (reused for all issues)
    const repoMetrics = {
      commits,
      recentIssues
    };

    // Prioritize issues: "good first issue" and "help wanted" first
    const prioritized = sortIssuesByLabels(nonPRIssues);

    // Limit to 30 issues
    const limitedIssues = prioritized.slice(0, 30);

    const result = {
      repository,
      repoMetrics,
      issues: limitedIssues,
      timestamp: Date.now()
    };

    // Cache the result
    repoCache.set(cacheKey, {
      data: result,
      timestamp: Date.now()
    });

    return result;
  } catch (err) {
    console.error(`Failed to fetch repository issues for ${owner}/${repo}:`, err.message);
    throw err;
  }
}

/**
 * Sort issues by label priority
 * Good first issue and help wanted come first
 */
function sortIssuesByLabels(issues) {
  const priorityLabels = ['good first issue', 'help wanted'];

  return issues.sort((a, b) => {
    const aLabels = (a.labels || []).map(l => l.name.toLowerCase());
    const bLabels = (b.labels || []).map(l => l.name.toLowerCase());

    const aHasPriority = priorityLabels.some(p => aLabels.includes(p));
    const bHasPriority = priorityLabels.some(p => bLabels.includes(p));

    if (aHasPriority && !bHasPriority) return -1;
    if (!aHasPriority && bHasPriority) return 1;
    return 0;
  });
}

/**
 * Calculate quick score for issue without file search or LLM
 * Uses repository-level metrics
 */
export function calculateQuickScore(issue, repoMetrics, repositoryOwner) {
  // Create mock data structure with available info
  const mockData = {
    issue,
    comments: [], // Not fetching individual issue comments for speed
    repository: { full_name: `${repositoryOwner}` }, // Will be filled in by caller
    commits: repoMetrics.commits,
    recentIssues: repoMetrics.recentIssues,
    linkedPRs: [] // Not fetching for speed
  };

  const { score } = calculateScore(mockData);
  return score;
}

/**
 * Get ranked list of issues with scores
 */
export async function getRankedIssues(owner, repo) {
  const data = await fetchRepositoryIssues(owner, repo);

  const rankedIssues = data.issues.map(issue => {
    const score = calculateQuickScore(issue, data.repoMetrics, owner);

    return {
      number: issue.number,
      title: issue.title,
      url: issue.html_url,
      score,
      labels: (issue.labels || []).map(l => ({ name: l.name, color: l.color })),
      assignee: issue.assignee?.login || null,
      state: issue.state,
      hasLinkedPRs: false, // Could fetch from timeline if needed
      updatedAt: issue.updated_at
    };
  });

  // Sort by score (descending) and return top 10
  const topIssues = rankedIssues
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  return {
    repository: `${owner}/${repo}`,
    total: data.issues.length,
    shown: topIssues.length,
    issues: topIssues
  };
}

/**
 * Clear cache (for testing or manual refresh)
 */
export function clearCache() {
  repoCache.clear();
}

/**
 * Get cache status (for debugging)
 */
export function getCacheStatus() {
  return {
    size: repoCache.size,
    entries: Array.from(repoCache.keys())
  };
}
