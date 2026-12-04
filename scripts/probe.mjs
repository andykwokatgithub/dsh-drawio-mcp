// One-off stdio probe: handshake + tools/list against @drawio/mcp.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const entry = process.argv[2]
const child = spawn(process.execPath, [entry], { stdio: ['pipe', 'pipe', 'pipe'] })

const rl = createInterface({ input: child.stdout })
const pending = new Map()
let nextId = 1

function send(method, params) {
  const id = nextId++
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  return new Promise((resolve) => pending.set(id, resolve))
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
}

rl.on('line', (line) => {
  if (!line.trim()) return
  let msg
  try { msg = JSON.parse(line) } catch { return }
  if (msg.id !== undefined && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
})

child.stderr.on('data', (d) => process.stderr.write('[stderr] ' + d))

const init = await send('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'dsh-probe', version: '0.0.0' },
})
console.log('serverInfo:', JSON.stringify(init.result?.serverInfo))
console.log('protocolVersion:', init.result?.protocolVersion)
notify('notifications/initialized', {})

const list = await send('tools/list', {})
for (const t of list.result?.tools ?? []) {
  const props = Object.keys(t.inputSchema?.properties ?? {}).join(', ')
  console.log(`- ${t.name} [required: ${(t.inputSchema?.required ?? []).join(',')}] (${props})`)
}
child.kill()
process.exit(0)
