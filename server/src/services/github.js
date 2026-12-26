import { Octokit } from 'octokit';

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN
});

/**
 * Parse a GitHub issue URL and extract owner, repo, and issue number
 * @param {string} url - GitHub issue URL
 * @returns {{ owner: string, repo: string, issueNumber: number } | null}
 */
export function parseIssueUrl(url) {
  try {
    const parsed = new URL(url);
    
    if (parsed.hostname !== 'github.com') {
      return null;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    
    // Expected: /owner/repo/issues/123
    if (parts.length !== 4 || parts[2] !== 'issues') {
      return null;
    }

    const [owner, repo, , issueNumber] = parts;
    const num = parseInt(issueNumber, 10);

    if (isNaN(num)) {
      return null;
    }

    return { owner, repo, issueNumber: num };
  } catch {
    return null;
  }
}

/**
 * Fetch issue data and repository context
 * @param {string} owner 
 * @param {string} repo 
 * @param {number} issueNumber 
 */
export async function fetchIssueData(owner, repo, issueNumber) {
  // Fetch issue details
  const { data: issue } = await octokit.rest.issues.get({
    owner,
    repo,
    issue_number: issueNumber
  });

  // Fetch issue comments
  const { data: comments } = await octokit.rest.issues.listComments({
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100
  });

  // Fetch repository info
  const { data: repository } = await octokit.rest.repos.get({
    owner,
    repo
  });

  // Fetch recent commits (last 30 days)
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
    // Repository may be empty or inaccessible
  }

  // Fetch recent issues/PRs for maintainer responsiveness
  const { data: recentIssues } = await octokit.rest.issues.listForRepo({
    owner,
    repo,
    state: 'all',
    per_page: 30
  });

  // Check for linked PRs from issue timeline
  let linkedPRs = [];
  try {
    const { data: linkedEvents } = await octokit.rest.issues.listEventsForTimeline({
      owner,
      repo,
      issue_number: issueNumber,
      per_page: 100
    });

    linkedPRs = linkedEvents
      .filter(event => event.event === 'cross-referenced' && event.source?.issue?.pull_request)
      .map(event => ({
        number: event.source.issue.number,
        state: event.source.issue.state,
        url: event.source.issue.html_url
      }));
  } catch (e) {
    console.warn(`Could not fetch timeline events for ${owner}/${repo}#${issueNumber}:`, e.message);
  }

  return {
    issue,
    comments,
    repository,
    commits,
    recentIssues,
    linkedPRs
  };
}
