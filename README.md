# 启页 · 猫咪手帐

静态书签首页，适合部署到 GitHub Pages，设为浏览器主页。书签数据用 **RSA-OAEP + AES-256-GCM** 混合加密后发布：仓库是公开的，但只有持有私钥的浏览器能读出书签。

当前仓库：<https://github.com/1456745460/bookmark_bingbing>  
Pages 地址（开启后）：<https://1456745460.github.io/bookmark_bingbing/>

## 加密方式

RSA 不能直接加密几十 KB 的书签数据，所以使用标准混合加密：

1. 书签 JSON 用随机 32 字节密钥做 **AES-256-GCM** 加密（12 字节 IV，128 位认证标签）。
2. 这把 AES 密钥再用 **RSA-4096 + RSA-OAEP-SHA256** 公钥包装。
3. 页面用你手里的 RSA 私钥在浏览器里（WebCrypto）解出 AES 密钥，再解密书签。

仓库里只有密文和公钥：

- `assets/js/bookmarks.js` → `window.BOOKMARKS_LOCKED`，不含任何 URL / 标题
- `scripts/public_key.pem` → 公钥，可以公开
- `keys/private_key.pem` → 私钥，**只在本机**（0600，已在 `.gitignore`）

## 第一次使用：生成密钥

环境需要 Node.js（内置 crypto 即可，无需安装依赖）：

```bash
node scripts/lock.mjs keygen
```

会生成：

- `keys/private_key.pem`：私钥。**备份到密码管理器**；丢失后只能重新生成密钥并重新加密。
- `scripts/public_key.pem`：公钥，随仓库提交。
- 公钥指纹（例如 `cc:5b:ce:04:93:5c:9f:e4`），页面锁屏上也会显示，用来确认正在解哪份数据。

重新生成会覆盖旧密钥，需要 `--force`；旧私钥将再也解不开新数据。

## 更新书签

浏览器导出书签：

- Chrome / Edge：书签管理器 → 导出书签
- Firefox：书签 → 管理书签 → 导入和备份 → 导出书签到 HTML

然后：

```bash
python3 scripts/update.py /绝对路径/bookmarks_xxxx.html
```

脚本会：

1. 把文件复制到 `source/bookmarks.html`（本地保留，不提交）
2. 解析 Netscape 书签，保留目录原名、层级、顺序和重复收藏，写入 `source/bookmarks.json`（本地保留，不提交）
3. 调用 `scripts/lock.mjs` 加密，生成 `assets/js/bookmarks.js`
4. 打印分类统计和公钥指纹

提交并推送 `assets/js/bookmarks.js` 后，GitHub Pages 即会更新。

## 打开页面

首次打开（或换设备）：页面只显示解锁卡片。

1. 打开 `keys/private_key.pem`，把整段内容粘贴到输入框；或点「选择 .pem 文件」。
2. 解锁成功后，私钥保存在本机 `localStorage`（`startpage.privateKey`），下次打开自动解锁。
3. 需要换私钥或清除本机密钥：设置 → 安全 → 忘记本机私钥并锁定。

点击右上角的锁可临时锁定当前标签页，刷新后仍需输入私钥。其他标签页仍可使用本机保存的私钥自动解锁。

选择父目录可浏览该目录及其子目录。搜索覆盖所有目录，星标和访问记录收在「常用」中。右上角可暂停动效，页面也会遵循系统的减少动态效果设置。

注意：

- 需要 HTTPS 或 localhost（浏览器只在安全上下文提供 WebCrypto）。GitHub Pages 满足；直接双击 `index.html` 不作为支持方式。
- 私钥错误、数据与私钥不匹配时会停留在锁屏，不会渲染任何书签。
- 如果部署的数据仍是明文，页面会拒绝显示并提示重新加密。

## 本地预览

```bash
cd htmlProject/startpage
python3 -m http.server 4173
```

浏览器打开 <http://127.0.0.1:4173>。

## 隐私说明

- `source/bookmarks.html`、`source/bookmarks.json`、`keys/` 均在 `.gitignore`，不会进入仓库。
- 仓库历史已重写，旧的明文书签提交已删除；如果旧内容曾经被公开抓取或 fork，无法保证第三方没有缓存。
- 导出文件中的 PNG 图标与书签一起加密。更新时会复用本地同一主机的图标。缺失时显示通用网页图标。设置里可开启在线补充，浏览器只会把缺少图标的书签域名发给 `icons.duckduckgo.com`。
- 页面不加载任何第三方脚本；CSP 只允许同源脚本和样式，`Referrer-Policy` 为 `no-referrer`。
- 解锁后的私钥留在本机 `localStorage`：这是本机信任模型的一部分，能执行同源 JS 的浏览器扩展或脚本可以读取它。
- 本地导入（拖入 bookmarks.html）只在解锁后可用，数据只保存在当前浏览器；清除站点数据会一并删除导入内容和私钥。

## 设为浏览器主页

1. 打开 GitHub Pages 地址
2. 浏览器设置 → 启动时打开特定网页 / 主页
3. 填入 Pages 地址

## GitHub Pages

仓库 Settings → Pages → Build and deployment：

- Source: Deploy from a branch
- Branch: `main` / `(root)`

根目录已放置 `.nojekyll`，避免 Jekyll 处理静态资源。
