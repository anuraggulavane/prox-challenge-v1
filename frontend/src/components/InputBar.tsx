import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import { useTheme } from '../hooks/useTheme'

interface InputBarProps {
  onSend: (message: string) => void
  isLoading: boolean
  voiceEnabled: boolean
}

export default function InputBar({ onSend, isLoading, voiceEnabled }: InputBarProps) {
  const { isDark } = useTheme()
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { isListening, transcript, isSupported, startListening, stopListening, resetTranscript } =
    useSpeechRecognition()

  useEffect(() => { if (transcript) setInput(transcript) }, [transcript])

  useEffect(() => {
    const handler = (e: Event) => {
      setInput((e as CustomEvent).detail as string)
      textareaRef.current?.focus()
    }
    window.addEventListener('suggestion', handler)
    return () => window.removeEventListener('suggestion', handler)
  }, [])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 160) + 'px'
  }, [input])

  const handleSend = useCallback(() => {
    const text = input.trim()
    if (!text || isLoading) return
    if (isListening) stopListening()
    resetTranscript()
    setInput('')
    onSend(text)
  }, [input, isLoading, isListening, stopListening, resetTranscript, onSend])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const toggleMic = () => {
    if (isListening) {
      stopListening()
      const text = input.trim()
      if (text && !isLoading) { resetTranscript(); setInput(''); onSend(text) }
    } else {
      resetTranscript(); setInput(''); startListening()
    }
  }

  const canSend = input.trim().length > 0 && !isLoading

  // Style tokens driven by isDark — no Tailwind dark: variants
  const wrapperBg     = isDark ? 'bg-slate-800' : 'bg-white'
  const wrapperBorder = isListening
    ? (isDark ? 'border-red-500/60' : 'border-red-400')
    : (isDark ? 'border-slate-600 focus-within:border-slate-400' : 'border-gray-300 focus-within:border-gray-400')
  const inputText     = isDark ? 'text-slate-100'  : 'text-gray-900'
  const placeholder   = isDark ? 'placeholder-slate-500' : 'placeholder-gray-400'
  const micIdle       = isDark
    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
    : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
  const hintText      = isDark ? 'text-slate-600'  : 'text-gray-400'

  return (
    <div className="px-4 pb-4 pt-2">
      <div className={`flex items-end gap-2 rounded-2xl border px-4 py-3 shadow-sm transition-colors duration-150 ${wrapperBg} ${wrapperBorder}`}>

        {/* Mic */}
        {voiceEnabled && isSupported && (
          <button
            onClick={toggleMic}
            className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-150 ${isListening ? 'bg-red-500 text-white mic-active' : micIdle}`}
            title={isListening ? 'Stop recording' : 'Speak your question'}
          >
            {isListening ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4M12 3a4 4 0 014 4v4a4 4 0 01-8 0V7a4 4 0 014-4z"/></svg>
            )}
          </button>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isListening ? 'Listening… speak your question' : 'Ask about setup, settings, troubleshooting…'}
          rows={1}
          disabled={isLoading}
          className={`flex-1 bg-transparent text-sm resize-none outline-none leading-relaxed min-h-[24px] max-h-40 py-0.5 ${inputText} ${placeholder}`}
        />

        {/* Send */}
        <button
          onClick={handleSend}
          disabled={!canSend}
          className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-150 ${canSend ? 'bg-orange-500 text-white hover:bg-orange-400 shadow-sm shadow-orange-500/30' : isDark ? 'text-slate-600 cursor-not-allowed' : 'text-gray-300 cursor-not-allowed'}`}
        >
          {isLoading ? (
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
          ) : (
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg>
          )}
        </button>
      </div>

      <p className={`text-center text-xs mt-2 ${hintText}`}>
        {isListening ? 'Click the mic again to stop and send' : 'Enter to send · Shift+Enter for new line'}
      </p>
    </div>
  )
}
