import Parser from 'web-tree-sitter';
import { Octokit } from 'octokit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN
});

let parserInstance = null;
let parserInitialized = false;

/**
 * Initialize tree-sitter parser with JavaScript grammar
 */
async function initParser() {
  if (parserInstance) return parserInstance;
  
  try {
    if (!parserInitialized) {
      await Parser.init();
      parserInitialized = true;
    }
    
    const parser = new Parser();
    
    // Try to load JavaScript grammar from node_modules
    const wasmPath = join(__dirname, '../../../node_modules/web-tree-sitter/tree-sitter-javascript.wasm');
    const JavaScript = await Parser.Language.load(wasmPath);
    parser.setLanguage(JavaScript);
    
    parserInstance = parser;
    return parser;
  } catch (err) {
    console.error('Parser initialization failed:', err.message);
    return null;
  }
}

/**
 * Find relevant files in repository based on issue keywords
 */
export async function findRelevantFiles(owner, repo, issue) {
  try {
    // Extract keywords from issue title and body
    const keywords = extractKeywords(issue.title + ' ' + (issue.body || ''));
    
    if (keywords.length === 0) {
      return [];
    }

    // Search code with keywords
    const results = [];
    
    for (const keyword of keywords.slice(0, 3)) { // Limit to 3 keywords
      try {
        const { data } = await octokit.rest.search.code({
          q: `${keyword} repo:${owner}/${repo} language:javascript`,
          per_page: 10
        });
        
        results.push(...data.items);
      } catch (err) {
        // Skip if search fails (rate limit, etc)
        continue;
      }
    }

    // Deduplicate and limit
    const uniqueFiles = [...new Map(results.map(item => [item.path, item])).values()];
    
    return uniqueFiles.slice(0, 10).map(file => ({
      path: file.path,
      repository: file.repository,
      url: file.html_url
    }));

  } catch (err) {
    console.error('File search error:', err.message);
    return [];
  }
}

/**
 * Parse a JavaScript file and extract function definitions
 */
export async function parseFunctions(owner, repo, filePath) {
  try {
    // Fetch file content
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: filePath
    });

    if (data.type !== 'file' || !data.content) {
      return [];
    }

    // Decode base64 content
    const content = Buffer.from(data.content, 'base64').toString('utf-8');
    
    // Limit file size to 100KB
    if (content.length > 100000) {
      return [];
    }

    const parser = await initParser();
    
    // If parser initialization failed, return empty array
    if (!parser) {
      console.warn('Parser not available, skipping function parsing');
      return [];
    }
    
    const tree = parser.parse(content);
    
    const functions = [];
    
    // Walk the tree to find function declarations
    walkTree(tree.rootNode, (node) => {
      if (node.type === 'function_declaration' || 
          node.type === 'arrow_function' ||
          node.type === 'function_expression' ||
          node.type === 'method_definition') {
        
        const name = extractFunctionName(node);
        if (name) {
          functions.push({
            name,
            line: node.startPosition.row + 1,
            endLine: node.endPosition.row + 1
          });
        }
      }
    });

    return functions;

  } catch (err) {
    console.error(`Parse error for ${filePath}:`, err.message);
    return [];
  }
}

/**
 * Extract keywords from issue text
 */
function extractKeywords(text) {
  // Remove code blocks
  text = text.replace(/```[\s\S]*?```/g, '');
  
  // Extract words, filter common ones
  const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'and', 'or', 'but', 'in', 'with', 'to', 'for', 'of', 'a', 'an', 'this', 'that', 'it', 'should', 'would', 'could', 'can', 'will']);
  
  const words = text
    .toLowerCase()
    .match(/\b[a-z]{3,}\b/g) || [];
  
  const filtered = words.filter(w => !stopWords.has(w));
  
  // Count frequency
  const freq = {};
  filtered.forEach(w => freq[w] = (freq[w] || 0) + 1);
  
  // Return top keywords
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);
}

/**
 * Walk tree-sitter tree and call callback on each node
 */
function walkTree(node, callback) {
  callback(node);
  
  for (let i = 0; i < node.childCount; i++) {
    walkTree(node.child(i), callback);
  }
}

/**
 * Extract function name from tree-sitter node
 */
function extractFunctionName(node) {
  // Try to find name in various node structures
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    
    if (child.type === 'identifier' || child.type === 'property_identifier') {
      return child.text;
    }
  }
  
  return null;
}
