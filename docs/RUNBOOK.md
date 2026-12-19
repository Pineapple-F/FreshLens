# FreshLens 运行与验收

## 本机运行

安装 Python 3.12（本次固定的 NumPy 依赖要求 3.12+），在仓库目录运行：

```powershell
python launch.py
# 需要使用自己的代理时：
python launch.py --proxy http://127.0.0.1:10808
```

Windows 可双击“启动鲜知.bat”。启动器创建 .venv，按 requirements.txt 安装依赖，下载并核验发布的视觉编码器，再启动 http://127.0.0.1:8765/ 。后续依赖未变化时跳过安装。首次准备需要网络；原权重约 167 MiB。仅浏览已保存样例可加 --no-model。停止服务按 Ctrl+C。

适配器已经随代码提交。在本机首页选择“改进版”只影响新上传；默认原始版。模型详情由 /health 返回，错误图片、超大图片和模型缺失均返回可读错误。

## 数据与训练复现

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
# 完整六类 raw 原图；不下载增强集。原图和下载缓存被 Git 忽略。
.venv\Scripts\python.exe prepare_external.py --dataset sultana2022 --proxy http://127.0.0.1:10808
.venv\Scripts\python.exe prepare_external.py --dataset fruitvision2025 --parquet --proxy http://127.0.0.1:10808
.venv\Scripts\python.exe evaluate_external.py --manifest results/external_data/sultana2022.json
.venv\Scripts\python.exe adapt_external.py
.venv\Scripts\python.exe evaluate_external.py --manifest results/external_data/fruitvision2025.json --include-domain
.venv\Scripts\python.exe curate_household.py
.venv\Scripts\python.exe evaluate_external.py --publish-only
.venv\Scripts\python.exe make_report.py
```

没有代理时删去 --proxy。大文件支持断点续传，最终核验镜像提供的 SHA-256。Sultana 和 FruitVision 照片从 Project-AgML 下载。每张照片的用途见 results/domain_split.json。

家庭场景测试按浅色桌面近拍筛出 240 张，六类各 40 张。原图保存在 data/household_scene/，照片包生成在 tmp/release/FreshLens-household-photos.zip，选图说明见 [HOUSEHOLD_SCENES.md](HOUSEHOLD_SCENES.md)。网页与报告分别列出原公开测试集和场景测试结果。

## 回归检查

```powershell
.venv\Scripts\python.exe verify.py
.venv\Scripts\python.exe -m pytest tests -q
node --test tests/storage.test.cjs
# 已安装 cloud 下的网页依赖并构建网页时，可检查新增场景页面和离线样例：
node tests/household.cjs
```

verify.py 复算原实验记录，不训练。tests 检查输入限制、缺失权重处理、备份数据、来源分组和逐图指标，以及模型分片数量变化后的构建。接口测试的临时图不用于报告模型准确率。

## 浏览器静态包

```powershell
.venv\Scripts\python.exe -m pip install -r cloud/requirements.txt
pnpm --dir cloud install --frozen-lockfile
.venv\Scripts\python.exe cloud/browser_model.py cloud/weights
# 可选：导出候选适配版；两者只选一种，清楚记录部署版本
# .venv\Scripts\python.exe cloud/browser_model.py cloud/weights --adapter domain
.venv\Scripts\python.exe cloud/build.py cloud/weights cloud cloud/dist
.venv\Scripts\python.exe -m http.server 8891 --directory cloud/dist --bind 127.0.0.1
```

需 Node.js 和 pnpm，也可用 npm install --prefix cloud 安装 package.json 中固定的运行时版本。浏览器需现代 HTTPS 或 localhost 环境。首次下载有进度、分片哈希校验、失败重试与缓存。cloud/dist 和 ONNX 不提交 Git；由源码重建。浏览器版和本机版使用不同的运行方式，分数可能稍有变化。

离线样例：运行 python cloud/offline.py cloud/offline.html，生成约 33 MB 的单文件，支持已有样例与评测页面，不能识别新图。

## 实际验收范围

已验证：发布权重 SHA-256、原结果复算、真实照片的本机 /predict 返回三模型输出、完整外部批量评测、轻量训练、自动化回归、ONNX 导出、静态包构建和离线打包。此前浏览器访问了本机首页、模型对照与上传识别；截图位于 screenshots/。

移动触屏模拟验收已完成：5 种宽度、40 项布局检查，并验证两种模型上传、入库/取出、备份恢复、导出、网络失败重试及错误反馈。见 [移动验收报告](MOBILE_ACCEPTANCE.md) 和 screenshots/mobile/。

照片来源、每组测试结果和手机模拟测试范围，分别见技术报告与移动验收报告。更新线上页面需要重新构建和发布。
