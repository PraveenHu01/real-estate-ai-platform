import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, Send, Bot } from 'lucide-react';
import api from '../services/api';

export default function AIChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [inputMsg, setInputMsg] = useState('');
  const [chatLog, setChatLog] = useState([
    { sender: 'bot', text: 'Hello! I am your AI Investment Assistant. Ask me anything like "Find 2BHK in Bhopal under ₹60 Lakhs near school".' }
  ]);
  const [loading, setLoading] = useState(false);
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [chatLog, loading, isOpen]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (loading || !inputMsg.trim()) return;

    const userText = inputMsg.trim();
    setInputMsg('');
    setChatLog(prev => [...prev, { sender: 'user', text: userText }]);
    setLoading(true);

    try {
      const res = await api.post('/ai/chat', { message: userText }, { timeout: 30000 });
      if (typeof res.data?.reply !== 'string' || !res.data.reply.trim()) {
        throw new Error('The assistant returned no answer. Please try again.');
      }
      setChatLog(prev => [...prev, { sender: 'bot', text: res.data.reply.trim() }]);
    } catch (err) {
      // This used to answer "I found 2 top properties matching your criteria in
      // MP Nagar Bhopal and Vijay Nagar Indore!" on ANY failure — a claim about
      // search results invented in the browser, after no search had run.
      //
      // The server sends 503 with an honest `reply` when every AI provider is
      // down, so prefer that wording; only compose our own if the request never
      // reached the server (offline, DNS, timeout).
      const serverReply = err?.response?.data?.reply || err?.response?.data?.message;
      const fallback = err.code === 'ECONNABORTED'
        ? 'The assistant took too long to respond. Please try again.'
        : err.isAxiosError
          ? 'I could not reach the assistant just now. Please try again in a moment.'
          : err.message;
      setChatLog(prev => [...prev, {
        sender: 'bot',
        text: typeof serverReply === 'string' && serverReply.trim() ? serverReply : fallback,
        failed: true,
      }]);
      setInputMsg(current => current || userText);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Launcher Button */}
      <button 
        type="button"
        aria-expanded={isOpen}
        aria-controls="ai-chat-panel"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-20 right-6 z-40 p-4 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-2xl hover:scale-105 transition-all flex items-center space-x-2 glow-blue"
      >
        <Sparkles className="w-6 h-6 animate-pulse" />
        <span className="text-sm font-bold pr-1">Ask AI Agent</span>
      </button>

      {/* Chat Drawer Modal */}
      {isOpen && (
        <div id="ai-chat-panel" role="region" aria-label="InvestAI Assistant" className="fixed bottom-24 right-6 z-50 w-96 max-w-[calc(100vw-3rem)] h-[520px] max-h-[calc(100dvh-7rem)] glass-card rounded-2xl border border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
          
          {/* Header */}
          <div className="shrink-0 p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center space-x-1">
                  <span>InvestAI Assistant</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                </h4>
                <span className="text-[10px] text-slate-400">Natural Language Property Finder</span>
              </div>
            </div>
            <button type="button" aria-label="Close AI assistant" onClick={() => setIsOpen(false)} className="p-1 text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages Feed */}
          <div ref={feedRef} role="log" aria-label="AI conversation" aria-live="polite" className="min-h-0 flex-1 p-4 overflow-y-auto space-y-3.5 text-xs">
            {chatLog.map((log, idx) => (
              <div key={idx} className={`flex ${log.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[82%] whitespace-pre-wrap break-words p-3 rounded-2xl ${log.sender === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-slate-800/90 text-slate-200 rounded-bl-none border border-slate-700/80'}`}>
                  {log.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-800 p-3 rounded-2xl text-slate-400 text-xs flex items-center space-x-2">
                  <Sparkles className="w-3.5 h-3.5 animate-spin text-blue-400" />
                  <span>Scanning property graph & ROI engine...</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Suggestions */}
          <div className="shrink-0 px-3 py-2 bg-slate-950/60 border-t border-slate-800/60 flex items-center space-x-2 overflow-x-auto text-[11px]">
            <button onClick={() => setInputMsg('3BHK in Bhopal under ₹80 Lakhs')} className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 whitespace-nowrap">
              3BHK Bhopal &lt; ₹80L
            </button>
            <button onClick={() => setInputMsg('Top 5Y ROI properties in Bengaluru')} className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 whitespace-nowrap">
              High ROI Bengaluru
            </button>
          </div>

          {/* Input Form */}
          <form onSubmit={handleSend} className="shrink-0 p-3 bg-slate-900 border-t border-slate-800 flex items-center space-x-2">
            <input 
              type="text"
              aria-label="Message the AI assistant"
              maxLength={1000}
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              placeholder="Ask AI property recommendations..."
              className="min-w-0 flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button type="submit" aria-label={loading ? 'Waiting for AI response' : 'Send message'} disabled={loading || !inputMsg.trim()} className="shrink-0 p-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition">
              <Send className="w-4 h-4" />
            </button>
          </form>

        </div>
      )}
    </>
  );
}
