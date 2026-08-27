# ASMR Local — 本地音声管理库

使用 **Electron + Vue 3 + Vite + SQLite** 构建的本地 ASMR 音声管理桌面应用，复刻 asmr.one 的界面与交互，打包为 Windows 独立便携 EXE。通过扫描本地文件夹自动发现音声作品，提供作品浏览、音轨播放、收藏、播放历史与播放列表管理等功能。

> 所有数据均保存在本地，不依赖任何云端服务。

---

## 功能特性

- **音声库导入**：模态框选择文件夹，自动检测音频文件，支持自定义库名、标签，选择/裁剪封面（方形 4:3 裁剪器 + 拖拽上传）
- **作品列表页**：网格 / 列表 / 紧凑三种视图，按收录时间、时长、评分、播放次数排序，标签筛选，关键词搜索，分页
- **作品详情页**：封面、元数据、音轨列表一键播放；「设置」可编辑库名、社团、声优、评分、标签、封面、仓库地址
- **音频播放器**：
  - 右下角小窗：进度条、播放/暂停、快进快退、上一首/下一首、音量、播放模式（列表循环/单曲循环/随机）、播放队列
  - 底部 Footer 收缩模式：小窗顶部白条点击收起为全宽 Footer（参考主流音乐播放器布局），点击展开恢复
  - 键盘快捷键：`Space` 播放/暂停、`←/→` 快退/快进、`↑/↓` 音量
- **收藏 / 播放历史 / 播放列表**：右键菜单快速收藏、设置、删除；播放历史按音轨逐条堆积展示（含封面缩略图）
- **主题**：亮色 / 暗色切换，配色自动适配（亮色点缀 `#1976D2`，暗色点缀 `#E94560`）
- **右键菜单**：卡片右键 → 收藏 / 取消收藏、设置、从库中删除

---

## 技术栈

| 层面 | 技术 |
|---|---|
| 框架 | Electron 31（主进程 + 渲染进程） |
| 前端 | Vue 3（Composition API）+ Vite 5 + Pinia + Vue Router（hash 模式） |
| 数据库 | better-sqlite3（WAL 模式，外键开启） |
| 元数据 | music-metadata → ffprobe → 文件大小估算（128kbps） |
| 图标 | Material Symbols |
| 裁剪 | cropperjs |
| 打包 | electron-builder（Windows x64 便携版） |

---

## 快速开始

```bash
cd asmr-local
npm install
```

### 开发

```bash
npm run dev              # 仅启动 Vite 开发服务器（http://localhost:5173）
npm run electron:dev     # 完整开发模式：Vite + Electron
```

### 测试

```bash
npm run test:smoke        # 无头冒烟测试（扫描器 + 数据库 + 播放列表 + 收藏）
npm run test:ui           # Electron UI 测试（截图 + DOM 检查）
```

### 代码规范

```bash
npm run lint              # ESLint 检查并自动修复
npm run lint:check        # 仅检查（不修改）
npm run format            # Prettier 格式化代码
```

> 打包前请先运行 `npm run test:smoke` 与 `npm run lint:check`。

### 打包

```bash
npm run electron:build    # 构建并打包 → outputs/ASMR-Local-1.0.0-portable.exe
npm run electron:pack     # 仅生成未打包目录 outputs/win-unpacked
npm run rebuild           # 安装依赖后若原生模块异常，重新构建
```

产物为 **Windows x64 便携版**（免安装，双击即用）。

---

## 项目结构

```
asmr-local/
├── main.js                  # Electron 主进程（含全部 IPC 处理器）
├── preload.js               # contextBridge 暴露 window.electronAPI
├── vite.config.js           # root: src/, outDir: ../dist, base: ./
├── electron-builder.yml     # 打包配置（portable x64）
├── smoke-test.cjs           # 无头冒烟测试
├── src/
│   ├── main.js              # Vue 应用入口
│   ├── router.js            # 路由（hash 模式）
│   ├── store.js             # Pinia 状态（播放器/扫描/主题）
│   ├── database/index.js    # SQLite 初始化 + 建表
│   ├── database/schema.sql  # 表结构参考文档
│   ├── scanner/folder-scanner.js  # 文件夹扫描 / 检测 / 导入
│   ├── components/          # AppHeader, Sidebar, WorkCard, TrackList,
│   │                        # AudioPlayer, VolumeSlider, ScanModal,
│   │                        # SettingsModal, ImageCropperModal
│   ├── pages/               # WorksPage, WorkDetail, PlaylistView, HistoryView
│   └── assets/styles.css    # 全局样式（CSS 变量主题）
```

---

## 使用说明

1. **导入音声**：点击左侧边栏「导入音声」→ 选择音声文件夹 → 模态框中为每个检测到的作品设置标题、标签、封面（可裁剪）→ 确认导入
2. **浏览与播放**：首页网格中点击卡片进入详情；点击任意音轨或「播放全部」即可播放
3. **收藏**：点击卡片封面上的爱心，或在右键菜单中操作
4. **播放列表**：侧边栏「+」新建，详情页「添加到播放列表」加入音轨
5. **播放历史**：侧边栏「播放历史」查看逐条记录

### 文件夹扫描约定

- 每个文件夹视为一个作品，文件夹名格式：`RJ编号_作品名`（RJ 编号可自动识别）
- 支持的音频格式：`.mp3 .wav .flac .ogg .m4a .aac .wma`
- 封面自动发现顺序：`cover.jpg` → `cover.png` → `cover.jpeg` → `folder.jpg` → `folder.png` → `Cover.jpg` → `Cover.png` → 文件夹内第一张图片
- 导入为**追加模式**，不会删除库中已有作品

---

## 数据与隐私

- 数据库位于 `app.getPath('userData')/asmr-local.db`（Windows 下为 `%APPDATA%\asmr-local\asmr-local.db`）
- 裁剪后的封面保存到对应作品的文件夹内（`cover-cropped-*.jpg`）
- **上传/分享本项目源码不会包含你的音声数据**（数据在系统用户目录，且 `node_modules/ dist/ outputs/` 已被 `.gitignore` 排除）

---

## 版权说明

本项目仅用于本地学习与个人使用。请勿将其用于任何侵犯版权的用途，请在合法授权范围内使用你自己的音声资源。
