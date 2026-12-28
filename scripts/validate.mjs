// Validates the bundle manifest, locale files, and patch YAML before install.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { resolve as resolvePath } from 'node:path'

const root = process.argv[2]
function loadYaml() {
  // `root` is normally "." from the npm script; createRequire needs an
  // absolute file anchor, so resolve package.json first.
  const anchors = [resolvePath(root, 'package.json')]
  if (process.env.DSH_INSTALL_DIR) anchors.push(resolvePath(process.env.DSH_INSTALL_DIR, 'package.json'))
  for (const anchor of anchors) {
    try { return createRequire(anchor)('js-yaml') } catch {}
  }
  return undefined
}

const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'))
console.log('manifest name:', pkg.name, '| patch:', pkg.dsh?.bundle?.patch)
if (typeof pkg.name !== 'string' || pkg.name === '' || typeof pkg.version !== 'string' || pkg.version === '' ||
  typeof pkg.dsh?.bundle?.patch !== 'string' || !existsSync(`${root}/${pkg.dsh.bundle.patch}`) ||
  pkg.dsh?.client?.platform !== 'web') {
  console.error('manifest: package.json must carry name, version, an existing dsh.bundle.patch and dsh.client.platform=web')
  process.exitCode = 1
}

// npm always packs root README files and its manifest normalizer picks one as
// the package readme. A second root README (for example README.zh-CN.md) can
// win that race; npm then records its filename instead of README.md and the
// package page can show "This package does not have a README". Keep localized
// guides in i18n/ and make README.md the only root choice.
const rootReadmes = readdirSync(`${root}`)
  .filter(name => /^readme(?:\.|$)/i.test(name))
  .sort()
if (rootReadmes.length !== 1 || rootReadmes[0] !== 'README.md') {
  console.error(`package README selection: expected only README.md at the package root, found: ${rootReadmes.join(', ') || '(none)'}`)
  process.exitCode = 1
} else {
  console.log('package README selection: README.md is the only root README')
}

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

// A declared detail document must exist and must be exactly one image line, or
// Plugin Manager shows a broken detail page instead of falling back to the README.
const illustrations = new Set()
for (const { file, meta } of locales) {
  if (meta.detail === undefined) continue
  const document = `${root}/${meta.detail}`
  if (!existsSync(document)) {
    console.error(`${file}: meta.detail names a missing document: ${meta.detail}`)
    process.exitCode = 1
    continue
  }
  const image = /^!\[[^\]]*\]\(([^)\s]+)\)$/.exec(readFileSync(document, 'utf8').trim())
  if (image === null) {
    console.error(`${file}: ${meta.detail} must hold exactly one image line`)
    process.exitCode = 1
    continue
  }
  const beside = `${meta.detail.slice(0, meta.detail.lastIndexOf('/') + 1)}${image[1]}`
  if (!existsSync(`${root}/${beside}`)) {
    console.error(`${file}: ${meta.detail} references a missing image: ${image[1]}`)
    process.exitCode = 1
    continue
  }
  illustrations.add(beside)
  console.log(`${file}: detail ${meta.detail} -> ${image[1]}`)
}

// The detail illustration is a single self-contained 640x300 vector: no text to
// translate, no script, and nothing fetched from the network.
for (const file of illustrations) {
  const svg = readFileSync(`${root}/${file}`, 'utf8')
  const problems = []
  if (!/viewBox="0 0 640 300"/.test(svg)) problems.push('viewBox must be "0 0 640 300"')
  if (!/width="640"/.test(svg) || !/height="300"/.test(svg)) problems.push('width/height must be 640x300')
  if (/<script/i.test(svg)) problems.push('must not contain script')
  if (/<text/i.test(svg)) problems.push('must not contain text')
  if (/(?:href|src)="(?:https?:)?\/\//i.test(svg)) problems.push('must not reference a remote asset')
  if (Buffer.byteLength(svg) > 1024 * 1024) problems.push('must stay under 1 MiB')
  if (problems.length > 0) {
    console.error(`${file}: ${problems.join('; ')}`)
    process.exitCode = 1
  } else {
    console.log(`${file}: illustration ok (640x300, no text, no remote reference)`)
  }
}

const yaml = loadYaml()
if (!yaml) {
  console.error('YAML check unavailable: js-yaml is not resolvable. Run npm install first; the patch check is mandatory.')
  process.exitCode = 1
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
if (/<script/i.test(svg) || /<image/i.test(svg) || /(?:href|src)="(?:https?:)?\/\//i.test(svg)) {
  console.error('icon.svg must not carry script, image or a remote reference')
  process.exitCode = 1
}

const assets = JSON.parse(readFileSync(`${root}/runtime/assets/manifest.json`, 'utf8'))
for (const [name, asset] of Object.entries(assets)) {
  const file = `${root}/runtime/assets/${asset.file}`
  if (!existsSync(file)) {
    console.error(`asset missing: ${name} (${asset.file})`)
    process.exitCode = 1
    continue
  }
  const actual = createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase()
  if (actual !== String(asset.sha256).toUpperCase()) {
    console.error(`asset hash mismatch: ${name} (${asset.file}) expected ${asset.sha256}, got ${actual}`)
    process.exitCode = 1
    continue
  }
  if (!existsSync(`${root}/runtime/assets/${asset.licenseFile}`)) {
    console.error(`asset licence missing: ${name} (${asset.licenseFile})`)
    process.exitCode = 1
    continue
  }
  console.log(`asset ok: ${name} ${asset.version} (${asset.file})`)
}
