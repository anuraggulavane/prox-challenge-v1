import { useState, useRef, useCallback } from 'react'

interface UseTextToSpeechReturn {
  speak: (text: string) => Promise<void>
  stop: () => void
  isSpeaking: boolean
}

/** Strip markdown syntax so TTS reads clean prose, not asterisks and hashes. */
function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, '') // fenced code blocks
    .replace(/`[^`]+`/g, '')        // inline code
    .replace(/#{1,6}\s+/g, '')      // headers
    .replace(/\*\*(.+?)\*\*/g, '$1') // bold
    .replace(/\*(.+?)\*/g, '$1')    // italic
    .replace(/\[(.+?)\]\(.+?\)/g, '$1') // links
    .replace(/^\s*[-*+]\s+/gm, '')  // list bullets
    .replace(/^\s*\d+\.\s+/gm, '')  // numbered lists
    .replace(/\n{2,}/g, '. ')       // paragraph breaks → pause
    .replace(/\n/g, ' ')
    .trim()
}

export function useTextToSpeech(elevenLabsAvailable: boolean, voiceId = 'EXAVITQu4vr4xnSDxMaL'): UseTextToSpeechReturn {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    utteranceRef.current = null
    setIsSpeaking(false)
  }, [])

  const speak = useCallback(
    async (text: string) => {
      stop()

      const plain = stripMarkdown(text).slice(0, 1500)
      if (!plain.trim()) return

      // Try ElevenLabs first (if configured)
      if (elevenLabsAvailable) {
        try {
          const response = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: plain, voice_id: voiceId }),
          })

          if (response.ok) {
            const blob = await response.blob()
            const url = URL.createObjectURL(blob)
            const audio = new Audio(url)
            audioRef.current = audio

            audio.onplay = () => setIsSpeaking(true)
            audio.onended = () => {
              setIsSpeaking(false)
              URL.revokeObjectURL(url)
              audioRef.current = null
            }
            audio.onerror = () => {
              setIsSpeaking(false)
              URL.revokeObjectURL(url)
              audioRef.current = null
            }

            await audio.play()
            return
          }
        } catch {
          // fall through to browser TTS
        }
      }

      // Browser Speech Synthesis fallback
      if (!('speechSynthesis' in window)) return

      const utterance = new SpeechSynthesisUtterance(plain)
      utterance.rate = 1.05
      utterance.pitch = 1.0
      utterance.volume = 1.0

      // Pick the best available English voice
      const voices = window.speechSynthesis.getVoices()
      const preferred = voices.find(
        v =>
          v.name.includes('Samantha') ||
          v.name.includes('Google US English') ||
          v.name.includes('Alex') ||
          (v.lang.startsWith('en') && v.localService)
      )
      if (preferred) utterance.voice = preferred

      utterance.onstart = () => setIsSpeaking(true)
      utterance.onend = () => {
        setIsSpeaking(false)
        utteranceRef.current = null
      }
      utterance.onerror = () => {
        setIsSpeaking(false)
        utteranceRef.current = null
      }

      utteranceRef.current = utterance
      window.speechSynthesis.speak(utterance)
    },
    [elevenLabsAvailable, voiceId, stop]
  )

  return { speak, stop, isSpeaking }
}
