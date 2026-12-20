'use strict'

const { app, BrowserWindow, dialog, ipcMain, Menu, screen, session } = require('electron')
const { resolve, join, extname } = require('node:path')
const { tmpdir } = require('node:os')
const { randomBytes } = require('node:crypto')
const { mkdtempSync, mkdirSync, rmSync } = require('node:fs')
const { writeFile } = require('node:fs/promises')
const { confine, freePort, service } = require('./transport.cjs')

const selfTest = process.argv.includes('--self-test')
const mac = process.platform === 'darwin'
const root = resolve(__dirname, '../..')
const runtime = !app.isPackaged && process.env.LUMAPIER_NODE
  ? resolve(process.env.LUMAPIER_NODE)
  : join(process.resourcesPath, 'node', 'bin', 'node')
const version = '1.4.0'
const scratch = selfTest ? mkdtempSync(join(tmpdir(), 'lumapier-qa-')) : null
app.setName('LumaPier')
app.enableSandbox()
if (scratch) {
  for (const key of ['userData', 'sessionData', 'crashDumps']) {
    const folder = join(scratch, key)
    mkdirSync(folder)
    app.setPath(key, folder)
  }
  app.disableHardwareAcceleration()
  app.on('quit', () => {
    try { rmSync(scratch, { recursive: true, force: true, maxRetries: 2 }) } catch {}
  })
}

let win, config, bridge, owned, zh, stopping, loaded, saving, mini, restore, enterMini
let reconnecting = false
const label = (cn, en) => zh ? cn : en
const available = () => win && !win.isDestroyed() && !stopping
const currentPage = url => {
  try {
    const u = new URL(url)
    return u.origin === config.origin && u.pathname === '/' && !u.username && !u.password
  } catch { return false }
}
function send(command) {
  if (available() && loaded && currentPage(win.webContents.getURL())) win.webContents.send('lumapier:view', command)
}

async function exit(code = 0, error) {
  if (stopping) return
  stopping = true
  if (error) {
    if (selfTest) console.error('LUMAPIER_SELF_TEST_FAILED', error.message)
    else dialog.showErrorBox('LumaPier', error.message)
  }
  if (win && !win.isDestroyed()) win.destroy()
  try { await bridge?.stop() } catch { code = 1 }
  if (selfTest && code === 0) console.log('LUMAPIER_SELF_TEST_OK')
  app.exit(code)
}
const fail = error => exit(1, error)

async function lostService() {
  if (stopping || reconnecting) return
  if (selfTest || !loaded) return fail(new Error('The local service stopped unexpectedly.'))
  reconnecting = true
  owned = false
  try {
    bridge = service(config, lostService)
    owned = await bridge.ready
  } catch (error) { fail(error) }
  finally { reconnecting = false }
}
function reveal() {
  if (!available() || selfTest) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
function setMini(on) {
  if (!available() || !loaded || !!mini === on) return
  if (on && win.isFullScreen()) {
    enterMini = true
    win.setFullScreen(false)
    return
  }
  mini = on
  if (on) {
    restore = { bounds: win.getNormalBounds(), maximized: win.isMaximized() }
    if (restore.maximized) win.unmaximize()
    const area = screen.getDisplayMatching(win.getBounds()).workArea
    win.setMinimumSize(380, 228)
    if (!mac) win.setMenuBarVisibility(false)
    const width = Math.min(544, Math.floor(area.width * .86))
    win.setContentSize(width, Math.round(width * 9 / 16))
    const [w, h] = win.getSize()
    win.setPosition(area.x + area.width - w - 18, area.y + area.height - h - 18)
    win.setAlwaysOnTop(true, 'floating')
  } else {
    win.setAlwaysOnTop(false)
    if (!mac) win.setMenuBarVisibility(true)
    win.setMinimumSize(585, 430)
    win.setBounds(restore.bounds)
    if (restore.maximized) win.maximize()
  }
  send(on ? 'mini:on' : 'mini:off')
}
function toggleFull() {
  if (!available() || !loaded) return
  if (mini) setMini(false)
  win.setFullScreen(!win.isFullScreen())
}

async function savePhoto() {
  if (saving || !available() || !loaded) return
  saving = true
  try {
    const data = await win.webContents.executeJavaScript(`(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 1536
      canvas.height = 864
      const c = canvas.getContext('2d')
      c.imageSmoothingEnabled = false
      c.drawImage(document.getElementById('room'), 0, 0, 1536, 864)
      return canvas.toDataURL('image/png').split(',')[1]
    })()`)
    if (!available()) return
    const bytes = Buffer.from(data, 'base64')
    if (bytes.length > 8 * 1024 * 1024 || bytes.readUInt32BE(0) !== 0x89504e47 ||
        bytes.readUInt32BE(16) !== 1536 || bytes.readUInt32BE(20) !== 864) throw new Error('Invalid scene image')
    let path = scratch && join(scratch, 'photo.png')
    if (!selfTest) {
      const target = await dialog.showSaveDialog(win, {
        defaultPath: 'LumaPier-' + Date.now() + '.png',
        filters: [{ name: 'PNG', extensions: ['png'] }]
      })
      if (target.canceled || !target.filePath) return
      path = target.filePath
      if (!extname(path)) path += '.png'
      if (extname(path).toLowerCase() !== '.png') throw new Error(label('请保存为 .png 文件。', 'Choose a .png filename.'))
    }
    await writeFile(path, bytes, { flag: 'wx' })
    send('photo:saved')
  } catch (error) {
    if (selfTest) fail(error)
    else if (available()) dialog.showErrorBox('LumaPier', error.code === 'EEXIST'
      ? label('同名图片已存在，请换一个文件名。', 'That file already exists. Choose another name.') : error.message)
  } finally { saving = false }
}
function installMenu() {
  const command = (cn, en, action, accelerator) => ({
    label: label(cn, en), accelerator, click() {
      reveal()
      if (mini) setMini(false)
      if (win.isFullScreen()) win.setFullScreen(false)
      send(action)
    }
  })
  const items = [
    { label: label('关于灯岬工坊', 'About LumaPier'), click() {
      dialog.showMessageBox(win, {
        type: 'info', message: 'LumaPier ' + version,
        detail: (owned
          ? label('本机服务将随窗口关闭。', 'The local service will close with this window.')
          : label('正在共享已运行的工坊，退出后保留服务。', 'The existing local service will stay running after exit.')) +
          '\n' + config.origin
      })
    } },
    { type: 'separator' },
    command('接入助手', 'Connect assistants', 'open:connect'),
    command('调度台', 'Workers', 'open:workers', 'CmdOrCtrl+Shift+O'),
    command('工作日志', 'Journal', 'open:journal', 'CmdOrCtrl+J'),
    command('工坊设置', 'Settings', 'open:settings', 'CmdOrCtrl+,'),
    { type: 'separator' },
    ...(mac ? [{ role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }] : []),
    { label: label('退出', 'Quit'), accelerator: 'CmdOrCtrl+Q', click: () => app.quit() }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'LumaPier', submenu: items },
    { label: label('编辑', 'Edit'), submenu: [{role:'undo'},{role:'redo'},{type:'separator'},
      {role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}] },
    { label: label('视图', 'View'), submenu: [
      command('实时状态', 'Live', 'mode:live', 'CmdOrCtrl+1'),
      command('演示模式', 'Demo', 'mode:demo', 'CmdOrCtrl+2'),
      { type: 'separator' },
      { label: label('置顶小窗', 'Always-on-top mini view'), accelerator: 'CmdOrCtrl+Shift+M', click: () => setMini(!mini) },
      { label: label('全屏', 'Full screen'), accelerator: mac ? 'Control+Command+F' : 'F11', click: toggleFull },
      { label: label('保存场景图片', 'Save scene as PNG'), accelerator: 'CmdOrCtrl+S', click: savePhoto }
    ] },
    { label: label('窗口', 'Window'), submenu: [{role:'minimize'},{role:'zoom'},{role:'close'}] }
  ]))
}

async function start() {
  const language = process.argv.find(v => /^--lang=(en|zh)$/.test(v))?.slice(7)
  zh = (language || app.getLocale()).startsWith('zh')
  const port = selfTest ? await freePort() : Number(process.env.LUMAPIER_PORT || 47631)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid LUMAPIER_PORT')
  const origin = 'http://127.0.0.1:' + port
  config = { runtime, root, origin, port, scratch, control: randomBytes(32).toString('hex'),
    isOwner: () => owned && !stopping }
  bridge = service(config, lostService)
  owned = await bridge.ready
  if (stopping) return
  const ui = session.fromPartition(selfTest ? 'test' : 'persist:lumapier')
  confine(ui, config)
  const area = screen.getPrimaryDisplay().workAreaSize
  const height = Math.min(890, Math.floor(area.height * .92))
  const width = Math.min(Math.floor(area.width * .94), Math.max(720, Math.round((height - 186) * 1.78 + 60)))
  const metadata = { root, runtime, version, windows: false, origin }
  installMenu()
  win = new BrowserWindow({
    show: false, title: 'LumaPier', icon: join(root, 'desktop', 'icon.png'),
    width, height, minWidth: 585, minHeight: 430, backgroundColor: '#15192e',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'), session: ui, contextIsolation: true,
      sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false, webSecurity: true, webviewTag: false,
      devTools: false, spellcheck: false, backgroundThrottling: !selfTest,
      additionalArguments: ['--lumapier-config=' + encodeURIComponent(JSON.stringify(metadata))]
    }
  })
  const web = win.webContents
  web.setWindowOpenHandler(() => ({action:'deny'}))
  web.on('will-attach-webview', event => event.preventDefault())
  web.on('will-frame-navigate', event => event.preventDefault())
  web.on('will-redirect', event => event.preventDefault())
  web.on('render-process-gone', (_event, info) => {
    if (!stopping) fail(new Error('LumaPier renderer stopped (' + info.reason + ')'))
  })
  web.on('preload-error', () => fail(new Error('Desktop bridge initialization failed')))
  win.on('closed', () => { if (!stopping) exit(selfTest ? 1 : 0) })
  win.on('enter-full-screen', () => {
    if (mini) setMini(false)
    send('full:on')
  })
  win.on('leave-full-screen', () => {
    send('full:off')
    if (enterMini) { enterMini = false; setMini(true) }
  })
  ipcMain.on('lumapier:command', (event, command) => {
    if (!available() || event.sender !== web || !event.senderFrame ||
        event.senderFrame !== web.mainFrame || !currentPage(event.senderFrame.url)) return
    if (command === 'lang:en' || command === 'lang:zh') {
      if (zh !== (command === 'lang:zh')) {
        zh = !zh
        installMenu()
        if (mini && !mac) win.setMenuBarVisibility(false)
      }
      return
    }
    if (!loaded) return
    if (command === 'toggleMini') setMini(!mini)
    if (command === 'toggleFull') toggleFull()
    if (command === 'savePhoto') savePhoto()
  })
  const url = new URL(origin)
  if (owned) url.hash = 'workers=' + config.control
  if (!selfTest && process.argv.includes('--demo')) url.searchParams.set('demo','1')
  if (language) url.searchParams.set('lang',language)
  await win.loadURL(url.href)
  if (!available()) return
  loaded = true
  if (selfTest) {
    await require('./self-test.cjs')(win, config, send, () => !!mini)
    await exit()
  } else {
    if (process.argv.includes('--mini')) setMini(true)
    reveal()
  }
}

if (!selfTest && !app.requestSingleInstanceLock()) {
  app.quit()
} else {
  if (selfTest) setTimeout(() => fail(new Error('Desktop self-test timed out')), 45000).unref()
  app.on('second-instance', reveal)
  app.on('activate', reveal)
  app.on('before-quit', event => {
    if (!stopping) { event.preventDefault(); exit(selfTest ? 1 : 0) }
  })
  app.on('window-all-closed', () => { if (!stopping) exit(selfTest ? 1 : 0) })
  app.whenReady().then(start).catch(fail)
}
