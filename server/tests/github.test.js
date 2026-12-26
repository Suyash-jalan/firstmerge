import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseIssueUrl } from '../src/services/github.js';

describe('GitHub Service', () => {
  describe('parseIssueUrl', () => {
    it('should parse valid GitHub issue URL', () => {
      const url = 'https://github.com/facebook/react/issues/12345';
      const result = parseIssueUrl(url);
      
      assert.strictEqual(result.owner, 'facebook');
      assert.strictEqual(result.repo, 'react');
      assert.strictEqual(result.issueNumber, 12345);
    });

    it('should handle trailing slash', () => {
      const url = 'https://github.com/owner/repo/issues/123/';
      const result = parseIssueUrl(url);
      
      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
      assert.strictEqual(result.issueNumber, 123);
    });

    it('should return null for invalid URL', () => {
      const urls = [
        'https://github.com/owner/repo/pull/123',
        'https://gitlab.com/owner/repo/issues/123',
        'not-a-url',
        'https://github.com/owner',
        'https://github.com/owner/repo/issues/abc'
      ];

      urls.forEach(url => {
        const result = parseIssueUrl(url);
        assert.strictEqual(result, null, `Expected null for: ${url}`);
      });
    });

    it('should handle query parameters', () => {
      const url = 'https://github.com/owner/repo/issues/456?foo=bar';
      const result = parseIssueUrl(url);
      
      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
      assert.strictEqual(result.issueNumber, 456);
    });

    it('should handle fragments', () => {
      const url = 'https://github.com/owner/repo/issues/789#issuecomment-123';
      const result = parseIssueUrl(url);
      
      assert.strictEqual(result.owner, 'owner');
      assert.strictEqual(result.repo, 'repo');
      assert.strictEqual(result.issueNumber, 789);
    });
  });
});
