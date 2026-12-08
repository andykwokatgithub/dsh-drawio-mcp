// Validates the bundle manifest, locale files, and patch YAML before install.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const root = process.argv[2]
const req = createRequire(import.meta.url + '/')
function loadYaml() {
  for (const base of [process.env.DSH_INSTALL_DIR, root]) {
    try { return req(createRequire(base + '/')('js-yaml')) } catch {}
    try { return createRequire(base + '/')('js-yaml') } catch {}
  }
  return undefined
}

const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'))
console.log('manifest name:', pkg.name, '| patch:', pkg.dsh?.bundle?.patch)

const locales = ['locale/en.json', 'locale/zh.json'].map(f => ({
  file: f,
  meta: JSON.parse(readFileSync(`${root}/${f}`, 'utf8')).meta,
}))
for (const { file: f, meta } of locales) {
  console.log(`${f}: title="${meta.title}" desc=${meta.description.length} chars detail=${meta.detail ?? '(none)'}`)
}

// Every locale must carry the same keys, and none may be empty: Plugin Manager
// shows one of these strings, and a half-translated locale falls back silently.
const keys = new Set(locales.flatMap(({ meta }) => Object.keys(meta)))
const untranslated = [...keys].filter((key) =>
  locales.some(({ meta }) => typeof meta[key] !== 'string' || meta[key].trim() === ''),
)
if (untranslated.length > 0) {
  console.error(`locale parity: missing or empty in some language: ${untranslated.join(', ')}`)
  process.exitCode = 1
} else {
  console.log(`locale parity: en and zh carry the same ${keys.size} meta keys`)
}

const yaml = loadYaml()
if (!yaml) {
  console.log('YAML check skipped: js-yaml not resolvable')
} else {
  // The Loader's patch dialect uses `!!js` for expressions; plain js-yaml
  // rejects the tag, so register it and keep the expression visible.
  const schema = yaml.DEFAULT_SCHEMA.extend([
    new yaml.Type('tag:yaml.org,2002:js', { kind: 'scalar', construct: value => `<js:${value}>` }),
  ])
  const doc = yaml.load(readFileSync(`${root}/cordis.patch.yml`, 'utf8'), { schema })
  console.log('patch rows:', JSON.stringify(doc, null, 2))

  // `cwd` and `args` describe a location inside the installed copy of this
  // package, so neither may spell a package name: a profile mounts a bundle
  // under the name it was installed with (`dsh-drawio` here), not under
  // `package.json`'s `name`. A rename once rewrote this path in the same commit
  // that renamed the package, and the row then died with
  // `spawn ...node.exe ENOENT` — a missing directory reported as a missing Node.
  const spelled = []
  const scan = (value, at) => {
    if (typeof value === 'string') {
      if (value.includes(`node_modules/${pkg.name}`) || value.includes(`node_modules\\${pkg.name}`)) spelled.push(`${at}: ${value}`)
      return
    }
    if (value === null || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) scan(child, `${at}.${key}`)
  }
  for (const row of (Array.isArray(doc) ? doc : []).flatMap((entry) => entry?.insert ?? [])) {
    if (row?.config?.cwd !== undefined) scan(row.config.cwd, `${row.id}.cwd`)
    if (row?.config?.args !== undefined) scan(row.config.args, `${row.id}.args`)
  }
  if (spelled.length > 0) {
    console.error(`\nFAIL: cwd/args must not spell the package name ${pkg.name}; the profile installs the bundle under its own name:`)
    for (const line of spelled) console.error(`  - ${line}`)
    process.exitCode = 1
  } else {
    console.log(`cwd/args name check: no path spells ${pkg.name}`)
  }
}

const svg = readFileSync(`${root}/icon.svg`, 'utf8')
console.log('icon bytes:', Buffer.byteLength(svg), '| has <script>:', /<script/i.test(svg), '| has <image>:', /<image/i.test(svg))
