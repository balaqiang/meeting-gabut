import { spawn } from 'node:child_process'

const env = { ...process.env }
const children = [
  spawn(process.execPath, ['--env-file-if-exists=.env.local', 'colyseus-server/index.js'], {
    stdio: 'inherit', env
  }),
  spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', 'dev', '-p', process.env.PORT || '3000'], {
    stdio: 'inherit', env
  })
]

function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
for (const child of children) {
  child.on('exit', code => {
    if (code && code !== 0) shutdown()
  })
}
