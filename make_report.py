"""Build human-readable delivery notes and charts from measured result files."""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np

ROOT=Path(__file__).resolve().parent
DOC=ROOT/'docs';DOC.mkdir(exist_ok=True)
FIG=DOC/'figures';FIG.mkdir(exist_ok=True)
def load(name):return json.loads((ROOT/'results'/name).read_text(encoding='utf-8'))
def table(metrics):
    names={'cnn':'三层 CNN','zero':'零样本 CLIP','lora':'原 LoRA','domain':'LoRA 改进版'}
    lines=['| 模型 | 综合得分 | 腐坏识别率 | 正常误报率 |','|---|---:|---:|---:|']
    for k,v in metrics.items():lines.append('| '+names[k]+' | '+' | '.join(f'{100*v[x]:.2f}%' for x in ['macro','recall','fpr'])+' |')
    return '\n'.join(lines)

def main():
    original=load('summary.json');adapt=load('domain_adaptation.json')
    datasets=[load('external_sultana2022.json'),load('external_fruitvision2025.json')]
    home=load('household_scene.json') if (ROOT/'results/household_scene.json').exists() else None
    home_section=''
    if home:
        home_section=f'''### 家庭场景照片（桌面近拍，{home['n']} 张）

从 Sultana 和 FruitVision 中各选 120 张浅色背景的桌面近拍，六类各 40 张。逐页查看照片后去掉成堆陈列和背景细节不清的部分，再按相似程度分组，每组最多取一张。Sultana 只使用原先留出的测试部分，与改进版的训练、选版本照片分开。

{table(home['methods'])}

本组照片来自上面两套数据，作为单独的场景测试列出。原公开测试集、完整来源测试和本组结果分别统计。选图方法、每个来源的结果和照片清单见 [家庭场景照片说明](HOUSEHOLD_SCENES.md)。

'''
        scene_doc=f'''# 家庭场景照片测试

已从两套数据的 5,350 张照片中，按浅色桌面近拍的样图标准选出 {home['n']} 张。Sultana 和 FruitVision 各 120 张，苹果、香蕉、橙子的新鲜与腐坏六类各 40 张。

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

{table(home['methods'])}

### Sultana · 120 张

{table(home['by_source']['sultana2022']['methods'])}

### FruitVision · 120 张

{table(home['by_source']['fruitvision2025']['methods'])}

改进版对正常水果的误判较少，原始 LoRA 认出的腐坏水果更多。以上结果与原公开测试集分开记录，库存操作不参与计算。

## 文件与运行

- [选图规则](../results/household_review_rules.json)
- [240 张照片清单](../results/household_scene_manifest.json)
- [逐图得分与测试结果](../results/household_scene.json)
- [可用表格软件打开的照片清单](../static/household/selection.csv)

原图按类别保存在 `data/household_scene/`，本地照片压缩包为 `tmp/release/FreshLens-household-photos.zip`。仓库内附 12 张网页预览，完整原图可按运行说明下载并筛选。

```powershell
.venv\\Scripts\\python.exe curate_household.py
.venv\\Scripts\\python.exe evaluate_external.py --publish-only
.venv\\Scripts\\python.exe make_report.py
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
'''
        (DOC/'HOUSEHOLD_SCENES.md').write_text(scene_doc,encoding='utf-8')
    manifest=[load('external_data/'+x['dataset']+'.json') for x in datasets]
    cross={r['pixel_sha256'] for r in manifest[0]['records']}&{r['pixel_sha256'] for r in manifest[1]['records']}
    if cross:raise RuntimeError('Cross-source exact duplicates require filtering and reevaluation before publication')
    (ROOT/'results/external_overlap_audit.json').write_text(json.dumps({'exact_pixel_matches_between_external_sources':len(cross),
        'original_kaggle_corpus_checked':False,'physical_specimen_identity_available':False},indent=2),encoding='utf-8')
    plt.rcParams.update({'font.family':'DejaVu Sans','svg.fonttype':'none','pdf.fonttype':42,'axes.spines.top':False,'axes.spines.right':False})
    colors=['#a5afa6','#d79158','#1d6647','#6d82a5']
    fig,axes=plt.subplots(1,3,figsize=(12,3.9),layout='constrained')
    for ax,(title,metrics) in zip(axes,[('Original benchmark',{k:original[k]['test'] for k in ['cnn','zero','lora']}),
                                     ('Sultana held-out split',adapt['heldout_test']),('FruitVision external',datasets[1]['methods'])]):
        tags=list(metrics);values=[metrics[k]['macro']*100 for k in tags]
        ax.bar(np.arange(len(tags)),values,color=colors[:len(tags)],width=.62)
        ax.set_ylim(0,106);ax.set_title(title,fontsize=12,pad=12);ax.set_ylabel('Macro-F1 (%)');ax.set_axisbelow(True);ax.grid(axis='y',alpha=.15)
        ax.set_xticks(range(len(tags)),[{'cnn':'CNN','zero':'Zero-shot','lora':'LoRA','domain':'Adapted'}[k] for k in tags],rotation=20,ha='right')
        for i,v in enumerate(values):ax.text(i,v+2,f'{v:.1f}',ha='center',fontsize=10)
    for ext in ['png','svg','pdf']:fig.savefig(FIG/f'generalization.{ext}',dpi=200,bbox_inches='tight')
    svg=FIG/'generalization.svg'
    svg.write_text('\n'.join(line.rstrip() for line in svg.read_text(encoding='utf-8').splitlines())+'\n',encoding='utf-8')
    plt.close(fig)
    report=f'''# FreshLens 技术报告与交付说明

本报告介绍水果识别、库存管理、照片测试和模型改进。网站可以选择原始版或改进版，默认使用原始版。

## 1. 背景与需求

家庭成员需要记录水果的品种、数量、存放位置和复查情况。用户上传一种水果的照片，查看品种和外观识别结果，核对数量后确认入库。系统支持苹果、香蕉和橙子，各分为新鲜与腐坏两类。

## 2. 产品调研

NoWaste 的官方介绍涵盖冰箱、冷冻和储藏室清单、家庭共享、扫码和日期提醒。FoodShiner 官方介绍涵盖库存数量、日期、提醒。FreshLens 的课程重点是把视觉外观分类与人工确认的库存流程结合，同时展示模型对照。这两款产品的库存功能为本项目的页面设计提供了参考。

- [NoWaste 官方产品页](https://www.nowasteapp.com/home/)
- [FoodShiner 官方产品页](https://foodshiner.app/en/)

## 3. 识别方法

我们比较了三种做法：CNN 直接学习水果图片；CLIP 把图片和六种类别的文字描述进行比较；CLIP + LoRA 在已有模型上训练少量参数，让结果更贴近水果分类。LoRA 的改动位置是图片的投影层。

项目保留了原来的三个模型，并检查了 2,698 张测试照片的结果。多张照片可以一起处理，提高测试速度。识别页面还会用颜色显示 CNN 关注的位置。

## 4. 照片和分类

原测试集按图片来源分组。实拍照片使用 Sultana 和 FruitVision 的苹果、香蕉、橙子六类原图，通过 Project-AgML 下载。照片按来源分别保存，并记录下载版本、类别和文件检查信息。

| 外部来源 | 六类原图行数 | 精确像素去重后 | 许可 |
|---|---:|---:|---|
| Sultana 2022 | {manifest[0]['selected_before_exact_dedup']} | {datasets[0]['n']} | CC BY 4.0 |
| FruitVision 2025 | {manifest[1]['selected_before_exact_dedup']} | {datasets[1]['n']} | CC BY-NC-ND 4.0 |

两组照片检查后没有发现完全相同的图片。仓库保存照片来源、检查记录和每张照片的识别结果；图片和下载缓存保存在本地。

## 5. 原测试和实拍照片测试

综合得分对应课程里的 Macro-F1，腐坏识别率对应腐坏召回率，正常误报率表示正常水果被误判的比例。

### 原公开测试集（原记录复算）
{table({k:original[k]['test'] for k in ['cnn','zero','lora']})}

{home_section}
### Sultana 实拍照片（原始版）
{table(datasets[0]['methods'])}

换成 Sultana 照片后，原 LoRA 把不少正常水果判成了腐坏，因此继续尝试改进训练。

## 6. 模型改进

训练设置见 [ADAPTATION_PROTOCOL.md](ADAPTATION_PROTOCOL.md)。相似的照片放在同一组，再分成训练、检查和测试三份。训练时只调整模型的一小部分，根据检查结果选择版本。改进版保存为 models/lora-domain.pt，原始版继续保留。

### Sultana 测试部分（四种模型使用相同照片）
{table(adapt['heldout_test'])}

改进版的综合得分更高，也减少了对正常水果的误判。原始版认出的腐坏水果更多。网站保留两种版本，方便比较。表中的结果来自专门留出的测试照片。

### FruitVision 实拍照片测试
{table(datasets[1]['methods'])}

FruitVision 照片用来检查训练完成后的效果。两组照片分别列出结果，便于比较。

![模型表现](figures/generalization.png)

## 7. 网站与部署改进

- 新增识别服务状态、持续加载进度、超时反馈和失败照片重试；重试保留同批成功照片。
- 新增校验后的 JSON 备份/恢复，导入前展示替换范围，恢复可撤销；保留 CSV 导出。
- 本机可在原始版与改进版之间切换，新上传结果标记实际版本；保存的演示快照继续用原版本。
- 模型评测新增实拍照片测试页，分开显示来源、类别计数、三项核心指标及适配保留测试。
- 启动脚本使用可用 Python，不再固定寻找未安装的 3.11；下载模型不依赖 gh，校验发布的 SHA-256。
- 云端生成动态分片清单，不再写死数量；浏览器对分片验大小/哈希，限制并发，失败重试并缓存。构建支持显式选择原始或适配权重。
- 修复 Windows 中文文本编码和离线打包新增脚本遗漏。加入回归测试和 GitHub Actions。

## 8. 运行和检查

使用 Python 3.12.10 和 PyTorch 2.8.0 在本机运行。自动检查、库存数据检查和页面脚本检查已通过，网页发布文件和离线页面已经生成。启动方法和操作步骤见 [RUNBOOK.md](RUNBOOK.md)。

## 9. 使用和结果说明

手机尺寸测试已完成，40 项页面检查和主要操作通过，详见 [MOBILE_ACCEPTANCE.md](MOBILE_ACCEPTANCE.md)。测试使用 Chrome 的手机模拟模式。

实拍照片由 Sultana 和 FruitVision 数据集提供，来源和使用条件见下方链接。改进版的结果对应上文列出的照片。手机模拟测试覆盖页面操作，真实设备的相机和系统弹窗可在演示前试用。代码推送后，在线网站需要重新发布才能更新。

## 参考来源

- [Sultana 原数据及许可](https://data.mendeley.com/datasets/bdd69gyhv8/1)，DOI 10.17632/bdd69gyhv8.1
- [Sultana 数据论文](https://doi.org/10.1016/j.dib.2022.108552)
- [FruitVision 原数据及许可](https://data.mendeley.com/datasets/xkbjx8959c/2)，DOI 10.17632/xkbjx8959c.2
- [FruitVision 数据论文](https://doi.org/10.1016/j.dib.2025.111752)
- [Sultana raw 镜像](https://huggingface.co/datasets/Project-AgML/fresh_rotten_fruit_classification)
- [FruitVision raw 镜像](https://huggingface.co/datasets/Project-AgML/FruitVision_quality_classification)
'''
    (DOC/'TECHNICAL_REPORT.md').write_text(report,encoding='utf-8')
    (DOC/'PRESENTATION_OUTLINE.md').write_text('''# 10 分钟课堂汇报提纲

1. 需求与边界（45 秒）：家庭库存和可见外观检查，人工确认数量，不判断食品安全。
2. 产品调研（45 秒）：NoWaste、FoodShiner 的库存路线，与视觉分类展示的区别。
3. 照片和分类（60 秒）：介绍六类水果、原测试集，以及 Sultana 和 FruitVision 两组实拍照片。
4. CNN 与 CLIP（60 秒）：专用模型、零样本图文匹配、投影层 LoRA，准确说明更新位置。
5. 原实验结果（60 秒）：展示原始三模型比较和混淆矩阵，不只讲准确率。
6. 实拍照片测试（60 秒）：展示 240 张家庭桌面近拍的选图方法和结果，再看两套来源完整的测试结果。
7. 模型改进（75 秒）：介绍照片怎么分组、模型怎么训练，以及改进前后的变化。
8. 网站演示（90 秒）：启动→上传→核对→入库→出入记录→JSON 备份→实拍照片测试页。
9. 工程改进（45 秒）：哈希校验、动态分片、重试缓存、Windows 启动与测试。
10. 总结（60 秒）：展示做好的功能、识别结果和后续可以改进的地方。

汇报数字见 TECHNICAL_REPORT.md 和 results/*.json，图片来源见报告末尾。
''',encoding='utf-8')
    print('Written measured report, presentation outline and three chart formats.')

if __name__=='__main__':main()
