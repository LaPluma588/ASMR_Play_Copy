/**
 * 预加载脚本：通过 contextBridge 将主进程的 IPC 能力安全暴露给渲染进程。
 *
 * 渲染进程通过 `window.electronAPI` 调用这些方法，方法内部使用
 * `ipcRenderer.invoke(channel, ...)` 与 main.js 中注册的 `ipcMain.handle` 一一对应。
 *
 * 安全模型：contextIsolation=true + nodeIntegration=false，
 * 渲染进程无法直接访问 Node，只能调用此处白名单列出的方法。
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // ==================== 文件夹 / 图片选择 & 扫描 ====================
  selectFolder: () => ipcRenderer.invoke("dialog:selectFolder"),
  selectImage: () => ipcRenderer.invoke("dialog:selectImage"),
  scanFolder: (folderPath) => ipcRenderer.invoke("scan:scanFolder", folderPath),
  detectFolder: (folderPath) => ipcRenderer.invoke("scan:detectFolder", folderPath),
  importWork: (data) => ipcRenderer.invoke("scan:importWork", data),

  // ==================== 作品 & 音轨 ====================
  getWorks: (options) => ipcRenderer.invoke("db:getWorks", options),
  getWork: (id) => ipcRenderer.invoke("db:getWork", id),
  getTracks: (workId) => ipcRenderer.invoke("db:getTracks", workId),
  updatePlayCount: (workId) => ipcRenderer.invoke("db:updatePlayCount", workId),
  addPlayHistory: (data) => ipcRenderer.invoke("db:addPlayHistory", data),
  getPlayHistory: () => ipcRenderer.invoke("db:getPlayHistory"),
  toggleFavorite: (workId) => ipcRenderer.invoke("db:toggleFavorite", workId),
  getFavorites: () => ipcRenderer.invoke("db:getFavorites"),
  updateWork: (id, data) => ipcRenderer.invoke("db:updateWork", id, data),
  getAllTags: () => ipcRenderer.invoke("db:getAllTags"),
  deleteWork: (workId) => ipcRenderer.invoke("db:deleteWork", workId),
  updateWorkSettings: (id, data) => ipcRenderer.invoke("db:updateWorkSettings", id, data),

  // ==================== 播放列表 ====================
  getPlaylists: () => ipcRenderer.invoke("db:getPlaylists"),
  createPlaylist: (name) => ipcRenderer.invoke("db:createPlaylist", name),
  deletePlaylist: (playlistId) => ipcRenderer.invoke("db:deletePlaylist", playlistId),
  addToPlaylist: (data) => ipcRenderer.invoke("db:addToPlaylist", data),
  removePlaylistItem: (itemId) => ipcRenderer.invoke("db:removePlaylistItem", itemId),
  getPlaylistItems: (playlistId) => ipcRenderer.invoke("db:getPlaylistItems", playlistId),

  // ==================== 文件操作 ====================
  getFileUrl: (filePath) => ipcRenderer.invoke("file:getFileUrl", filePath),
  getCoverUrl: (coverPath) => ipcRenderer.invoke("file:getCoverUrl", coverPath),
  saveCroppedImage: (data) => ipcRenderer.invoke("file:saveCroppedImage", data),
  openPath: (folderPath) => ipcRenderer.invoke("shell:openPath", folderPath),
});
