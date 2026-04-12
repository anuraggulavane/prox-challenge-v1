import React, { useState } from 'react'
import { useTheme } from '../hooks/useTheme'
import type { Artifact } from '../types'

interface ArtifactPanelProps {
  artifact: Artifact
}

export default function ArtifactPanel({ artifact }: ArtifactPanelProps) {
  const { isDark } = useTheme()
  const [isExpanded, setIsExpanded] = useState(true)

  const border  = isDark ? 'border-orange-500/30' : 'border-orange-200'
  const outerBg = isDark ? 'bg-slate-900'         : 'bg-gray-50'
  const headerBg = isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-gray-200'
  const titleText = isDark ? 'text-slate-200'      : 'text-gray-800'
  const badgeStyle = isDark ? 'text-slate-500 bg-slate-900' : 'text-gray-400 bg-gray-100'
  const chevronStyle = isDark ? 'text-slate-400 hover:text-slate-200' : 'text-gray-400 hover:text-gray-600'

  return (
    <div className={`mt-3 rounded-xl border overflow-hidden ${border} ${outerBg}`}>
      <div className={`flex items-center justify-between px-4 py-2.5 border-b ${headerBg}`}>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0" />
          <span className={`text-sm font-medium ${titleText}`}>{artifact.title}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${badgeStyle}`}>interactive</span>
        </div>
        <button
          onClick={() => setIsExpanded(v => !v)}
          className={`text-xs flex items-center gap-1 transition-colors ${chevronStyle}`}
        >
          {isExpanded ? (
            <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7"/></svg>Collapse</>
          ) : (
            <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/></svg>Expand</>
          )}
        </button>
      </div>

      {isExpanded && (
        <iframe
          srcDoc={artifact.code}
          sandbox="allow-scripts"
          className="w-full border-0"
          style={{ height: '420px' }}
          title={artifact.title}
        />
      )}
    </div>
  )
}
