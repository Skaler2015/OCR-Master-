import React from 'react'
import { useStore } from '../store'
import { formatDate } from '../lib/utils'
import { Clock, Trash2 } from 'lucide-react'

export default function HistoryPanel() {
  const history = useStore((s) => s.history)
  const notify = useStore((s) => s.notify)

  const clear = async () => {
    await window.omp?.historyClear()
    useStore.setState({ history: [] })
    notify({ kind: 'ok', text: 'History cleared.' })
  }

  return (
    <div className="page fadeIn">
      <header className="pageHead">
        <div>
          <h1><Clock size={22} /> History</h1>
          <p className="muted">Every OCR run, stored locally and encrypted.</p>
        </div>
        {history.length > 0 && (
          <button className="btn danger" onClick={clear}><Trash2 size={15} /> Clear history</button>
        )}
      </header>

      {history.length === 0 ? (
        <div className="card"><p className="muted">No OCR runs yet.</p></div>
      ) : (
        <div className="card tableCard">
          <table className="dataTable">
            <thead>
              <tr><th>Document</th><th>Pages</th><th>Confidence</th><th>Characters</th><th>Time</th><th>Date</th><th>Preview</th></tr>
            </thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={h.ts + '-' + i}>
                  <td className="ellipsis" style={{ maxWidth: 220 }}>{h.name}</td>
                  <td>{h.pages}</td>
                  <td><span className={`confChip conf-${h.confidence >= 85 ? 'hi' : h.confidence >= 60 ? 'mid' : 'lo'}`}>{h.confidence}%</span></td>
                  <td>{(h.chars || 0).toLocaleString()}</td>
                  <td>{h.seconds}s</td>
                  <td>{formatDate(h.ts)}</td>
                  <td className="muted small ellipsis" style={{ maxWidth: 260 }}>{h.snippet}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
