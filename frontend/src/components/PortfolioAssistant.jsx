import React, { useState } from 'react';

const QUICK_PROMPTS = [
  'Summarize key engineering projects',
  'What tech stack is featured?',
  'Highlight full-stack and AI work'
];

export default function PortfolioAssistant({ publicContext = {} }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Ask me anything about public projects, skills, or experience on this portfolio.'
    }
  ]);
  const [sending, setSending] = useState(false);

  const sendQuestion = async (questionText) => {
    const trimmed = (questionText || '').trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/encryption/ai/public-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          publicContext
        })
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.ok ? data.reply : data.error || 'Unable to answer right now.'
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Network error while contacting the assistant.' }
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-white/15 bg-neutral-900/85 px-4 py-2.5 text-sm font-medium text-white shadow-lg backdrop-blur-md transition hover:bg-neutral-800"
        >
          Ask Portfolio AI
        </button>
      ) : (
        <div className="flex h-[440px] w-80 flex-col overflow-hidden rounded-2xl border border-white/15 bg-neutral-950/90 text-neutral-100 shadow-2xl backdrop-blur-md sm:w-96">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="text-sm font-semibold">HelioCoder AI</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-neutral-400 hover:text-white"
            >
              Minimize
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] rounded-xl px-3 py-2 ${
                  m.role === 'user'
                    ? 'ml-auto bg-white text-neutral-950'
                    : 'border border-white/10 bg-white/5 text-neutral-200'
                }`}
              >
                {m.text}
              </div>
            ))}
            {sending && <div className="text-xs text-neutral-400">Thinking...</div>}
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-white/10 px-3 py-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-neutral-300 hover:bg-white/10"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="flex gap-2 border-t border-white/10 p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about projects or stack..."
              className="flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:border-white/30 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-neutral-950 hover:bg-neutral-200 disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}