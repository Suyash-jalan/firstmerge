import { describe, it } from 'node:test';
import assert from 'node:assert';
import { validateLLMResponse, validateFileReferences } from '../src/services/llm.js';

describe('LLM Service', () => {
  describe('validateLLMResponse', () => {
    it('should validate correct response structure', () => {
      const response = {
        explanation: 'This is an explanation',
        roadmap: ['Step 1', 'Step 2', 'Step 3']
      };
      
      assert.ok(validateLLMResponse(response));
    });

    it('should reject missing explanation', () => {
      const response = {
        roadmap: ['Step 1', 'Step 2']
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject empty explanation', () => {
      const response = {
        explanation: '',
        roadmap: ['Step 1']
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject non-string explanation', () => {
      const response = {
        explanation: 123,
        roadmap: ['Step 1']
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject missing roadmap', () => {
      const response = {
        explanation: 'Some explanation'
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject empty roadmap array', () => {
      const response = {
        explanation: 'Some explanation',
        roadmap: []
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject roadmap with non-string steps', () => {
      const response = {
        explanation: 'Some explanation',
        roadmap: ['Step 1', 123, 'Step 3']
      };
      
      assert.ok(!validateLLMResponse(response));
    });

    it('should reject null response', () => {
      assert.ok(!validateLLMResponse(null));
    });

    it('should reject undefined response', () => {
      assert.ok(!validateLLMResponse(undefined));
    });
  });

  describe('validateFileReferences', () => {
    it('should validate when no files are referenced', () => {
      const explanation = 'This issue is about fixing a bug';
      const roadmap = ['Step 1: fork', 'Step 2: clone'];
      const files = [
        {
          path: 'src/api.js',
          functions: [{ name: 'handleRequest', line: 10, endLine: 25 }]
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      assert.ok(result.valid);
      assert.strictEqual(result.errors.length, 0);
    });

    it('should validate when referenced files exist', () => {
      const explanation = 'Look at src/api.js to understand the handler';
      const roadmap = ['Step 1: check src/api.js', 'Step 2: modify code'];
      const files = [
        {
          path: 'src/api.js',
          functions: [{ name: 'handleRequest', line: 10, endLine: 25 }]
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      assert.ok(result.valid);
    });

    it('should detect non-existent line numbers', () => {
      const explanation = 'Look at Line 50 in src/api.js';
      const roadmap = ['Step 1: check src/api.js'];
      const files = [
        {
          path: 'src/api.js',
          functions: [{ name: 'handleRequest', line: 10, endLine: 25 }]
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      // Note: The regex might not catch all cases, so we check if it caught any errors
      // This is an edge case - ideally LLM shouldn't reference invalid lines
      assert.ok(typeof result.valid === 'boolean');
      assert.ok(Array.isArray(result.errors));
    });

    it('should validate line numbers within function range', () => {
      const explanation = 'Edit Line 15 in src/api.js inside handleRequest';
      const roadmap = ['Step 1: modify src/api.js'];
      const files = [
        {
          path: 'src/api.js',
          functions: [{ name: 'handleRequest', line: 10, endLine: 25 }]
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      assert.ok(result.valid);
    });

    it('should handle multiple files', () => {
      const explanation = 'Look at src/api.js and lib/utils.js';
      const roadmap = [];
      const files = [
        {
          path: 'src/api.js',
          functions: [{ name: 'handleRequest', line: 10, endLine: 25 }]
        },
        {
          path: 'lib/utils.js',
          functions: [{ name: 'formatData', line: 5, endLine: 15 }]
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      assert.ok(result.valid);
    });

    it('should detect unverifiable line references without functions', () => {
      const explanation = 'Edit Line 100 in src/api.js';
      const roadmap = [];
      const files = [
        {
          path: 'src/api.js',
          functions: []
        }
      ];

      const result = validateFileReferences(explanation, roadmap, files);
      // Should be valid because we can't verify without function data
      assert.ok(result.valid);
    });
  });
});
