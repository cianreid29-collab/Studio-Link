import { contextBridge, ipcRenderer } from 'electron'
import type { API, Action, State, Frame } from '../shared/model.js'

function listen<T>(name: string, run: (value: T) => void) {
  const receive = (_: unknown, value: T) => run(value)
  ipcRenderer.on(name, receive)
  return () => {
    ipcRenderer.off(name, receive)
  }
}
const api: API = {
  act: (action: Action) => ipcRenderer.invoke('action', action),
  subscribe: (listener) => listen<State>('state', listener),
  frames: (listener) => listen<Frame>('image', listener),
  send: (bytes) => ipcRenderer.send('capture', bytes),
  onRevoke: (listener) => listen('revoke', listener),
  indicator: process.argv.includes('--studio-indicator'),
}
contextBridge.exposeInMainWorld('studio', api)
