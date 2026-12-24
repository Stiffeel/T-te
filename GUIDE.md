# Töte 1.1

首页提供听音拼写、看词拼写和托特文选西里尔文。看词拼写全程静音。其他题型可在全部训练里直接进入，也可自选题数、字母和位置。自适应训练在语音可用时加入听力，打开西里尔文后加入相应四选一。

从第二题起，点上一题可以只读回看本组已交答案。选择题保留原始选项与作答，手写只保留自评和范字。回看记录仅在本机保存，新一组首次提交后会替换上一组。升级前的练习没有回看快照。

辅音采用教学音节示读，如 ت 使用 ті，元音单独朗读。更新前端后需重新运行 Deploy-Tote.cmd 更新后端，已有语音配置可继续使用。

## GitHub Pages 与手机

把前端提交到 Pages 后，重新载入页面，设置底部应显示 Töte 1.1。无需清空网站数据。只用文字题可直接开始。账户、跨设备进度与 Azure 发音另需一台 HTTPS 服务。任选下列一种后端即可。手机与 iPad 不要填写电脑的 127.0.0.1。

### Cloudflare Workers 部署一次

使用自己的 Cloudflare 账户，需有 Workers、SQLite Durable Objects 和 workers.dev 权限。部署会在该账户创建名为 tote-sync 的 Worker 与存储，使用前确认账户额度与计费。若已有同名服务请先改 wrangler.toml 的 name。默认只允许 https://stiffeel.github.io 跨域读取。其他静态域名请先修改 TOTE_ORIGINS，填源站协议和域名，不含路径。多个来源用逗号分隔。

在项目目录 PowerShell 运行以下命令，需要 Node 24、网络及浏览器授权。

```powershell
node cloud.mjs
npx.cmd wrangler@4 login
npx.cmd wrangler@4 deploy
```

复制输出的 https://…workers.dev 地址。首次设置个人令牌时执行下面一行，将本机 account.local 中的随机令牌直接写入 Worker 的加密 Secret，不要在网页代码、Git 或聊天里粘贴。若尚无 account.local，先在本机运行一次 Start-Tote.cmd。已有云端账户时不要覆盖其令牌，令牌决定账户和解密密钥。

```powershell
Get-Content -Raw -Encoding UTF8 account.local | npx.cmd wrangler@4 secret put TOTE_TOKENS
```

打开服务地址加 /health，应看到 service 为 tote。页面更新后若修改了后端或题库，重新运行 node cloud.mjs 与部署命令。不要重新创建令牌。dist 是本机生成目录。

### 已有自己的 HTTPS 服务器

在持久磁盘保存项目。复制 .env.example 为 .env，设置 TOTE_TOKENS 和 TOTE_ORIGINS，前者为逗号分隔的个人随机令牌，每个至少 32 位。未配置时首次启动生成 account.local。使用 Node 24 运行 npm start，由 HTTPS 反代转发到回环端口 8787。只转发 Node 服务，不要公开磁盘目录。备份 SQLite 数据及令牌，分开保管。

### 设备登录和发音

1. 在设置中填写部署得到的 HTTPS 服务根地址与个人令牌。可选在当前设备保持登录 30 天。首次合并会上传本机学习记录。退出登录会撤销当前会话，设备保留本机进度。
2. 登录后在 Azure 语音填写区域短名、Azure Speech Key、发音人和每日上限。验证会合成一个字母，按 Azure 计费。验证成功后密钥加密保存在所连接的后端，其他设备使用同一服务和个人令牌即可。仅信任你自己部署的服务。区域应与 Speech 资源一致。
3. 单字采用西里尔元音或教学音节合成，仍需人工听审。听写和听音选字母可以直接进题，未缓存的语音按需生成。自动播放被 Safari 限制时轻触播放按钮。失败请求也预占当天上限，按 UTC 重置。
4. 进度重置需要输入“重置”并点击永久重置。已绑定账户必须联网。其他设备下次同步会清除旧进度，含上次重置前版本积压的未同步答题。保留语音、登录和偏好。

## 本机启动和维护

Windows 双击 Start-Tote.cmd，保留窗口，打开 http://127.0.0.1:8787 。可直接使用本机服务地址和 account.local 登录。静态文件和不同网址的浏览器存储独立，请不要清除未同步的站点数据。

安装 Playwright 浏览器后用 npm run test:layout 检查手机和横屏平板的溢出，截图保存在 dist/layout。设置环境变量 BROWSER 为 webkit 可切换到 WebKit。

安装开发依赖后，npm test 运行调度、语音传输、会话、重置、题型和手写事件测试，生成并检查 Worker 包，不请求 Azure。手写使用笔画撤销和重做，清空亦可撤销。先撤销才会启用重做。自评后直接下一题。笔迹不会写入学习记录。

安装依赖后 npm run build 生成 ts-fsrs 5.3.3 调度器，构建后更新 sw.js 缓存版本并提交打包文件。未安装时使用基础间隔调度。题库目前 65 个候选词、12 句、29 个基础字形，拼写、语音和键位仍需复核。手机尺寸、书写延迟和系统级手势需在实际设备验收。
