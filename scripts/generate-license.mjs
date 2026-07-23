#!/usr/bin/env node
// Vendor-side license key generator.  Usage:  npm run keygen [-- count]
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { generateKey, validateKey } = require('../electron/license.js')

const count = Math.max(1, parseInt(process.argv[2] || '1', 10) || 1)
for (let i = 0; i < count; i++) {
  const key = generateKey()
  if (!validateKey(key)) throw new Error('self-check failed')
  console.log(key)
}
