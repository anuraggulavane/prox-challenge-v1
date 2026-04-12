import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import ArtifactPanel from './ArtifactPanel'
import { useTheme } from '../hooks/useTheme'
import type { Message, ManualImage } from '../types'

interface MessageBubbleProps {
  message: Message
  isSpeaking: boolean
  onSpeak: (text: string) => void
  onStopSpeak: () => void
  voiceEnabled: boolean
}

function ManualImageCard({ img, isDark }: { img: ManualImage; isDark: boolean }) {
  const docLabel = img.document
    .replace('.pdf', '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())

  const border  = isDark ? 'border-slate-700'  : 'border-gray-200'
  const bg      = isDark ? 'bg-slate-800/60'   : 'bg-gray-50'
  const metaClr = isDark ? 'text-slate-500'    : 'text-gray-400'
  const capClr  = isDark ? 'text-slate-300'    : 'text-gray-600'

  return (
    <div className={`rounded-xl border overflow-hidden ${border} ${bg}`}>
      <img
        src={`data:image/png;base64,${img.image}`}
        alt={img.caption}
        className="w-full block"
        style={{ maxHeight: '480px', objectFit: 'contain', objectPosition: 'top' }}
      />
      <div className="px-3 py-2">
        <p className={`text-xs font-medium ${capClr}`}>{img.caption}</p>
        <p className={`text-xs mt-0.5 ${metaClr}`}>{docLabel} · p.{img.page}</p>
      </div>
    </div>
  )
}

function AssistantAvatar({ isDark }: { isDark: boolean }) {
  return (
    <div className={`flex-shrink-0 mt-1 rounded-lg px-2 py-1.5 ${isDark ? 'bg-slate-700' : 'bg-gray-100'}`}>
      <img
        src="/prox.svg"
        alt="Prox"
        className="h-3 w-auto"
        style={{ filter: isDark ? 'invert(1)' : 'none' }}
      />
    </div>
  )
}

export default function MessageBubble({ message, isSpeaking, onSpeak, onStopSpeak, voiceEnabled }: MessageBubbleProps) {
  const { isDark } = useTheme()
  const isUser = message.role === 'user'
  const isEmpty = !message.content && message.isStreaming

  // User bubble — neutral, like Claude's style
  const userBubble = isDark
    ? 'bg-slate-700 text-slate-100'
    : 'bg-gray-100 text-gray-800'

  const proseText  = isDark ? 'text-slate-200' : 'text-gray-700'
  const dotColor   = isDark ? 'bg-slate-500'   : 'bg-gray-300'
  const voiceColor = isDark ? 'text-slate-500 hover:text-slate-300' : 'text-gray-400 hover:text-gray-600'

  if (isUser) {
    return (
      <div className="flex justify-end mb-4 px-4">
        <div className={`max-w-[75%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed shadow-sm ${userBubble}`}>
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="flex gap-3 mb-4 px-4">
      <AssistantAvatar isDark={isDark} />
      <div className="flex-1 min-w-0">

        {/* Thinking dots */}
        {isEmpty && (
          <div className="flex items-center gap-1.5 py-2">
            <span className={`w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.3s] ${dotColor}`} />
            <span className={`w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.15s] ${dotColor}`} />
            <span className={`w-1.5 h-1.5 rounded-full animate-bounce ${dotColor}`} />
          </div>
        )}

        {/* Markdown */}
        {message.content && (
          <div className={`prose-chat text-sm ${proseText}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
            {message.isStreaming && <span className="cursor-blink" />}
          </div>
        )}

        {/* Manual images */}
        {message.images && message.images.length > 0 && (
          <div className="mt-3 flex flex-col gap-3">
            {message.images.map((img, i) => (
              <ManualImageCard key={i} img={img} isDark={isDark} />
            ))}
          </div>
        )}

        {/* Artifacts */}
        {message.artifacts && message.artifacts.length > 0 && (
          <div className="flex flex-col gap-3">
            {message.artifacts.map((artifact, i) => (
              <ArtifactPanel key={i} artifact={artifact} />
            ))}
          </div>
        )}

        {/* Voice */}
        {!message.isStreaming && message.content && voiceEnabled && (
          <div className="mt-2">
            <button
              onClick={() => isSpeaking ? onStopSpeak() : onSpeak(message.content)}
              className={`flex items-center gap-1.5 text-xs transition-colors ${isSpeaking ? 'text-orange-500' : voiceColor}`}
            >
              {isSpeaking ? (
                <><svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>Reading…</>
              ) : (
                <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M12 6a7 7 0 010 12M9 9l-3 3 3 3"/></svg>Read aloud</>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
