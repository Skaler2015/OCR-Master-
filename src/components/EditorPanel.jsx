import React, { useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { countWords } from '../lib/textTools'
import { tableToTSV } from '../lib/table'
import {
  Copy, Search, Replace, Sparkles, SpellCheck2, QrCode, Table2, Check
} from 'lucide-react'

export default function EditorPanel() {
  const pages = useStore((s) => s.pages)
  const activeId = useStore((s) => s.activeId)
  const setPageText = useStore((s) => s.setPageText)
  const cleanupPage = useStore((s) => s.cleanupPage)
  const scanCodes = useStore((s) => s.scanCodes)
  const extractPageTable = useStore((s) => s.extractPageTable)
  const spellIssues = useStore((s) => s.spellIssues)
  const notify = useStore((s) => s.notify)
  const spellEnabled = useStore((s) => s.settings.spellcheck)

  const active = useMemo(() => pages.find((p) => p.id === activeId), [pages, activeId])
  const taRef = useRef(null)
  const [find, setFind] = useState('')
  const [replaceWith, setReplaceWith] = useState('')
  const [showFind, setShowFind] = useState(false)
  const [copied, setCopied] = useState(false)
  const [issues, setIssues] = useState(null)

  const text = active?.ocr?.text ?? ''

  const matches = useMemo(() => {
    if (!find) return 0
    try { return (text.match(new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length }
    catch { return 0 }
  }, [find, text])

  const copyAll = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const findNext = () => {
    const ta = taRef.current
    if (!ta || !find) return
    const from = ta.selectionEnd || 0
    const hay = text.toLowerCase()
    let idx = hay.indexOf(find.toLowerCase(), from)
    if (idx < 0) idx = hay.indexOf(find.toLowerCase(), 0)
    if (idx >= 0) {
      ta.focus()
      ta.setSelectionRange(idx, idx + find.length)
    }
  }

  const replaceAll = () => {
    if (!find || !active) return
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    const next = text.replace(re, replaceWith)
    setPageText(active.id, next)
    notify({ kind: 'ok', text: `Replaced ${matches} occurrence(s).` })
  }

  const runSpell = () => {
    const list = spellIssues(active.id)
    setIssues(list)
    notify(list.length
      ? { kind: 'info', text: `${list.length} suspicious token(s) flagged. OS spell-check also underlines misspellings inline.` }
      : { kind: 'ok', text: 'No obvious OCR spelling artifacts found.' })
  }

  if (!active) return <div className="editor" />

  return (
    <div className="editor">
      <div className="editorHead">
        <div className="editorTitle">
          <span className="ellipsis">{active.name}</span>
          {active.ocr && (
            <span className={`confChip conf-${active.ocr.confidence >= 85 ? 'hi' : active.ocr.confidence >= 60 ? 'mid' : 'lo'}`}
              title="OCR confidence score">
              {active.ocr.confidence}% confidence
            </span>
          )}
        </div>
        <div className="editorTools">
          <button className="iconBtn" title="Copy all text" onClick={copyAll}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>
          <button className={`iconBtn ${showFind ? 'on' : ''}`} title="Search & replace" onClick={() => setShowFind(!showFind)}><Search size={15} /></button>
          <button className="iconBtn" title="AI text cleanup" onClick={() => cleanupPage(active.id)}><Sparkles size={15} /></button>
          <button className="iconBtn" title="Spell check" onClick={runSpell}><SpellCheck2 size={15} /></button>
          <button className="iconBtn" title="Read QR / barcodes" onClick={() => scanCodes(active.id)}><QrCode size={15} /></button>
          <button className="iconBtn" title="Extract table" onClick={() => extractPageTable(active.id)}><Table2 size={15} /></button>
        </div>
      </div>

      {showFind && (
        <div className="findBar">
          <input placeholder="Find…" value={find} onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && findNext()} />
          <span className="matchCount">{matches}</span>
          <input placeholder="Replace with…" value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} />
          <button className="btn sm" onClick={findNext}><Search size={13} /> Next</button>
          <button className="btn sm" onClick={replaceAll}><Replace size={13} /> All</button>
        </div>
      )}

      {active.ocr ? (
        <textarea
          ref={taRef}
          className="textArea"
          value={text}
          spellCheck={spellEnabled}
          lang="en"
          onChange={(e) => setPageText(active.id, e.target.value)}
          placeholder="Recognized text appears here…"
        />
      ) : (
        <div className="editorEmpty">
          <p className="muted">Run OCR to extract text from this page.</p>
          {active.status === 'ocr' && <p className="muted small">Recognizing…</p>}
          {active.status === 'error' && <p className="errText">OCR failed for this page — see error logs in Settings.</p>}
        </div>
      )}

      {(active.codes?.length || 0) > 0 && (
        <div className="resultStrip">
          <b>Codes:</b>
          {active.codes.map((c, i) => (
            <button key={i} className="codeChip" title="Click to copy"
              onClick={() => { navigator.clipboard.writeText(c.value); notify({ kind: 'ok', text: 'Code value copied.' }) }}>
              {c.type}: <span className="ellipsis">{c.value}</span>
            </button>
          ))}
        </div>
      )}

      {active.table?.rows?.length > 0 && (
        <div className="resultStrip">
          <b>Table:</b> {active.table.rows.length}×{active.table.cols}
          <button className="btn sm" onClick={() => {
            navigator.clipboard.writeText(tableToTSV(active.table))
            notify({ kind: 'ok', text: 'Table copied as TSV — paste into Excel.' })
          }}>Copy TSV</button>
          <span className="muted small">or use Export → Excel</span>
        </div>
      )}

      {issues && issues.length > 0 && (
        <div className="resultStrip issues">
          <b>Flagged:</b>
          {issues.slice(0, 12).map((i, k) => <span key={k} className="issueChip" title={i.reason}>{i.word}</span>)}
        </div>
      )}

      <div className="editorFoot">
        <span>{countWords(text)} words · {text.length} chars</span>
        {active.ocr?.words && <span>{active.ocr.words.length} recognized tokens</span>}
      </div>
    </div>
  )
}
