import React, { useEffect, useRef } from 'react'
import MessageBubble from './MessageBubble'
import { useTheme } from '../hooks/useTheme'
import type { Message } from '../types'

interface ChatWindowProps {
  messages: Message[]
  speakingMessageId: string | null
  onSpeak: (id: string, text: string) => void
  onStopSpeak: () => void
  voiceEnabled: boolean
}

const SUGGESTED_QUESTIONS = [
  "Build me an interactive settings calculator for MIG welding",
  "Show me the cable connections for TIG welding — diagram please",
  "I'm getting porosity in my flux-cored welds. Walk me through diagnosis",
  "What's the duty cycle at 200A on 240V? Show the full matrix",
  "Compare all four welding processes side by side",
  "Show me the control panel layout from the manual",
]

export default function ChatWindow({ messages, speakingMessageId, onSpeak, onStopSpeak, voiceEnabled }: ChatWindowProps) {
  const { isDark } = useTheme()
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const heading   = isDark ? 'text-slate-100' : 'text-gray-900'
  const subtext   = isDark ? 'text-slate-400' : 'text-gray-500'
  const chipStyle = isDark
    ? 'text-slate-300 bg-slate-800 hover:bg-slate-700 border-slate-700 hover:border-orange-500/40'
    : 'text-gray-600 bg-white hover:bg-gray-50 border-gray-200 hover:border-orange-300'

  return (
    <div className="flex-1 overflow-y-auto chat-scroll py-4">
      {messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center gap-6">
          <div>
            {/* Full Prox wordmark — same as header, just larger */}
            <div className="mb-5">
              <img
                src="/prox.svg"
                alt="Prox"
                className="h-9 mx-auto"
                style={{ filter: isDark ? 'invert(1)' : 'none' }}
              />
            </div>
            <h2 className={`text-xl font-semibold mb-1 ${heading}`}>
              Ask me anything about your welder
            </h2>
            <p className={`text-sm max-w-sm ${subtext}`}>
              I've read the full owner's manual, quick-start guide, and selection chart.
              I can explain settings, show diagrams, and build interactive tools.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-2xl">
            {SUGGESTED_QUESTIONS.map(q => (
              <button
                key={q}
                onClick={() => window.dispatchEvent(new CustomEvent('suggestion', { detail: q }))}
                className={`text-left text-xs border rounded-xl px-4 py-3 transition-all duration-150 leading-snug shadow-sm ${chipStyle}`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          {messages.map(msg => (
            <MessageBubble
              key={msg.id}
              message={msg}
              isSpeaking={speakingMessageId === msg.id}
              onSpeak={text => onSpeak(msg.id, text)}
              onStopSpeak={onStopSpeak}
              voiceEnabled={voiceEnabled}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  )
}
