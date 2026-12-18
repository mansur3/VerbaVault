import { useState, type FormEvent } from 'react';
import { FileText, Globe, Trash2, Upload, ShieldCheck, Search } from 'lucide-react';
import { extractUrlForKb, embedTexts } from '../lib/api';
import { makeSafeId } from '../lib/plans';
import { chunkText, retrieveTenantChunks, validatePublicFetchUrl } from '../server/rag';
import type { KnowledgeChunkDoc, KnowledgeSourceDoc } from '../types';

interface KnowledgeBaseViewProps {
  tenantId: string;
  sources: KnowledgeSourceDoc[];
  chunks: KnowledgeChunkDoc[];
  isSandbox: boolean;
  onAddSourceWithChunks: (source: KnowledgeSourceDoc, chunks: KnowledgeChunkDoc[]) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
}

export function KnowledgeBaseView({
  tenantId,
  sources,
  chunks,
  isSandbox,
  onAddSourceWithChunks,
  onDeleteSource,
}: KnowledgeBaseViewProps) {
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<KnowledgeSourceDoc['sourceType']>('txt');
  const [rawText, setRawText] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [queryText, setQueryText] = useState('');
  const [queryHits, setQueryHits] = useState<Array<{ id: string; sourceTitle: string; score: number; text: string }>>([]);

  const handleIngestText = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!title.trim() || rawText.trim().length < 20) {
      setNotice({ type: 'err', text: 'Enter a document title and at least 20 characters of business knowledge.' });
      return;
    }
    setIngesting(true);
    try {
      const pieces = chunkText(rawText.trim(), 650, 100);
      let vectors: number[][] = [];
      if (!isSandbox && pieces.length <= 20) {
        try {
          const emb = await embedTexts(pieces);
          vectors = emb.embeddings;
        } catch {
          vectors = [];
        }
      }
      const sourceId = makeSafeId('kb');
      const source: KnowledgeSourceDoc = {
        id: sourceId,
        tenantId,
        title: title.trim(),
        sourceType,
        status: 'ready',
        chunkCount: pieces.length,
        sizeBytes: rawText.length,
        updatedAtIso: new Date().toISOString(),
      };
      const newChunks: KnowledgeChunkDoc[] = pieces.map((text, idx) => ({
        id: makeSafeId(`chk_${idx}`),
        tenantId,
        sourceId,
        sourceTitle: title.trim(),
        text,
        embedding: vectors[idx],
      }));
      await onAddSourceWithChunks(source, newChunks);
      setNotice({ type: 'ok', text: `Indexed ${pieces.length} isolated chunk(s) for "${title.trim()}".` });
      setTitle('');
      setRawText('');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to index document.' });
    } finally {
      setIngesting(false);
    }
  };

  const handleIngestUrl = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const check = validatePublicFetchUrl(urlInput);
    if (!check.valid) {
      setNotice({ type: 'err', text: check.reason || 'Blocked by SSRF protection policy.' });
      return;
    }
    setIngesting(true);
    try {
      let extractedTitle = urlInput;
      let extractedText = '';
      if (isSandbox) {
        extractedTitle = `Website: ${new URL(urlInput).hostname}`;
        extractedText = `Indexed public documentation snapshot from ${urlInput}. All private IPs, localhost, and cloud metadata endpoints are strictly blocked by server SSRF validation.`;
      } else {
        const res = await extractUrlForKb(urlInput);
        extractedTitle = res.title;
        extractedText = res.text;
      }
      const pieces = chunkText(extractedText, 650, 100);
      const sourceId = makeSafeId('kb_url');
      await onAddSourceWithChunks(
        {
          id: sourceId,
          tenantId,
          title: extractedTitle,
          sourceType: 'url',
          status: 'ready',
          chunkCount: pieces.length,
          sizeBytes: extractedText.length,
          originUrl: urlInput,
          updatedAtIso: new Date().toISOString(),
        },
        pieces.map((text, idx) => ({
          id: makeSafeId(`chk_${idx}`),
          tenantId,
          sourceId,
          sourceTitle: extractedTitle,
          text,
        }))
      );
      setNotice({ type: 'ok', text: `URL verified and indexed (${pieces.length} chunk(s)).` });
      setUrlInput('');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'URL ingestion failed.' });
    } finally {
      setIngesting(false);
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setTitle(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
    if (ext === 'pdf' || ext === 'docx' || ext === 'csv' || ext === 'txt') {
      setSourceType(ext as KnowledgeSourceDoc['sourceType']);
    } else if (file.type.startsWith('image/')) {
      setSourceType('image');
    }
    if (file.type.startsWith('text/') || ext === 'csv' || ext === 'txt' || ext === 'md') {
      const content = await file.text();
      setRawText(content.slice(0, 10000));
    } else {
      setRawText(
        `Uploaded binary document "${file.name}" (${Math.round(file.size / 1024)} KB). Paste extracted text summary here in preview mode, or deploy with server PDF/OCR worker for automatic parsing.`
      );
    }
  };

  const handleTestRetrieval = () => {
    if (!queryText.trim()) return;
    const hits = retrieveTenantChunks({
      authenticatedTenantId: tenantId,
      queryText,
      chunks,
      topK: 4,
      minScore: 0.1,
    });
    setQueryHits(hits);
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Knowledge Base & Isolated RAG</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Every chunk is scoped strictly to <span className="font-mono">{tenantId}</span>. Retrieval filters ownership before similarity ranking.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Ingestion Forms */}
        <div className="lg:col-span-6 space-y-5">
          <form
            onSubmit={handleIngestText}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Upload Document or Business Text</h2>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 cursor-pointer hover:underline">
                <Upload className="h-3.5 w-3.5" />
                <span>Choose File</span>
                <input
                  type="file"
                  accept=".txt,.csv,.md,.pdf,.docx,image/*"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Document title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as KnowledgeSourceDoc['sourceType'])}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm uppercase"
              >
                <option value="txt">TXT</option>
                <option value="pdf">PDF</option>
                <option value="docx">DOCX</option>
                <option value="csv">CSV</option>
                <option value="image">Image</option>
                <option value="faq">FAQ</option>
              </select>
            </div>
            <textarea
              rows={4}
              placeholder="Paste pricing tables, return policy, shipping times, or product specifications..."
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={ingesting}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium disabled:opacity-60"
            >
              {ingesting ? 'Chunking & Embedding...' : 'Index into Private KB'}
            </button>
          </form>

          <form
            onSubmit={handleIngestUrl}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">SSRF-Protected URL Ingestion</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Blocks loopback, private RFC1918 networks, and cloud metadata endpoints (<span className="font-mono">169.254.169.254</span>).
            </p>
            <div className="flex gap-2">
              <input
                type="url"
                required
                placeholder="https://example.com/pricing"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={ingesting}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap"
              >
                Fetch & Index
              </button>
            </div>
          </form>

          {notice && (
            <p className={`text-xs font-medium ${notice.type === 'err' ? 'text-red-600 dark:text-red-400' : 'text-teal-700 dark:text-teal-400'}`}>
              {notice.text}
            </p>
          )}
        </div>

        {/* Indexed Sources & Retrieval Tester */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Indexed Sources ({sources.length} · {chunks.length} chunks)
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sources.map((src) => (
                <div key={src.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{src.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {src.sourceType.toUpperCase()} · {src.chunkCount} chunks · {Math.max(1, Math.round(src.sizeBytes / 1024))} KB · {src.status}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${src.title}`}
                    onClick={() => onDeleteSource(src.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">RAG Isolation Query Tester</h2>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Query e.g. refund window or coexistence"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={handleTestRetrieval}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Retrieve</span>
              </button>
            </div>
            <div className="space-y-2">
              {queryHits.map((hit) => (
                <div key={hit.id} className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs">
                  <p className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                    {hit.sourceTitle} · score {hit.score}
                  </p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{hit.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
