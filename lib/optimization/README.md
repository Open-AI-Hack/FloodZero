# FloodZero 风险评分与干预优化集成说明

本模块计算的是 **heuristic priority（启发式规划优先级），不是 calibrated flood probability（经过校准的洪水概率）**。评分与选址完全由确定性代码产生，无网络或 AI 依赖。

## 风险评分

`lib/risk/index.ts` 导出 `scoreSite`、`RISK_WEIGHTS`、`RAINFALL_SEVERITY` 和 `RISK_LEVEL_THRESHOLDS`。

```text
R = 0.35F + 0.25D + 0.25V + 0.15W
F = floodFrequency
D = obstructionScore
V = vulnerabilityScore
W = rainfallSeverity
```

| 配置                    | 值   |
| ----------------------- | ---- |
| floodFrequency 权重     | 0.35 |
| obstructionScore 权重   | 0.25 |
| vulnerabilityScore 权重 | 0.25 |
| rainfallSeverity 权重   | 0.15 |
| moderate                | 35   |
| heavy                   | 70   |
| extreme                 | 100  |

三个站点评分输入均夹取至 `[0, 100]`；`NaN → 0`、`+Infinity → 100`、`-Infinity → 0`。返回对象包含归一化后的三个输入，其他站点字段保留。合法降雨值来自上表；未知场景抛出列有有效值的 `Error`，包括 `"severe"`、`"toString"`、`"__proto__"`，使用 `Object.hasOwn` 验证。

贡献项与总分分别通过 `Math.round(value * 100) / 100` 保留两位小数。总分由**未舍入的贡献之和**舍入，因此显示贡献之和可能与总分略有差异。

阈值作用于舍入后的总分：`low < 40`，`40 ≤ medium < 70`，`high ≥ 70`。

## 优化目标与确定性

`createInterventionPlan` 最大化选中站点的整数价值之和：每个站点价值为 `Math.round(riskScore * 100)`。容量为 `availableCrews * hoursPerCrew`。

相同价值依次优先：

1. 更低的真实总成本。
2. 更低的真实总工时。
3. 更小的已排序 ID 列表字典序，公共前缀相同时较短列表优先。

所有 ID 比较统一使用 JavaScript UTF-16 code-unit 顺序：`a < b ? -1 : a > b ? 1 : 0`，不使用 `localeCompare`，不受 ICU/locale 影响。例如 `10 < 9 < B < _ < a < é`。入口稳定排序后去重；DP 内部反向处理同一字典序，以正确处理零资源、零分站点的列表平局。返回 `selectedSites` 按原始 `riskScore` 降序、ID 升序排序。

输入不被修改。相同有效数据重复运行、唯一 ID 数据重排均得到相同结果；重复 ID 的数据若不同，结果按明确的“保留首次出现”规则随首次出现内容决定。

## 输入验证与 warnings

| 条件                                                      | 行为与警告                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| budget、availableCrews、hoursPerCrew 为 NaN、非有限或负数 | 各自按 0 处理并警告                                         |
| availableCrews 非整数                                     | 保留原值并警告                                              |
| crews × hoursPerCrew 溢出为非有限值                       | capacityHours 按 0 处理并警告                               |
| budget 或容量为 0                                         | 返回无选择计划并警告；即使站点免费或零工时，也不选择        |
| estimatedCost / estimatedHours 为 NaN、非有限或负数       | 排除该站点，记入 excludedSiteIds 并警告，不计入候选风险分母 |
| riskScore 为 NaN 或非有限                                 | 同上；有限负分不会被排除，目标函数自行决定是否选择          |
| cost 或 hours 为 0                                        | 允许，警告数据可疑                                          |
| 重复 ID                                                   | 仅保留第一次出现，并警告；后续副本不重复计入分母            |
| 单站成本或工时超出约束                                    | 不可选，但仍计入候选风险分母；合并为一条带数量的警告        |
| 空列表或没有有效站点                                      | algorithm 为 empty，覆盖率分母为 0 时返回 0                 |

`candidateCount` 为去重、排除无效站点后的数量，包含单站超限者。`excludedSiteIds` 记录无效站点，重复项通过 warnings 说明。未知降雨场景由 `scoreSite` 拒绝；优化器消费已评分站点，不会根据 constraints.rainfallScenario 重新评分。

## 算法、离散化与限制

| 条件                       | 算法                 | 最优性                                                   |
| -------------------------- | -------------------- | -------------------------------------------------------- |
| 无有效站点、零预算或零容量 | empty                | 遵守零资源不选择策略                                     |
| 有效站点 n ≤ 20            | exhaustive           | 对整数价值目标全局最优                                   |
| n > 20 且离散表可容纳      | dynamic-programming  | 对离散问题精确；满足下述整倍数条件才声明真实问题全局最优 |
| 粗化后仍不可容纳           | greedy-approximation | 不保证全局最优，返回 warning                             |

DP 是二维 0/1 knapsack，每个站点最多选择一次：

- 初始 `costUnit = max(1, ceil(budget / 5000))` 美元，`hourUnit = 0.25` 小时。
- `B = floor(budget / costUnit)`，`H = floor(capacity / hourUnit)`。
- 站点消耗为 `ceil(cost / costUnit)`、`ceil(hours / hourUnit)`。向上取整保守地保证真实资源可行，但可能损失本来可行的更好方案。
- `Uint8Array` keep table 限制为 `n * (B + 1) * (H + 1) ≤ 60,000,000` cells。超限时将较大离散维度的单位翻倍，最多 32 次，再超限则回退贪心。
- DP 的 `globallyOptimal` 仅在**每个有效站点**的 cost 和 hours 都是最终单位的精确整数倍时为 true，包含单站超限站点在内。否则为 false，并在 disclaimers 说明只对离散问题精确。该保证针对整数百分之一风险价值目标。
- 贪心按 `value / (cost / budget + hours / capacity)` 降序，比例相同时按规范 ID 顺序；正价值且零资源的比率视为无限大。仅加入可行的正价值站点，`globallyOptimal` 永远为 false。

穷举最坏时间 `O(2^n · n)`，递归及选中索引空间 `O(n)`。DP 核心时间与空间为 `O(n · B · H)`，另有滚动 `Float64Array` 指标表；字典序平局重建每次增加 `O(n log n)`，因此大量平局时总时间上界更高，可达 `O(n² · B · H · log n)`。最终状态回溯为 `O(n · B · H)`。60M 限制只覆盖 keep table（约 60MB），不是整个进程内存上限。贪心排序时间 `O(n log n)`、空间 `O(n)`。

所有选择在返回前重新累加真实成本与工时并核验：仅最终复核使用 `1e-9 * max(1, budget)` / `1e-9 * max(1, capacity)` 容差，以吸收 DP 与规范 ID 顺序求和产生的浮点尾差；搜索阶段没有该容差。超过容差会抛错。聚合结果或两位小数舍入溢出为非有限值也会抛错。

成本、余额、总工时、风险合计和覆盖百分比返回两位小数。容量元数据保留实际归一化容量。显示舍入与复核的真实值可能略有差异；货币单位建议使用可表示的业务精度。

## 覆盖率

```text
candidateRiskScore = 去重后有效候选站点的 riskScore 之和（包含单站超限者）
riskScoreCovered = 已选站点的 riskScore 之和
coveragePercentage = riskScoreCovered / candidateRiskScore * 100
```

分母为 0 时覆盖率为 0。聚合使用原始 riskScore，目标排序使用整数百分之一价值；最后再统一舍入。正常 scoreSite 输出为非负风险分。

`metadata.disclaimers` 始终包含导出的 `COVERAGE_DISCLAIMER`：

> Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.

覆盖率是**候选风险评分被选中的份额**，不代表防止的洪水比例，也不是减灾效果估计。

## 实测性能

环境：Node v24.22.0、macOS arm64、Apple M5。直接使用本仓库已安装 TypeScript 的 `transpileModule` 转译源码，在 Node 内加载运行；不含转译时间。每场景先预热 1 次，再测量 5 次同步函数调用，记录中位数。结果是本机样例测量，不是跨设备性能保证。

| 场景                                 | 预算 / 容量    | 5 次耗时（ms）                         | 中位数   | 结果                     |
| ------------------------------------ | -------------- | -------------------------------------- | -------- | ------------------------ |
| 30 站点 demo                         | $25,000 / 24h  | 106.88, 77.80, 72.17, 66.32, 74.50     | 74.50ms  | 14 站点，$24,811，23.75h |
| 50 个同成本/工时/评分站点（ID 唯一） | $25,000 / 24h  | 57.57, 65.69, 69.84, 71.42, 61.92      | 65.69ms  | 24 站点，$24,000，24h    |
| 60 站点                              | $100,000 / 24h | 291.07, 258.05, 255.22, 259.35, 259.33 | 259.33ms | 16 站点，$33,576，24h    |

三个场景均使用 DP；30/60 站点不满足全部成本整倍数条件，globallyOptimal 为 false；50 站点为 true。30 站点单元测试另有 `<500ms` 断言。50 站点取下方 sample 的 identical=true，60 站点取 sample(60)，预算改为 100000；其余参数保持不变。

## Dias / Akhil 集成

从项目根目录视角导入 `lib/risk` 与 `lib/optimization`（实际相对路径随调用方目录调整）。Dias 的 `lib/ai` 可分别使用 `../risk`、`../optimization`；顶层 `components` 可使用 `../lib/risk`、`../lib/optimization`。无需新的依赖。

```typescript
scoreSite(site: CandidateSite, rainfallScenario: RainfallScenario): ScoredSite
createInterventionPlan(sites: ScoredSite[], constraints: PlanningConstraints): InterventionPlanResult
```

`CandidateSite`、`ScoredSite`、`RainfallScenario` 在 `types/floodzero.ts`。`PlanningConstraints`、`InterventionPlan` 暂在 `lib/optimization/types.ts`，有 TODO 等 Jason 移入共享类型；`InterventionPlanResult`、`OptimizationMetadata` 与 `COVERAGE_DISCLAIMER` 也从 `lib/optimization/index.ts` 重导出。

以下是实际运行的确定性 demo 数据与调用代码，应用内可直接复用：

```typescript
import { scoreSite } from "../risk";
import { createInterventionPlan } from "./index";
import type { PlanningConstraints } from "./index";

function sample(n: number, identical = false) {
  return Array.from({ length: n }, (_, i) =>
    scoreSite(
      {
        id: `demo-${String(i).padStart(2, "0")}`,
        name: `Catch basin ${i}`,
        latitude: 40.7,
        longitude: -73.9,
        neighborhood: "Brooklyn",
        floodFrequency: identical ? 50 : (i * 13) % 101,
        obstructionScore: identical ? 50 : (i * 29) % 101,
        vulnerabilityScore: identical ? 50 : (i * 37) % 101,
        estimatedCost: identical ? 1000 : 500 + ((i * 173) % 3000),
        estimatedHours: identical ? 1 : 1 + (i % 12) * 0.25,
      },
      "extreme",
    ),
  );
}

const constraints: PlanningConstraints = {
  budget: 25000,
  availableCrews: 3,
  hoursPerCrew: 8,
  rainfallScenario: "extreme",
};
const plan = createInterventionPlan(sample(30), constraints);
```

实际输出节选：`selectedSites` 共 14 项，此处只展示前 2 项且省略各站点其余字段；所有总量对应完整的 14 项。

```json
{
  "selectedSites": [
    { "id": "demo-13", "riskScore": 76.55, "estimatedCost": 2749, "estimatedHours": 1.25 },
    { "id": "demo-27", "riskScore": 73.3, "estimatedCost": 2171, "estimatedHours": 1.75 }
  ],
  "totalCost": 24811,
  "budgetRemaining": 189,
  "totalHours": 23.75,
  "riskScoreCovered": 830.35,
  "candidateRiskScore": 1632.8,
  "coveragePercentage": 50.85,
  "warnings": [],
  "metadata": {
    "algorithm": "dynamic-programming",
    "globallyOptimal": false,
    "costUnit": 5,
    "hourUnit": 0.25,
    "capacityHours": 24,
    "candidateCount": 30,
    "excludedSiteIds": [],
    "disclaimers": [
      "Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.",
      "Exact only for the discretized problem; CEIL resource rounding can exclude a better real-valued plan."
    ]
  }
}
```

Dias：AI 只能解释本函数返回的数值和选择；将 warnings、metadata.disclaimers 一并传入解释流程，不能由模型改写评分或选址。

Akhil：降雨变化时先用新场景重新 scoreSite，再 createInterventionPlan；预算或班组变化只需重新优化已评分站点。呈现 warnings、启发式含义、覆盖率免责声明和 globallyOptimal 状态。捕获未知场景 Error，给出输入验证提示；不要把离散精确或贪心结果标成无条件全局最优。

函数不修改输入；返回 selectedSites 中的站点对象仍引用输入对象，调用方若需编辑返回站点，应先复制。
