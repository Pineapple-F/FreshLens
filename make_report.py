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
    names={'cnn':'三层 CNN','zero':'零样本 CLIP','lora':'原 LoRA','domain':'外部适配 LoRA'}
    lines=['| 模型 | Macro-F1 | 腐坏召回率 | 正常误报率 |','|---|---:|---:|---:|']
    for k,v in metrics.items():lines.append('| '+names[k]+' | '+' | '.join(f'{100*v[x]:.2f}%' for x in ['macro','recall','fpr'])+' |')
    return '\n'.join(lines)

def main():
    original=load('summary.json');adapt=load('domain_adaptation.json')
    datasets=[load('external_sultana2022.json'),load('external_fruitvision2025.json')]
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

本报告区分原仓库实验记录、本次实际评测、本次轻量训练与尚未完成的验证。数据均为公开来源，没有家庭自采照片。原三模型权重保留，新增适配器可选，默认仍用原始版。

## 1. 背景与需求

家庭成员需要记录水果品种、数量、存放位置和复查情况。系统只识别单一品种照片的可见外观，支持苹果、香蕉、橙子的新鲜/腐坏六分类；数量、入库、取出均由用户确认，不从单图估算整批数量，不判断食用安全或剩余保质期。

## 2. 产品调研

NoWaste 的官方介绍涵盖冰箱、冷冻和储藏室清单、家庭共享、扫码和日期提醒。FoodShiner 官方介绍涵盖库存数量、日期、提醒。FreshLens 的课程重点是把视觉外观分类与人工确认的库存流程结合，同时展示模型对照。现有产品的功能介绍不构成对其视觉模型效果的实测比较。

- [NoWaste 官方产品页](https://www.nowasteapp.com/home/)
- [FoodShiner 官方产品页](https://foodshiner.app/en/)

## 3. 技术路线

专用基线为三层卷积块 CNN。视觉语言路线为 CLIP ViT-B/32，将视觉表示与六条类别文本原型匹配；原 LoRA 冻结编码器，对 768→512 视觉投影作秩 8 更新。它属于投影层低秩适配，没有训练视觉 Transformer 内部注意力，也没有生成式问答。报告应按这一实际实现描述。

本次复用了已有 CNN、零样本与 LoRA 权重，核对原有 2,698 条预测和来源分组。新增批量推理共享视觉编码器，外部评测无需计算 Grad-CAM。新照片仍可返回 CNN 热力图；它不是腐坏区域的标注。

## 4. 数据与评测协议

原公开测试集按原始文件名来源分组，训练、验证、测试来源互不重叠。本次外部数据通过 Project-AgML 的 raw 镜像获取，记录镜像版本、行号、文件 SHA-256、解码像素 SHA-256 和 dHash。镜像字节与 Mendeley 原压缩包的字节一致性没有核实。增强图、其他水果、福尔马林处理类均未纳入。

| 外部来源 | 六类原图行数 | 精确像素去重后 | 许可 |
|---|---:|---:|---|
| Sultana 2022 | {manifest[0]['selected_before_exact_dedup']} | {datasets[0]['n']} | CC BY 4.0 |
| FruitVision 2025 | {manifest[1]['selected_before_exact_dedup']} | {datasets[1]['n']} | CC BY-NC-ND 4.0 |

两个外部来源间精确像素匹配为 {len(cross)} 张。此检查不证明没有近重复或相同实物。原 Kaggle 全量图片未在本机下载，未完成与原训练图片的跨来源像素查重。数据图片、下载缓存和大模型不提交 Git；仓库保存来源清单与数值结果。

## 5. 原实验与外部泛化

### 原公开测试集（原记录复算）
{table({k:original[k]['test'] for k in ['cnn','zero','lora']})}

### Sultana 全量外部集（原模型，本次实测）
{table(datasets[0]['methods'])}

原 LoRA 的正常误报明显增加，表明原公开测试集的高分不能代表新拍摄来源。

## 6. 轻量适配

协议见 [ADAPTATION_PROTOCOL.md](ADAPTATION_PROTOCOL.md)。在训练前，以同类 dHash 距离≤4 的连通组固定划分约 60%/20%/20%。只使用训练部分更新两个矩阵，固定 30 轮、学习率 0.0001、种子 2026；验证集 Macro-F1 选中第 {adapt['chosen_epoch']} 轮。测试分数没有参与轮次选择。新权重保存在 models/lora-domain.pt，原 lora.pt 未覆盖。

### Sultana 保留测试子集（四模型同输入）
{table(adapt['heldout_test'])}

适配显著改善该来源的六分类和正常误报，同时腐坏召回存在取舍。它作为可选版本，不宣称在所有场景优于原版。该表只使用保留测试，不将训练图片混入总分。

### FruitVision 独立来源（本次实测）
{table(datasets[1]['methods'])}

FruitVision 未用于微调或选择轮次。不同来源的结果分别呈现，不混合成一个总分。

![模型表现](figures/generalization.png)

## 7. 网站与部署改进

- 新增识别服务状态、持续加载进度、超时反馈和失败照片重试；重试保留同批成功照片。
- 新增校验后的 JSON 备份/恢复，导入前展示替换范围，恢复可撤销；保留 CSV 导出。
- 本机可在原始版与外部适配版之间切换，新上传结果标记实际版本；保存的演示快照继续用原版本。
- 模型评测新增外部实拍页，分开显示来源、类别计数、三项核心指标及适配保留测试。
- 启动脚本使用可用 Python，不再固定寻找未安装的 3.11；下载模型不依赖 gh，校验发布的 SHA-256。
- 云端生成动态分片清单，不再写死数量；浏览器对分片验大小/哈希，限制并发，失败重试并缓存。构建支持显式选择原始或适配权重。
- 修复 Windows 中文文本编码和离线打包新增脚本遗漏。加入回归测试和 GitHub Actions。

## 8. 验证与复现

本机 Python 3.12.10、PyTorch 2.8.0 CPU。外部结果逐图带文件校验值。执行命令、实测范围和未验证项见 [RUNBOOK.md](RUNBOOK.md)。Python 回归测试、库存校验与前端语法检查通过；静态部署目录和离线单页已生成。测试用临时图验证格式/尺寸限制，实际上传样例验证了原模型推理。

## 9. 限制

移动触屏模拟后续验收已完成，40 项布局检查和核心操作通过，见 [MOBILE_ACCEPTANCE.md](MOBILE_ACCEPTANCE.md)。它不替代物理手机的摄像头、权限弹窗及 iOS Safari 测试。

没有家庭自采集，课程所要求的家庭场景验证仍未补齐，公开市场/田间图片不能改称家庭实拍。近重复分组不能替代实物编号；标签也可能受采集者标准影响。新适配权重尚未在原 Kaggle 测试集重跑，不声称保持原测试精度。量化模型与 PyTorch 可能有输出差异。本次未修改原作者的 Cloudflare 在线站点，推送 Git 分支不会自动更新该站。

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
3. 数据与标签（60 秒）：六类、来源分组、公开测试、两个外部来源、没有家庭自采。
4. CNN 与 CLIP（60 秒）：专用模型、零样本图文匹配、投影层 LoRA，准确说明更新位置。
5. 原实验结果（60 秒）：展示原始三模型比较和混淆矩阵，不只讲准确率。
6. 外部泛化（60 秒）：来源变化导致正常误报，展示两个来源分开的实测表。
7. 轻量适配（75 秒）：先划分，再缓存特征和训练；验证集选轮次；保留测试与独立 FruitVision。
8. 网站演示（90 秒）：启动→上传→核对→入库→出入记录→JSON 备份→外部实拍页。
9. 工程改进（45 秒）：哈希校验、动态分片、重试缓存、Windows 启动与测试。
10. 限制（60 秒）：家庭场景、实物身份、旧测试集新权重未验证、误报与漏报取舍。

数值从 TECHNICAL_REPORT.md 与 results/*.json 引用；不要将公开数据称为自采，也不要把验证集或训练集当测试集。
''',encoding='utf-8')
    print('Written measured report, presentation outline and three chart formats.')

if __name__=='__main__':main()
