import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FolderPlus,
  Folder,
  Upload,
  Eye,
  Trash2,
  Sparkles,
  FileText,
  Search,
  Loader2,
  X,
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api/v1";

const apiFetch = async (endpoint, options = {}) => {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { "Content-Type": "application/json", ...(options.headers || {}) };

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    credentials: "include",
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Request failed (${res.status})`);
  }
  return data;
};

const inputClass =
  "w-full p-2.5 text-sm rounded bg-[#2a2a3d] text-white placeholder-gray-500 border border-gray-600 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all";

export default function VaultTab() {
  const [folders, setFolders] = useState([]);
  const [docs, setDocs] = useState([]);
  const [activeFolder, setActiveFolder] = useState("All");
  const [quickFilter, setQuickFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Custom Folder Creation
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  // Upload Form
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [uploadFolder, setUploadFolder] = useState("AUTO");
  const [tags, setTags] = useState("");
  const [skipAi, setSkipAi] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // AI Assisted Document Search
  const [aiQuery, setAiQuery] = useState("");
  const [aiSearching, setAiSearching] = useState(false);
  const [aiResults, setAiResults] = useState(null); // null = inactive, array = results

  // Decrypted Preview Modal
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [folderData, docData] = await Promise.all([
        apiFetch("/encryption/folders"),
        apiFetch("/encryption/vault"),
      ]);
      setFolders(folderData || []);
      setDocs(docData || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  /* ---------------- Folder Handlers ---------------- */

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    setCreatingFolder(true);
    setError("");
    try {
      const created = await apiFetch("/encryption/folders", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setFolders((prev) => [...prev, created]);
      setNewFolderName("");
      setShowFolderInput(false);
      setActiveFolder(created.name);
      setNotice(`Created folder "${created.name}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folder) => {
    setError("");
    try {
      await apiFetch(`/encryption/folders/${folder._id}`, { method: "DELETE" });
      setFolders((prev) => prev.filter((f) => f._id !== folder._id));
      setDocs((prev) =>
        prev.map((d) => (d.folder === folder.name ? { ...d, folder: "General" } : d))
      );
      if (activeFolder === folder.name) setActiveFolder("All");
      setNotice(`Removed folder "${folder.name}". Documents moved to General.`);
    } catch (err) {
      setError(err.message);
    }
  };

  /* ---------------- Upload & Preview ---------------- */

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError("Select a file to encrypt and store.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) formData.append("title", title.trim());
      formData.append("folder", uploadFolder);
      if (tags.trim()) formData.append("tags", tags.trim());
      formData.append("skipAi", String(skipAi));

      const created = await apiFetch("/encryption/vault/upload", {
        method: "POST",
        body: formData,
      });

      setDocs((prev) => [created, ...prev]);
      setFile(null);
      setTitle("");
      setTags("");
      setNotice(`Encrypted "${created.title}" into folder "${created.folder}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (doc) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewDoc(doc);
    setPreviewLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/encryption/vault/${doc._id}/view`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Decryption failed (${res.status})`);
      const blob = await res.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message);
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

  const handleDeleteDoc = async (id) => {
    setDeletingId(id);
    setError("");
    try {
      await apiFetch(`/encryption/vault/${id}`, { method: "DELETE" });
      setDocs((prev) => prev.filter((d) => d._id !== id));
      if (aiResults) {
        setAiResults((prev) => prev.filter((r) => r.document._id !== id));
      }
      if (previewDoc?._id === id) closePreview();
      setNotice("Document permanently deleted.");
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  /* ---------------- AI Assisted Search ---------------- */

  const handleAiSearch = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiSearching(true);
    setError("");
    try {
      const data = await apiFetch("/encryption/vault/ai-search", {
        method: "POST",
        body: JSON.stringify({ query: aiQuery.trim() }),
      });
      setAiResults(data.results || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setAiSearching(false);
    }
  };

  const clearAiSearch = () => {
    setAiQuery("");
    setAiResults(null);
  };

  const visibleDocs = docs.filter((doc) => {
    const matchesFolder = activeFolder === "All" || doc.folder === activeFolder;
    const q = quickFilter.trim().toLowerCase();
    const matchesText =
      !q ||
      (doc.title || "").toLowerCase().includes(q) ||
      (doc.summary || "").toLowerCase().includes(q) ||
      (doc.tags || []).some((t) => t.toLowerCase().includes(q));
    return matchesFolder && matchesText;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-semibold">Encrypted Document Vault</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            AES-256-GCM encrypted in RAM before Supabase upload &middot; Gated by Passport session
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFolderInput((s) => !s)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2a2a3d] border border-[#7042f85b] text-sm text-gray-200 hover:border-purple-500 transition-all"
        >
          <FolderPlus className="w-4 h-4 text-cyan-400" />
          New Folder
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-red-400 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/40 text-cyan-300 text-sm">
          {notice}
        </div>
      )}

      {/* Create Custom Folder Bar */}
      <AnimatePresence>
        {showFolderInput && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreateFolder}
            className="flex items-center gap-3 bg-[#1e1e2f]/90 border border-[#7042f85b] rounded-xl p-4"
          >
            <Folder className="w-4 h-4 text-purple-400 shrink-0" />
            <input
              type="text"
              placeholder="Enter custom folder name (e.g., Tax, Research Papers, IDs)..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className={inputClass}
              autoFocus
            />
            <button
              type="submit"
              disabled={creatingFolder}
              className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 text-white text-sm font-semibold shrink-0 disabled:opacity-50"
            >
              {creatingFolder ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              onClick={() => setShowFolderInput(false)}
              className="p-2 text-gray-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {/* AI-Assisted Natural Language Document Search */}
      <div className="bg-[#1e1e2f]/80 border border-[#7042f85b] rounded-xl p-5 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" /> AI-Assisted Document Finder
          </h3>
          {aiResults !== null && (
            <button
              type="button"
              onClick={clearAiSearch}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Clear AI Results
            </button>
          )}
        </div>

        <form onSubmit={handleAiSearch} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder='Describe the document you want (e.g., "resume with COEP and internship details" or "semester marksheet")...'
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={aiSearching || !aiQuery.trim()}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-semibold text-sm shrink-0 hover:shadow-[0_0_15px_rgba(112,66,248,0.5)] transition-all disabled:opacity-50"
          >
            {aiSearching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {aiSearching ? "Searching..." : "Find with AI"}
          </button>
        </form>

        {/* AI Search Results */}
        {aiResults !== null && (
          <div className="mt-4 pt-4 border-t border-[#7042f83b]">
            {aiResults.length === 0 ? (
              <p className="text-xs text-gray-400">
                No matching documents found for "{aiQuery}".
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {aiResults.map(({ document: doc, reason }) => (
                  <div
                    key={doc._id}
                    className="flex flex-col justify-between gap-2 bg-[#16161f] border border-cyan-500/40 rounded-lg p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-white truncate">
                          {doc.title}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 shrink-0">
                          {doc.folder}
                        </span>
                      </div>
                      <p className="text-xs text-cyan-300/90 mt-1.5">
                        Match: {reason}
                      </p>
                    </div>
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => openPreview(doc)}
                        className="flex items-center gap-1.5 px-3 py-1 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 text-xs hover:bg-cyan-500/30 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" /> Decrypt & Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload & Encrypt Card */}
      <div className="bg-[#1e1e2f]/80 border border-[#7042f83b] rounded-xl p-5 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-gray-200 mb-4 flex items-center gap-2">
          <Upload className="w-4 h-4 text-purple-400" /> Upload & Encrypt Document
        </h3>
        <form onSubmit={handleUpload} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-400">Document Title</span>
              <input
                className={inputClass}
                placeholder="Auto-filled by Gemini if blank"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-400">Folder</span>
              <select
                className={inputClass}
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
              >
                <option value="AUTO" className="bg-[#1e1e2f]">
                  Auto-Assign via Gemini AI
                </option>
                {folders.map((f) => (
                  <option key={f._id} value={f.name} className="bg-[#1e1e2f]">
                    {f.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-400">Tags (comma separated)</span>
              <input
                className={inputClass}
                placeholder="Auto-tagged if blank"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-400">File (PDF, Image, Doc)</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full p-2 text-xs rounded bg-[#2a2a3d] text-gray-300 border border-gray-600 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-purple-500/20 file:text-purple-300 hover:file:bg-purple-500/30"
              />
            </label>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={skipAi}
                onChange={(e) => setSkipAi(e.target.checked)}
                className="w-4 h-4 accent-purple-500"
              />
              Skip Gemini scan (keep sensitive IDs/records off external AI APIs)
            </label>

            <button
              type="submit"
              disabled={uploading}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-semibold text-sm hover:shadow-[0_0_15px_rgba(112,66,248,0.5)] transition-all disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? "Encrypting..." : "Encrypt & Store"}
            </button>
          </div>
        </form>
      </div>

      {/* Dynamic Folder Tabs + Quick Filter */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-1.5 flex-wrap items-center">
          <button
            type="button"
            onClick={() => setActiveFolder("All")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              activeFolder === "All"
                ? "bg-purple-500/20 border-purple-500 text-white"
                : "bg-[#1e1e2f]/60 border-[#7042f83b] text-gray-400 hover:text-gray-200"
            }`}
          >
            All ({docs.length})
          </button>

          {folders.map((folder) => {
            const active = activeFolder === folder.name;
            const count = docs.filter((d) => d.folder === folder.name).length;
            return (
              <div
                key={folder._id}
                className={`flex items-center rounded-lg border text-xs font-medium transition-all ${
                  active
                    ? "bg-purple-500/20 border-purple-500 text-white"
                    : "bg-[#1e1e2f]/60 border-[#7042f83b] text-gray-400 hover:text-gray-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveFolder(folder.name)}
                  className="px-3 py-1.5 flex items-center gap-1.5"
                >
                  {folder.name}
                  <span className="text-[10px] opacity-70">({count})</span>
                </button>
                {!folder.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleDeleteFolder(folder)}
                    className="pr-2 text-gray-500 hover:text-red-400"
                    title="Delete custom folder"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Quick keyword filter..."
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            className={`${inputClass} pl-9 py-2`}
          />
        </div>
      </div>

      {/* Document Cards */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : visibleDocs.length === 0 ? (
        <div className="text-center text-gray-500 text-sm py-10 border border-dashed border-gray-700 rounded-xl">
          No encrypted documents in "{activeFolder}".
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleDocs.map((doc) => (
            <div
              key={doc._id}
              className="bg-[#1e1e2f]/80 border border-[#7042f83b] rounded-xl p-5 backdrop-blur-sm flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                  <h4 className="font-semibold text-white truncate">{doc.title}</h4>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#2a2a3d] border border-[#7042f83b] text-purple-300 shrink-0">
                  {doc.folder}
                </span>
              </div>

              {doc.summary && (
                <p className="text-xs text-gray-400 line-clamp-3 leading-relaxed">{doc.summary}</p>
              )}

              {doc.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {doc.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="text-xs px-2 py-0.5 rounded-full bg-[#2a2a3d] border border-[#7042f83b] text-gray-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between mt-auto pt-3 border-t border-[#7042f825] text-xs">
                <span className="text-gray-500">
                  {doc.fileSize ? `${(doc.fileSize / 1024).toFixed(1)} KB` : "Encrypted"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPreview(doc)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2a2a3d] hover:bg-purple-500/20 border border-[#7042f83b] text-gray-200 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc._id)}
                    disabled={deletingId === doc._id}
                    className="p-1.5 text-gray-400 hover:text-red-400 transition-colors disabled:opacity-50"
                    title="Delete document"
                  >
                    {deletingId === doc._id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Decrypted Preview Modal */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={closePreview}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#16161f] border border-[#7042f88b] rounded-xl p-5 w-full max-w-4xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold truncate">
                  {previewDoc.originalName || previewDoc.title}
                </h3>
                <button onClick={closePreview} className="text-gray-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="h-[68vh] w-full bg-[#0a0a14] rounded-lg border border-[#7042f83b] overflow-hidden flex items-center justify-center">
                {previewLoading || !previewUrl ? (
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
                    Decrypting in memory...
                  </div>
                ) : previewDoc.mimeType?.startsWith("image/") ? (
                  <img
                    src={previewUrl}
                    alt={previewDoc.title}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <iframe
                    src={previewUrl}
                    title={previewDoc.title}
                    className="w-full h-full"
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}