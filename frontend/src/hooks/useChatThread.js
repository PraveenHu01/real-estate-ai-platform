import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../services/api';

/**
 * One buyer ↔ seller conversation about one listing.
 *
 * Shared by ChatPage and ChatModal, which previously each carried their own
 * copy of this logic — the modal's copy invented a greeting from the seller and
 * a keyword-matched "reply", and showed that reply even when the send had
 * failed. Anyone using it believed they were talking to a person.
 *
 * The backend runs as serverless functions and cannot hold a socket open, so
 * this polls. Only messages newer than the last poll cross the wire.
 */

const POLL_INTERVAL_MS = 5000;

export default function useChatThread(propertyId) {
  const [messages, setMessages] = useState([]);
  // loading | ready | error | unavailable — 'unavailable' is a listing with no
  // seller account behind it, which is a permanent no, not a retry.
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  // Server clock, not the browser's — clock skew would otherwise cause
  // messages to be skipped, or re-fetched forever.
  const sinceRef = useRef(null);

  const mergeMessages = useCallback((incoming) => {
    if (!incoming?.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const fresh = incoming.filter((m) => !seen.has(m.id));
      if (!fresh.length) return prev;
      return [...prev, ...fresh].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    });
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!propertyId) return;
    try {
      const params = { propertyId };
      if (sinceRef.current) params.since = sinceRef.current;

      const res = await api.get('/chat', { params });
      mergeMessages(res.data.messages);
      if (res.data.server_time) sinceRef.current = res.data.server_time;
      setStatus('ready');
      setError('');
    } catch (err) {
      // A failed poll on an already-loaded thread is transient: keep what is on
      // screen and let the next tick retry. A failed first load is not, and
      // must say so rather than look like an empty conversation.
      if (sinceRef.current === null) {
        setStatus('error');
        setError(err.response?.data?.message || 'Could not load this conversation.');
      }
    }
  }, [propertyId, mergeMessages]);

  // Reset and reload whenever the listing changes.
  useEffect(() => {
    sinceRef.current = null;
    setMessages([]);
    setStatus('loading');
    setError('');
    fetchMessages();
  }, [propertyId, fetchMessages]);

  // Poll while the tab is visible. A backgrounded page stops, so it does not
  // keep burning function invocations for a conversation nobody is reading.
  useEffect(() => {
    if (!propertyId) return;   // nothing to poll for

    let timer = null;
    const start = () => { if (!timer) timer = setInterval(fetchMessages, POLL_INTERVAL_MS); };
    const stop = () => { clearInterval(timer); timer = null; };

    const onVisibility = () => {
      if (document.hidden) stop();
      else { fetchMessages(); start(); }
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [fetchMessages, propertyId]);

  /** Returns true if the message was stored. The caller keeps its draft if not. */
  const send = useCallback(async (text) => {
    const body = String(text || '').trim();
    if (!body || sending) return false;

    setSending(true);
    setError('');
    try {
      // The server stamps the sender from the session cookie, so the echoed
      // message is authoritative — render that rather than a local guess.
      const res = await api.post('/chat/send', { propertyId, message: body });
      if (res.data.chat) mergeMessages([res.data.chat]);
      setStatus('ready');
      return true;
    } catch (err) {
      // 409 means the listing has nobody attached to receive it. Saying so beats
      // a retry button that can never succeed.
      if (err.response?.status === 409) setStatus('unavailable');
      setError(err.response?.data?.message || 'Message not sent. Please try again.');
      return false;
    } finally {
      setSending(false);
    }
  }, [propertyId, sending, mergeMessages]);

  return { messages, status, error, sending, send, retry: fetchMessages };
}
