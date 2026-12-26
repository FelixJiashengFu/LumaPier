'use strict'

const assert = require('node:assert/strict')
const { execFile } = require('node:child_process')
const { readFile } = require('node:fs/promises')
const { join } = require('node:path')
const { setTimeout: sleep } = require('node:timers/promises')
const { promisify } = require('node:util')
const { environment } = require('./transport.cjs')

// Run the installed application and its bundled Node.js, not a test renderer.
// Everything, including the download target, stays under the throwaway profile.
module.exports = async function selfTest(win, { root, runtime, port, scratch }, send, isMini) {
  const run = script => win.webContents.executeJavaScript(script)
  async function waitFor(expression) {
    const until = Date.now() + 6000
    while (Date.now() < until) {
      if (await run('Boolean(' + expression + ')')) return
      await sleep(90)
    }
    throw new Error('Timeout: ' + expression)
  }
  async function report(state) {
    await promisify(execFile)(runtime, ['src/bridge.mjs','set','deepseek',state,'--id','app-check'], {
      cwd: root, env: environment(port, scratch), windowsHide: true, timeout: 5000
    })
  }
  await waitFor("document.body.classList.contains('desktop') && document.querySelector('#live.ok')")
  assert.equal(await run("typeof require === 'undefined' && typeof process === 'undefined'"), true)
  assert.equal(await run('window.__LumaPierDesktop.runtime'), runtime)
  assert.equal(await run("document.querySelector('#room').width"), 512)
  await report('testing')
  await waitFor("/Testing|测试中/.test(document.querySelector('.member .state')?.textContent)")
  await run("document.querySelector('.member').click();document.querySelector('#alias').value='Unsaved'")
  await report('done')
  await waitFor("document.querySelector('#who [data-state=done]')")
  assert.equal(await run("document.querySelector('#alias').value"), 'Unsaved')
  await run("document.getElementById('close').click()")
  await waitFor("/Done|已完成/.test(document.querySelector('.member .state')?.textContent)")
  // The latest event should prepend one row without replacing the previous
  // one or the agent's portrait. A midnight rollover can change the day tab.
  await run(`document.getElementById('journal').click()
    window.previousEntry = document.querySelector('#entries .entry')
    window.previousPortrait = document.querySelector('.member .portrait')
    window.journalDay = new Date().toDateString()`)
  await report('reading')
  await waitFor("document.querySelector('#entries .entry:first-child [data-state=reading]') || new Date().toDateString() !== window.journalDay")
  assert.equal(await run("window.previousPortrait === document.querySelector('.member .portrait')"), true)
  assert.equal(await run("!window.previousEntry || window.previousEntry.isConnected || new Date().toDateString() !== window.journalDay"), true)
  await run("document.getElementById('close').click()")
  await run(`document.getElementById('config').click()
    document.getElementById('still').checked = true
    document.getElementById('apply').click()`)
  assert.equal(await run(`(() => {
    const room = document.getElementById('room')
    const before = room.toDataURL()
    document.getElementById('clock').click()
    return before !== room.toDataURL()
  })()`), true)
  send('open:connect')
  await waitFor("document.getElementById('command')?.textContent.includes('bridge.mjs')")
  await run("document.getElementById('close').click()")
  send('mode:demo')
  await waitFor("document.querySelectorAll('.tag').length===5 && document.querySelector('#demo[aria-pressed=true]')")
  await run("document.getElementById('photo').click()")
  await waitFor("/Saved|已保存/.test(document.querySelector('#toast').textContent)")
  const png = await readFile(join(scratch, 'photo.png'))
  assert.equal(png.readUInt32BE(16), 1536)
  assert.equal(png.readUInt32BE(20), 864)
  await run("document.getElementById('mini').click()")
  await waitFor("document.body.classList.contains('compact')")
  assert.equal(isMini(), true)
  // Xvfb without a window manager cannot report _NET_WM_STATE_ABOVE.
  if (process.platform !== 'linux') assert.equal(win.isAlwaysOnTop(), true)
  await run("document.getElementById('mini').click()")
  await waitFor("!document.body.classList.contains('compact')")
  assert.equal(isMini(), false)
  assert.equal(win.isAlwaysOnTop(), false)
  send('mode:live')
  await waitFor("document.querySelectorAll('.tag').length===1 && document.querySelector('#live.ok[aria-pressed=true]')")
  assert.equal(await run('location.hash'), '')
  send('open:workers')
  await waitFor("document.querySelector('#fleet [data-ready=true]')")
  await run("document.querySelector('#fleet button[data-tab=plan]').click()")
  await run("document.querySelector('#fleet [data-preview-plan]').click()")
  await waitFor("document.querySelectorAll('#fleet .lp-waves li').length===2")
}
