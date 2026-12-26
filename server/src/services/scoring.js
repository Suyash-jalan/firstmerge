/**
 * Calculate opportunity score for an issue
 * Score = 35A + 25M + 20R + 20B
 * Each factor is 0-1
 */

/**
 * Calculate availability factor (0-1)
 * Start at 1.0. Subtract for assignee, linked PRs, recent claims.
 */
function calculateAvailability(issue, comments, linkedPRs) {
  let score = 1.0;
  const reasons = [];

  // Check for assignee
  if (issue.assignees && issue.assignees.length > 0) {
    score -= 0.5;
    reasons.push(`Has assignee: ${issue.assignees[0].login}`);
  }

  // Check for open linked PRs
  const openPRs = linkedPRs.filter(pr => pr.state === 'open');
  if (openPRs.length > 0) {
    score -= 0.3 * openPRs.length;
    reasons.push(`${openPRs.length} open linked PR(s)`);
  }

  // Check for recent "I'll take this" type comments (last 7 days)
  const claimPhrases = ['i\'ll take', 'i will take', 'i can take', 'i\'m working on', 'i am working on', 'assign me', 'can i take'];
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);

  const recentClaims = comments.filter(comment => {
    const commentDate = new Date(comment.created_at);
    if (commentDate < weekAgo) return false;
    
    const body = (comment.body || '').toLowerCase();
    return claimPhrases.some(phrase => body.includes(phrase));
  });

  if (recentClaims.length > 0) {
    score -= 0.2;
    reasons.push('Recent claim in comments');
  }

  score = Math.max(0, score);

  return {
    value: Math.round(score * 100) / 100,
    reason: reasons.length > 0 ? reasons.join(', ') : 'No blockers'
  };
}

/**
 * Calculate maintainer responsiveness factor (0-1)
 * Based on time to first comment from maintainer on recent issues.
 */
function calculateMaintainerResponsiveness(recentIssues, issueOwner, octokit) {
  // We need to fetch comments for each issue to calculate time to first reply
  // For now, use a simpler proxy: issues that have comments suggest maintainer engagement
  
  const issuesWithComments = recentIssues.filter(item => item.comments > 0);

  if (issuesWithComments.length < 3) {
    return {
      value: 0.5,
      reason: 'Insufficient data (less than 3 issues with comments)'
    };
  }

  // Use update time as approximation of first response time
  // A more accurate method would require fetching all comments
  const responseTimes = issuesWithComments.slice(0, 10).map(item => {
    const created = new Date(item.created_at);
    const updated = new Date(item.updated_at);
    return (updated - created) / (1000 * 60 * 60 * 24); // days
  });

  const avgDays = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;

  let score;
  let reason;

  if (avgDays <= 1) {
    score = 1.0;
    reason = 'Very responsive (avg response ≤1 day)';
  } else if (avgDays <= 3) {
    score = 0.7;
    reason = 'Responsive (avg response ≤3 days)';
  } else if (avgDays <= 7) {
    score = 0.4;
    reason = 'Moderate response time (≤7 days)';
  } else {
    score = 0.2;
    reason = 'Slow response time (>7 days)';
  }

  return { value: score, reason };
}

/**
 * Calculate repository activity factor (0-1)
 * Based on commits in last 30 days.
 */
function calculateRepositoryActivity(commits) {
  const count = commits.length;

  let score;
  let reason;

  if (count >= 20) {
    score = 1.0;
    reason = `Very active (${count} commits in last 30 days)`;
  } else if (count >= 10) {
    score = 0.7;
    reason = `Active (${count} commits in last 30 days)`;
  } else if (count >= 5) {
    score = 0.4;
    reason = `Moderate activity (${count} commits in last 30 days)`;
  } else if (count > 0) {
    score = 0.2;
    reason = `Low activity (${count} commits in last 30 days)`;
  } else {
    score = 0;
    reason = 'No commits in last 30 days';
  }

  return { value: score, reason };
}

/**
 * Calculate beginner suitability factor (0-1)
 * Based on labels, description quality, and scope.
 */
function calculateBeginnerSuitability(issue) {
  let score = 0.5;
  const reasons = [];

  const labels = (issue.labels || []).map(l => l.name?.toLowerCase() || '');
  const body = issue.body || '';

  // Check for beginner-friendly labels
  const beginnerLabels = ['good first issue', 'beginner', 'beginner friendly', 'first timers only', 'help wanted'];
  const hasBeginnerLabel = labels.some(l => beginnerLabels.some(bl => l.includes(bl)));
  
  if (hasBeginnerLabel) {
    score += 0.2;
    reasons.push('Has beginner-friendly label');
  }

  // Check description length
  if (body.length > 100) {
    score += 0.1;
    reasons.push('Good description length');
  }

  // Check for code blocks or steps
  if (body.includes('```') || body.includes('1.') || body.includes('- ')) {
    score += 0.1;
    reasons.push('Has code blocks or steps');
  }

  // Check for "help wanted" label
  if (labels.includes('help wanted')) {
    score += 0.1;
    reasons.push('Help wanted label');
  }

  score = Math.min(1.0, score);

  return {
    value: Math.round(score * 100) / 100,
    reason: reasons.length > 0 ? reasons.join(', ') : 'Basic suitability'
  };
}

/**
 * Calculate overall opportunity score
 */
export function calculateScore(data) {
  const { issue, comments, commits, recentIssues, linkedPRs } = data;

  const availability = calculateAvailability(issue, comments, linkedPRs);
  const responsiveness = calculateMaintainerResponsiveness(recentIssues, issue.user?.login);
  const activity = calculateRepositoryActivity(commits);
  const suitability = calculateBeginnerSuitability(issue);

  const score = Math.round(
    35 * availability.value +
    25 * responsiveness.value +
    20 * activity.value +
    20 * suitability.value
  );

  return {
    score,
    factors: {
      availability,
      responsiveness,
      activity,
      suitability
    }
  };
}
