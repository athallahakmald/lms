import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Headphones,
  LifeBuoy,
  Plus,
  Send,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { KnowledgeArticle, NavViewId, SupportTicket } from '../types/portal';

const TICKET_CATEGORIES = [
  'Account and Authentication',
  'Course Access',
  'Learning Materials',
  'Assessment Issues',
  'Technical Errors',
  'Other Support Requests',
];

const TICKET_STATUSES = [
  'Open',
  'In Progress',
  'Waiting for User',
  'Resolved',
  'Closed',
] as const;

export const SupportViews: React.FC<{
  activeView: NavViewId;
  onNavigate: (v: NavViewId) => void;
}> = ({ activeView, onNavigate }) => {
  const { apiFetch, portalUser, showToast } = useAuth();

  // AI Support Chat state
  const [chatHistory, setChatHistory] = useState<
    Array<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      citedArticles?: string[];
      shouldOfferEscalation?: boolean;
      suggestedCategory?: string;
      suggestedPriority?: 'Low' | 'Medium' | 'High' | 'Urgent';
    }>
  >([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Meridian LMS Support. I can help with login/SSO access, course enrollments, PDF/video loading, assessment navigation, and platform troubleshooting using approved support documentation.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);

  // Knowledge Base state
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [kbModalOpen, setKbModalOpen] = useState(false);
  const [kbForm, setKbForm] = useState({
    title: '',
    category: 'Course Access',
    content: '',
    stepsText: '',
    approvedForAi: true,
  });

  // Tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    description: '',
    category: '',
  });

  const canManageSupport =
    portalUser?.activeRole === 'SUPER_ADMIN' ||
    portalUser?.activeRole === 'ORG_ADMIN' ||
    portalUser?.activeRole === 'SUPPORT_AGENT';

  const loadKb = useCallback(async () => {
    try {
      const res = await apiFetch<{ articles: KnowledgeArticle[] }>('/api/support/kb');
      setArticles(res.articles);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load knowledge base.', 'error');
    }
  }, [apiFetch, showToast]);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiFetch<{ tickets: SupportTicket[] }>('/api/support/tickets');
      setTickets(res.tickets);
      if (selectedTicket) {
        const refreshed = res.tickets.find((t) => t.id === selectedTicket.id);
        if (refreshed) setSelectedTicket(refreshed);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load tickets.', 'error');
    }
  }, [apiFetch, selectedTicket, showToast]);

  useEffect(() => {
    loadKb();
    loadTickets();
  }, [loadKb, loadTickets]);

  const sendSupportMessage = async (text: string) => {
    if (!text.trim() || chatSending) return;
    const userMsg = { id: `u-${Date.now()}`, role: 'user' as const, text: text.trim() };
    const nextHist = [...chatHistory, userMsg];
    setChatHistory(nextHist);
    setChatInput('');
    setChatSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        citedArticles: string[];
        shouldOfferEscalation: boolean;
        suggestedCategory: string;
        suggestedPriority: 'Low' | 'Medium' | 'High' | 'Urgent';
      }>('/api/ai/support-chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text.trim(),
          history: nextHist.map((h) => ({ role: h.role, text: h.text })),
        }),
      });

      setChatHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          citedArticles: res.citedArticles,
          shouldOfferEscalation: res.shouldOfferEscalation,
          suggestedCategory: res.suggestedCategory,
          suggestedPriority: res.suggestedPriority,
        },
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Support chat failed.', 'error');
    } finally {
      setChatSending(false);
    }
  };

  const handleEscalateChatToTicket = async (suggestedCategory?: string, suggestedPriority?: 'Low' | 'Medium' | 'High' | 'Urgent') => {
    const lastUser = [...chatHistory].reverse().find((m) => m.role === 'user');
    try {
      const created = await apiFetch<SupportTicket>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: lastUser ? `Escalated: ${lastUser.text.slice(0, 72)}` : 'LMS Support Escalation',
          description: lastUser?.text || 'Escalated from AI Support Chat session.',
          category: suggestedCategory || undefined,
          priority: suggestedPriority || undefined,
          escalatedFromChat: true,
          chatTranscript: chatHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      showToast(`Ticket ${created.ticketCode} created and routed to Support Queue.`);
      loadTickets();
      onNavigate('support-tickets');
      setSelectedTicket(created);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Escalation failed.', 'error');
    }
  };

  const handleCreateKbArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/support/kb', {
        method: 'POST',
        body: JSON.stringify({
          title: kbForm.title,
          category: kbForm.category,
          content: kbForm.content,
          troubleshootingSteps: kbForm.stepsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          approvedForAi: kbForm.approvedForAi,
        }),
      });
      showToast('Knowledge base article published.');
      setKbModalOpen(false);
      setKbForm({
        title: '',
        category: 'Course Access',
        content: '',
        stepsText: '',
        approvedForAi: true,
      });
      loadKb();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save article.', 'error');
    }
  };

  const handleToggleKbApproval = async (article: KnowledgeArticle) => {
    try {
      await apiFetch(`/api/support/kb/${article.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ approvedForAi: !article.approvedForAi }),
      });
      showToast(`Updated AI approval status for "${article.title}".`);
      loadKb();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiFetch<SupportTicket>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: ticketForm.subject,
          description: ticketForm.description,
          category: ticketForm.category || undefined,
        }),
      });
      showToast(`Ticket ${created.ticketCode} created (AI Category: ${created.category}).`);
      setNewTicketOpen(false);
      setTicketForm({ subject: '', description: '', category: '' });
      loadTickets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit ticket.', 'error');
    }
  };

  const handleUpdateTicket = async (
    ticketId: number,
    patch: Partial<{ status: string; priority: string }>
  ) => {
    try {
      await apiFetch(`/api/support/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      showToast('Ticket updated.');
      loadTickets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    try {
      await apiFetch(`/api/support/tickets/${selectedTicket.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setReplyText('');
      loadTickets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reply failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Header & Sub-Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Corporate LMS Customer Services &amp; Support Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            AI troubleshooting grounded in approved support documentation with seamless human queue
            escalation
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              { id: 'support-chat', label: 'AI Support Chat' },
              { id: 'support-kb', label: 'Knowledge Base' },
              { id: 'support-tickets', label: 'Support Tickets' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 8.1 AI SUPPORT CHAT */}
      {activeView === 'support-chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Headphones className="w-5 h-5 text-blue-700" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Common LMS Support Topics
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Click any topic below to get step-by-step troubleshooting instructions or escalate
              directly to a Support Agent.
            </p>
            <div className="space-y-2">
              {[
                'I cannot sign in with Google SSO because popups are blocked.',
                'A required compliance course is missing from my dashboard.',
                'My seminar video fails to load on corporate EU-West VPN.',
                'How do I request a deadline extension for an assessment?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendSupportMessage(prompt)}
                  className="w-full text-left p-2.5 rounded border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleEscalateChatToTicket()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-900 cursor-pointer"
            >
              <Ticket className="w-4 h-4 text-blue-700" />
              <span>Create Support Ticket with Transcript</span>
            </button>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col h-[580px]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
                <LifeBuoy className="w-4 h-4 text-blue-700" />
                <span>Meridian AI Support Assistant</span>
              </div>
              <span className="text-xs font-mono text-slate-500">
                KB Grounded ({articles.filter((a) => a.approvedForAi).length} docs)
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {chatHistory.map((m) => (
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

                  {m.citedArticles && m.citedArticles.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-slate-500">
                      Sources: {m.citedArticles.join(' · ')}
                    </div>
                  )}

                  {m.shouldOfferEscalation && (
                    <div className="mt-2 bg-amber-50 border border-amber-200 rounded-md p-3 max-w-[85%] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-amber-900">
                        <span className="font-semibold">Human Support Recommended</span> · Category:{' '}
                        {m.suggestedCategory} · Suggested Priority: {m.suggestedPriority}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleEscalateChatToTicket(m.suggestedCategory, m.suggestedPriority)
                        }
                        className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs font-medium shrink-0 cursor-pointer"
                      >
                        Escalate to Support Ticket
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {chatSending && (
                <div className="text-xs text-slate-500 italic">
                  Checking approved support documentation...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendSupportMessage(chatInput);
              }}
              className="p-4 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Describe your login, course, assessment, or technical issue..."
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 8.2 KNOWLEDGE BASE */}
      {activeView === 'support-kb' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600">
              Only articles marked <span className="font-semibold">Approved for AI</span> are used
              by the Support Assistant.
            </div>
            {canManageSupport && (
              <button
                type="button"
                onClick={() => setKbModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add KB Entry</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {articles.map((art) => (
              <div
                key={art.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {art.category} · Updated by {art.updatedBy}
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                      {art.title}
                    </h3>
                  </div>

                  {canManageSupport ? (
                    <button
                      type="button"
                      onClick={() => handleToggleKbApproval(art)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer shrink-0 ${
                        art.approvedForAi
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {art.approvedForAi ? 'AI Approved' : 'AI Disabled'}
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-emerald-700 shrink-0">
                      {art.approvedForAi ? 'Approved Source' : 'Internal'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{art.content}</p>

                {art.troubleshootingSteps.length > 0 && (
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 border-t border-slate-100 pt-2">
                    {art.troubleshootingSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8.3 - 8.5 SUPPORT TICKETS & ESCALATION QUEUE */}
      {activeView === 'support-tickets' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600">
              Showing {tickets.length} support tickets · New tickets are automatically classified
              into 6 LMS categories with agent priority override
            </div>
            <button
              type="button"
              onClick={() => setNewTicketOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Support Ticket</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4 font-medium">Ticket ID</th>
                    <th className="py-3 px-4 font-medium">Subject</th>
                    <th className="py-3 px-4 font-medium">Requester</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Priority</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {t.ticketCode}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium max-w-xs truncate">
                        {t.subject}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{t.requesterName}</td>
                      <td className="py-3 px-4 text-slate-700">{t.category}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            t.priority === 'Urgent' || t.priority === 'High'
                              ? 'text-red-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {t.priority}
                        </span>
                        {t.priorityOverridden && (
                          <span className="text-[11px] text-slate-400 ml-1">(Override)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-blue-700">{t.status}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedTicket(t)}
                          className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 text-xs font-medium cursor-pointer"
                        >
                          Open Thread
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Detail & Conversation Drawer */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
          <div className="w-full max-w-xl bg-white h-full flex flex-col shadow-2xl">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {selectedTicket.ticketCode} · {selectedTicket.category}
                  {selectedTicket.escalatedFromChat ? ' · Escalated from AI Chat' : ''}
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-900 mt-1">
                  {selectedTicket.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {canManageSupport && (
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">Ticket Status</label>
                  <select
                    value={selectedTicket.status}
                    onChange={(e) =>
                      handleUpdateTicket(selectedTicket.id, { status: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">
                    Priority (AI Suggested: {selectedTicket.aiSuggestedPriority || 'Medium'})
                  </label>
                  <select
                    value={selectedTicket.priority}
                    onChange={(e) =>
                      handleUpdateTicket(selectedTicket.id, { priority: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="border border-slate-200 rounded-md p-3.5 bg-slate-50 text-xs text-slate-700">
                <div className="font-semibold text-slate-900 mb-1">Issue Description</div>
                {selectedTicket.description}
              </div>

              <div className="space-y-3">
                {selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-md border text-xs space-y-1 ${
                      m.senderRole === 'Support Agent'
                        ? 'bg-blue-50/50 border-blue-200'
                        : m.senderRole === 'AI Assistant'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {m.senderName} · {m.senderRole}
                      </span>
                      <span className="font-mono">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-slate-800 leading-relaxed whitespace-pre-line">
                      {m.body}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handlePostReply}
              className="p-4 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a response on this ticket..."
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Reply
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Ticket Modal */}
      {newTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleCreateTicket}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Submit Support Ticket
              </h2>
              <button
                type="button"
                onClick={() => setNewTicketOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Subject</label>
                <input
                  required
                  type="text"
                  value={ticketForm.subject}
                  onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Category (optional — leave blank for AI auto-classification)
                </label>
                <select
                  value={ticketForm.category}
                  onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Auto-Classify with AI</option>
                  {TICKET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  required
                  rows={4}
                  value={ticketForm.description}
                  onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewTicketOpen(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add KB Article Modal */}
      {kbModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleCreateKbArticle}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Add Support Knowledge Base Entry
              </h2>
              <button
                type="button"
                onClick={() => setKbModalOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Article Title</label>
                <input
                  required
                  type="text"
                  value={kbForm.title}
                  onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={kbForm.category}
                  onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {TICKET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Documentation Body</label>
                <textarea
                  required
                  rows={3}
                  value={kbForm.content}
                  onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Troubleshooting Steps (one per line)
                </label>
                <textarea
                  rows={3}
                  value={kbForm.stepsText}
                  onChange={(e) => setKbForm({ ...kbForm, stepsText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={kbForm.approvedForAi}
                  onChange={(e) => setKbForm({ ...kbForm, approvedForAi: e.target.checked })}
                />
                <span className="text-slate-700 font-medium">
                  Approve as official AI Support Assistant source
                </span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKbModalOpen(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                Publish Article
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
