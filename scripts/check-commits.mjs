import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const header = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9][a-z0-9./_-]*\))?!?: \S.*$/u

export function validSubject(subject) {
  return header.test(subject)
}

if (import.meta.main) {
  const [mode, value] = process.argv.slice(2)
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
  const check = (subject, id) => {
    if (validSubject(subject)) return
    console.error(id + ' — use Conventional Commits. Exemplo: fix(editor): preserva a seleção')
    process.exitCode = 1
  }
  if (mode === '--pr') {
    check(process.env.PR_TITLE ?? '', 'Título do PR')
  } else if (mode === '--message' && value) {
    const title = readFileSync(value, 'utf8').split(/\r?\n/, 1)[0]
    if (!/^Merge (branch|remote-tracking branch|pull request|tag) /.test(title)) check(title, 'Título inválido')
  } else if (mode === '--history') {
    const head = process.env.HEAD_SHA || 'HEAD'
    const base = process.env.BASE_SHA
    if (head !== 'HEAD' && !/^[0-9a-f]{40}$/.test(head)) throw Error('HEAD_SHA inválido')
    if (base && !/^[0-9a-f]{40}$/.test(base)) throw Error('BASE_SHA inválido')
    const range = base && !/^0+$/.test(base) ? base + '..' + head : head
    for (const line of git('log', '--no-merges', '--format=%H %s', range, '--').split('\n')) {
      if (line) check(line.slice(41), line.slice(0, 12))
    }
  } else {
    throw Error('Use --message <arquivo> ou --history')
  }
}
