import React from 'react'
import { useTheme } from '../hooks/useTheme'

type VoiceState = 'listening' | 'thinking' | 'speaking'

interface VoiceModeOverlayProps {
  state: VoiceState
  transcript: string
  onExit: () => void
}

export default function VoiceModeOverlay({ state, transcript, onExit }: VoiceModeOverlayProps) {
  const { isDark } = useTheme()

  const bgOverlay = isDark
    ? 'bg-slate-900/95 backdrop-blur-md'
    : 'bg-white/95 backdrop-blur-md'
  const labelColor = isDark ? 'text-slate-400' : 'text-gray-500'
  const transcriptColor = isDark ? 'text-slate-200' : 'text-gray-700'
  const exitBg = isDark
    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
    : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-600'

  return (
    <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center gap-8 ${bgOverlay}`}>
      {/* Animated orb */}
      <div className="relative flex items-center justify-center">
        {/* Outer pulse rings */}
        {state === 'listening' && (
          <>
            <span className="absolute w-36 h-36 rounded-full bg-orange-500/10 animate-ping" style={{ animationDuration: '1.4s' }} />
            <span className="absolute w-28 h-28 rounded-full bg-orange-500/15 animate-ping" style={{ animationDuration: '1s' }} />
          </>
        )}
        {state === 'speaking' && (
          <>
            <span className="absolute w-36 h-36 rounded-full bg-blue-500/10 animate-ping" style={{ animationDuration: '1.2s' }} />
            <span className="absolute w-28 h-28 rounded-full bg-blue-500/15 animate-ping" style={{ animationDuration: '0.8s' }} />
          </>
        )}
        {state === 'thinking' && (
          <span className="absolute w-28 h-28 rounded-full bg-slate-500/10 animate-pulse" />
        )}

        {/* Core orb */}
        <div
          className={`relative w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all duration-500 ${
            state === 'listening'
              ? 'bg-orange-500 shadow-orange-500/30'
              : state === 'speaking'
              ? 'bg-blue-500 shadow-blue-500/30'
              : 'bg-slate-600 shadow-slate-600/20'
          }`}
        >
          {state === 'listening' && (
            <svg className="w-9 h-9 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
            </svg>
          )}
          {state === 'speaking' && (
            <svg className="w-9 h-9 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06C17.01 18.94 20 14.88 20 12c0-4.88-2.99-8.94-6-8.77z"/>
            </svg>
          )}
          {state === 'thinking' && (
            <div className="flex gap-1.5">
              <span className="w-2 h-2 rounded-full bg-white animate-bounce" style={{ animationDelay: '-0.3s' }} />
              <span className="w-2 h-2 rounded-full bg-white animate-bounce" style={{ animationDelay: '-0.15s' }} />
              <span className="w-2 h-2 rounded-full bg-white animate-bounce" />
            </div>
          )}
        </div>
      </div>

      {/* State label */}
      <div className="text-center">
        <p className={`text-lg font-semibold tracking-wide ${
          state === 'listening' ? 'text-orange-500' :
          state === 'speaking'  ? 'text-blue-500'   :
          labelColor
        }`}>
          {state === 'listening' ? 'Listening…' : state === 'speaking' ? 'Speaking…' : 'Thinking…'}
        </p>

        {/* Live transcript */}
        {transcript && (
          <p className={`mt-2 text-sm max-w-xs text-center leading-relaxed ${transcriptColor}`}>
            "{transcript}"
          </p>
        )}
      </div>

      {/* Exit button */}
      <button
        onClick={onExit}
        className={`flex items-center gap-2 px-5 py-2.5 rounded-full border text-sm font-medium transition-all duration-150 ${exitBg}`}
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
        End Voice Mode
      </button>
    </div>
  )
}
