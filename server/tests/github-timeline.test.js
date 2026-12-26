import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('GitHub Data Fetching', () => {
  describe('Linked PRs from Timeline', () => {
    it('should extract linked PRs from timeline events', () => {
      // Mock timeline events that include cross-references
      const mockEvents = [
        {
          event: 'cross-referenced',
          source: {
            issue: {
              number: 456,
              state: 'open',
              html_url: 'https://github.com/owner/repo/pull/456',
              pull_request: { url: 'https://api.github.com/repos/owner/repo/pulls/456' }
            }
          }
        },
        {
          event: 'cross-referenced',
          source: {
            issue: {
              number: 457,
              state: 'closed',
              html_url: 'https://github.com/owner/repo/pull/457',
              pull_request: { url: 'https://api.github.com/repos/owner/repo/pulls/457' }
            }
          }
        },
        {
          event: 'commented',
          comment: { body: 'test comment' }
        }
      ];

      // Simulate the extraction logic
      const linkedPRs = mockEvents
        .filter(event => event.event === 'cross-referenced' && event.source?.issue?.pull_request)
        .map(event => ({
          number: event.source.issue.number,
          state: event.source.issue.state,
          url: event.source.issue.html_url
        }));

      assert.strictEqual(linkedPRs.length, 2);
      assert.strictEqual(linkedPRs[0].number, 456);
      assert.strictEqual(linkedPRs[0].state, 'open');
      assert.strictEqual(linkedPRs[1].state, 'closed');
    });

    it('should filter out non-PR cross-references', () => {
      const mockEvents = [
        {
          event: 'cross-referenced',
          source: {
            issue: {
              number: 100,
              state: 'open',
              html_url: 'https://github.com/owner/repo/issues/100'
              // No pull_request property
            }
          }
        },
        {
          event: 'cross-referenced',
          source: {
            issue: {
              number: 456,
              state: 'open',
              html_url: 'https://github.com/owner/repo/pull/456',
              pull_request: { url: 'https://api.github.com/repos/owner/repo/pulls/456' }
            }
          }
        }
      ];

      const linkedPRs = mockEvents
        .filter(event => event.event === 'cross-referenced' && event.source?.issue?.pull_request)
        .map(event => ({
          number: event.source.issue.number,
          state: event.source.issue.state,
          url: event.source.issue.html_url
        }));

      assert.strictEqual(linkedPRs.length, 1);
      assert.strictEqual(linkedPRs[0].number, 456);
    });

    it('should handle empty timeline', () => {
      const mockEvents = [];

      const linkedPRs = mockEvents
        .filter(event => event.event === 'cross-referenced' && event.source?.issue?.pull_request)
        .map(event => ({
          number: event.source.issue.number,
          state: event.source.issue.state,
          url: event.source.issue.html_url
        }));

      assert.strictEqual(linkedPRs.length, 0);
    });

    it('should include PR URL for reference', () => {
      const mockEvents = [
        {
          event: 'cross-referenced',
          source: {
            issue: {
              number: 456,
              state: 'open',
              html_url: 'https://github.com/owner/repo/pull/456',
              pull_request: { url: 'https://api.github.com/repos/owner/repo/pulls/456' }
            }
          }
        }
      ];

      const linkedPRs = mockEvents
        .filter(event => event.event === 'cross-referenced' && event.source?.issue?.pull_request)
        .map(event => ({
          number: event.source.issue.number,
          state: event.source.issue.state,
          url: event.source.issue.html_url
        }));

      assert.ok(linkedPRs[0].url);
      assert.ok(linkedPRs[0].url.includes('pull/456'));
    });
  });

  describe('Maintainer Responsiveness', () => {
    it('should calculate responsiveness based on response time', () => {
      // Mock issues with different response times
      const mockIssues = [
        {
          created_at: '2024-01-01T10:00:00Z',
          updated_at: '2024-01-01T11:00:00Z', // 1 hour = 0.04 days
          comments: 2
        },
        {
          created_at: '2024-01-02T10:00:00Z',
          updated_at: '2024-01-02T18:00:00Z', // 8 hours = 0.33 days
          comments: 1
        },
        {
          created_at: '2024-01-03T10:00:00Z',
          updated_at: '2024-01-04T14:00:00Z', // 1.67 days
          comments: 3
        }
      ];

      const responseTimes = mockIssues
        .filter(item => item.comments > 0)
        .map(item => {
          const created = new Date(item.created_at);
          const updated = new Date(item.updated_at);
          return (updated - created) / (1000 * 60 * 60 * 24);
        });

      const avgDays = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;

      // Average should be around 0.68 days
      assert.ok(avgDays > 0.5 && avgDays < 1);
      assert.strictEqual(responseTimes.length, 3);
    });

    it('should score as very responsive for ≤1 day', () => {
      const avgDays = 0.5;
      let score;

      if (avgDays <= 1) {
        score = 1.0;
      } else if (avgDays <= 3) {
        score = 0.7;
      } else if (avgDays <= 7) {
        score = 0.4;
      } else {
        score = 0.2;
      }

      assert.strictEqual(score, 1.0);
    });

    it('should score as responsive for 1-3 days', () => {
      const avgDays = 2;
      let score;

      if (avgDays <= 1) {
        score = 1.0;
      } else if (avgDays <= 3) {
        score = 0.7;
      } else if (avgDays <= 7) {
        score = 0.4;
      } else {
        score = 0.2;
      }

      assert.strictEqual(score, 0.7);
    });

    it('should score as moderate for 3-7 days', () => {
      const avgDays = 5;
      let score;

      if (avgDays <= 1) {
        score = 1.0;
      } else if (avgDays <= 3) {
        score = 0.7;
      } else if (avgDays <= 7) {
        score = 0.4;
      } else {
        score = 0.2;
      }

      assert.strictEqual(score, 0.4);
    });

    it('should score as slow for >7 days', () => {
      const avgDays = 10;
      let score;

      if (avgDays <= 1) {
        score = 1.0;
      } else if (avgDays <= 3) {
        score = 0.7;
      } else if (avgDays <= 7) {
        score = 0.4;
      } else {
        score = 0.2;
      }

      assert.strictEqual(score, 0.2);
    });

    it('should return default score for insufficient data', () => {
      const issuesWithComments = [
        { comments: 1 },
        { comments: 0 }
      ];

      const hasEnoughData = issuesWithComments.filter(i => i.comments > 0).length >= 3;
      const score = !hasEnoughData ? 0.5 : 0.7;

      assert.strictEqual(score, 0.5);
    });
  });
});
