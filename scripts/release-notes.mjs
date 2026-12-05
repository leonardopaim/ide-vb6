import { readFileSync } from 'node:fs'

export function releaseNotes(tag, versions, changelog) {
  if (!/^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(tag)) {
    throw Error('Use uma tag estável no formato vX.Y.Z')
  }
  const version = tag.slice(1)
  if (!versions.every(item => item === version)) throw Error('Versões divergentes no pacote e na tag')
  const sections = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1)
    .filter(section => section.split('\n', 1)[0] === version)
  const notes = sections[0]?.split('\n').slice(1).join('\n').trim()
  if (sections.length !== 1 || !notes) throw Error('Informe uma única seção com notas no CHANGELOG.md')
  return notes
}

if (import.meta.main) {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  console.log(releaseNotes(process.argv[2], [pkg.version, lock.version, lock.packages[''].version],
    readFileSync('CHANGELOG.md', 'utf8')))
}
