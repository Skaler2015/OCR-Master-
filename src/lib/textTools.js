// Text post-processing: rule-based OCR cleanup (English + Hindi aware) and a
// lightweight offline spell heuristic that flags suspicious tokens.

const COMMON_CONFUSIONS = [
  [/(?<=\d)[Il](?=\d)/g, '1'],          // digit-l/I-digit → 1
  [/(?<=\d)O(?=\d)/g, '0'],             // digit-O-digit → 0
  [/(?<=[a-z])0(?=[a-z])/g, 'o'],       // letter-0-letter → o
  [/(?<=\s)l(?=\s)/g, 'I'],             // lone lowercase l → I
  [/\bl'm\b/g, "I'm"],
  [/[“”]/g, '"'],
  [/[‘’]/g, "'"],
  [/­/g, ''],                      // soft hyphens
  [/(\w)-\n(\w)/g, '$1$2'],             // re-join words hyphenated across lines
  [/[ \t]+\n/g, '\n'],
  [/\n{3,}/g, '\n\n'],
  [/[ \t]{2,}/g, ' ']
]

const HINDI_FIXES = [
  [/(?<=[ऀ-ॿ][^\S\n]*)\|/g, '।'],        // ASCII pipe after Devanagari → danda
  [/।{2,}/g, '॥'],
  [/(?<=[ऀ-ॿ]) (?=[ा-ौ़ंःँ])/g, ''],     // detached matras rejoined
  [/०(?=[0-9])|(?<=[0-9])०/g, '0']
]

export function aiCleanup(text) {
  let out = text
  for (const [re, rep] of COMMON_CONFUSIONS) out = out.replace(re, rep)
  if (/[ऀ-ॿ]/.test(out)) {
    for (const [re, rep] of HINDI_FIXES) out = out.replace(re, rep)
  }
  // Trim stray single characters produced by noise on their own line
  out = out.replace(/^\s*[^\wऀ-ॿ\s]\s*$/gm, '')
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

// Suspicious-token spell scan: mixed scripts, improbable char runs, etc.
// (Real per-word suggestions come from the built-in OS spellchecker in the
// editor; this powers the "issues" counter and highlights.)
export function spellScan(text) {
  const tokens = text.split(/\s+/).filter(Boolean)
  const issues = []
  for (const t of tokens) {
    const word = t.replace(/^[^\wऀ-ॿ]+|[^\wऀ-ॿ]+$/g, '')
    if (word.length < 2) continue
    const hasLatin = /[a-zA-Z]/.test(word)
    const hasDeva = /[ऀ-ॿ]/.test(word)
    if (hasLatin && hasDeva) { issues.push({ word, reason: 'Mixed Hindi/English inside one word' }); continue }
    if (/(.)\1{3,}/.test(word)) { issues.push({ word, reason: 'Repeated character run' }); continue }
    if (hasLatin && /[0-9]/.test(word) && !/^\d+(st|nd|rd|th|s)$/i.test(word)) {
      issues.push({ word, reason: 'Digits mixed into a word' })
    }
  }
  return issues.slice(0, 100)
}

export function countWords(text) {
  return (text.match(/[\wऀ-ॿ]+/g) || []).length
}
