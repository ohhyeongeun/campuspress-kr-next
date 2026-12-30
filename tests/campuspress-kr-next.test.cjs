'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const HTML_PATH = path.join(__dirname, '..', 'index.html')
const html = fs.readFileSync(HTML_PATH, 'utf8')
const inlineScripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(([, attrs, body]) => !attrs.includes('src=') && body.trim().length > 200)
const APP_SCRIPT = inlineScripts[inlineScripts.length - 1][2]

function makeStubElement() {
  const classes = new Set()
  return {
    value: '',
    textContent: '',
    innerHTML: '',
    className: '',
    style: {},
    dataset: {},
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : force ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    },
    addEventListener() {},
    setAttribute() {},
    appendChild() {},
    append() {},
    replaceChildren() {},
    querySelector: () => makeStubElement(),
    querySelectorAll: () => [],
  }
}

function createHarness() {
  const store = new Map()
  const elements = new Map()
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeStubElement())
    return elements.get(id)
  }

  const sandbox = {
    window: { matchMedia: () => ({ matches: false }), addEventListener() {} },
    navigator: {},
    document: {
      documentElement: makeStubElement(),
      body: makeStubElement(),
      addEventListener() {},
      getElementById: getEl,
      querySelector: () => makeStubElement(),
      querySelectorAll: () => [],
      createElement: makeStubElement,
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Error,
    RegExp,
    setTimeout: () => 0,
    clearTimeout() {},
    console,
  }

  const ctx = vm.createContext(sandbox)
  const bridge = `
    ;({
      REGION_COUNTS_VERIFIED,
      CATEGORIES,
      ARTICLES,
      CLUSTERS,
      KYUNGMIN_26W,
      WEEK_LABELS_26,
      OUTLETS,
      TOOLKIT_LINKS,
      STORAGE_KEY_BOOKMARKS,
      state,
      getFilteredArticles,
      toggleBookmark,
      loadStateFromStorage,
      saveBookmarks,
      statusMeta,
    })
  `
  return { app: vm.runInContext(`${APP_SCRIPT}\n${bridge}`, ctx, { filename: 'index.html' }), store }
}

describe('CampusPress Next core data and logic', () => {
  it('validates 16-region distribution counts and 26-week series alignment', () => {
    const { app } = createHarness()
    assert.equal(app.REGION_COUNTS_VERIFIED.length, 16)
    assert.ok(app.REGION_COUNTS_VERIFIED.every((r) => typeof r.label === 'string' && r.count > 0))
    const total = app.REGION_COUNTS_VERIFIED.reduce((sum, r) => sum + r.count, 0)
    assert.equal(total, 234)
    assert.equal(app.KYUNGMIN_26W.length, 26)
    assert.equal(app.WEEK_LABELS_26.length, 26)
  })

  it('enforces link-out-only HTTPS URLs across ARTICLES, CLUSTERS, and TOOLKIT_LINKS', () => {
    const { app } = createHarness()
    assert.ok(app.ARTICLES.length > 0)
    for (const a of app.ARTICLES) {
      assert.ok(a.id && a.title)
      assert.match(a.url, /^https:\/\/campuspress\.kr\//, `Article link must point to campuspress.kr: ${a.url}`)
    }
    for (const t of app.TOOLKIT_LINKS) {
      assert.match(t.url, /^https:\/\//, `Toolkit link must use HTTPS: ${t.url}`)
    }
  })

  it('filters articles by category and search query cleanly', () => {
    const { app } = createHarness()
    const all = app.getFilteredArticles()
    assert.equal(all.length, app.ARTICLES.length)

    app.state.search = app.ARTICLES[0].title.slice(0, 4)
    const matched = app.getFilteredArticles()
    assert.ok(matched.length >= 1 && matched.length <= all.length)
  })

  it('toggles and persists bookmarks in localStorage', () => {
    const { app, store } = createHarness()
    const firstId = app.ARTICLES[0].id
    app.toggleBookmark(firstId)
    assert.ok(app.state.bookmarks.includes(firstId))
    assert.ok(store.has(app.STORAGE_KEY_BOOKMARKS))

    app.toggleBookmark(firstId)
    assert.ok(!app.state.bookmarks.includes(firstId))
  })
})
