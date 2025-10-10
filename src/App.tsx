import { useState, useEffect, useRef, useCallback } from 'react';
import { Copy, Download, ExternalLink, Trash2, FileText, Check } from 'lucide-react';

const SAMPLE_TEXT = `Check out https://gmail.com/mail/u/0/#inbox
Apply here: https://simplify.jobs/p/abc123?utm_source=email
Random link: http://example.com/page`;

const CODE_SNIPPET = `// prints all link URLs (one per line)
Array.from(document.querySelectorAll('a'))
  .map(a => a.href)
  .filter(h => h)
  .join('\\n');`;

type ExtractOptions = {
  simplifyJobsOnly: boolean;
  stripQueries: boolean;
  dedupe: boolean;
  domainFilter: string;
};

const normalizeRawInput = (raw: string) => {
  if (!raw) {
    return '';
  }

  let normalized = raw;
  const wrapped = normalized.match(/^['"]([\s\S]*)['"]$/);
  if (wrapped) {
    normalized = wrapped[1];
  }

  if (normalized.includes('\\r\\n')) {
    normalized = normalized.replace(/\\r\\n/g, '\n');
  }
  if (normalized.includes('\\n')) {
    normalized = normalized.replace(/\\n/g, '\n');
  }
  if (normalized.includes('\\t')) {
    normalized = normalized.replace(/\\t/g, '\t');
  }

  return normalized.replace(/\r\n/g, '\n');
};

const normalizeDomainFilter = (value: string) =>
  value.trim().replace(/^['"]+|['"]+$/g, '').toLowerCase();

const extractLinksFromText = (text: string, options: ExtractOptions) => {
  const normalizedText = normalizeRawInput(text);
  const urlRegex = /https?:\/\/[^\s"'<>]+/gi;
  const matches = normalizedText.match(urlRegex) || [];
  const normalizedFilter = normalizeDomainFilter(options.domainFilter);

  let urls = matches
    .map((rawUrl) => {
      const cleaned = rawUrl.trim().replace(/['"),;.]+$/, '');

      try {
        const urlObj = new URL(cleaned);
        const hostname = urlObj.hostname.toLowerCase();
        const isSimplifyHost =
          hostname === 'simplify.jobs' || hostname.endsWith('.simplify.jobs');

        if (normalizedFilter && !hostname.endsWith(normalizedFilter)) {
          return null;
        }

        if (
          options.simplifyJobsOnly &&
          (!isSimplifyHost || !urlObj.pathname.startsWith('/p/'))
        ) {
          return null;
        }

        if (options.stripQueries) {
          urlObj.search = '';
          urlObj.hash = '';
        }

        return options.stripQueries
          ? `${urlObj.origin}${urlObj.pathname}`
          : urlObj.href;
      } catch {
        return null;
      }
    })
    .filter((url): url is string => url !== null);

  if (options.dedupe) {
    urls = Array.from(new Set(urls));
  }

  urls.sort((a, b) => a.localeCompare(b));
  return urls;
};

function App() {
  const [inputText, setInputText] = useState('');
  const [extractedLinks, setExtractedLinks] = useState<string[]>([]);
  const [simplifyJobsOnly, setSimplifyJobsOnly] = useState(true);
  const [stripQueries, setStripQueries] = useState(true);
  const [dedupe, setDedupe] = useState(true);
  const [domainFilter, setDomainFilter] = useState('simplify.jobs');
  const [copyFeedback, setCopyFeedback] = useState('');
  const [markdownCopyFeedback, setMarkdownCopyFeedback] = useState('');
  const [snippetCopied, setSnippetCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const runExtraction = useCallback(
    (text: string, overrides: Partial<ExtractOptions> = {}) => {
      const urls = extractLinksFromText(text, {
        simplifyJobsOnly,
        stripQueries,
        dedupe,
        domainFilter,
        ...overrides,
      });
      setExtractedLinks(urls);
    },
    [simplifyJobsOnly, stripQueries, dedupe, domainFilter]
  );

  useEffect(() => {
    const saved = localStorage.getItem('linkExtractorSettings');
    if (saved) {
      try {
        const settings = JSON.parse(saved);
        setSimplifyJobsOnly(settings.simplifyJobsOnly ?? true);
        setStripQueries(settings.stripQueries ?? true);
        setDedupe(settings.dedupe ?? true);
        const savedFilter = typeof settings.domainFilter === 'string'
          ? normalizeDomainFilter(settings.domainFilter)
          : 'simplify.jobs';
        setDomainFilter(savedFilter);
      } catch (e) {
        console.error('Failed to load settings', e);
      }
    }

    setInputText(SAMPLE_TEXT);
    setTimeout(() => {
      runExtraction(SAMPLE_TEXT);
    }, 100);
  }, [runExtraction]);

  useEffect(() => {
    localStorage.setItem('linkExtractorSettings', JSON.stringify({
      simplifyJobsOnly,
      stripQueries,
      dedupe,
      domainFilter
    }));
  }, [simplifyJobsOnly, stripQueries, dedupe, domainFilter]);

  const handleInputChange = (value: string) => {
    const normalizedValue = normalizeRawInput(value);
    setInputText(normalizedValue);
    runExtraction(normalizedValue);
  };

  const handleExtract = () => {
    runExtraction(inputText);
  };

  const handleSimplifyToggle = (checked: boolean) => {
    setSimplifyJobsOnly(checked);
    runExtraction(inputText, { simplifyJobsOnly: checked });
  };

  const handleStripQueriesToggle = (checked: boolean) => {
    setStripQueries(checked);
    runExtraction(inputText, { stripQueries: checked });
  };

  const handleDedupeToggle = (checked: boolean) => {
    setDedupe(checked);
    runExtraction(inputText, { dedupe: checked });
  };

  const handleDomainFilterChange = (value: string) => {
    const sanitized = normalizeDomainFilter(value);
    setDomainFilter(sanitized);
    runExtraction(inputText, { domainFilter: sanitized });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleExtract();
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(CODE_SNIPPET);
      setSnippetCopied(true);
      setTimeout(() => setSnippetCopied(false), 2000);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(extractedLinks.join('\n'));
      setCopyFeedback('Copied!');
      setTimeout(() => setCopyFeedback(''), 2000);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      const markdown = extractedLinks.map(url => `- [${url}](${url})`).join('\n');
      await navigator.clipboard.writeText(markdown);
      setMarkdownCopyFeedback('Copied!');
      setTimeout(() => setMarkdownCopyFeedback(''), 2000);
    } catch (e) {
      console.error('Markdown copy failed', e);
    }
  };

  const handleDownload = () => {
    const csv = 'url\n' + extractedLinks.join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'links.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenAll = () => {
    extractedLinks.forEach((url, i) => {
      setTimeout(() => {
        window.open(url, '_blank');
      }, i * 150);
    });
  };

  const handleClear = () => {
    setInputText('');
    setExtractedLinks([]);
  };

  return (
    <div className="min-h-screen bg-[#0b1220] text-[#e5e7eb] py-12 px-4">
      <div className="max-w-[920px] mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-[#60A5FA] via-[#3B82F6] to-[#60A5FA] bg-clip-text text-transparent">
            Link Extractor + Opener
          </h1>
          <p className="text-[#9CA3AF] text-sm">
            Extract, clean, and manage URLs from console output
          </p>
        </div>

        <div className="space-y-5">
          <div className="bg-[#111827] rounded-2xl p-6 shadow-2xl">
            <h2 className="text-base font-semibold mb-3 text-[#60A5FA]">Step 1 — Run in Console</h2>
            <div className="relative">
              <pre className="bg-[#0b1220] rounded-xl p-4 font-mono text-[13px] text-[#e5e7eb] overflow-x-auto border border-gray-800">
                <code>{CODE_SNIPPET}</code>
              </pre>
              <button
                onClick={handleCopySnippet}
                className="absolute top-3 right-3 flex items-center gap-1.5 bg-[#1f2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#e5e7eb] px-3 py-1.5 rounded-lg text-xs font-medium transition-all border border-gray-700"
              >
                {snippetCopied ? (
                  <>
                    <Check size={14} className="text-green-400" />
                    <span className="text-green-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-3">
              💡 Tip: On heavy pages, narrow selection with <code className="bg-[#0b1220] px-1.5 py-0.5 rounded text-[#9CA3AF] border border-gray-800">document.querySelectorAll('#main a')</code>
            </p>
          </div>

          <div className="bg-[#111827] rounded-2xl p-6 shadow-2xl">
            <h2 className="text-base font-semibold mb-4 text-[#60A5FA]">Step 2 — Paste & Extract</h2>

            <textarea
              ref={textareaRef}
              value={inputText}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Paste console output here..."
              className="w-full h-36 bg-[#0b1220] border border-gray-800 rounded-xl p-4 text-[#e5e7eb] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#60A5FA] focus:border-transparent transition-all resize-y font-mono text-sm"
            />

            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-4 items-center">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={simplifyJobsOnly}
                    onChange={(e) => handleSimplifyToggle(e.target.checked)}
                    className="w-4 h-4 rounded bg-[#0b1220] border-gray-700 text-[#60A5FA] focus:ring-[#60A5FA] focus:ring-offset-0 cursor-pointer"
                  />
                  <span className="text-sm text-[#9CA3AF] group-hover:text-[#e5e7eb] transition-colors select-none">
                    Only simplify.jobs job pages
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={stripQueries}
                    onChange={(e) => handleStripQueriesToggle(e.target.checked)}
                    className="w-4 h-4 rounded bg-[#0b1220] border-gray-700 text-[#60A5FA] focus:ring-[#60A5FA] focus:ring-offset-0 cursor-pointer"
                  />
                  <span className="text-sm text-[#9CA3AF] group-hover:text-[#e5e7eb] transition-colors select-none">
                    Strip query params
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={dedupe}
                    onChange={(e) => handleDedupeToggle(e.target.checked)}
                    className="w-4 h-4 rounded bg-[#0b1220] border-gray-700 text-[#60A5FA] focus:ring-[#60A5FA] focus:ring-offset-0 cursor-pointer"
                  />
                  <span className="text-sm text-[#9CA3AF] group-hover:text-[#e5e7eb] transition-colors select-none">
                    Dedupe
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <label className="text-sm text-[#9CA3AF]">Domain filter:</label>
                <input
                  type="text"
                  value={domainFilter}
                  onChange={(e) => handleDomainFilterChange(e.target.value)}
                  placeholder="e.g. simplify.jobs"
                  className="flex-1 min-w-[200px] max-w-xs bg-[#0b1220] border border-gray-800 rounded-lg px-3 py-1.5 text-sm text-[#e5e7eb] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#60A5FA] focus:border-transparent transition-all"
                />
                {domainFilter && (
                  <span className="inline-flex items-center gap-1.5 bg-[#60A5FA]/10 text-[#60A5FA] px-3 py-1 rounded-full text-xs font-medium border border-[#60A5FA]/20">
                    <span className="w-1.5 h-1.5 bg-[#60A5FA] rounded-full"></span>
                    {domainFilter}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                onClick={handleExtract}
                className="flex items-center gap-2 bg-[#60A5FA] hover:bg-[#3B82F6] text-white px-5 py-2 rounded-full font-medium shadow-lg shadow-[#60A5FA]/20 transition-all hover:shadow-[#60A5FA]/40 hover:scale-105"
              >
                Extract Links
              </button>

              <button
                onClick={handleCopy}
                disabled={extractedLinks.length === 0}
                className="flex items-center gap-2 bg-[#1f2937] hover:bg-[#374151] disabled:bg-[#111827] disabled:text-[#6B7280] disabled:cursor-not-allowed text-[#e5e7eb] px-4 py-2 rounded-full font-medium transition-all border border-gray-800 hover:border-gray-700"
              >
                <Copy size={15} />
                Copy
                {copyFeedback && <span className="text-green-400 text-xs">✓</span>}
              </button>

              <button
                onClick={handleCopyMarkdown}
                disabled={extractedLinks.length === 0}
                className="flex items-center gap-2 bg-[#1f2937] hover:bg-[#374151] disabled:bg-[#111827] disabled:text-[#6B7280] disabled:cursor-not-allowed text-[#e5e7eb] px-4 py-2 rounded-full font-medium transition-all border border-gray-800 hover:border-gray-700"
              >
                <FileText size={15} />
                Copy Markdown
                {markdownCopyFeedback && <span className="text-green-400 text-xs">✓</span>}
              </button>

              <button
                onClick={handleDownload}
                disabled={extractedLinks.length === 0}
                className="flex items-center gap-2 bg-[#1f2937] hover:bg-[#374151] disabled:bg-[#111827] disabled:text-[#6B7280] disabled:cursor-not-allowed text-[#e5e7eb] px-4 py-2 rounded-full font-medium transition-all border border-gray-800 hover:border-gray-700"
              >
                <Download size={15} />
                Download CSV
              </button>

              <button
                onClick={handleOpenAll}
                disabled={extractedLinks.length === 0}
                className="flex items-center gap-2 bg-[#1f2937] hover:bg-[#374151] disabled:bg-[#111827] disabled:text-[#6B7280] disabled:cursor-not-allowed text-[#e5e7eb] px-4 py-2 rounded-full font-medium transition-all border border-gray-800 hover:border-gray-700"
              >
                <ExternalLink size={15} />
                Open All
              </button>

              <button
                onClick={handleClear}
                className="flex items-center gap-2 bg-[#1f2937] hover:bg-red-900/30 text-[#e5e7eb] hover:text-red-400 px-4 py-2 rounded-full font-medium transition-all border border-gray-800 hover:border-red-900/50"
              >
                <Trash2 size={15} />
                Clear
              </button>
            </div>
          </div>

          <div className="bg-[#111827] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#60A5FA]">Results</h2>
              <span className="bg-[#60A5FA]/10 text-[#60A5FA] px-3 py-1 rounded-full text-sm font-medium border border-[#60A5FA]/20">
                {extractedLinks.length} {extractedLinks.length === 1 ? 'link' : 'links'}
              </span>
            </div>

            {extractedLinks.length === 0 ? (
              <p className="text-[#6B7280] text-center py-8 text-sm">No links extracted yet</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {extractedLinks.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block bg-[#0b1220] hover:bg-[#1f2937] border border-gray-800 hover:border-[#60A5FA]/30 rounded-lg p-3 transition-all group"
                  >
                    <div className="flex items-start gap-2">
                      <ExternalLink size={14} className="text-[#6B7280] group-hover:text-[#60A5FA] transition-colors flex-shrink-0 mt-0.5" />
                      <span className="text-sm text-[#9CA3AF] group-hover:text-[#60A5FA] transition-colors break-all font-mono">
                        {url}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            )}

            {extractedLinks.length > 0 && (
              <p className="text-xs text-[#6B7280] mt-4 text-center">
                💡 Note: When using "Open All", you may need to allow pop-ups in your browser
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
