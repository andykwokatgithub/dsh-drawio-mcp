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

for (const f of ['locale/en.json', 'locale/zh.json']) {
  const meta = JSON.parse(readFileSync(`${root}/${f}`, 'utf8')).meta
  console.log(`${f}: title="${meta.title}" desc=${meta.description.length} chars detail=${meta.detail ?? '(none)'}`)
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
}

const svg = readFileSync(`${root}/icon.svg`, 'utf8')
console.log('icon bytes:', Buffer.byteLength(svg), '| has <script>:', /<script/i.test(svg), '| has <image>:', /<image/i.test(svg))
