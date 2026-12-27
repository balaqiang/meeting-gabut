import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const env = { ...process.env }
const next = fileURLToPath(import.meta.resolve('next/dist/bin/next'))
const children = [
  spawn(process.execPath, ['--env-file-if-exists=.env.local', 'colyseus-server/index.js'], {
    stdio: 'inherit', windowsHide: true, env
  }),
  spawn(process.execPath, [next, 'dev', '-p', process.env.PORT || '3000'], {
    stdio: 'inherit', windowsHide: true, env
  })
]

function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exit()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
for (const child of children) {
  child.on('exit', code => {
    if (code && code !== 0) {
      process.exitCode = code
      shutdown()
    }
  })
}
