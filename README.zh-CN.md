# Discord / Stoat 图片上传转链接扩展（Chrome / Edge）

**README 语言：** [繁體中文](README.md) · 简体中文 · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

🌐 [项目网站与安装指南](https://sid-1996.github.io/discord-image-upload-confirm/zh-CN/)

这是一个 Chrome / Edge 扩展，可在 Discord 或 Stoat 网页版中将粘贴或拖入的图片上传到 Uguu、Catbox、Litterbox 或 ImgLink，再把图片网址插入消息输入框。图片会发送到你选择的第三方图床；平台收到的是网址文本，不是图片附件。

## 为什么改用图片网址

本工具旨在回应用户对 Discord 直接上传图片时严格 AI／哈希审核的担忧：图片可能被误判，进而导致账号受限。使用本工具后，图片由第三方图床保存，Discord 消息中使用外部图片网址；Discord 仍可能抓取并缓存预览图，也仍可能审核链接或预览内容。由于图片不是作为附件直接上传，这种不同的传递与保存路径在实际使用中可能更宽容，但不保证能够避免审核或限制。

如果你在 Discord 或 Stoat 网页版无法直接发送图片，或想把粘贴的图片转换为可分享链接，此扩展会将图片上传到你选择的图床，再把网址放回消息输入框。它不是 Discord 机器人，也不会替你发送消息。

## 功能

- 仅在指定的服务器或频道拦截图片；也支持全站拦截或完全停用。
- 上传前可确认图片和图床，也可选择自动上传。
- 显示读取状态、上传等待时间和可识别的错误原因；上传中可取消或跳过当前图片。
- 失败时可切换到另一个图床重试；ImgLink 需要自行设置 API Key。
- 使用本地分块哈希识别新上传的重复图片，可选择重用已有网址或重新上传。
- 选项页支持搜索上传记录、按图床或日期筛选、复制和删除记录，以及手动检查图片链接。

## 安装

1. 下载并解压此项目，或从 GitHub [Releases](https://github.com/Sid-1996/discord-image-upload-confirm/releases) 下载 ZIP。
2. 打开 `chrome://extensions`（Edge：`edge://extensions`），启用“开发者模式”。
3. 选择“加载已解压的扩展程序”，并选取解压后包含 `manifest.json` 的文件夹。
4. 刷新 Discord 或 Stoat 页面。

使用 ImgLink 时，请在扩展的“详情 → 扩展程序选项”中设置自己的 API Key。Uguu、Catbox 与 Litterbox 无需账号。

## 使用方法

默认拦截列表为空，不会改变任何频道原有的图片上传行为。进入目标频道后，点击工具栏上的扩展图标，可将当前频道或整个服务器加入列表；也可在选项页粘贴频道网址来管理列表。

上传成功后，网址会插入原来的消息输入框，请自行确认内容后再发送。选项页最多保存 200 条上传记录。重复图片检测仅适用于功能启用后上传并生成哈希的新记录；旧记录无法追溯检测。链接检查失败不一定代表图片已删除，也可能是图床限制了加载。

## 预览

| 拦截范围 | 上传前确认 |
| :---: | :---: |
| ![拦截范围设置](docs/screenshots/popup.png) | ![上传确认窗口](docs/screenshots/modal.png) |

![选项页](docs/screenshots/options.png)

## 隐私与注意事项

图片会发送到你选择的第三方图床。任何获得图片网址的人都可能查看图片；图床也可能根据其政策删除文件。分块哈希仅保存在本地，用于识别相同图片，不包含图片内容。详情请见[隐私政策](PRIVACY.md)。

本扩展与 Discord、Stoat、Uguu、Catbox、Litterbox、ImgLink 均无隶属关系。请遵守所在社区规范和各服务条款。

## 开发与许可

界面支持繁体中文、简体中文、英语、日语和韩语，语言跟随浏览器设置。修改代码后，请在扩展管理页面重新加载扩展，并刷新 Discord / Stoat 页面。

[MIT License](LICENSE) © Sid-1996 · [问题反馈](https://github.com/Sid-1996/discord-image-upload-confirm/issues)
