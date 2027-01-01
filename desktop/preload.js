// Only the app's own first page gets a way to talk to the app. The songbook page gets nothing.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:') contextBridge.exposeInMainWorld('seisiun', { connect: address => ipcRenderer.invoke('connect', address) });
