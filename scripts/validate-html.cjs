'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const htmlPath = path.join(__dirname, '..', 'index.html')
const html = fs.readFileSync(htmlPath, 'utf8')

assert.match(html, /^<!doctype html>/i, 'index.html must start with <!doctype html>')
assert.match(html, /<meta\s+charset="utf-8"/i, 'index.html must declare UTF-8 charset')
assert.match(html, /<title>[\s\S]*?<\/title>/i, 'index.html must define a <title>')
assert.ok(html.includes('campuspress.kr'), 'Link-out prototype must attribute campuspress.kr')

const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
let inlineValidated = 0
for (const [idx, [, attrs, body]] of scripts.entries()) {
  if (!attrs.includes('src=') && body.trim()) {
    new vm.Script(body, { filename: `index.html#script-${idx}` })
    inlineValidated += 1
  }
}
assert.ok(inlineValidated >= 1, 'At least one inline script block must be syntax-checked')

console.log(`PASS · HTML structure, campuspress.kr attribution, and ${inlineValidated} inline JS blocks`)
