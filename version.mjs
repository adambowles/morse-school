import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('./pyproject.toml', import.meta.url), 'utf8')
const project = source.split(/^\[project\]$/m)[1]?.split(/^\[/m)[0] || ''
const versions = [...project.matchAll(/^version = "((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2})"$/gm)]
if (versions.length !== 1) throw Error('Expected one stable [project].version')
export const APP_VERSION = versions[0][1]
