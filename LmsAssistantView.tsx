import React, { useEffect, useState } from 'react';
import { BookOpen, Bot, FileText, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Course } from '../types/portal';

interface Citation {
  materialId: number;
  title: string;
  courseTitle: string;
  materialType: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: string;
  citations?: Citation[];
}

export const LmsAssistantView: React.FC = () => {
  const { apiFetch, portalUser } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | ''>('');
  const [mode, setMode] = useState<'qa' | 'summarize' | 'study_guide' | 'recommend'>('qa');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'init',
      role: 'assistant',
      text: 'I am your grounded Enterprise AI Learning Assistant. Ask questions about your authorized course guides, generate study guides, summarize uploaded documents, or request course recommendations. If an answer is not in approved company materials, I will clearly say so.',
    },
  ]);

  useEffect(() => {
    apiFetch<{ courses: Course[] }>('/api/lms/courses')
      .then((res) => setCourses(res.courses))
      .catch(() => {});
  }, [apiFetch]);

  const sendPrompt = async (promptText: string, overrideMode?: typeof mode) => {
    if (!promptText.trim() || sending) return;
    const activeMode = overrideMode || mode;
    const userMsg: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: promptText.trim(),
      mode: activeMode,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{
        answer: string;
        citations: Citation[];
      }>('/api/ai/learning-assistant', {
        method: 'POST',
        body: JSON.stringify({
          question: promptText.trim(),
          mode: activeMode,
          courseId: selectedCourseId ? Number(selectedCourseId) : null,
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          citations: res.citations,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? `Error: ${err.message}`
              : 'Unable to reach AI Learning Assistant.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Grounding Controls Sidebar */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-blue-700" />
            <h1 className="font-display text-base font-semibold text-slate-900">
              AI Learning Assistant (RAG)
            </h1>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Retrieval-augmented generation scoped strictly to documents authorized for your role (
            <span className="font-mono font-medium">{portalUser?.activeRole}</span>).
          </p>

          <div className="space-y-2 text-xs">
            <label className="block font-medium text-slate-700">Assistant Mode</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'qa', label: 'Ask Q&A' },
                  { id: 'summarize', label: 'Summarize' },
                  { id: 'study_guide', label: 'Study Guide' },
                  { id: 'recommend', label: 'Recommend' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-2 rounded-md border text-xs font-medium cursor-pointer ${
                    mode === m.id
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <label className="block font-medium text-slate-700">Scope to Course (optional)</label>
            <select
              value={selectedCourseId}
              onChange={(e) =>
                setSelectedCourseId(e.target.value ? Number(e.target.value) : '')
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Authorized Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-xs font-medium text-slate-700">Quick Prompts</div>
            {[
              {
                label: 'What is the passing score & retry rule?',
                m: 'qa' as const,
              },
              {
                label: 'Generate a study guide for Zero-Trust Cloud Security',
                m: 'study_guide' as const,
              },
              {
                label: 'Recommend courses for Responsible AI Governance',
                m: 'recommend' as const,
              },
              {
                label: 'What is our corporate travel meal reimbursement cap?',
                m: 'qa' as const,
              },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => {
                  setMode(q.m);
                  sendPrompt(q.label, q.m);
                }}
                className="w-full text-left px-3 py-2 rounded-md border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chat Thread */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col h-[640px]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <Sparkles className="w-4 h-4 text-blue-700" />
            <span>Grounded Company Document Retrieval Active</span>
          </div>
          <span className="text-xs font-mono text-slate-500">Model: Gemini Hydrogen</span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>

              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 max-w-[85%] space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                    <BookOpen className="w-3 h-3" />
                    <span>Referenced Authorized Documents:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {m.citations.map((c) => (
                      <span
                        key={c.materialId}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-2 py-0.5"
                      >
                        <FileText className="w-3 h-3 text-blue-700" />
                        <span>
                          {c.courseTitle} — {c.title}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div className="text-xs text-slate-500 italic">
              Retrieving authorized documents and generating grounded response...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question grounded in your corporate learning materials..."
            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
