# 移动端验收

## 环境与结论

实际使用 Chromium 159.0.8154.108，通过独立浏览器上下文启用 Android 用户代理、移动视口与触屏模拟。不是物理 Android/iPhone 测试，不宣称验证了 iOS Safari、硬件摄像头或系统权限弹窗。

通过 40 项布局检查：320、360、390、430、768 CSS 像素宽度下的首页、库存、记录、预测档案、模型评测；另覆盖外部评测、含真实上传结果的确认表单和 844×390 横屏库存。检查的是整页不产生非预期横向溢出，评测表允许在自身容器内横向滚动。

## 实际通过的操作

- 原始版与外部适配版的真实 HTTP 上传识别，结果显示对应版本。
- 核对照片后确认入库 3 件，取出 1 件后余量为 2。
- 下载 JSON 备份，恢复后回到 3 件，刷新后保持。
- 导出 CSV；拒绝损坏备份后库存保持 3 件。
- 损坏图片显示中文说明和重试入口。
- 一个批次中故意中断第二张的网络请求，再重试；第一张成功结果仍保留，最终队列有两张。
- 完成提示可收起，成功后会自动消失；失败提示保留以便重试。
- 手机拍照输入的 capture=environment 配置及文件处理通路。未调用真实摄像头。
- 未捕获到未处理的页面 JavaScript 异常。

## 本轮修复

1. 完成提示持续占据小屏：新增收起按钮、成功后自动收起，返回库存时隐藏已完成提示。
2. 图片解码错误直接显示浏览器英文：改为明确的中文提示，失败区域滚动到可见位置。
3. 外部表格指标在窄屏需要横向滚动：增加提示、可聚焦滚动容器、固定模型列。
4. 小字号表单：移动端输入与选择字号统一至少 16px，主要按钮和模型选择器最小高度 44px。
5. 外部评测页沿用原测试集副标题：改为“外部公开实拍 · 两个来源独立报告”。

## 截图和数据

- [首页](screenshots/mobile/01-home-390.png)
- [外部评测](screenshots/mobile/02-external-390.png)
- [真实上传结果](screenshots/mobile/03-upload-domain-390.png)
- [库存](screenshots/mobile/04-inventory-390.png)
- [出入记录](screenshots/mobile/05-history-390.png)
- [损坏图片反馈](screenshots/mobile/06-invalid-upload-390.png)
- [确认入库表单](screenshots/mobile/07-confirmation-form-390.png)

机器可读结果：results/mobile_acceptance.json。截图为实际运行页面，未拼接或重绘。

## 复现

先按 RUNBOOK 启动本机服务，再安装开发依赖并使用已安装的 Chrome：

```powershell
pnpm --dir cloud install --frozen-lockfile
node tests/mobile.cjs
```

依赖 Playwright 1.62.1。脚本为每次验收创建独立库存上下文，不读取或替换日常浏览器的个人库存。可通过 FRESHLENS_URL 指定测试服务，默认为 127.0.0.1:8765。MOBILE_CDP 仅供受限测试环境连接自有的独立浏览器；PLAYWRIGHT_MODULE 可指定已有的 Playwright 模块。
