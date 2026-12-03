import React, { useEffect, useState } from 'react';

const API_BASE = '/api/encryption';
const CATEGORIES = ['All', 'Academics', 'Internships', 'Resumes', 'Identity', 'Certificates', 'Other'];

export default function VaultManager({ portfolioProjects = [], portfolioSkills = [] }) {
  const [docs, setDocs] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(true);

  // Upload form state
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Academics');
  const [tags, setTags] = useState('');
  const [skipAi, setSkipAi] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Decrypted preview modal state
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Gemini suggestions state
  const [suggestions, setSuggestions] = useState(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const fetchDocuments = async () => {
    setLoadingDocs(true);
    try {
      const res = await fetch(`${API_BASE}/vault`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load vault documents');
      const data = await res.json();
      setDocs(data);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  // Revoke any active object URL when modal closes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return setStatusMsg('Select a document before uploading.');

    setUploading(true);
    setStatusMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (title.trim()) formData.append('title', title.trim());
      formData.append('category', category);
      if (tags.trim()) formData.append('tags', tags.trim());
      formData.append('skipAi', String(skipAi));

      const res = await fetch(`${API_BASE}/vault/upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed');

      setDocs((prev) => [data, ...prev]);
      setFile(null);
      setTitle('');
      setTags('');
      setStatusMsg(`Encrypted & stored "${data.title}" in Supabase.`);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPreview = async (doc) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewDoc(doc);
    setPreviewLoading(true);
    try {
      const res = await fetch(`${API_BASE}/vault/${doc._id}/view`, {
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Unable to decrypt document');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      setPreviewUrl(objectUrl);
    } catch (err) {
      setStatusMsg(err.message);
      setPreviewDoc(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewDoc(null);
  };

  const handleDelete = async (docId) => {
    try {
      const res = await fetch(`${API_BASE}/vault/${docId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Delete failed');
      setDocs((prev) => prev.filter((d) => d._id !== docId));
      if (previewDoc?._id === docId) closePreview();
      setStatusMsg('Document deleted from Supabase and MongoDB.');
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleFetchSuggestions = async () => {
    setLoadingSuggestions(true);
    setStatusMsg('');
    try {
      const res = await fetch(`${API_BASE}/ai/suggestions`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projects: portfolioProjects,
          skills: portfolioSkills
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Suggestion request failed');
      setSuggestions(data);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const filteredDocs = docs.filter((doc) => {
    const matchesCat = activeCategory === 'All' || doc.category === activeCategory;
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      (doc.summary || '').toLowerCase().includes(q) ||
      (doc.tags || []).some((t) => t.toLowerCase().includes(q));
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-8 text-neutral-100">
      {/* Header & AI Suggestions Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Encrypted Document Vault</h2>
          <p className="text-sm text-neutral-400">
            AES-256-GCM at rest in Supabase private storage, unlocked via Passport session.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFetchSuggestions}
          disabled={loadingSuggestions}
          className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium backdrop-blur-md transition hover:bg-white/10 disabled:opacity-50"
        >
          {loadingSuggestions ? 'Analyzing Site & Vault...' : 'Generate Gemini Suggestions'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-white/15 bg-neutral-900/90 px-4 py-2.5 text-sm text-neutral-200">
          {statusMsg}
        </div>
      )}

      {/* Gemini Website & DMS Suggestions Panel */}
      {suggestions && (
        <div className="grid gap-4 rounded-xl border border-white/10 bg-neutral-900/70 p-5 backdrop-blur-md md:grid-cols-3">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Website Improvements
            </h3>
            <ul className="space-y-1.5 text-sm text-neutral-200">
              {(suggestions.websiteImprovements || []).map((item, i) => (
                <li key={i} className="rounded bg-black/40 p-2">{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Vault Highlights to Feature
            </h3>
            <ul className="space-y-1.5 text-sm text-neutral-200">
              {(suggestions.vaultHighlightsToFeature || []).map((item, i) => (
                <li key={i} className="rounded bg-black/40 p-2">{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Vault Organization Tips
            </h3>
            <ul className="space-y-1.5 text-sm text-neutral-200">
              {(suggestions.vaultOrganizationTips || []).map((item, i) => (
                <li key={i} className="rounded bg-black/40 p-2">{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="grid gap-4 rounded-xl border border-white/10 bg-neutral-900/60 p-5 backdrop-blur-md md:grid-cols-4"
      >
        <input
          type="text"
          placeholder="Document title (optional if AI scans)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-sm text-white focus:border-white/30 focus:outline-none"
        >
          {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
            <option key={cat} value={cat} className="bg-neutral-900">
              {cat}
            </option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Tags (comma separated)"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
        />

        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-neutral-300 file:mr-3 file:rounded file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:text-white"
        />

        <div className="flex items-center justify-between gap-4 md:col-span-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
            <input
              type="checkbox"
              checked={skipAi}
              onChange={(e) => setSkipAi(e.target.checked)}
              className="rounded border-white/20 bg-black"
            />
            Skip Gemini scan (recommended for sensitive IDs—encrypts straight from RAM)
          </label>

          <button
            type="submit"
            disabled={uploading}
            className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
          >
            {uploading ? 'Encrypting & Uploading...' : 'Encrypt & Store'}
          </button>
        </div>
      </form>

      {/* Filter Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                activeCategory === cat
                  ? 'bg-white text-neutral-950'
                  : 'border border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          type="text"
          placeholder="Search title, summary, or tag..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-sm text-white placeholder-neutral-500 sm:w-64 focus:border-white/30 focus:outline-none"
        />
      </div>

      {/* Document List */}
      {loadingDocs ? (
        <p className="text-sm text-neutral-400">Loading vault index...</p>
      ) : filteredDocs.length === 0 ? (
        <p className="text-sm text-neutral-400">No documents match the current filter.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredDocs.map((doc) => (
            <div
              key={doc._id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-neutral-900/60 p-4 backdrop-blur-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-medium text-white">{doc.title}</h4>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-neutral-300">
                    {doc.category}
                  </span>
                </div>
                {doc.summary && (
                  <p className="mt-2 text-xs leading-relaxed text-neutral-400">{doc.summary}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(doc.tags || []).map((tag, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-white/10 bg-black/40 px-2 py-0.5 text-[11px] text-neutral-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                <span className="text-neutral-500">
                  {doc.aiScanned ? 'AI-tagged' : 'Direct AES-256'} • {(doc.fileSize / 1024).toFixed(1)} KB
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenPreview(doc)}
                    className="rounded border border-white/15 bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
                  >
                    Decrypt & View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc._id)}
                    className="rounded border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-red-300 hover:bg-red-500/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Decrypted Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-neutral-950">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
              <span className="text-sm font-medium text-white">{previewDoc.originalName}</span>
              <button
                type="button"
                onClick={closePreview}
                className="rounded-lg border border-white/15 px-3 py-1 text-xs text-neutral-300 hover:bg-white/10"
              >
                Close & Wipe Memory URL
              </button>
            </div>

            <div className="flex-1 bg-black p-3">
              {previewLoading || !previewUrl ? (
                <div className="flex h-full items-center justify-center text-sm text-neutral-400">
                  Decrypting in memory...
                </div>
              ) : previewDoc.mimeType?.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt={previewDoc.title}
                  className="mx-auto h-full max-h-full object-contain"
                />
              ) : (
                <iframe
                  src={previewUrl}
                  title={previewDoc.title}
                  className="h-full w-full rounded border border-white/10"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}