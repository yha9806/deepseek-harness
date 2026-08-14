/** Destructive release-output paths are rejected before repository files are touched. */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const packScript = fileURLToPath(new URL('./pack.ts', import.meta.url))
const tsxCli = fileURLToPath(new URL('../../node_modules/tsx/dist/cli.mjs', import.meta.url))

/** Write the smallest publishable vendor member needed to reach the pack output deletion. */
function writeVendorFixture(root: string): void {
  const member = join(root, 'vendor', 'fixture')
  mkdirSync(member, { recursive: true })
  writeFileSync(join(member, 'package.json'), JSON.stringify({
    name: '@deepseek-ai/fixture',
    version: '1.0.0',
    files: ['index.js'],
  }))
  writeFileSync(join(member, 'index.js'), 'export {}\n')
}

describe('release pack output safety', () => {
  it('rejects an empty --out before deleting the repository root', () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-release-pack-'))
    const sentinel = join(root, 'repository-sentinel')
    writeVendorFixture(root)
    writeFileSync(sentinel, 'must survive\n')

    try {
      const result = spawnSync(process.execPath, [
        tsxCli,
        packScript,
        '--family',
        'vendor',
        '--out',
        '',
      ], { cwd: root, encoding: 'utf8' })

      expect(result.status).not.toBe(0)
      expect(existsSync(sentinel)).toBe(true)
      expect(`${result.stdout}\n${result.stderr}`).toMatch(/must not delete the repository root/u)
    }
    finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('rejects an output directory that contains the repository', () => {
    const container = mkdtempSync(join(tmpdir(), 'dsh-release-pack-parent-'))
    const root = join(container, 'repository')
    const sentinel = join(container, 'container-sentinel')
    writeVendorFixture(root)
    writeFileSync(sentinel, 'must survive\n')

    try {
      const result = spawnSync(process.execPath, [
        tsxCli,
        packScript,
        '--family',
        'vendor',
        '--out',
        '..',
      ], { cwd: root, encoding: 'utf8' })

      expect(result.status).not.toBe(0)
      expect(existsSync(sentinel)).toBe(true)
      expect(`${result.stdout}\n${result.stderr}`).toMatch(/must not delete the repository root or one of its ancestors/u)
    }
    finally {
      rmSync(container, { recursive: true, force: true })
    }
  })

  it('rejects a symlinked output ancestor that resolves deletion to the repository root', () => {
    const container = mkdtempSync(join(tmpdir(), 'dsh-release-pack-symlink-'))
    const root = join(container, 'repository')
    const parentLink = join(root, 'parent-link')
    const sentinel = join(root, 'repository-sentinel')
    writeVendorFixture(root)
    writeFileSync(sentinel, 'must survive\n')
    symlinkSync(container, parentLink, process.platform === 'win32' ? 'junction' : 'dir')

    try {
      const result = spawnSync(process.execPath, [
        tsxCli,
        packScript,
        '--family',
        'vendor',
        '--out',
        join('parent-link', 'repository'),
      ], { cwd: root, encoding: 'utf8' })

      expect(result.status).not.toBe(0)
      expect(existsSync(sentinel)).toBe(true)
      expect(`${result.stdout}\n${result.stderr}`).toMatch(/must not delete the repository root/u)
    }
    finally {
      if (existsSync(parentLink)) unlinkSync(parentLink)
      rmSync(container, { recursive: true, force: true })
    }
  })
})
