import React, { useState, useCallback, useEffect, useRef } from 'react'
import ChatWindow from './components/ChatWindow'
import InputBar from './components/InputBar'
import VoiceModeOverlay from './components/VoiceModeOverlay'
import { useTextToSpeech } from './hooks/useTextToSpeech'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { ThemeContext } from './hooks/useTheme'
import type { Message } from './types'

const ELEVENLABS_VOICES = [
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah',   desc: 'Warm · Female' },
  { id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura',   desc: 'Clear · Female' },
  { id: '9BWtsMINqrJLrRacOk9x', name: 'Aria',    desc: 'Professional · Female' },
  { id: 'IKne3meq5aSn9XLyUdCD', name: 'Charlie', desc: 'Casual · Male' },
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George',  desc: 'Warm · Male' },
  { id: 'CwhRBWXzGAHq8TQ4Fs17', name: 'Roger',   desc: 'Authoritative · Male' },
]

function getInitialTheme(): 'dark' | 'light' {
  const stored = localStorage.getItem('theme') as 'dark' | 'light' | null
  if (stored) return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([])
  const [apiHistory, setApiHistory] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [elevenLabsAvailable, setElevenLabsAvailable] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [isDark, setIsDark] = useState<boolean>(() => getInitialTheme() === 'dark')
  const [selectedVoiceId, setSelectedVoiceId] = useState(ELEVENLABS_VOICES[0].id)

  const [voiceMode, setVoiceMode] = useState(false)
  const voiceModeRef = useRef(false)

  const { speak, stop: stopSpeaking, isSpeaking } = useTextToSpeech(elevenLabsAvailable, selectedVoiceId)
  const { isListening, transcript, isSupported: sttSupported, startListeningOnce } = useSpeechRecognition()

  // Watch OS preference — only follow it if user hasn't manually overridden
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem('theme')) setIsDark(e.matches)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const toggleTheme = () => {
    setIsDark(prev => {
      const next = !prev
      localStorage.setItem('theme', next ? 'dark' : 'light')
      return next
    })
  }

  useEffect(() => {
    fetch('/api/config')
      .then(r => r.json())
      .then(data => setElevenLabsAvailable(data.elevenlabs_available))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!isSpeaking) setSpeakingMessageId(null)
  }, [isSpeaking])

  // Keep ref in sync so the auto-listen callback always sees the latest value
  useEffect(() => { voiceModeRef.current = voiceMode }, [voiceMode])

  // Voice mode auto-listen loop: when idle (not loading, not speaking, not already listening) → listen
  useEffect(() => {
    if (!voiceMode || isLoading || isSpeaking || isListening) return
    startListeningOnce((text) => {
      if (!voiceModeRef.current) return  // user exited voice mode while we were listening
      sendMessage(text)
    })
  }, [voiceMode, isLoading, isSpeaking, isListening])  // eslint-disable-line react-hooks/exhaustive-deps

  const exitVoiceMode = useCallback(() => {
    setVoiceMode(false)
    stopSpeaking()
    setSpeakingMessageId(null)
  }, [stopSpeaking])

  const handleSpeak = useCallback(
    (id: string, text: string) => {
      if (isSpeaking && speakingMessageId === id) {
        stopSpeaking(); setSpeakingMessageId(null)
      } else {
        setSpeakingMessageId(id); speak(text)
      }
    },
    [isSpeaking, speakingMessageId, speak, stopSpeaking]
  )

  const sendMessage = useCallback(
    async (content: string) => {
      if (isLoading) return

      const conversationSnapshot = [
        ...messages.map(m => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content },
      ]
      const userMsg: Message = { id: `user-${Date.now()}`, role: 'user', content }
      const assistantId = `asst-${Date.now()}`
      const assistantMsg: Message = { id: assistantId, role: 'assistant', content: '', isStreaming: true }

      setMessages(prev => [...prev, userMsg, assistantMsg])
      setIsLoading(true)

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: conversationSnapshot, api_history: apiHistory }),
        })
        if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let fullText = ''
        let turnMessages: any[] = []

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue
            const raw = line.slice(6).trim()
            if (raw === '[DONE]') break
            let event: { type: string; [k: string]: any }
            try { event = JSON.parse(raw) } catch { continue }

            if (event.type === 'text') {
              fullText += event.content
              const chunk = event.content
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: m.content + chunk } : m))
            } else if (event.type === 'artifact') {
              const newArtifact = { title: event.title, code: event.code }
              setMessages(prev => prev.map(m =>
                m.id === assistantId
                  ? { ...m, artifacts: [...(m.artifacts ?? []), newArtifact] }
                  : m
              ))
            } else if (event.type === 'manual_image') {
              const img = { document: event.document, page: Number(event.page), caption: event.caption, image: event.image }
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? { ...m, images: [...(m.images ?? []), img] } : m
              ))
            } else if (event.type === 'turn_end') {
              turnMessages = event.messages ?? []
            } else if (event.type === 'error') {
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? { ...m, content: `Error: ${event.message}`, isStreaming: false } : m
              ))
              return
            }
          }
        }

        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, isStreaming: false } : m))

        // Store the verbatim API messages from this turn so tool_use/tool_result blocks
        // are replayed correctly on subsequent turns (preserves full conversation continuity).
        setApiHistory(prev => [...prev, { role: 'user', content }, ...turnMessages])

        if (voiceEnabled && fullText.trim()) { setSpeakingMessageId(assistantId); speak(fullText) }
      } catch (err) {
        console.error('Stream error:', err)
        setMessages(prev => prev.map(m =>
          m.id === assistantId
            ? { ...m, content: 'Could not connect to the assistant. Make sure the backend is running on port 8000.', isStreaming: false }
            : m
        ))
      } finally {
        setIsLoading(false)
      }
    },
    [isLoading, messages, apiHistory, voiceEnabled, speak]
  )

  // ── Derived classes (no dark: Tailwind variants — pure React state) ──────────
  const pageBg    = isDark ? 'bg-slate-900'  : 'bg-gray-50'
  const headerBg  = isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white/80 border-gray-200'
  const divider   = isDark ? 'bg-slate-700'  : 'bg-gray-200'
  const subtitle  = isDark ? 'text-slate-400' : 'text-gray-500'
  const ctrlBase  = isDark
    ? 'bg-slate-800 text-slate-400 border-slate-700 hover:border-slate-600'
    : 'bg-gray-100 text-gray-500 border-gray-200 hover:border-gray-300'
  const ctrlActive = isDark
    ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
    : 'bg-orange-50 text-orange-600 border-orange-200'
  const toggleBtn = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
    : 'bg-gray-100 hover:bg-gray-200 text-gray-500 border-gray-200'
  const badgeStyle = isDark
    ? 'text-slate-500 bg-slate-800 border-slate-700'
    : 'text-gray-400 bg-gray-100 border-gray-200'

  return (
    <ThemeContext.Provider value={{ isDark }}>
      {/* "dark" class stays for the CSS prose/scrollbar rules in index.css */}
      <div className={`${isDark ? 'dark' : ''} relative flex flex-col h-screen ${pageBg} transition-colors duration-200`}>

        {/* ── Header ── */}
        <header className={`flex items-center justify-between px-5 py-3 border-b ${headerBg} backdrop-blur-sm flex-shrink-0`}>
          <div className="flex items-center gap-3">
            <img
              src="/prox.svg"
              alt="Prox"
              className="h-5"
              style={{ filter: isDark ? 'invert(1)' : 'none' }}
            />
            <div className={`h-4 w-px ${divider}`} />
            <span className={`text-xs font-medium ${subtitle}`}>Vulcan Assistant</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Voice Mode button */}
            {sttSupported && (
              <button
                onClick={() => {
                  if (voiceMode) { exitVoiceMode() }
                  else { setVoiceEnabled(true); setVoiceMode(true) }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${voiceMode ? ctrlActive : ctrlBase}`}
              >
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                </svg>
                {voiceMode ? 'Exit Voice' : 'Voice Mode'}
              </button>
            )}

            {/* Voice toggle */}
            <button
              onClick={() => { if (voiceEnabled) stopSpeaking(); setVoiceEnabled(v => !v) }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${voiceEnabled ? ctrlActive : ctrlBase}`}
            >
              {voiceEnabled ? (
                <><svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>Voice On</>
              ) : (
                <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"/></svg>Voice Off</>
              )}
            </button>

            {voiceEnabled && elevenLabsAvailable && (
              <div className="flex items-center gap-1.5">
                <span className={`text-xs px-2 py-1 rounded-full border ${badgeStyle}`}>ElevenLabs</span>
                <select
                  value={selectedVoiceId}
                  onChange={e => setSelectedVoiceId(e.target.value)}
                  className={`text-xs rounded-lg px-2 py-1 border outline-none cursor-pointer transition-colors duration-150 ${
                    isDark
                      ? 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                  }`}
                  title="Choose voice"
                >
                  {ELEVENLABS_VOICES.map(v => (
                    <option key={v.id} value={v.id}>{v.name} — {v.desc}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className={`w-8 h-8 flex items-center justify-center rounded-full border transition-all duration-150 ${toggleBtn}`}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z"/>
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>
                </svg>
              )}
            </button>
          </div>
        </header>

        <ChatWindow
          messages={messages}
          speakingMessageId={speakingMessageId}
          onSpeak={handleSpeak}
          onStopSpeak={() => { stopSpeaking(); setSpeakingMessageId(null) }}
          voiceEnabled={voiceEnabled}
        />

        <InputBar onSend={sendMessage} isLoading={isLoading} voiceEnabled={voiceEnabled} />

        {/* Voice Mode overlay */}
        {voiceMode && (
          <VoiceModeOverlay
            state={isLoading ? 'thinking' : isSpeaking ? 'speaking' : 'listening'}
            transcript={transcript}
            onExit={exitVoiceMode}
          />
        )}
      </div>
    </ThemeContext.Provider>
  )
}
