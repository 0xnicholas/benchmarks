# tokencamp-benchmarks 产品资产与组合约束盘点

> Wayfinder 研究工单 [#2](https://github.com/0xnicholas/benchmarks/issues/2)，父地图 [#1](https://github.com/0xnicholas/benchmarks/issues/1)。
> 本文件是事实清单：只记录带来源的事实，不决定是否纳入统一 Benchmark Family，不做实现设计。
> 事实来源为本地仓库 `/Users/nicholasl/Documents/build-whatever/tokencamp-benchmarks`（GitHub: `0xnicholas/tokencamp-benchmarks`），读取时点 2026-12-20，HEAD = `6c83789`（2026-12-14）。下文引用路径均相对于该仓库根目录。

## 一、产品价值承诺

- **核心价值主张**：衡量"智能资源的两种经济性"——**Token Economics**（每单位花费能买到多少模型能力）与 **Task Economics**（智能转化为已完成工作的效率）。来源：`README.md:5-8`、`GLOSSARY.md`（Token Economics / Task Economics 词条）。
- **Token Economics** 由 **Model Benchmark** 衡量：对能力数据集的单次模型调用，测量质量、成本、速度。来源：`README.md:7`、`GLOSSARY.md`（Model Benchmark）。
- **Task Economics** 由 **Task Benchmark** 衡量：完整 **Task Configuration**（模型 + 提示词/上下文 + 工具 + Agent Loop + 运行时）对任务数据集运行，以确定性 Quality Gate 评分，以 **CPET**（Cost Per Effective Task）计价。来源：`README.md:8`、`GLOSSARY.md`（Task Benchmark / Task Configuration / CPET）。
- **成本立场**：头条成本是客户实际支付的 **Settled Cost**（tokencamp 按请求结算），Computed Cost（用量 × 固定价格表）仅作可复现锚点；理由是"目标问的是客户实际付多少钱"。来源：`docs/adr/0006-economics-engine-cost-accounting.md`、`docs/adr/0004-run-through-tokencamp-api.md`。
- **测量即产品路线的真实性**：所有跑分必须经 tokencamp API（OpenAI 兼容网关），因为"客户付多少钱只有走产品路线才能回答"（类比 OpenRouter 用自有 API 跑自有基准）。来源：`docs/adr/0004-run-through-tokencamp-api.md`。
- **明确的反承诺**（v1 范围内被否决的价值方向）：LLM judge 评分（仅确定性评分，ADR-0005）；跨任务类型聚合声明（ADR-0005、ADR-0006）；人力成本建模（ADR-0006，用户决定移出 v1）；防污染数据集选型（披露而非规避，ADR-0003）；按模型调提示词（post-v1，ADR-0007）。来源：各 ADR 的 "Considered options"。

## 二、目标用户

- 来源中没有专门的目标用户/persona 文档；可从以下承诺反推出的用户相关事实：
- **tokencamp API 的客户**是成本叙事的参照系：报告披露测量路线（"measured through tokencamp vX"），结算数据即客户账单。来源：`docs/adr/0004-run-through-tokencamp-api.md`。
- **tokencamp-www 的 benchmarks 页面**是 Task Economics Report 的渲染方；本仓库交付该页面渲染所依赖的机器可读层（Benchmarks API）。来源：`docs/adr/0008-benchmarks-api-publishing.md`。
- **公开、只读、免认证**：Benchmarks API 面向所有消费者（"the feeds and the www site are public"），拒绝门控访问。来源：`docs/adr/0008-benchmarks-api-publishing.md`（Considered options: Gated access — rejected）。
- **报告的消费者契约**是 `report.json`（Report Payload），`summary.json` 等仅作为证据暴露；消费者只依赖 `report.json`。来源：`docs/adr/0008-benchmarks-api-publishing.md`。

## 三、评估对象

### 3.1 模型矩阵（Model Matrix）

- 九个钉住的矩阵模型，tokencamp catalog id（带日期、禁止滚动别名），跨三个 **Price Tier**（Budget / Standard / Premium）；矩阵外任何模型不运行（"Nothing outside the matrix runs"）。来源：`README.md:40`、`models/matrix.json`、`GLOSSARY.md`（Model Matrix / Price Tier）。
- 矩阵固定于 2026-11-24；禁止虚拟路由模型（`tokencamp/auto`、`forge/*`）。来源：`models/matrix.json`（meta.route）。
- 校准配置（Calibration Configuration）= `zhipu/glm-5.3-flash`（最便宜的 Budget 档、单次调用）。来源：`README.md:40`、`models/matrix.json`、`GLOSSARY.md`。

### 3.2 Model Benchmarks（模型层，4 个）

| id | 数据集 | 规模 | 评分 |
|---|---|---|---|
| `mmlu_pro` | MMLU-Pro test split | 12,032 | 5-shot CoT，精确匹配 |
| `human_eval` | HumanEval | 164 | 无网络沙箱单元测试，pass@k |
| `ifeval` | IFEval | 541 | 25 个约束检查器，四项标准指标 |
| `gpqa_diamond` | GPQA-Diamond（不入库，上游受限） | 198 | 精确匹配 |

来源：`README.md:20-25`。选型依据见 `docs/research/model-benchmark-survey.md`（每类一个：推理 / 代码 / 知识问答 / 指令遵循）。

### 3.3 Task Benchmarks（任务层，4 个任务类型）

| id | 种子数据集 | 规模 | 验证器 |
|---|---|---|---|
| `code_generation_mbpp` | MBPP test split | 500 | `mbpp_unit_tests`（沙箱隐藏测试） |
| `corpus_qa` | DROP dev 分层抽样 | 300 | `drop_em_f1`（DROP 官方 EM/F1 语义移植） |
| `structured_extraction` | ExtractBench 切片 + 自造合成数据 | 100 + 150 | `golden_fields_exact`（确定性字段精确匹配） |
| `agentic_repo_task` | SWE-bench Lite | 300（首份报告 50） | `swebench_test_suite`（F2P+P2P 全过） |

来源：`README.md:29-34`、`datasets/README.md`、`docs/adr/0003-task-dataset-plan.md`、`docs/adr/0005-deterministic-quality-scoring.md`。agentic 类型有两种注册形态：完整 Agent Loop（`agentic_repo_task`，加载首报告 50 实例）与退化单次调用形态（`agentic_repo_task_single_shot`，校准专用，加载全部 300）。来源：`docs/adr/0007-agentic-repo-task-sandbox.md`（#19 amendment）。

### 3.4 Task Configuration 的固定构成

- Agent Loop 为 harness 驱动的固定循环：OpenAI 工具调用协议、5 个工具白名单（`list_files`/`read_file`/`write_file`/`search`/`run_command`）、硬预算（30 turn、单次工具 600s、epoch 1800s、100 次工具调用、无 token 上限）。来源：`docs/adr/0007-agentic-repo-task-sandbox.md`。
- 沙箱：Docker、无网络、无宿主机挂载，SWE-bench 官方按实例 eval 镜像即仓库快照；机器费率单一规格 `docker:4cpu:16gb` @ $0.20/h。来源：`docs/adr/0007-agentic-repo-task-sandbox.md`。

## 四、指标

### 4.1 任务层（Task Economics）

- **Quality Score**（0–1，朝期望结果的进度）与 **Quality Gate**（Score 恰好 1.0 才通过，"有效任务 = 任务真的完成"）是所有任务类型的统一规则。来源：`docs/adr/0005-deterministic-quality-scoring.md`、`GLOSSARY.md`。
- **Task Success Rate**、**Quality**（配置级 = 全部尝试的均分，失败尝试保留部分分）、**Reliability**（实例 = 通过 epoch 比例；配置 = 跨实例均值；默认 3 epochs）。来源：`docs/adr/0005-deterministic-quality-scoring.md`。
- **CPET** = 全部尝试（含失败与重试）的结算总花费 ÷ 有效任务数，是 Task Economics 的头条指标。来源：`GLOSSARY.md`（CPET）、`docs/adr/0006-economics-engine-cost-accounting.md`。
- **Waste Share** = 门败尝试花费 ÷ 总花费，各聚合层级都计算。来源：`GLOSSARY.md`、`docs/adr/0006-economics-engine-cost-accounting.md`。
- 花费模型恰好两个分量：**Token Cost**（含 cache token 语义）+ **Tool Cost**（沙箱计费墙钟 × 固定机器费率）；**Harness Overhead**（验证器执行）排除在 CPET 外但单独披露。来源：`docs/adr/0006-economics-engine-cost-accounting.md`。
- **无跨类型聚合**：不在任务类型之间混合 CPET 或质量（$0.87 抽取与 $28.40 agentic 混合无意义）。来源：`docs/adr/0005-deterministic-quality-scoring.md`、`docs/adr/0006-economics-engine-cost-accounting.md`。
- 钱在四个层级聚合：每配置、每任务类型、每难度档、运行级账本。来源：`docs/adr/0006-economics-engine-cost-accounting.md`。

### 4.2 模型层（Token Economics）

- 测量维度：质量、成本、速度；报告载荷含 value = quality per settled USD，而 `speed` 在 v1 恒为 null（summary 无吞吐数据）。来源：`README.md:7`、`docs/adr/0008-benchmarks-api-publishing.md`（#21 amendment）。
- 运行级分数块 `summary.json.scores`：overall accuracy、per-category accuracy；HumanEval 报 **pass@k**（k = 1, 10, 100，Chen et al. 2021 无偏估计；n < k 时报 null 而非外推）。来源：`docs/adr/0002-run-artifact-schema.md`（2026-11-27 amendment）、`docs/adr/0005-deterministic-quality-scoring.md`（#29 amendment）。
- IFEval 四项标准指标（prompt-strict 为 primaryScore，另含 instruction-strict / prompt-loose / instruction-loose）。来源：`docs/adr/0005-deterministic-quality-scoring.md`（#30 amendment）。
- 模型层无 Quality Gate、无 Effective Task、无 CPET（这些词汇在词汇表中属于任务层）。来源：`docs/adr/0002-run-artifact-schema.md`（2026-11-27 amendment）、`GLOSSARY.md`。

### 4.3 难度（Difficulty）

- 难度由校准跑（Calibration Run）的基线通过率事后推导，三档（hard < ⅓ ≤ medium ≤ ⅔ < easy），是报告属性而非选择门槛；未经校准的实例难度为 null（"不是来自通过率的档位就不是档位"）。来源：`docs/adr/0003-task-dataset-plan.md` 及其 amendments、`GLOSSARY.md`（Difficulty / Baseline Pass Rate / Calibration Run）。

## 五、公开产出

- **Benchmarks API**：公开、只读、免认证的静态 JSON（GitHub Pages 托管），append-only。构成：`/runs.json`（运行索引 + `latest` 指针）、`/runs/<runId>/report.json`（Report Payload，`format_version` 版本化）、`manifest.json` / `summary.json` / `results.jsonl`（公开不可变证据）。来源：`docs/adr/0008-benchmarks-api-publishing.md`、`GLOSSARY.md`（Benchmarks API / Publish Tree / Report Payload）。
- **Publish Tree**：独立分支 `benchmarks-api` 上的 append-only 目录树；已发布证据是可审计的 git 历史，代码分支不带生成产物。来源：`GLOSSARY.md`（Publish Tree）、`docs/adr/0008-benchmarks-api-publishing.md`（#22 amendment）。
- **Task Economics Report**：任务成本排名、效率诊断、优化建议、质量–CPET Pareto 前沿；诊断与建议是机械规则（每个数字可追溯到载荷/证据事实，没有达标时输出空数组，绝不虚构）。来源：`GLOSSARY.md`（Task Economics Report）、`docs/adr/0008-benchmarks-api-publishing.md`（#21 amendment）。
- **Run Artifact**：每次运行产生不可变运行产物（manifest / results.jsonl / summary.json / verifications.jsonl），每个已发布分数链接回证据。来源：`docs/adr/0002-run-artifact-schema.md`、`GLOSSARY.md`（Run Artifact）。
- **默认 origin**：`0xnicholas.github.io/tokencamp-benchmarks/`；自定义 `benchmarks.<tokencamp domain>` 待 tokencamp 域名决策后平移，路径不变。来源：`docs/adr/0008-benchmarks-api-publishing.md`。
- **Dry Run**：`benchmarks-api-dryrun` 草稿分支上以夹具运行演练完整发布路径，不花钱、不触碰公开 API。来源：`README.md:73`、`GLOSSARY.md`（Dry Run）。
- 仓库本体公开，MIT 许可证；README 双语（英/中）。来源：`README.md`、`LICENSE`、`README_cn.md`。

## 六、信任政策

- **确定性评分**：仅确定性验证器，无 LLM judge（v1 硬性约束）。来源：`docs/adr/0005-deterministic-quality-scoring.md`、`docs/research/task-dataset-survey.md`。
- **证据链**：每个已发布分数必须链接回其 Run Artifact；`report.json` 的每个分数带 ⚙/$/⧉ 证据引用。来源：`docs/adr/0002-run-artifact-schema.md`、`docs/adr/0008-benchmarks-api-publishing.md`。
- **append-only 与一次发布**：运行索引只追加不改写；重复发布被拒绝且已发布报告字节不变；写入原子化。来源：`docs/adr/0008-benchmarks-api-publishing.md`（#21 wrap-up amendment）。
- **污染政策：披露而非规避**（"disclose, don't mitigate"）：每个实例与每个数据集带 `contamination` 披露，每个已发布分数与报告必须携带。来源：`docs/adr/0003-task-dataset-plan.md`、`datasets/README.md`。
- **可复现冻结**：数据集派生规则机械化、可重跑，`pins.json` 记录每文件 sha256、来源修订、许可证；再冻结若漂移则响亮失败，禁止覆盖哈希。来源：`datasets/README.md`、`docs/adr/0003-task-dataset-plan.md`。
- **受限数据不入库**：GPQA-Diamond 上游受限，不 vendor，公开仓库只发布分数不发布题目。来源：`README.md:25`、`datasets/README.md`。
- **许可证门槛**：公开仓库内 vendor 的每个数据集许可证必须允许再分发（Apache-2.0 / CC BY-SA 4.0 带署名 / MIT）；Kleister 因无许可证被直接否决。来源：`docs/adr/0003-task-dataset-plan.md`、`datasets/README.md`。
- **null 而非虚构**：难度未校准为 null；pass@k 不足为 null；`speed` 为 null；聚合省略 null 档而非造一个假档。来源：`docs/adr/0003-task-dataset-plan.md`（#26 amendment）、`docs/adr/0005-deterministic-quality-scoring.md`（#29 amendment）、`docs/adr/0008-benchmarks-api-publishing.md`（#21 amendment）。
- **响亮失败**：未知模型/未定价沙箱规格拒绝运行（"没有成本的分数违背目标"）；证据字节不一致拒绝发布；未知 4xx 仍视为系统性错误中止运行。来源：`docs/adr/0006-economics-engine-cost-accounting.md`、`docs/adr/0008-benchmarks-api-publishing.md`、`docs/adr/0002-run-artifact-schema.md`。
- **失败入账**：格式错误/空输出记 0 分、门败、尝试仍计入 Reliability 与 CPET；基础设施失败是失败结果而非丢行（"never drop a row"）。来源：`docs/adr/0005-deterministic-quality-scoring.md`。
- **结算差异披露而非设卡**：settle 缺失时回退 Computed Cost 并打 `settle: "missing"` 标记；部分结算的运行带 `settleCoverage` 披露照常发布（"披露即门槛"）。来源：`docs/adr/0006-economics-engine-cost-accounting.md`、`docs/adr/0008-benchmarks-api-publishing.md`（2026-11-30 amendment）。
- **花费纪律**：跑分花真钱，仅手动 dispatch；`--max-spend-usd` 预算护栏；运行计划（`ci/plan.json`）是人工评审过的文件。来源：`README.md:12`、`docs/adr/0006-economics-engine-cost-accounting.md`、`docs/adr/0008-benchmarks-api-publishing.md`（#22 amendment）。
- **测量路线披露**：速度分包含 tokencamp 路由路径（已披露）；上游厂商是矩阵的披露属性而非适配器。来源：`docs/adr/0004-run-through-tokencamp-api.md`。

## 七、成熟度事实（v1，2026-12）

- **全部基准与 harness 已实现**；质量 CI 每次推送运行。来源：`README.md:12`。
- **发布暂缓（publishing deferred）**：ADR-0008 的 2026-12-01 amendment 记录"未发起任何跑分、未发布任何结果"——无 publish 分支、无 Pages、无已发布树；`benchmarks-api` / `benchmarks-api-dryrun` 分支未创建；`main` 仅本地。发布载荷目前唯一的存在形式是本地夹具树。来源：`README.md:12`、`docs/adr/0008-benchmarks-api-publishing.md`（2026-12-01 amendment）。
- **校准未执行**（运营决定）：仅 corpus Q&A 已校准（75 hard / 47 medium / 178 easy，运行 `calibration.corpus-qa-20261201d`）；其余任务类型难度全 null。来源：`docs/adr/0003-task-dataset-plan.md`（2026-12-01 amendment）。
- **质量/CPET 算术只被夹具与测试锻炼过**，与真实运行数据的首次接触随发布一起推迟（记录为覆盖缺口而非缺陷）。来源：`docs/adr/0008-benchmarks-api-publishing.md`（2026-12-01 amendment）。
- **运营前置未就绪**：Pages、workflow 写权限、`TOKENCAMP_API_KEY` 等刻意未配置；`ci/plan.json` 的 `maxSpendUsd` 是未评审的安全阀；agentic 层未选定 runner。来源：`docs/adr/0008-benchmarks-api-publishing.md`（2026-12-01 amendment）。
- **已知测量注意事项**（披露未修）：epoch 墙钟上限为软上限；并发 8 时 Tool Cost 受宿主竞争影响；工具输出顺序依赖文件系统；arm64 镜像 digest 未钉（需在可达注册表的机器上执行 `datasets:pin-digests`）。来源：`docs/adr/0007-agentic-repo-task-sandbox.md`（#19 wrap-up amendment）。
- **工程纪律事实**：8 份 ADR、均带日期化 amendment 链；冻结数据集 sha256 钉住并由 CI 门禁；DROP/IFEval 验证器为逐字移植并经差分测试（90k+ 用例 / 100% 一致性）；测试套件数百个用例在 wrap-up 时全绿（以各 ADR wrap-up amendment 记录为准）。来源：`docs/adr/`（0002、0005、0007、0008 各 amendment）。

## 八、词汇资产（与统一 Benchmark Family 对齐/冲突的事实）

- **完整领域词汇表**：`GLOSSARY.md` 精确定义约 40 个术语，每个带 "Avoid" 反义词约束；含中英对照（如 Token Economics / Task Economics（任务经济学））。来源：`GLOSSARY.md`。
- **双层架构词汇**：Model Benchmark（单次调用、无 Quality Gate）与 Task Benchmark（完整 Task Configuration）严格分层，两层的聚合永不合并。来源：`GLOSSARY.md`、`docs/adr/0002-run-artifact-schema.md`（2026-11-27 amendment）。
- **值得注意的词汇冲突/保留**：**Task Type** 词条的 Avoid 列表明确包含 "Benchmark family"；**Benchmarks API** 词条注明 "feed" 在 tokencamp-www 词汇中保留给 tokencamp-pro 端点。来源：`GLOSSARY.md`（Task Type / Benchmarks API）。
- **单次调用是退化形态**：single-shot model call 被定义为 Task Configuration 的退化形式（无工具、无循环），两层共享同一领域模型。来源：`GLOSSARY.md`（Task Configuration）。
- **两个仓库治理同构**：tokencamp-benchmarks 的 `AGENTS.md` 同样采用 GitHub issues + triage labels + `GLOSSARY.md` + `docs/adr/` 的 single-context 布局。来源：`AGENTS.md`。

## 九、组合约束事实（支持 / 限制加入统一 Benchmark Family 的客观条件）

以下为事实陈列，不构成纳入建议。

### 支持性事实

1. **词汇与领域模型成熟且自成体系**：约 40 个精确定义术语、双层架构、统一评分规则（gate ⟺ score = 1.0），可直接作为 family 共享词汇的候选输入。来源：`GLOSSARY.md`、`docs/adr/0005-deterministic-quality-scoring.md`。
2. **证据优先的信任机制完整**：分数—证据链、append-only 发布树、披露政策、null 语义、响亮失败——与"统一对外 family"所需的公信力机制同构。来源：第六节全部。
3. **评估对象与指标已覆盖两个层次**（模型能力 / 任务经济性），与 family 可能的多成员形态在概念上兼容。来源：`README.md`、第三、四节。
4. **工程实现完成度高**：全部基准与 harness 已实现、发布路径以夹具端到端验证过。来源：`README.md:12`、`docs/adr/0008-benchmarks-api-publishing.md`（#22 proof amendment）。

### 限制性事实

1. **与 tokencamp API 硬绑定**：每次运行必须经 tokencamp API；成本头条依赖 tokencamp-pro 的按请求结算接口（`GET /v1/generation/{id}`）；矩阵模型 id 是 tokencamp catalog id；"客户实际付多少钱"的价值主张只在这条产品路线上成立。来源：`docs/adr/0004-run-through-tokencamp-api.md`、`docs/adr/0006-economics-engine-cost-accounting.md`、`models/matrix.json`。
2. **公开产出的 origin 与渲染方已定**：Benchmarks API 默认 origin 为 `0xnicholas.github.io/tokencamp-benchmarks/`，Task Economics Report 由 tokencamp-www 渲染；自定义域名悬于 tokencamp 域名决策。来源：`docs/adr/0008-benchmarks-api-publishing.md`。
3. **"矩阵外不运行"**：评估对象封闭在九个钉住模型内；模型层无 Quality Gate/CPET，任务层无 pass@k，两层指标词汇互不通用。来源：`README.md:40`、`GLOSSARY.md`、`docs/adr/0002-run-artifact-schema.md`。
4. **无任何已发布结果**：发布、校准、真实数据接触全部推迟；对外信誉资产目前为零（无任何公开 run）。来源：`docs/adr/0008-benchmarks-api-publishing.md`（2026-12-01 amendment）。
5. **词汇显式保留**："Benchmark family" 是 Task Type 的避免词；"feed" 被 tokencamp-pro 保留——family 命名若复用这些词需协调。来源：`GLOSSARY.md`。
6. **范围否决项即边界**：LLM judge、防污染数据集、跨类型聚合、人力成本、按模型调提示、vendor-direct 对比均被明确否决或推至 post-v1。来源：各 ADR "Considered options"（见第一节末）。

## 附：来源清单

| 文件 | 角色 |
|---|---|
| `README.md` / `README_cn.md` | 产品价值、基准清单、状态声明 |
| `GLOSSARY.md` | 全部领域词汇与 Avoid 约束 |
| `docs/adr/0001`–`0008` | 设计决策与 amendment 链（含推迟/范围决定） |
| `datasets/README.md` | 数据集冻结、派生、许可证、污染披露 |
| `models/matrix.json` | 模型矩阵与校准配置 |
| `docs/research/model-benchmark-survey.md` | 模型层选型依据 |
| `docs/research/task-dataset-survey.md` | 任务层选型依据 |
| `AGENTS.md` | 仓库治理约定 |
