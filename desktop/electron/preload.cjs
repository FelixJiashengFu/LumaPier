'use strict'

// Chromium's isolated world has no file or process bridge. Only these three
// actions and public runtime coordinates are needed by the shared renderer.
const { contextBridge, ipcRenderer } = require('electron')
const prefix = '--lumapier-config='
const config = JSON.parse(decodeURIComponent(process.argv.find(arg => arg.startsWith(prefix)).slice(prefix.length)))
if (process.isMainFrame && location.origin === config.origin && location.pathname === '/') {
  const { root, runtime, version, windows } = config
  contextBridge.exposeInMainWorld('__LumaPierDesktop', { root, runtime, version, windows })
  let receiver
  window.addEventListener('DOMContentLoaded', () => {
    function matchLanguage() {
      const language = document.documentElement.lang
      ipcRenderer.send('lumapier:command', /^zh(-|$)/i.test(language) ? 'lang:zh' : 'lang:en')
    }
    new MutationObserver(matchLanguage).observe(document.documentElement, { attributeFilter: ['lang'] })
    matchLanguage()
  }, {once: true})
  ipcRenderer.on('lumapier:view', (_event, data) => {
    if (receiver && typeof data === 'string') receiver({ data })
  })
  contextBridge.exposeInMainWorld('__LumaPierWebview', {
    postMessage(command) {
      if (['toggleMini', 'toggleFull', 'savePhoto'].includes(command)) {
        ipcRenderer.send('lumapier:command', command)
      }
    },
    addEventListener(type, listener) {
      if (type === 'message' && typeof listener === 'function') receiver = listener
    }
  })
}
