#!/usr/bin/env node
// Generate index.json (DSH plugin market format 1) for the current package version.
//
// Usage: node scripts/build-index.mjs [--index-url <url>] [--timestamp <unix-seconds>]
//
// The icon is inlined as a base64 data: URL, so hosting only index.json is enough.
// publishTimestamp comes from the npm registry when the version is already
// published; otherwise pass --timestamp (the pack time is used as a fallback).
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const zh = JSON.parse(readFileSync(path.join(root, 'locale/zh.json'), 'utf8'))
const en = JSON.parse(readFileSync(path.join(root, 'locale/en.json'), 'utf8'))

const args = process.argv.slice(2)
const option = (name) => {
  const at = args.indexOf(name)
  return at === -1 ? undefined : args[at + 1]
}

function registryPublishTime() {
  try {
    const raw = execFileSync('npm', ['view', `${pkg.name}@${pkg.version}`, 'time', '--json'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    const time = JSON.parse(raw)
    const published = typeof time === 'string' ? time : time?.[pkg.version]
    if (typeof published === 'string' && published !== '') {
      const seconds = Math.floor(Date.parse(published) / 1000)
      if (Number.isFinite(seconds) && seconds >= 0) return seconds
    }
  } catch {}
  return undefined
}

const fallback = Number(option('--timestamp'))
const publishTimestamp = registryPublishTime()
  ?? (Number.isInteger(fallback) ? fallback : Math.floor(Date.now() / 1000))

const icon = readFileSync(path.join(root, 'icon.svg'))
const iconDataUrl = `data:image/svg+xml;base64,${icon.toString('base64')}`

const index = {
  format: 1,
  title: { en: 'Tony333222 DSH plugins', zh: 'Tony333222 的 DSH 插件' },
  description: {
    en: 'Plugins published by Tony333222 for DeepSeek Harness.',
    zh: 'Tony333222 发布给 DeepSeek Harness 的插件。',
  },
  metadata: {
    categories: {
      integration: { title: { en: 'Integration', zh: '集成' } },
    },
    labels: {
      memos: { title: { en: 'Memos', zh: 'Memos' } },
      markdown: { title: { en: 'Markdown', zh: 'Markdown' } },
    },
  },
  plugins: [
    {
      name: pkg.name,
      title: { en: en.meta.title, zh: zh.meta.title },
      description: { en: en.meta.description, zh: zh.meta.description },
      icon: iconDataUrl,
      author: 'Tony333222',
      homepage: `https://www.npmjs.com/package/${pkg.name}`,
      metadata: {
        category: 'integration',
        keywords: pkg.keywords ?? [],
        labels: ['memos', 'markdown'],
      },
      versions: [
        {
          version: pkg.version,
          publishTimestamp,
          source: { type: 'npm' },
          engines: { dsh: pkg.engines?.dsh ?? '>=0.2.0' },
        },
      ],
    },
  ],
}

const out = path.join(root, 'index.json')
writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`)
console.log(`wrote ${out} (${pkg.name}@${pkg.version}, publishTimestamp ${publishTimestamp})`)
