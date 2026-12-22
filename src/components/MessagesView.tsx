import { Ban, Flag, MessageSquare, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AuthUser, ConversationSummary, MessageRecord } from '../lib/types';
import { getDistrictLabel } from '../shared/districts';
import { AuroraButton } from './AuroraButton';

interface MessagesViewProps {
  lang: Language;
  token: string;
  user: AuthUser;
  socket: Socket | null;
  initialConversationId?: string | null;
}

export function MessagesView({
  lang,
  token,
  user,
  socket,
  initialConversationId,
}: MessagesViewProps) {
  const t = TRANSLATIONS[lang];
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    const res = await fetch('/api/conversations', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const list = data.conversations || [];
      setConversations(list);
      if (!activeId && list.length > 0 && !initialConversationId) {
        setActiveId(list[0].id);
      }
    }
  }, [activeId, initialConversationId, token]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConversationId) {
      setActiveId(initialConversationId);
    }
  }, [initialConversationId]);

  const loadMessages = useCallback(
    async (convId: string) => {
      const res = await fetch(`/api/conversations/${convId}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!activeId) return;
    loadMessages(activeId);
    socket?.emit('conversation:join', activeId);

    const handleNew = (msg: MessageRecord) => {
      if (msg.conversation_id !== activeId) {
        loadConversations();
        return;
      }
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      loadConversations();
    };

    socket?.on('message:new', handleNew);
    return () => {
      socket?.emit('conversation:leave', activeId);
      socket?.off('message:new', handleNew);
    };
  }, [activeId, loadConversations, loadMessages, socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeConv = conversations.find((c) => c.id === activeId) || null;

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    setNotice('');
    try {
      const res = await fetch(`/api/conversations/${activeId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ body: draft.trim(), messageType: 'text' }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
        setDraft('');
        loadConversations();
      } else {
        const body = await res.json().catch(() => ({}));
        setNotice(body.error || t.common.error);
      }
    } finally {
      setSending(false);
    }
  };

  const handleShareRequestTemplate = async () => {
    if (!activeId) return;
    const text =
      lang === 'ta'
        ? `இரத்தக் கோரிக்கை ஒருங்கிணைப்பு (${user.district}) — தயவுசெய்து அருகிலுள்ள மருத்துவமனை இரத்த வங்கியில் பரிசோதனை நேரத்தை உறுதிப்படுத்தவும்.`
        : `Coordination request from ${user.displayName} (${user.district}) — please confirm your preferred time for hospital blood-bank screening.`;
    const res = await fetch(`/api/conversations/${activeId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ body: text, messageType: 'request_card' }),
    });
    if (res.ok) {
      const data = await res.json();
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
      );
      loadConversations();
    }
  };

  const handleBlock = async () => {
    if (!activeConv) return;
    const res = await fetch(`/api/users/${activeConv.other_id}/block`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setNotice(t.messages.blockedSuccess);
  };

  const handleReport = async () => {
    if (!activeConv) return;
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        reportedUserId: activeConv.other_id,
        reason: 'Inappropriate messaging / safety concern',
        details: `Reported from conversation ${activeConv.id}`,
      }),
    });
    if (res.ok) setNotice(t.messages.reportedSuccess);
  };

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-5">
      <div>
        <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
          {t.messages.title}
        </h1>
        <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-1">
          {t.messages.subtitle}
        </p>
      </div>

      <div className="glass-panel rounded-[2rem] overflow-hidden grid md:grid-cols-12 min-h-[540px]">
        {/* Conversation List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#6B1835]/12 dark:border-[#F8DDE3]/14 p-4 space-y-2 overflow-y-auto max-h-[260px] md:max-h-[600px]">
          {conversations.length === 0 ? (
            <div className="p-4 text-xs text-[#3B1023]/68 dark:text-[#F8DDE3]/72 leading-relaxed">
              {t.messages.noConvs}
            </div>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`w-full text-left p-3.5 rounded-2xl transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#6B1835] text-[#FFF9F8]'
                      : 'hover:bg-[#6B1835]/8 dark:hover:bg-[#F8DDE3]/8 text-[#3B1023] dark:text-[#FFF9F8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{c.other_name}</span>
                    {c.unread_count > 0 && !active && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#6B1835] text-[#FFF9F8] text-[10px] font-bold flex items-center justify-center font-mono-num">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-[#F8DDE3]/90' : 'text-[#6B1835] dark:text-[#EAB9C6]'}`}>
                    {getDistrictLabel(c.other_district, lang)} · {c.other_role}
                  </div>
                  {c.last_message && (
                    <div className={`text-xs truncate mt-1 ${active ? 'text-[#FFF9F8]/80' : 'opacity-65'}`}>
                      {c.last_message}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </aside>

        {/* Active Chat Pane */}
        <section className="md:col-span-8 flex flex-col">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#3B1023]/65 dark:text-[#F8DDE3]/70 gap-3">
              <MessageSquare className="w-8 h-8 opacity-60" />
              <p className="text-sm">{t.messages.selectConv}</p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-[#6B1835]/12 dark:border-[#F8DDE3]/14 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                    {activeConv.other_name}
                  </div>
                  <div className="text-xs text-[#6B1835] dark:text-[#EAB9C6]">
                    {getDistrictLabel(activeConv.other_district, lang)} · {activeConv.other_role}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleShareRequestTemplate}
                    className="px-3 py-1.5 rounded-full bg-[#6B1835]/10 dark:bg-[#F8DDE3]/12 font-medium cursor-pointer"
                  >
                    {t.messages.shareRequest}
                  </button>
                  <button
                    type="button"
                    onClick={handleBlock}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-[#6B1835]/10 cursor-pointer"
                    title={t.messages.block}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.messages.block}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReport}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-[#6B1835]/10 cursor-pointer"
                    title={t.messages.report}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.messages.report}</span>
                  </button>
                </div>
              </div>

              {notice && (
                <div className="px-5 py-2 bg-[#EAB9C6]/35 dark:bg-[#6B1835]/35 text-xs font-medium">
                  {notice}
                </div>
              )}

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
                {messages.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          m.message_type === 'request_card'
                            ? 'bg-[#EAB9C6]/50 dark:bg-[#6B1835]/55 border border-[#6B1835]/25 text-[#3B1023] dark:text-[#FFF9F8]'
                            : mine
                              ? 'bg-[#6B1835] text-[#FFF9F8]'
                              : 'bg-[#FFF9F8]/90 dark:bg-[#3B1023]/90 border border-[#6B1835]/12 text-[#3B1023] dark:text-[#FFF9F8]'
                        }`}
                      >
                        <div>{m.body}</div>
                        <div className={`text-[10px] mt-1 font-mono-num ${mine ? 'text-[#F8DDE3]/80' : 'opacity-60'}`}>
                          {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {mine && (m.is_read ? ' · Read' : ' · Sent')}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 border-t border-[#6B1835]/12 dark:border-[#F8DDE3]/14 flex items-center gap-2.5"
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t.messages.placeholder}
                  className="flex-1 h-11 rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#6B1835]"
                />
                <AuroraButton type="submit" variant="primary" size="md" disabled={sending || !draft.trim()}>
                  <Send className="w-4 h-4" />
                  <span>{t.messages.send}</span>
                </AuroraButton>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
