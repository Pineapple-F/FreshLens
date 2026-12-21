# 鲜知 FreshLens

## 本分支新增内容与快速运行

在「模型评测 → 公开测试集测试」查看 [sriramr 的水果数据集](https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification) 官方测试集结果。三层 CNN、零样本 CLIP、CLIP + LoRA 在同一批 2,698 张照片上的六分类准确率分别为 85.17%、80.17%、95.77%。页面提供各类别 F1、可点击的混淆矩阵和样图详情。这批照片与训练数据同源，外部数据集结果另见「实拍测试」。运行 `python verify.py` 可用已保存的逐图预测核验汇总指标，无需重新下载数据或训练。

使用 **Python 3.12+**（本次固定的 NumPy 要求 3.12）。Windows 双击“启动鲜知.bat”，或运行 `python launch.py`。它会创建环境、安装依赖并下载校验视觉模型；首次准备需要网络。支持 `python launch.py --proxy http://127.0.0.1:10808` 使用自己的代理。启动后访问 http://127.0.0.1:8765/ 。

新增识别进度与失败重试、库存 JSON 备份恢复、实拍照片测试页、四模型联合推理、动态模型分片/校验/缓存，以及 Windows 编码和离线打包修复。原权重和原公开实验保留。实拍照片测试使用 Sultana 和 FruitVision 数据集，来源见报告。

家庭场景照片测试已补充：从两套数据中选出 240 张浅色背景的桌面近拍，六类各 40 张，重新计算四种模型的结果。网页可查看样图、结果和照片清单。

- [运行与复现说明](docs/RUNBOOK.md)
- [实测技术报告](docs/TECHNICAL_REPORT.md)
- [家庭场景照片、选图方法与结果](docs/HOUSEHOLD_SCENES.md)
- [10 分钟汇报提纲](docs/PRESENTATION_OUTLINE.md)
- [轻量训练预定协议](docs/ADAPTATION_PROTOCOL.md)
- [运行截图](docs/screenshots/)
- [移动触屏模拟验收与手机尺寸截图](docs/MOBILE_ACCEPTANCE.md)

在线版已更新。修改代码后，需要重新构建和发布才能更新网站。当前运行环境见本节和 RUNBOOK。

[在线体验](https://freshlens.fruit-demo.workers.dev/) · [果篮照片](https://freshlens.fruit-demo.workers.dev/#photos) · [模型评测](https://freshlens.fruit-demo.workers.dev/#lab) · [预测档案](https://freshlens.fruit-demo.workers.dev/#archive) · [下载模型权重](https://github.com/Pineapple-F/FreshLens/releases/tag/v1.0.0)

课程选题 Pantry Lens。网页只检查苹果、香蕉、橙子的可见外观。开发和实测环境为 Apple Silicon、Python 3.11、PyTorch 2.8.0。随包附六类样例、模型和实际训练结果。

## 四模型推理与复测

「我的果篮」上传调用 `POST /predict?model=both`，按 CNN、零样本 CLIP、原始 LoRA、改进版 LoRA 的顺序返回四组六分类分数。两版共享一次图像编码。表单采用改进版原图预测，用户可修改并确认入库。旧版三组分数的备份仍可导入。旧接口的默认输出保持三组。

「模型评测」仅在「实拍测试」展示改进版指标及训练数据说明。预测档案仍可筛选改进版逐图结果。改进版用 Sultana 的训练子集适配。在 Kaggle 测试集上，原始版和改进版的腐坏识别率分别为 95.18% 和 74.32%，漏报分别为 74 和 394 张，误报分别为 12 和 2 张。改进版的名称不代表它在所有数据集上都更准确。Sultana 的四模型对照仅使用保留测试子集。

准备好现有权重及包含 `test/` 的 Kaggle 数据目录后，运行 `python evaluate_domain.py "$DATA"`。可附加 `--manifest tmp/kaggle-audit/official_paths.csv` 用官方 ZIP 目录的 file、crc32 两列校验图片。该命令仅推理，生成 `results/domain_kaggle.json` 和 `static/domain-results.js`，保留原始三模型记录。仅重建网页快照时运行 `python domain_snapshot.py`。运行 `python -m pytest tests/test_domain.py` 核验结果。详见[四模型测试报告](docs/FOUR_MODELS.md)。

## 从 GitHub 获取模型

仓库包含训练脚本、推理服务、前端、逐图预测和分类头。167 MiB 的 CLIP 视觉编码器单独分发。在克隆目录内用已登录本仓库账号的 GitHub CLI 下载，或者安装下文的 Python 依赖后执行 `python export_model.py` 从公开的 CLIP 模型重新导出。完整课程压缩包已含该文件，可直接运行。

```sh
gh release download v1.0.0 -R Pineapple-F/FreshLens -p model.safetensors -D models/vision
```

下载版 SHA-256 为 `9d8e62abc2580d317a37de831ce36ada9822eb84ad92c5b90414d773e096fb56`。

## 课堂演示

- 完整课程包还包含「鲜知-离线体验.html」。用浏览器打开文件，84 张样例和 420 组单图扰动调用已经保存的本机实测输出。无需网络，不能预测新图。
- 使用本机模型时，解压后在 Mac 运行「启动鲜知.command」，Windows 安装 Python 3.12 后运行「启动鲜知.bat」。首次创建环境需要联网安装依赖，安装完成后推理不再需要网络。Windows 启动流程已检查。若系统限制双击脚本，请在本目录使用下列命令。
- 网页地址为 http://127.0.0.1:8765/ ，按 Ctrl+C 停止。端口占用时先检查已有服务，也可在终端指定 PORT。服务只监听本机。模型约 187 MB，不需要 API 密钥。首张图需等待权重加载。
- 从「我的果篮」打开「体验示例果篮」，试着按位置筛选、取出或复查。示例包含近七天 18 条模拟记录，现存 8 批共 17 件，其中 5 件待复查。示例库存独立于个人记录，退出或刷新后不保留试用变更。手机窄屏下也可直接打开「体验示例果篮」。
- 试用 [橙子 2326](https://freshlens.fruit-demo.workers.dev/#photo/2326) 查看模型结果、热力图与扰动；测试照片详情页只读展示，不提供库存操作。要记录库存，可在「我的果篮」上传或拍摄自己的照片，在识别结果对比页核对后确认入库。数量、位置、复查日均来自人工输入，单张图无法判定整批状态。保存时同步记录拍摄缩略图，复查可换照片。最近 100 条操作在浏览器内保存，当前会话最多保留 12 步撤销。支持导出库存和操作明细。
- 「模型评测」可切换三种对照，在漏报数下核对纠正和新增的错误。点击混淆矩阵中腐坏苹果被判成新鲜苹果的 46 张，进入预测档案。拍摄条件页逐项对照弱光、曝光、遮挡和其他扰动。同源泄漏和低秩适配页提供配对实验和秩扫描。
- 手机通过「拍照或选图」调用相机或相册。桌面浏览器需要网站相机权限，拒绝后仍可选文件。单批最多选 12 张。云端照片推理在当前设备运行，库存保存在浏览器，清理站点数据会清除记录。不同设备不共享库存。
- 库存按站点保存在浏览器，离线版和本机服务数据相互独立。请在普通浏览窗口演示。用自己的图片时选 JPG、PNG、WebP，单图最多 12 MB 和 2500 万像素。手机拍摄的 HEIC 请先导出为 JPEG。窄屏布局可在桌面浏览器缩窄窗口演示。本机地址不直接提供局域网共享。

## 启动与核验

进入 FreshLens 目录，建议用独立的 Python 3.11 虚拟环境。Windows 激活命令为 .venv\Scripts\activate.bat，macOS/Linux 使用下面的 source 命令。

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python verify.py
python serve.py
```

verify.py 直接读取两张 CSV，检查分组、标签、混淆矩阵和三项评测指标。它不重新训练。照片核对页对新图实时推理，评测页使用 static/paper.js 中保存的实验记录。若更换设备，浮点精度、图像缩放或后端的差异可能改变临界预测。

## 从头训练

先复制项目备份，训练会替换同名模型与记录。下载 [水果数据集](https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification)，解压后把同时含有 train、test 的一套目录作为 DATA。不要合并压缩包中的两份相同目录。需使用课程的原始文件名。CLIP 原始权重和分词器取自 [OpenAI CLIP](https://huggingface.co/openai/clip-vit-base-patch32)，初次需联网。离线复现可先下载模型到本地，给 features.py 加 --base 本地目录，并将同一目录作为 export_model.py 的位置参数。

```sh
DATA=/path/to/dataset
python train_cnn.py "$DATA"
python features.py "$DATA" --cache cache
python experiment.py "$DATA" cache
python controlled_study.py cache
python controlled_study.py cache --ranks-only
python export_model.py
python background.py "$DATA"
python verify.py
```

features.py 缓存冻结视觉编码器的输出，缓存目录必须和数据顺序、模型及预处理版本相符。改变任一项时换空目录重算。若要更新公开演示样图，可先启动服务，再在另一个终端运行 python examples.py "$DATA"。脚本访问本机默认端口，独立离线 HTML 仍保留原实验快照。

- core.py 定义类别、分组、预处理、指标、CNN 和扰动。实验固定六分类顺序为新鲜苹果、香蕉、橙子，腐坏苹果、香蕉、橙子。
- train_cnn.py 按验证 Macro-F1 保存检查点。features.py 缓存图像特征和固定文本原型。experiment.py 进行低秩微调、三种子消融、泄漏对照、2,000 次按来源组配对重采样。background.py 独立测试浅色背景替换。
- models/vision 为冻结的 CLIP 视觉编码器半精度权重，head.pt 为原投影、文本向量和温度系数，lora.pt 只含两个低秩矩阵，cnn.pt 为三层基线。网页无须加载文本编码器。
- results/split.csv 给出每张图的归属，excluded 仅用于故意重叠的对照。predictions.csv 是测试逐图结果，summary.json 包括三种子均值、总体标准差和组重采样区间。cnn.json 的 history 列依次是轮次、训练损失、训练准确率、验证准确率、验证 Macro-F1。clip.json 各次 history 依次是轮次、损失、验证 Macro-F1。
- 一次主实验用种子 42 和秩 8，重复实验用 42、43、44。不要用含同源图的 99.82% 替换报告中的主结果。

## 果篮照片与测试样图

[果篮照片](https://freshlens.fruit-demo.workers.dev/#photos) 位于「测试照片」页，收录 24 张 Wikimedia Commons 的真实照片，苹果、香蕉、橙子各 8 张。可按品种筛选，也可以只看四种模型意见不同的照片。点击 CLIP + LoRA 的正确数，筛选品种错例。打开绿色盘子中的苹果，可进入独立详情页查看四种模型的类别与分数、CNN 热力图和五种扰动结果。图片署名和许可集中在网页底部的「图片许可」，每张实景照片的详情页也会展示题名、作者和许可；原图链接、许可条款和文件校验值见 [来源清单](results/gallery.json)。实景照片只用于体验，不纳入公开测试集或家庭实拍评测。

「测试照片」页的「测试样图」子标签来自 [Fresh and Rotten Fruits](https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification)的公开测试集（已有 2,698 条测试记录中选出 60 张，六类各 10 张）。两组照片点击后均进入独立详情子页 `#photo/<编号>`，只查看模型结果、热力图与五种扰动效果，不提供库存管理或入库操作。用户上传的照片仍在识别结果对比页 `#scan` 核对品种、外观与数量后确认入库。安装依赖并备好权重后，运行 `python gallery.py` 可用随包照片重新计算新增 54 张图的结果。若要从原始数据集重新选取补充的 30 张测试图，运行 `python gallery.py --dataset "$DATA"`。

## 测试自己的照片

想检查自己的照片时，把照片按类别放进 home 下的六个文件夹，核对类别后运行 `python home_test.py home`。结果保存到 results/home.json。六类齐全时会生成三个模型的得分、识别率、误报率和分类表。不同批次可以分别运行，保存各自的结果。

## 资料

基线参考 [FruitBrainAI](https://github.com/TBO22/FruitBrainAI/blob/main/Classification.py)，用 PyTorch 重写并调整输入尺寸、在线增强和验证划分。演示稿封面和首页横幅为生成的设计插图，见主图说明.txt。网页排版参考 [CSS Design Awards](https://www.cssdesignawards.com/) 的作品展示方式，样式在 static/style.css 中独立编写。测试样图来源与编号见 results/examples.json 和 results/gallery_test.json，背景、热力图和扰动图由本项目程序生成。公开数据与预训练权重保留各自来源的使用条件。

## 检查随包权重

如已下载数据集，在本目录执行 `python check_models.py "$DATA"`。它跳过训练特征缓存，重读 2,698 张测试图，核对每个模型与逐图 CSV 有多少条不同。原测试机器上三个计数均为 0。

## 补充实验与部署

论文的线性探针、100 次匹配对照与八种秩的复现方法见 CONTROL_STUDY.md。全部常规分析采用按文件名分组后的保留测试集。旧的近似配对结果（summary.json 中 clean162、overlap162）没有逐一匹配增强类型，正式论文采用 control_overlap.json。论文源码同级 audit.py 另核对来源等权和决策矩阵。网页的 paper.js 内嵌了本次实测结果快照，不会随重新训练自动改写。变更数据后应先重算结果再更新快照。

「我的果篮」包含「果篮库存」和「出入记录」两个子页面：果篮库存展示库存分布与库存明细，出入记录查看近七天数量变化、变更明细并管理备份；「测试照片」页包含果篮照片和测试样图，前者来自 Wikimedia Commons 的真实照片，后者来自 [Fresh and Rotten Fruits](https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification)的公开测试集，点击后进入独立详情子页只读查看模型结果与扰动。用户上传的照片在识别结果对比页核对后入库。其他页面包括模型评测和预测档案。照片分析使用 CNN、零样本 CLIP、原始及改进版 LoRA。模型评测和预测档案增加冻结表征的线性探针。档案有完整 2,698 条记录，其中 60 张提供图像预览。库存增减均由用户确认。测试图的编号是测试文件的零基索引，实景照片单独从 10001 编号。公开样例调用预先保存的模型输出，用户上传会触发实际计算。

- 本机版调用 PyTorch 原始模型。线上版使用浏览器端的 ONNX Runtime Web。首次上传会下载约 108 MB 量化网络和约 11 MB 的运行时，之后网页内共享同一个推理会话。样例不需要下载模型。
- 四模型版量化图在相同 PIL 输入下，CNN、零样本、原始 LoRA 和改进版分别有 2、137、38、129 张与 PyTorch 参考标签不同，详见 `results/onnx_parity_four.json`。网站评测采用 PyTorch 记录，浏览器上传推理使用量化模型。
- 历史三模型 ONNX 量化图依据原 CNN 的全连接权重反算最后一个卷积块的 Grad-CAM。使用部署图重新推理时，在相同 PIL 输入下相对原结果，三种分类器分别有 2、135、34 张 Top-1 发生变化，详见 results/onnx_parity.json。网页浏览器还会自行解码和缩放，故显示分数可能进一步变化。主实验和网页模型评测表统一采用原 PyTorch 结果。
- 实测网络图片来源、文件哈希和原始 API 分数见 results/external.json。页面实际导入时先用 Canvas 缩小长边超过 960 像素的原图。公网版的三图测试见 results/cloud_smoke.json。外部图只作案例，不并入家庭实拍。浏览器量化版与原始模型的分数略有不同，三张图的首选类别一致。
- 外部测试图的来源为 Wikimedia Commons 的 Red Apple.jpg（Abhijit Tembhekar，CC BY 2.0）、Banana-Single.jpg（Evan-Amos，CC BY-SA 3.0）和 Rotten, moldy and decaying oranges.jpg（Downtowngal，公有领域）。在 FreshLens 下运行 python cloud/get_images.py 后，开着本机服务执行 python test_external.py external 即可核对。
- 云端构建和重新发布说明见 cloud/README.md。另有预构建的 Cloudflare 部署包，可直接用本地 HTTP 服务器运行，不必重新导出模型。
