# 补充实验复现说明

在 FreshLens 目录运行。先按 README 生成与当前数据顺序一致的特征缓存、模型及主结果。两条命令只写入 results/control_* 文件，不替换部署权重。

```sh
python controlled_study.py cache
python controlled_study.py cache --ranks-only
```

## 线性探针

取 CLIP 视觉编码器末端的 768 维特征，直接训练有偏置的六分类线性层。训练样本、验证集、训练预算和优化设置与 LoRA 投影实验相同。该探针不使用文本原型和原始图像投影。参数数量和初始化方式不同，故不能把两种方法的差距完全归因于文本。结果保存在 control_probe.json 与 control_probe.csv。主对照的差值按“探针减 LoRA”定义。种子 42 的配对自助法以原图来源为单位，抽 1,310 组并保留组内全部版本，重复 2,000 次，对差值取第 2.5 和 97.5 百分位。该区间以两个已训练好的模型为条件。

## 同源重叠

每轮从 1,310 个测试来源中按类别无放回抽取 162 组，数量依类别顺序为 27、28、25、22、38、22。每个目标组随机选一张不在测试目录的增强版本或原图，与独立训练来源中类别及增强方式相同的图片一一配对。独立臂只用后者，重叠臂只用前者。两臂均使用 162 张图片，训练秩 8 的投影增量，并在同一验证集按 Macro-F1 独立选轮次。每轮两臂共享初始化与小批次顺序，不会把同一个测试文件加入训练。

对两臂分别评价同一批目标组、另外 1,148 组、完整测试集。control_pairs.csv 给出训练配对，control_trials.csv 给出逐轮结果，control_overlap.json 汇总 100 次随机抽样和训练（种子 100–199）。delta 表示重叠臂减独立臂。target_minus_other_delta 表示目标组增幅减其余组增幅。ci95_mean 是固定数据集下对随机抽样及训练均值的双侧配对 t 区间，central95_runs 为逐次差值的经验百分位范围。模型共享数据和验证集，均值区间不能衡量跨数据集、跨家庭或真实环境的外推不确定性。训练来源的内容也同时改变，增幅差只用来描述同源样本局部受益的程度。

## 秩扫描与决策几何

control_ranks.json 记录秩 1、2、3、4、5、6、8、16 的三个种子结果，含验证集选中轮次、测试混淆矩阵及奇异值。原四档的验证选中轮次和测试混淆矩阵会与原实验自动核对。各档缩放系数 α/r 固定为 1，参数量为 1,280r。

固定单位文本原型矩阵 T、视觉特征 h、投影 W 和低秩增量 BA。余弦打分向量相对 T(W+BA)h 只多一个六类共享的正因子，对 argmax 没有影响。该脚本还核对把分类器合并为线性矩阵后的逐图首选类别。训练损失和 Softmax 分数仍受这个归一化因子影响。

把六类共同分量减掉也不改变排序。令 H = I − 11ᵀ/6，中心化增量 HTBA 的秩上界为 min(5,r)。这里实测 HT 秩为 5，因此对任意列和为零的 6×768 矩阵 D，取 BA = (HT)⁺D 即可得到 HTBA = D，且 BA 的秩不超过 5。该结论针对六个固定类别的线性决策表达能力，不能据此断言某个秩在有限数据上最优。

复算 r>2 的前两个奇异方向能量占比，可使用以下命令。指标的分母是 HTBA 的 Frobenius 范数平方，不是样本上的分类准确率。

```sh
python - <<'PY'
import json, numpy as np
d = json.load(open("results/control_ranks.json", encoding="utf-8"))
energy = []
for rank, item in d["by_rank"].items():
    if int(rank) <= 2:
        continue
    for trial in item["trials"]:
        s = np.asarray(trial["centered_update_singular_values"])
        energy.append((s[:2]**2).sum() / (s**2).sum())
print(len(energy), np.quantile(energy, [0, .5, 1]))
PY
```
