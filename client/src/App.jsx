import { useState } from 'react';

function App() {
  const [inputUrl, setInputUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('input'); // 'input', 'list', 'detail'

  const handleAnalyze = async () => {
    if (!inputUrl.trim()) return;
    
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: inputUrl })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Analysis failed');
      }

      setResult(data);
      setView('detail');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFindIssues = async () => {
    if (!inputUrl.trim()) return;
    
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/find-issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: inputUrl })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Find failed');
      }

      setResult(data);
      setView('list');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleIssueClick = async (issueNumber) => {
    setLoading(true);
    setError(null);

    try {
      const repoParts = result.repository.split('/');
      const issueUrl = `https://github.com/${repoParts[0]}/${repoParts[1]}/issues/${issueNumber}`;
      
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: issueUrl })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Analysis failed');
      }

      setResult(data);
      setView('detail');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setView('input');
    setResult(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-6">
          <h1 className="text-2xl font-bold text-gray-900">FirstMerge</h1>
          <p className="text-gray-600 mt-1">Find your first open source contribution</p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {view === 'input' && (
          <InputView 
            inputUrl={inputUrl}
            setInputUrl={setInputUrl}
            handleAnalyze={handleAnalyze}
            handleFindIssues={handleFindIssues}
            loading={loading}
            error={error}
          />
        )}

        {view === 'list' && result && (
          <ListView 
            result={result}
            handleIssueClick={handleIssueClick}
            goBack={goBack}
            loading={loading}
            error={error}
          />
        )}

        {view === 'detail' && result && (
          <DetailView 
            result={result}
            goBack={goBack}
          />
        )}
      </main>
    </div>
  );
}

function InputView({ inputUrl, setInputUrl, handleAnalyze, handleFindIssues, loading, error }) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          GitHub URL
        </label>
        <div className="flex gap-3">
          <input
            type="url"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="https://github.com/owner/repo or https://github.com/owner/repo/issues/123"
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            onKeyPress={(e) => e.key === 'Enter' && handleAnalyze()}
          />
        </div>
        <p className="text-xs text-gray-500 mt-2">Paste a repository URL or issue URL</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={handleAnalyze}
          disabled={loading || !inputUrl.trim()}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {loading ? 'Loading...' : 'Analyse Issue'}
        </button>
        <button
          onClick={handleFindIssues}
          disabled={loading || !inputUrl.trim()}
          className="px-6 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {loading ? 'Loading...' : 'Find Issues'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-gray-700">
        <p className="font-medium mb-2">How to use:</p>
        <ul className="space-y-1 text-xs">
          <li>✓ <strong>Analyse Issue:</strong> Paste a single issue URL to get a detailed analysis</li>
          <li>✓ <strong>Find Issues:</strong> Paste a repository URL to find the best beginner-friendly issues</li>
        </ul>
      </div>
    </div>
  );
}

function ListView({ result, handleIssueClick, goBack, loading, error }) {
  return (
    <div className="space-y-6">
      <button
        onClick={goBack}
        className="text-blue-600 hover:text-blue-700 text-sm font-medium"
      >
        ← Back
      </button>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-2">Issues in {result.repository}</h2>
        <p className="text-sm text-gray-600">Showing top {result.shown} of {result.total} open issues</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {result.issues.map((issue) => (
          <div
            key={issue.number}
            onClick={() => handleIssueClick(issue.number)}
            className="bg-white rounded-lg shadow p-4 cursor-pointer hover:shadow-md transition"
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <h3 className="font-medium text-gray-900 hover:text-blue-600">
                  #{issue.number}: {issue.title}
                </h3>
              </div>
              <div className="text-right ml-4">
                <div className="text-2xl font-bold text-blue-600">{issue.score}</div>
                <p className="text-xs text-gray-500">Score</p>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex gap-2 flex-wrap">
                {issue.labels.map((label) => (
                  <span
                    key={label.name}
                    className="inline-block px-2 py-1 rounded text-xs font-medium text-white"
                    style={{ backgroundColor: `#${label.color}` }}
                  >
                    {label.name}
                  </span>
                ))}
              </div>

              <div className="flex gap-2 text-xs">
                {issue.assignee && (
                  <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                    👤 Assigned to {issue.assignee}
                  </span>
                )}
                {issue.hasLinkedPRs && (
                  <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded">
                    🔗 Has linked PRs
                  </span>
                )}
              </div>
            </div>

            {loading && (
              <p className="text-xs text-gray-500 mt-2">Loading...</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DetailView({ result, goBack }) {
  return (
    <div className="space-y-6">
      <button
        onClick={goBack}
        className="text-blue-600 hover:text-blue-700 text-sm font-medium"
      >
        ← Back to list
      </button>

      <ScoreCard result={result} />
      
      {result.llmStatus?.usingFallback && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-yellow-700 text-sm">
          ⚠️ Using template explanation - LLM is unavailable.
        </div>
      )}
      
      <ExplanationCard explanation={result.explanation} />
      <FilesCard files={result.files} />
      <RoadmapCard roadmap={result.roadmap} />
    </div>
  );
}

function ScoreCard({ result }) {
  const { score, factors, closed } = result;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Opportunity Score</h2>
        {closed && (
          <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-medium">
            Issue Closed
          </span>
        )}
      </div>
      
      <div className="flex items-center gap-6">
        <div className="text-5xl font-bold text-blue-600">{score}</div>
        <div className="flex-1 grid grid-cols-2 gap-3 text-sm">
          {Object.entries(factors).map(([key, data]) => (
            <div key={key} className="bg-gray-50 rounded p-3">
              <div className="font-medium capitalize">{key}</div>
              <div className="text-gray-600">{data.value.toFixed(2)} - {data.reason}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExplanationCard({ explanation }) {
  if (!explanation) return null;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-lg font-semibold mb-3">What's this issue about?</h2>
      <p className="text-gray-700 whitespace-pre-wrap">{explanation}</p>
    </div>
  );
}

function FilesCard({ files }) {
  if (!files || files.length === 0) return null;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-lg font-semibold mb-3">Relevant Files & Functions</h2>
      <div className="space-y-4">
        {files.map((file, i) => (
          <div key={i} className="border border-gray-200 rounded-lg p-4">
            <div className="flex items-start justify-between mb-2">
              <code className="text-sm font-mono text-gray-900">{file.path}</code>
              {file.url && (
                <a 
                  href={file.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-blue-600 text-sm hover:underline"
                >
                  View on GitHub
                </a>
              )}
            </div>
            
            {file.functions && file.functions.length > 0 && (
              <div className="mt-2 space-y-1">
                {file.functions.map((fn, j) => (
                  <div key={j} className="text-sm text-gray-600 font-mono">
                    <span className="text-gray-400">Line {fn.line}</span>
                    {fn.endLine && fn.endLine !== fn.line && (
                      <span className="text-gray-400">-{fn.endLine}</span>
                    )}
                    : <span className="text-gray-900">{fn.name}()</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function RoadmapCard({ roadmap }) {
  if (!roadmap || roadmap.length === 0) return null;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-lg font-semibold mb-3">Getting Started</h2>
      <ol className="space-y-3">
        {roadmap.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium">
              {i + 1}
            </span>
            <span className="text-gray-700">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default App;
