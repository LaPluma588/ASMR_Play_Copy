const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Folder scanning
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  scanFolder: (folderPath) => ipcRenderer.invoke('scan:scanFolder', folderPath),

  // Database
  getWorks: (options) => ipcRenderer.invoke('db:getWorks', options),
  getWork: (id) => ipcRenderer.invoke('db:getWork', id),
  getTracks: (workId) => ipcRenderer.invoke('db:getTracks', workId),
  updatePlayCount: (workId) => ipcRenderer.invoke('db:updatePlayCount', workId),
  addPlayHistory: (data) => ipcRenderer.invoke('db:addPlayHistory', data),
  getPlayHistory: () => ipcRenderer.invoke('db:getPlayHistory'),
  toggleFavorite: (workId) => ipcRenderer.invoke('db:toggleFavorite', workId),
  getFavorites: () => ipcRenderer.invoke('db:getFavorites'),
  updateWork: (id, data) => ipcRenderer.invoke('db:updateWork', id, data),
  getAllTags: () => ipcRenderer.invoke('db:getAllTags'),

  // Playlists
  getPlaylists: () => ipcRenderer.invoke('db:getPlaylists'),
  createPlaylist: (name) => ipcRenderer.invoke('db:createPlaylist', name),
  deletePlaylist: (playlistId) => ipcRenderer.invoke('db:deletePlaylist', playlistId),
  addToPlaylist: (data) => ipcRenderer.invoke('db:addToPlaylist', data),
  removePlaylistItem: (itemId) => ipcRenderer.invoke('db:removePlaylistItem', itemId),
  getPlaylistItems: (playlistId) => ipcRenderer.invoke('db:getPlaylistItems', playlistId),

  // File operations
  getFileUrl: (filePath) => ipcRenderer.invoke('file:getFileUrl', filePath),
  getCoverUrl: (coverPath) => ipcRenderer.invoke('file:getCoverUrl', coverPath),
  openPath: (folderPath) => ipcRenderer.invoke('shell:openPath', folderPath)
});
