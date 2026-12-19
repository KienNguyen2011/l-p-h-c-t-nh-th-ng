import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const url = 'http://127.0.0.1:5174'
const viteEnv = {
  ...process.env,
  VITE_SUPABASE_URL: `${url}/mock-supabase`,
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
}

async function waitForServer(server) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw new Error(`Vite exited with code ${server.exitCode}`)
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) })
      if (response.ok) return
    } catch { /* Server is starting. */ }
    await delay(250)
  }
  throw new Error('Vite did not start within 30 seconds')
}

let server
try {
  try {
    const occupied = await fetch(url, { signal: AbortSignal.timeout(500) })
    if (occupied) throw new Error(`Port 5174 is already in use: ${url}`)
  } catch (error) {
    if (error.message?.startsWith('Port 5174')) throw error
  }

  server = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5174', '--strictPort',
  ], { env: viteEnv, stdio: 'inherit', windowsHide: true })
  await waitForServer(server)

  const runner = spawn(process.execPath, [
    'node_modules/playwright/cli.js', 'test', ...process.argv.slice(2),
  ], {
    env: { ...process.env, K12_E2E_EXTERNAL_SERVER: '1' },
    stdio: 'inherit', windowsHide: true,
  })
  const code = await new Promise((resolve, reject) => {
    runner.once('error', reject)
    runner.once('close', (code) => resolve(code ?? 1))
  })
  process.exitCode = code
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  if (server && server.exitCode === null) {
    server.kill('SIGKILL')
    await Promise.race([
      new Promise((resolve) => server.once('close', resolve)),
      delay(3000),
    ])
  }
}
