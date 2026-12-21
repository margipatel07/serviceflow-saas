import { useState } from 'react';
import { Sparkles, X, Send } from 'lucide-react';
import { apiRequest, type AuthSession } from '../../api/client';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  session: AuthSession | null;
}

type AiMode = 'slot_suggest' | 'quote_draft' | 'reply_draft' | 'general';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  mode?: AiMode;
  text: string;
  cached?: boolean;
}

export function AiAssistantDrawer({ open, onClose, session }: AiAssistantDrawerProps) {
  const [mode, setMode] = useState<AiMode>('slot_suggest');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || !session) return;

    const userText = prompt.trim();
    setPrompt('');
    setError(null);
    setLoading(true);

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', mode, text: userText },
    ]);

    try {
      const data = await apiRequest<{
        id: string;
        mode: AiMode;
        response: string;
        cached: boolean;
      }>(
        '/ai/assist',
        {
          method: 'POST',
          body: JSON.stringify({ mode, prompt: userText }),
        },
        session
      );

      setMessages((prev) => [
        ...prev,
        {
          id: data.id,
          role: 'assistant',
          mode: data.mode,
          text: data.response,
          cached: data.cached,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside
      aria-label="AI Assistant Drawer"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#1E2433] bg-[#161B28] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#1E2433] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6366F1]/20 text-[#818CF8]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">ServiceFlow AI Co-Pilot</h2>
            <p className="text-xs text-slate-400">Tenant-scoped slots, quotes & replies</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E2433] hover:text-slate-100"
          aria-label="Close AI Assistant"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-1.5 border-b border-[#1E2433] px-4 py-2.5">
        {(
          [
            ['slot_suggest', 'Slots'],
            ['quote_draft', 'Quote'],
            ['reply_draft', 'Reply'],
            ['general', 'General'],
          ] as [AiMode, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMode(key)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              mode === key
                ? 'bg-[#6366F1] text-white'
                : 'bg-[#131722] text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="rounded-xl border border-[#1E2433] bg-[#131722] p-4 text-xs text-slate-400">
            Ask for open appointment slots, draft itemized quotation lines, or prepare a customer
            follow-up.
          </div>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl p-3 text-sm whitespace-pre-wrap ${
              msg.role === 'user'
                ? 'ml-8 bg-[#6366F1]/20 text-indigo-100 border border-[#6366F1]/40'
                : 'mr-4 bg-[#131722] text-slate-200 border border-[#1E2433]'
            }`}
          >
            {msg.text}
            {msg.cached && (
              <span className="mt-1.5 block text-[10px] uppercase tracking-wider text-indigo-400">
                Redis Cached
              </span>
            )}
          </div>
        ))}
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[#1E2433] p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={session ? 'Ask AI Co-Pilot...' : 'Sign in to use AI Co-Pilot'}
            disabled={!session || loading}
            className="flex-1 rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-[#6366F1] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!session || loading || !prompt.trim()}
            className="inline-flex items-center justify-center rounded-lg bg-[#6366F1] px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            aria-label="Send prompt"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
