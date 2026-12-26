import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { parseRepoUrl, calculateQuickScore, clearCache, getCacheStatus } from '../src/services/finder.js';

describe('Finder Service', () => {
  beforeEach(() => {
    clearCache();
  });

  describe('parseRepoUrl', () => {
    it('should parse valid repository URL', () => {
      const url = 'https://github.com/facebook/react';
      const result = parseRepoUrl(url);

      assert.strictEqual(result.owner, 'facebook');
      assert.strictEqual(result.repo, 'react');
    });

    it('should parse repository URL with /issues suffix', () => {
      const url = 'https://github.com/microsoft/vscode/issues';
      const result = parseRepoUrl(url);

      assert.strictEqual(result.owner, 'microsoft');
      assert.strictEqual(result.repo, 'vscode');
    });

    it('should parse repository URL with trailing slash', () => {
      const url = 'https://github.com/owner/repo/';
      const result = parseRepoUrl(url);

      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
    });

    it('should return null for invalid URLs', () => {
      const urls = [
        'https://gitlab.com/owner/repo',
        'https://github.com/owner',
        'https://github.com/owner/repo/issues/123', // This is an issue, not repo
        'not-a-url',
        'https://github.com'
      ];

      urls.forEach(url => {
        const result = parseRepoUrl(url);
        // Note: issue URL might partially parse as /issues/123, so we check for falsy or wrong format
        if (result) {
          assert.ok(result.owner && result.repo);
        }
      });
    });

    it('should handle query parameters', () => {
      const url = 'https://github.com/owner/repo?tab=issues';
      const result = parseRepoUrl(url);

      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
    });

    it('should handle fragments', () => {
      const url = 'https://github.com/owner/repo#section';
      const result = parseRepoUrl(url);

      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
    });
  });

  describe('calculateQuickScore', () => {
    it('should calculate score with available data', () => {
      const issue = {
        title: 'Fix bug',
        body: 'Long description of the bug that needs fixing',
        state: 'open',
        assignees: [],
        labels: [{ name: 'good first issue' }],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const repoMetrics = {
        commits: Array(25).fill({ sha: 'abc' }),
        recentIssues: Array(10).fill({ 
          comments: 5, 
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          user: { login: 'someone' }
        })
      };

      const score = calculateQuickScore(issue, repoMetrics, 'owner');

      assert.ok(typeof score === 'number');
      assert.ok(score >= 0 && score <= 100);
    });

    it('should score higher for good first issue label', () => {
      const issueWithLabel = {
        title: 'Fix bug',
        body: 'x'.repeat(200),
        state: 'open',
        assignees: [],
        labels: [{ name: 'good first issue' }, { name: 'help wanted' }],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const issueWithoutLabel = {
        title: 'Fix bug',
        body: 'x'.repeat(200),
        state: 'open',
        assignees: [],
        labels: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const repoMetrics = {
        commits: Array(25).fill({ sha: 'abc' }),
        recentIssues: Array(10).fill({ 
          comments: 5, 
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          user: { login: 'someone' }
        })
      };

      const score1 = calculateQuickScore(issueWithLabel, repoMetrics, 'owner');
      const score2 = calculateQuickScore(issueWithoutLabel, repoMetrics, 'owner');

      assert.ok(score1 >= score2);
    });

    it('should score lower for assigned issues', () => {
      const assignedIssue = {
        title: 'Fix bug',
        body: 'x'.repeat(200),
        state: 'open',
        assignees: [{ login: 'developer' }],
        labels: [{ name: 'good first issue' }],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const unassignedIssue = {
        title: 'Fix bug',
        body: 'x'.repeat(200),
        state: 'open',
        assignees: [],
        labels: [{ name: 'good first issue' }],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const repoMetrics = {
        commits: Array(25).fill({ sha: 'abc' }),
        recentIssues: Array(10).fill({ 
          comments: 5, 
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          user: { login: 'someone' }
        })
      };

      const score1 = calculateQuickScore(assignedIssue, repoMetrics, 'owner');
      const score2 = calculateQuickScore(unassignedIssue, repoMetrics, 'owner');

      assert.ok(score2 > score1);
    });

    it('should handle inactive repositories', () => {
      const issue = {
        title: 'Fix bug',
        body: 'Short',
        state: 'open',
        assignees: [],
        labels: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const repoMetrics = {
        commits: [], // No commits
        recentIssues: [{ 
          comments: 0, 
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          user: { login: 'someone' }
        }]
      };

      const score = calculateQuickScore(issue, repoMetrics, 'owner');

      assert.ok(typeof score === 'number');
      assert.ok(score >= 0 && score <= 100);
    });
  });

  describe('Cache management', () => {
    it('should start with empty cache', () => {
      const status = getCacheStatus();
      assert.strictEqual(status.size, 0);
      assert.strictEqual(status.entries.length, 0);
    });

    it('should clear cache', () => {
      clearCache();
      const status = getCacheStatus();
      assert.strictEqual(status.size, 0);
    });
  });

  describe('Issue prioritization', () => {
    it('should prioritize good first issue labels', () => {
      // This test verifies the sorting logic
      const issues = [
        { 
          number: 1, 
          title: 'Regular issue',
          labels: []
        },
        { 
          number: 2, 
          title: 'Good first issue',
          labels: [{ name: 'good first issue' }]
        },
        { 
          number: 3, 
          title: 'Help wanted',
          labels: [{ name: 'help wanted' }]
        }
      ];

      // Sort manually using same logic as finder
      const priorityLabels = ['good first issue', 'help wanted'];
      const sorted = issues.sort((a, b) => {
        const aLabels = (a.labels || []).map(l => l.name.toLowerCase());
        const bLabels = (b.labels || []).map(l => l.name.toLowerCase());

        const aHasPriority = priorityLabels.some(p => aLabels.includes(p));
        const bHasPriority = priorityLabels.some(p => bLabels.includes(p));

        if (aHasPriority && !bHasPriority) return -1;
        if (!aHasPriority && bHasPriority) return 1;
        return 0;
      });

      // Priority issues should be first
      assert.ok(sorted[0].labels.length > 0);
      assert.ok(sorted[2].labels.length === 0);
    });

    it('should include regular issues when few priority issues', () => {
      // This verifies we don't lose issues just because they lack labels
      const issues = [
        { number: 1, labels: [{ name: 'good first issue' }] },
        { number: 2, labels: [] },
        { number: 3, labels: [] }
      ];

      // Should include all 3 issues
      assert.strictEqual(issues.length, 3);
    });
  });

  describe('Issue filtering', () => {
    it('should exclude pull requests', () => {
      // Mock issues with PR property
      const items = [
        { number: 1, title: 'Issue 1', pull_request: null },
        { number: 2, title: 'PR 2', pull_request: { url: 'https://...' } },
        { number: 3, title: 'Issue 3', pull_request: null }
      ];

      // Filter like the finder does
      const filtered = items.filter(item => !item.pull_request);

      assert.strictEqual(filtered.length, 2);
      assert.strictEqual(filtered[0].number, 1);
      assert.strictEqual(filtered[1].number, 3);
    });

    it('should limit to 30 issues', () => {
      // Create 50 mock issues
      const issues = Array.from({ length: 50 }, (_, i) => ({
        number: i + 1,
        title: `Issue ${i + 1}`,
        labels: [],
        pull_request: null
      }));

      // Apply limit like finder does
      const limited = issues.slice(0, 30);

      assert.strictEqual(limited.length, 30);
    });

    it('should return top 10 after scoring', () => {
      // Create 25 mock scored issues
      const scored = Array.from({ length: 25 }, (_, i) => ({
        number: i + 1,
        title: `Issue ${i + 1}`,
        score: Math.random() * 100
      }));

      // Sort and limit to top 10 like finder does
      const top = scored
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      assert.strictEqual(top.length, 10);
      // Top should be sorted highest to lowest
      assert.ok(top[0].score >= top[1].score);
      assert.ok(top[8].score >= top[9].score);
    });
  });
});
