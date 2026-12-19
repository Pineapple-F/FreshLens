# 家庭场景照片测试

已从两套数据的 5,350 张照片中，按浅色桌面近拍的样图标准选出 240 张。Sultana 和 FruitVision 各 120 张，苹果、香蕉、橙子的新鲜与腐坏六类各 40 张。

## 怎么选

保留桌面、白纸、白布等浅色背景上的单个或少量水果近拍，能看到自然阴影或背景纹理。去掉成堆陈列、背景过亮和明显模糊的照片。相似照片先归为一组，每组最多取一张，固定选图种子为 2026。选图不读取模型预测结果。

Sultana 从原先留出的测试部分取图。把两套数据一起检查相似照片，与改进版训练和选版本照片同组的图片不选。程序根据缩略图的明暗变化比较相似程度，具体设置保存在规则文件中。

这里的场景范围是浅色背景的桌面近拍，照片来源为下方两套公开数据。它们属于已有外部测试照片中的一部分，单独列出场景结果。

## 每类数量

| 类别 | Sultana | FruitVision | 合计 |
|---|---:|---:|---:|
| 新鲜苹果 | 20 | 20 | 40 |
| 新鲜香蕉 | 20 | 20 | 40 |
| 新鲜橙子 | 20 | 20 | 40 |
| 腐坏苹果 | 20 | 20 | 40 |
| 腐坏香蕉 | 20 | 20 | 40 |
| 腐坏橙子 | 20 | 20 | 40 |

## 识别结果

使用现有四种模型重新处理全部 240 张照片，未重新训练。综合得分对应 Macro-F1；腐坏识别率和正常误报率分别按腐坏与正常照片计算。

| 模型 | 综合得分 | 腐坏识别率 | 正常误报率 |
|---|---:|---:|---:|
| 三层 CNN | 21.97% | 70.83% | 74.17% |
| 零样本 CLIP | 66.30% | 69.17% | 22.50% |
| 原 LoRA | 55.17% | 95.00% | 63.33% |
| LoRA 改进版 | 83.81% | 77.50% | 2.50% |

### Sultana · 120 张

| 模型 | 综合得分 | 腐坏识别率 | 正常误报率 |
|---|---:|---:|---:|
| 三层 CNN | 26.32% | 50.00% | 63.33% |
| 零样本 CLIP | 76.29% | 73.33% | 16.67% |
| 原 LoRA | 61.45% | 95.00% | 61.67% |
| LoRA 改进版 | 93.33% | 91.67% | 5.00% |

### FruitVision · 120 张

| 模型 | 综合得分 | 腐坏识别率 | 正常误报率 |
|---|---:|---:|---:|
| 三层 CNN | 16.37% | 91.67% | 85.00% |
| 零样本 CLIP | 54.59% | 65.00% | 28.33% |
| 原 LoRA | 47.06% | 95.00% | 65.00% |
| LoRA 改进版 | 71.64% | 63.33% | 0.00% |

改进版对正常水果的误判较少，原始 LoRA 认出的腐坏水果更多。以上结果与原公开测试集分开记录，库存操作不参与计算。

## 文件与运行

- [选图规则](../results/household_review_rules.json)
- [240 张照片清单](../results/household_scene_manifest.json)
- [逐图得分与测试结果](../results/household_scene.json)
- [可用表格软件打开的照片清单](../static/household/selection.csv)

原图按类别保存在 `data/household_scene/`，本地照片压缩包为 `tmp/release/FreshLens-household-photos.zip`。仓库内附 12 张网页预览，完整原图可按运行说明下载并筛选。

```powershell
.venv\Scripts\python.exe curate_household.py
.venv\Scripts\python.exe evaluate_external.py --publish-only
.venv\Scripts\python.exe make_report.py
```

需要先按 [运行说明](RUNBOOK.md) 下载两套数据。脚本核对原图文件后选图、测试并生成照片压缩包。仅重新选图可加 `--select-only`，仅重新测试可加 `--evaluate-only`。

## 来源与图片许可

- [Sultana 2022](https://data.mendeley.com/datasets/bdd69gyhv8/1)，CC BY 4.0。
- [FruitVision 2025，第 2 版](https://data.mendeley.com/datasets/xkbjx8959c/2)，CC BY-NC-ND 4.0。

原图来源和编号逐张保存在清单中。网页预览按比例缩小，保留完整画面；压缩包内保存原图。

## 页面检查与截图

已检查 6 种页面宽度、12 项布局，确认 12 张预览正常加载、照片清单包含 240 条记录、网页分数与实际结果一致。

- [电脑页面](screenshots/household/01-household-desktop.png)
- [手机页面](screenshots/household/02-household-mobile.png)
- [按来源展开结果](screenshots/household/03-household-sources-mobile.png)
- [页面检查记录](../results/household_acceptance.json)
