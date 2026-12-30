import React from 'react'
import { CloudOff, RefreshCw } from 'lucide-react'

export function SyncStatus({ status, retry, result, inSettings }) {
  const { pending, editing, conflict, problem, offline, storage } = status
  const waiting = pending + Number(editing && !conflict)
  const review = conflict && !inSettings
  if (!waiting && !offline && !problem && storage && !review) return null
  return (
    <div className="sync-status" role="status">
      {offline && <CloudOff size={17} />}
      <span>
        {offline && 'Offline'}
        {offline && waiting > 0 && ' · '}
        {waiting > 0 && (waiting === 1 ? '1 change to sync' : waiting + ' changes to sync')}
        {review && (offline || waiting > 0) && ' · '}
        {review && <a href="#settings">Review settings conflict</a>}
        {!storage && <span> Local storage unavailable. Stay connected to save.</span>}
        {problem && <span className="rose"> {problem}</span>}
      </span>
      {(offline || problem) && (
        <button className="text" onClick={retry}>
          <RefreshCw size={14} /> {result && pending ? 'Retry save' : 'Retry'}
        </button>
      )}
    </div>
  )
}
