import React, { useEffect, useContext, useState, useRef } from 'react';
import { X, Send, MessageSquare, Phone, Mail, AlertCircle, Loader2 } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import useChatThread from '../hooks/useChatThread';

/**
 * Message the seller of one listing, without leaving the page.
 *
 * This used to open with an invented greeting from the seller and answer every
 * message with a keyword-matched "reply" attributed to them — including when the
 * send had failed. A buyer could hold an entire conversation with nobody and be
 * told their visit was confirmed. All of that is gone: messages come from the
 * server, and a failure says so.
 */
export default function ChatModal({ property, onClose }) {
  const { user, isAuthenticated } = useContext(AuthContext);
  const propertyId = property?.id || '';

  const [inputMsg, setInputMsg] = useState('');
  const endRef = useRef(null);

  const { messages, status, error, sending, send, retry } = useChatThread(propertyId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Escape closes it, as a dialog should.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = inputMsg.trim();
    if (!text) return;
    setInputMsg('');
    if (!(await send(text))) setInputMsg(text);   // draft survives a failure
  };

  const seller = property?.seller || {};
  const disabled = !isAuthenticated || status === 'unavailable';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center p-4 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Message the seller of ${property?.title || 'this property'}`}
        className="w-full max-w-lg glass-card rounded-2xl border border-slate-700 shadow-2xl flex flex-col overflow-hidden"
        style={{ height: '560px' }}
        onClick={(e) => e.stopPropagation()}
      >

        {/* Header. No "Online" badge — we have no idea whether they are, and
            saying so sets an expectation of an instant answer. */}
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white text-sm shrink-0">
              {(seller.name || 'S')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-white truncate">{seller.name || 'Property Seller'}</h4>
              <p className="text-[11px] text-slate-400">Replies by message</p>
            </div>
          </div>
          <div className="flex items-center space-x-1 shrink-0">
            {seller.phone && (
              <a href={`tel:${seller.phone}`} aria-label="Call the seller" className="p-2 text-slate-400 hover:text-emerald-400 transition">
                <Phone className="w-4 h-4" />
              </a>
            )}
            {seller.email && (
              <a href={`mailto:${seller.email}`} aria-label="Email the seller" className="p-2 text-slate-400 hover:text-blue-400 transition">
                <Mail className="w-4 h-4" />
              </a>
            )}
            <button onClick={onClose} aria-label="Close" className="p-2 text-slate-400 hover:text-red-400 transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Property context banner */}
        <div className="px-4 py-2.5 bg-blue-950/40 border-b border-blue-900/30 flex items-center space-x-3">
          {property?.images?.[0] && (
            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
              <img src={property.images[0]} alt="" className="w-full h-full object-cover" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{property?.title}</p>
            <p className="text-[11px] text-blue-400 truncate">
              ₹{property?.price_lakhs} Lakhs · {property?.location}{property?.city ? `, ${property.city}` : ''}
            </p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3.5">
          {!isAuthenticated ? (
            <div className="pt-8 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">Sign in to message this seller.</p>
            </div>
          ) : status === 'loading' ? (
            <div className="pt-8 text-center space-y-2">
              <Loader2 className="w-6 h-6 text-blue-400 mx-auto animate-spin" />
              <p className="text-xs text-slate-500">Loading...</p>
            </div>
          ) : status === 'error' ? (
            <div className="pt-8 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-400 mx-auto" />
              <p className="text-xs text-slate-400">{error}</p>
              <button type="button" onClick={retry} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
                Try Again
              </button>
            </div>
          ) : status === 'unavailable' ? (
            <div className="pt-8 text-center space-y-2">
              <AlertCircle className="w-7 h-7 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-400">{error}</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="pt-8 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                Ask about the price, documents, or a site visit. The seller sees this on their account.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              // Compare ids, not names — two accounts can share a name.
              const isMe = user && m.senderId === user.id;
              return (
                <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[78%] rounded-2xl px-4 py-3 space-y-1 ${
                    isMe
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : 'bg-slate-800/90 text-slate-100 rounded-bl-sm border border-slate-700/60'
                  }`}>
                    <span className="block text-[10px] font-bold opacity-70">{m.senderName}</span>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">{m.message}</p>
                    <span className="block text-[9px] text-right opacity-50 pt-0.5">
                      {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* A failed send, said where it happened. */}
        {error && status === 'ready' && (
          <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/30 text-red-300 text-[11px] flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Quick Suggestions — these fill the box; they do not send by themselves. */}
        {!disabled && (
          <div className="px-3 py-2 bg-slate-950/60 border-t border-slate-800/60 flex items-center space-x-2 overflow-x-auto">
            {['Is the price negotiable?', 'Can I schedule a visit?', 'Are the documents ready?', 'Is it loan approved?'].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setInputMsg(q)}
                className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium whitespace-nowrap border border-slate-700 transition"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <form onSubmit={handleSend} className="p-3 bg-slate-900 border-t border-slate-800 flex items-center space-x-2">
          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            disabled={disabled}
            maxLength={2000}
            placeholder={disabled ? 'Messaging unavailable' : 'Ask about this property...'}
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 disabled:opacity-50 transition"
          />
          <button
            type="submit"
            disabled={disabled || sending || !inputMsg.trim()}
            aria-label="Send message"
            className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white transition"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>

      </div>
    </div>
  );
}
