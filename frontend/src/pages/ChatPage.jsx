import React, { useState, useEffect, useContext, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { MessageSquare, Send, AlertCircle, Loader2, Inbox } from 'lucide-react';
import useChatThread from '../hooks/useChatThread';
import api from '../services/api';

export default function ChatPage() {
  const [searchParams] = useSearchParams();
  // No default listing id. It used to fall back to 'prop-101', so arriving here
  // from the navbar dropped you into a conversation about someone else's
  // property. With none set, this page shows the inbox instead.
  const propertyId = searchParams.get('propertyId') || '';
  const { user } = useContext(AuthContext);

  const [inputMsg, setInputMsg] = useState('');
  const feedRef = useRef(null);

  const { messages, status, error, sending, send, retry } = useChatThread(propertyId);

  // Keep the newest message in view.
  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text) return;
    setInputMsg('');
    // The draft comes back if the server did not take it, so nothing is lost.
    if (!(await send(text))) setInputMsg(text);
  };

  if (!propertyId) return <MessageInbox />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">

      <div className="flex items-center space-x-3 border-b border-slate-800 pb-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center">
          <MessageSquare className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Buyer ↔ Seller Direct Chat</h1>
          <p className="text-xs text-slate-400">
            Property Inquiry Channel &middot;{' '}
            <Link to={`/property/${propertyId}`} className="text-blue-400 hover:text-blue-300">
              view the listing
            </Link>
          </p>
        </div>
      </div>

      <div className="glass-card rounded-2xl h-[550px] flex flex-col overflow-hidden border border-slate-800">

        {/* Messages Feed */}
        <div ref={feedRef} className="flex-1 p-6 overflow-y-auto space-y-4 text-xs">
          {status === 'loading' ? (
            <div className="pt-8 text-center space-y-3">
              <Loader2 className="w-6 h-6 text-blue-400 mx-auto animate-spin" />
              <p className="text-slate-500">Loading this conversation...</p>
            </div>
          ) : status === 'error' ? (
            <div className="pt-8 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-400 mx-auto" />
              <p className="text-slate-400">{error}</p>
              <button type="button" onClick={retry} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition">
                Try Again
              </button>
            </div>
          ) : messages.length === 0 ? (
            <p className="text-center text-slate-500 pt-8">
              No messages yet. Whatever you send goes straight to the seller.
            </p>
          ) : (
            messages.map((m) => {
              // Compare ids, not display names — two users can share a name.
              const isMe = user && m.senderId === user.id;
              return (
                <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] p-4 rounded-2xl space-y-1 ${isMe ? 'bg-blue-600 text-white rounded-br-none' : 'bg-slate-900 text-slate-200 rounded-bl-none border border-slate-800'}`}>
                    <span className="block text-[10px] font-bold text-slate-300 opacity-90">{m.senderName}</span>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">{m.message}</p>
                    <span className="block text-[9px] text-right opacity-60 pt-1">
                      {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Anything that went wrong with a send, next to the box it was typed in. */}
        {error && status !== 'error' && (
          <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/30 text-red-300 text-[11px] flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSend} className="p-4 bg-slate-900 border-t border-slate-800 flex items-center space-x-3">
          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            disabled={status === 'unavailable'}
            maxLength={2000}
            placeholder={status === 'unavailable' ? 'Messaging is not available for this listing' : 'Type your message...'}
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={sending || !inputMsg.trim() || status === 'unavailable'}
            className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-xs transition flex items-center space-x-1.5"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Sending...' : 'Send'}</span>
          </button>
        </form>

      </div>

    </div>
  );
}

/**
 * With no listing in the URL, show the caller's real conversations rather than
 * guessing one. Small enough to live here; it is the only place it is used.
 */
function MessageInbox() {
  const [state, setState] = useState({ status: 'loading', conversations: [], error: '' });

  useEffect(() => {
    let live = true;
    api.get('/chat/conversations')
      .then((res) => live && setState({ status: 'ready', conversations: res.data.conversations || [], error: '' }))
      .catch((err) => live && setState({
        status: 'error', conversations: [],
        error: err.response?.data?.message || 'Could not load your messages.',
      }));
    return () => { live = false; };
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-center space-x-3 border-b border-slate-800 pb-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center">
          <Inbox className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Your Messages</h1>
          <p className="text-xs text-slate-400">Conversations with buyers and sellers</p>
        </div>
      </div>

      {state.status === 'loading' ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 text-blue-400 mx-auto animate-spin" />
          <p className="text-xs text-slate-400">Loading your messages...</p>
        </div>
      ) : state.status === 'error' ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-red-400 mx-auto" />
          <p className="text-xs text-slate-400">{state.error}</p>
        </div>
      ) : state.conversations.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">No Conversations Yet</h3>
          <p className="text-xs text-slate-400">Open any listing and message the seller to start one.</p>
          <Link to="/properties" className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
            Browse Properties
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {state.conversations.map((c) => (
            <li key={c.id}>
              <Link
                to={c.propertyId ? `/chat?propertyId=${c.propertyId}` : '#'}
                className="glass-card rounded-xl p-4 flex items-center gap-4 border border-slate-800 hover:border-blue-500/40 transition block"
              >
                <div className="w-10 h-10 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300 flex items-center justify-center font-bold text-sm shrink-0">
                  {(c.otherUserName || '?')[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-white truncate">{c.otherUserName}</p>
                    {c.unread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shrink-0">{c.unread}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">{c.propertyTitle}</p>
                  <p className="text-[11px] text-slate-500 truncate">{c.lastMessage}</p>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">
                  {new Date(c.lastMessageAt).toLocaleDateString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
