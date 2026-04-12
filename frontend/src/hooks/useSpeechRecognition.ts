import { useState, useRef, useCallback, useEffect } from 'react'

interface UseSpeechRecognitionReturn {
  isListening: boolean
  transcript: string
  isSupported: boolean
  startListening: () => void
  stopListening: () => void
  resetTranscript: () => void
  /** Single-utterance capture: starts listening, calls onDone with final text when speech ends. */
  startListeningOnce: (onDone: (text: string) => void) => void
}

export function useSpeechRecognition(): UseSpeechRecognitionReturn {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [isSupported, setIsSupported] = useState(false)
  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    setIsSupported(!!SpeechRecognition)
  }, [])

  const startListening = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return

    if (recognitionRef.current) recognitionRef.current.stop()

    const recognition = new SpeechRecognition()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'
    recognition.maxAlternatives = 1

    recognition.onstart = () => setIsListening(true)
    recognition.onend = () => { setIsListening(false); recognitionRef.current = null }
    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') console.warn('Speech recognition error:', event.error)
      setIsListening(false)
    }
    recognition.onresult = (event: any) => {
      let finalTranscript = ''
      let interimTranscript = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) finalTranscript += result[0].transcript
        else interimTranscript += result[0].transcript
      }
      setTranscript(prev => {
        const base = finalTranscript || prev
        return interimTranscript ? base + interimTranscript : base
      })
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  const resetTranscript = useCallback(() => setTranscript(''), [])

  /**
   * Single-utterance mode for voice mode:
   * - Uses continuous=false so the browser auto-stops after speech ends
   * - Calls onDone(finalText) when recognition ends
   * - Shows live interim transcript in the input field while speaking
   */
  const startListeningOnce = useCallback((onDone: (text: string) => void) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return

    if (recognitionRef.current) recognitionRef.current.stop()

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-US'

    let collected = ''

    recognition.onstart = () => setIsListening(true)

    recognition.onresult = (event: any) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) collected += r[0].transcript
        else interim += r[0].transcript
      }
      setTranscript(collected + interim)
    }

    recognition.onend = () => {
      setIsListening(false)
      recognitionRef.current = null
      setTranscript('')
      if (collected.trim()) onDone(collected.trim())
    }

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') console.warn('Speech recognition error:', event.error)
      setIsListening(false)
      recognitionRef.current = null
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [])

  return { isListening, transcript, isSupported, startListening, stopListening, resetTranscript, startListeningOnce }
}
