# 鲜知的浏览器端推理

[在线网站](https://freshlens.fruit-demo.workers.dev/) 已发布到 Cloudflare Workers。本次使用官方命令行工具上传，提交代码后需要重新构建并发布才能更新在线版本。

更新这个网站时，在项目根目录运行以下命令，使用当前 Cloudflare 账号登录：

```sh
npx wrangler login
npx wrangler deploy --config cloud/wrangler.jsonc --name freshlens
```

线上检查结果见 [运行记录](../results/live_deployment.json)，[运行截图](../docs/screenshots/live/)包含手机首页、照片测试、上传识别和入库。

有预构建包时，解压后可在包含 dist 目录的文件夹里执行以下命令。本地服务只监听本机。用现代浏览器打开 http://127.0.0.1:8891/ 即可上传新图，首次会从本机加载模型。不要以 file 协议打开 dist/index.html。

```sh
python3 -m http.server 8891 --directory dist --bind 127.0.0.1
```

## 发布到 Cloudflare Pages

只上传 dist 内的网页资源，确保 index.html 位于根目录。在 Pages 控制台选择直接上传，或在包含 dist 的目录内使用已登录的 Wrangler。首次部署请使用自己新建的项目名称。

```sh
npx wrangler login
npx wrangler pages deploy dist --project-name YOUR_PROJECT_NAME --branch main
```

也可将 wrangler.jsonc 和 dist 放在同一目录，确认配置中的应用名称后运行 `npx wrangler deploy` 发布到 Workers。无需设置数据库或 API 密钥。

## 由源码重建

在 FreshLens 项目根目录安装 requirements.txt，并保留已训练的 models。使用 Node.js 和 Python 3.12。下列命令假定使用 macOS 或 Linux，准备目录为 cloud。

```sh
python -m pip install onnx==1.19.1 onnxruntime==1.32.0
npm install --prefix cloud onnxruntime-web@1.22.0
python cloud/browser_model.py cloud/weights --adapter both
python cloud/build.py cloud/weights cloud cloud/dist
python cloud/parity.py cloud/weights/q.onnx /path/to/dataset
```

此版网页需要四模型 ONNX 包，旧版单适配器构建需重新导出。上传时共享同一次视觉编码，同时输出原始版和改进版，默认使用改进版预填。最后一步是可选的量化一致性核验，输入数据集与训练相同。模型以 4 MiB 分片传送。脚本按实际大小生成 model/manifest.json，记录每片大小与 SHA-256；浏览器按清单加载，支持并发限制、失败重试和版本缓存。模型推理在浏览器完成。网络只提供静态资源，设备内存不足时可改用 Python 推理或离线样例。

框架许可证与来源见 dist 下的 ONNX-LICENSE.txt、CLIP-LICENSE.txt，ONNX Runtime Web 版本为 1.22.0。模型来源见主 README。

## 单文件样例版

在源码根目录运行 `python cloud/offline.py offline.html` 即可生成单文件网页。文件中包含已保存的样例与交互实验，不含上传新图的推理模型。若浏览器禁止本地文件保存数据，改用上面的本机服务。
