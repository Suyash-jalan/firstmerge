import { describe, it } from 'node:test';
import assert from 'node:assert';
import { calculateScore } from '../src/services/scoring.js';

describe('Scoring', () => {
  describe('Availability', () => {
    it('should return 1.0 for an unassigned issue with no PRs', () => {
      const data = {
        issue: { assignees: [], body: 'Test issue' },
        comments: [],
        commits: [{ sha: 'abc' }],
        recentIssues: [{ comments: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.availability.value, 1.0);
      assert.strictEqual(factors.availability.reason, 'No blockers');
    });

    it('should subtract 0.5 for an assignee', () => {
      const data = {
        issue: { assignees: [{ login: 'user1' }], body: 'Test issue' },
        comments: [],
        commits: [{ sha: 'abc' }],
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.availability.value, 0.5);
      assert.ok(factors.availability.reason.includes('assignee'));
    });

    it('should subtract 0.3 per open linked PR', () => {
      const data = {
        issue: { assignees: [], body: 'Test issue' },
        comments: [],
        commits: [{ sha: 'abc' }],
        recentIssues: [],
        linkedPRs: [
          { number: 1, state: 'open' },
          { number: 2, state: 'closed' }
        ]
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.availability.value, 0.7);
    });

    it('should not go below 0', () => {
      const data = {
        issue: { assignees: [{ login: 'user1' }], body: 'Test issue' },
        comments: [],
        commits: [],
        recentIssues: [],
        linkedPRs: [
          { number: 1, state: 'open' },
          { number: 2, state: 'open' },
          { number: 3, state: 'open' }
        ]
      };

      const { factors } = calculateScore(data);
      assert.ok(factors.availability.value >= 0);
    });
  });

  describe('Repository Activity', () => {
    it('should return 1.0 for 20+ commits', () => {
      const commits = Array(25).fill({ sha: 'abc' });
      const data = {
        issue: { assignees: [], body: 'Test' },
        comments: [],
        commits,
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.activity.value, 1.0);
    });

    it('should return 0.7 for 10-19 commits', () => {
      const commits = Array(15).fill({ sha: 'abc' });
      const data = {
        issue: { assignees: [], body: 'Test' },
        comments: [],
        commits,
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.activity.value, 0.7);
    });

    it('should return 0 for no commits', () => {
      const data = {
        issue: { assignees: [], body: 'Test' },
        comments: [],
        commits: [],
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.strictEqual(factors.activity.value, 0);
    });
  });

  describe('Beginner Suitability', () => {
    it('should add 0.2 for good first issue label', () => {
      const data = {
        issue: { 
          assignees: [], 
          body: 'Test',
          labels: [{ name: 'good first issue' }]
        },
        comments: [],
        commits: [],
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.ok(factors.suitability.value >= 0.7);
    });

    it('should add 0.1 for long description', () => {
      const longBody = 'x'.repeat(150);
      const data = {
        issue: { assignees: [], body: longBody, labels: [] },
        comments: [],
        commits: [],
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.ok(factors.suitability.value >= 0.6);
    });

    it('should cap at 1.0', () => {
      const data = {
        issue: { 
          assignees: [], 
          body: 'x'.repeat(200) + '\n```js\nconsole.log("hi")\n```',
          labels: [
            { name: 'good first issue' },
            { name: 'help wanted' }
          ]
        },
        comments: [],
        commits: [],
        recentIssues: [],
        linkedPRs: []
      };

      const { factors } = calculateScore(data);
      assert.ok(factors.suitability.value <= 1.0);
    });
  });

  describe('Overall Score', () => {
    it('should calculate score between 0-100', () => {
      const data = {
        issue: { assignees: [], body: 'Test', labels: [] },
        comments: [],
        commits: Array(25).fill({ sha: 'abc' }),
        recentIssues: Array(10).fill({ comments: 5, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
        linkedPRs: []
      };

      const { score } = calculateScore(data);
      assert.ok(score >= 0 && score <= 100);
    });

    it('should weight factors correctly', () => {
      // Perfect scenario
      const perfectData = {
        issue: { 
          assignees: [], 
          body: 'x'.repeat(200),
          labels: [{ name: 'good first issue' }, { name: 'help wanted' }]
        },
        comments: [],
        commits: Array(30).fill({ sha: 'abc' }),
        recentIssues: Array(10).fill({ comments: 5, created_at: new Date().toISOString(), updated_at: new Date(Date.now() + 3600000).toISOString() }),
        linkedPRs: []
      };

      const { score, factors } = calculateScore(perfectData);
      
      // Should be close to 100 with good conditions
      assert.ok(score > 70, `Expected score > 70, got ${score}`);
    });
  });
});
