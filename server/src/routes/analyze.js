import { Router } from 'express';
import { parseIssueUrl, fetchIssueData } from '../services/github.js';
import { calculateScore } from '../services/scoring.js';
import { findRelevantFiles, parseFunctions } from '../services/parser.js';
import { generateWithLLM, validateFileReferences } from '../services/llm.js';
import { parseRepoUrl, getRankedIssues } from '../services/finder.js';

const router = Router();

/**
 * POST /api/analyze - Analyze a single issue
 */
router.post('/analyze', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    const parsed = parseIssueUrl(url);
    
    if (!parsed) {
      return res.status(400).json({ error: 'Invalid GitHub issue URL. Expected format: https://github.com/owner/repo/issues/123' });
    }

    const data = await fetchIssueData(parsed.owner, parsed.repo, parsed.issueNumber);

    const { score, factors } = calculateScore(data);

    // Find relevant files
    const relevantFiles = await findRelevantFiles(parsed.owner, parsed.repo, data.issue);
    
    // Parse functions in top relevant files
    const filesWithFunctions = [];
    for (const file of relevantFiles.slice(0, 5)) {
      const functions = await parseFunctions(parsed.owner, parsed.repo, file.path);
      filesWithFunctions.push({
        path: file.path,
        url: file.url,
        functions: functions.slice(0, 5) // Limit to 5 functions per file
      });
    }

    // Generate explanation and roadmap with LLM or fallback
    const llmResult = await generateWithLLM(
      data.issue,
      data.comments,
      filesWithFunctions,
      data.repository
    );

    // Validate that referenced files actually exist
    const fileValidation = validateFileReferences(
      llmResult.explanation,
      llmResult.roadmap,
      filesWithFunctions
    );

    res.json({
      score,
      factors,
      closed: data.issue.state === 'closed',
      explanation: llmResult.explanation,
      roadmap: llmResult.roadmap,
      files: filesWithFunctions,
      issueTitle: data.issue.title,
      issueUrl: data.issue.html_url,
      repositoryName: data.repository.full_name,
      llmStatus: {
        usingFallback: llmResult.usingFallback,
        fileValidationErrors: fileValidation.errors
      }
    });

  } catch (err) {
    console.error('Analysis error:', err.message);
    
    if (err.status === 404) {
      return res.status(404).json({ error: 'Issue or repository not found' });
    }
    if (err.status === 403) {
      return res.status(403).json({ error: 'Rate limit exceeded. Please try again later.' });
    }
    
    res.status(500).json({ error: 'Failed to analyze issue' });
  }
});

/**
 * POST /api/find-issues - Find and rank issues in a repository
 */
router.post('/find-issues', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // Try to parse as issue URL first (might be /issues endpoint)
    let issueUrl = parseIssueUrl(url);
    
    // If not an issue, try as repository URL
    let repoUrl = null;
    if (!issueUrl) {
      repoUrl = parseRepoUrl(url);
    } else {
      // If it's an issue URL, extract repo part
      repoUrl = { owner: issueUrl.owner, repo: issueUrl.repo };
    }

    if (!repoUrl) {
      return res.status(400).json({ 
        error: 'Invalid URL. Expected format: https://github.com/owner/repo or https://github.com/owner/repo/issues' 
      });
    }

    const rankedIssues = await getRankedIssues(repoUrl.owner, repoUrl.repo);

    res.json({
      type: 'repository-issues',
      repository: rankedIssues.repository,
      total: rankedIssues.total,
      shown: rankedIssues.shown,
      issues: rankedIssues.issues
    });

  } catch (err) {
    console.error('Find issues error:', err.message);
    
    if (err.status === 404) {
      return res.status(404).json({ error: 'Repository not found' });
    }
    if (err.status === 403) {
      return res.status(403).json({ error: 'Rate limit exceeded. Please try again later.' });
    }
    
    res.status(500).json({ error: 'Failed to find issues' });
  }
});

export default router;
