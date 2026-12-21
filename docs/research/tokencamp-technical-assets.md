# tokencamp-benchmarks 可复用技术资产盘点

> Wayfinder 研究工单 [#13](https://github.com/0xnicholas/benchmarks/issues/13)，父地图 [#11](https://github.com/0xnicholas/benchmarks/issues/11)。
> 本文件是事实清单：只记录带来源的事实与明确标注的推断，不做复用/新建决定。与 [#2 产品资产盘点](https://github.com/0xnicholas/benchmarks/blob/research/tokencamp-product-assets/docs/research/tokencamp-product-assets.md)互补：#2 覆盖产品承诺与组合角色，本票覆盖实现与运行资产。
> 事实来源为本地仓库 `/Users/nicholasl/Documents/build-whatever/tokencamp-benchmarks`（GitHub: `0xnicholas/tokencamp-benchmarks`），读取时点 2026-12-21，HEAD = `6c83789`（2026-12-14，"Fix the Token Economics Chinese rendering"）。下文引用路径均相对于该仓库根目录，行号对应该提交。
> 术语以 Benchmarks 主仓库 `GLOSSARY.md` 为准；被盘点项目自有 `GLOSSARY.md`（47 个词条）作为词汇输入参考。

## 一、口径、验证与证据等级

- **只读盘点**：未修改被盘点项目任何文件；盘点后 `git status` 干净。未安装依赖（`node_modules` 与 `.cache` 为项目既有），未在交付文档之外产生文件。
- **只读验证**（2026-12-21，本机 Bun 1.1.42，无本地 Docker 镜像）：
  - `bun test`：**697 pass / 13 skip / 0 fail**，710 tests / 60 files / 83,827 expect()，25.7s。13 个 skip 全部是 Docker 门禁的集成测试（需要 `python:3.12-slim` 与 `alpine/git` 本地镜像，自动跳过）。
  - `bun run check`（typecheck + oxlint + oxfmt + `datasets:validate`）：全绿；6 个冻结数据集文件 sha256/计数/许可与 `pins.json` 一致，GPQA 以 fetched-not-vendored 形式钉在 `.cache`。
- **证据等级**：未加标注的条目为**代码事实**（在 HEAD 代码/配置/文档中可直接核到）；**【推断】**为由代码事实得出的工程判断；**【未知】**为本次盘点无法核实、需要运行或外部访问才能确认的事项。
- **总体状态锚点**：项目自述"所有 benchmark 与 harness 已实现；发布暂缓，从未 dispatch、从未发布任何 run"（`README.md:12`；`docs/adr/0008-benchmarks-api-publishing.md` 2026-12-01 暂缓修订；`docs/ci.md:13-18`）。因此下文所有"成熟度"都是**实现与测试层面的成熟度**，不是运行验证层面的成熟度。

## 二、总览：技术栈与规模

| 维度 | 事实 | 来源 |
|---|---|---|
| 语言/运行时 | TypeScript，Bun 专属 API（`Bun.file`/`Bun.spawnSync`/`Bun.argv`），CI 钉 Bun 1.1.42 | `src/core/artifacts.ts:187`、`src/cli.ts:240`、`.github/workflows/quality.yml:25-27` |
| 依赖 | **零运行时依赖**；devDependencies 仅 `@types/bun`、`fflate`、`hyparquet`、`oxfmt`、`oxlint`、`typescript`、`unpdf` | `package.json:23-31` |
| 许可证 | MIT | `LICENSE` |
| 规模 | 非测试 TS 约 240.9k 行，其中约 223.3k 行是 vendored 数据文件（IFEval 的 langdetect profiles 184,471 行、punkt 参数 20,620 行、三个冻结 fixture 18,163 行）；**自有代码约 17.6k 行**；测试 60 文件约 15.4k 行 | `wc -l` 实测 |
| 历史 | 54 个提交，2026-11-21 → 2026-12-14 | `git log` |
| 架构 | 单层：`src/core/`（harness 核心）+ `src/benchmarks/{model,task}/`（8 个 benchmark 实现）+ `scripts/`（数据集冻结/报告/发布/CI）+ `datasets/ models/ prices/ ci/`（冻结资产） | `README.md:77-86` |
| Benchmark 注册表 | 名称键注册表，CLI 启动时注册 4 个模型层 + 5 个任务层 id（agentic 有 loop/single-shot 两形态） | `src/core/registry.ts`、`src/cli.ts:530-548`、`src/benchmarks/model/register.ts` |
| 设计文档 | ADR 0001–0008，含大量按构建票记日的修订（amendments） | `docs/adr/` |

## 三、逐项盘点

### 1. 任务与场景定义（datasets/、schema、pins、冻结管线）

**资产构成**

- 任务层 4 类 5 文件：MBPP test 500、DROP 分层样本 300、结构化抽取 100（ExtractBench）+150（合成）、SWE-bench Lite 300 + 首报告子集 50。模型层 4 项：MMLU-Pro 12,032（+ few-shot.json 钉住资产）、HumanEval 164、IFEval 541、GPQA-Diamond 198（**不入库**，冻结到 gitignored 的 `.cache`）。来源：`datasets/README.md:9-31`、`datasets/pins.json`。
- Task Instance 信封：`id / task_type / seed{name,version,license,source_url} / initial_state / expected_outcome / verifier{name,params} / difficulty / contamination`，JSON Schema 逐类型钉死 verifier 名称与参数（`datasets/schema/task-instance.schema.json:45-105`）；模型层用独立的 model-instance schema（`datasets/README.md:33-47`）。
- 冻结机制：`datasets/pins.json` 记录每文件 sha256、上游 revision、许可、推导规则、canary；`scripts/fetch-datasets.ts`（1,897 行）可重复冻结；`scripts/validate-datasets.ts` 是 CI 门禁（`.github/workflows/quality.yml:36-37`）。
- 难度校准管线：`src/core/difficulty.ts` + `fetch-datasets.ts --difficulty <run-id>`，从校准运行的 `verifications.jsonl` 推导三档层级并就地回写、重新钉 sha256（ADR-0003 校准修订）。

**可复用性**：高。信封设计（Initial State / Expected Outcome / Verifier 指针 / 污染披露）与 tokencamp 完全无关，是现成的**专业任务数据契约**；"冻结文件 + pins + CI 校验"三件套可直接搬到任何新核心成员。种子数据许可证均允许再分发（Apache-2.0 / CC BY-SA 4.0 / MIT，DROP 切片保留 share-alike 义务，`datasets/README.md:101-116`）。

**tokencamp API 耦合**：无。数据资产不引用 tokencamp；仅 `pins.json` 的难度校准记录引用了 tokencamp 矩阵模型 id（`zhipu/glm-5.3-flash`）。

**成熟度**：冻结完成且被 CI 钉住；但只有 corpus Q&A 完成了难度校准（75 hard / 47 medium / 178 easy，`datasets/pins.json:57-62`），其余任务类型 `difficulty` 全 null（operator 决定暂缓校准，ADR-0003 2026-12-01 修订）。已披露的数据缺陷两处：mbpp-test-367 签名自相矛盾（ADR-0003 修订）、ExtractBench 164/1,346 个 golden value 非字面（ADR-0003 #24 wrap-up 修订）。

**依赖限制**：冻结环境网络受限（可达 `github.com` 与 `hf-mirror.com`，不可达 `raw.githubusercontent.com`/`huggingface.co`，`datasets/README.md:128-129`）；GPQA 每次新鲜环境都要网络拉取；SWE-bench **arm64 镜像 digest 未钉（0/300）**，需可达 registry 的主机跑 `datasets:pin-digests`（`datasets/pins.json:226-229`）；DROP 上游只记了 etag，source sha256 为 null（`datasets/pins.json:52-56`）。

**迁移成本**：低。文件与脚本自包含；新增任务类型 = 加 schema 分支 + verifier 指针 + 冻结脚本扩展 + 一个注册实现。

**主要缺口**：难度层级 3/4 任务类型缺失（`byDifficultyTier` 分组对未校准运行整体缺席）；SWE-bench digest 未钉使 Apple Silicon 运行的镜像不可字节级复现（ADR-0007 wrap-up 已记录）。

### 2. 模型与工具接入（`src/core/adapters/tokencamp.ts`、`src/core/matrix.ts`、`src/core/agent/tools.ts`、`src/core/sandbox/tools.ts`）

**资产构成**

- 唯一的 GenerationResolver 实现 `TokencampResolver`（611 行）：OpenAI 兼容 `POST /v1/chat/completions`（`tokencamp.ts:314`），非流式；重试分类 429/408/5xx→transport（指数退避 1s×2 封顶 60s，最多 3 次），其余 4xx→systemic 中止运行（`tokencamp.ts:56-64`）；`context_length_exceeded` 与上游内容过滤（zhipu 敏感词等签名）识别为**实例级结局**而非运行中止（`tokencamp.ts:333-383`）；每次物理调用发 4 段 trace id 头（`X-Tokencamp-Trace`）；成功响应内联拉取 `GET /v1/generation/{id}` 结算记录（`tokencamp.ts:277-294`），settle key = `x-request-id`（`tokencamp.ts:531-539`）。
- 工具协议：OpenAI tools 透传（`src/core/types.ts:23-39`、`tokencamp.ts:486-489`）；5 工具白名单（`list_files/read_file/write_file/search/run_command`）定义与参数解析在 `src/core/agent/tools.ts`，沙箱内执行与 8KB 截尾在 `src/core/sandbox/tools.ts`（201 行）。无效工具调用记为模型结局（零时长计量行），不特判不崩溃（`src/core/agent/loop.ts:291-304`）。
- 模型门禁：矩阵外模型在 CLI 启动即拒（`src/cli.ts:293-298`），虚拟路由 id（`tokencamp/*`、`forge/*`）在 adapter 层再拒一次（`tokencamp.ts:151-159`）。

**可复用性**：中。重试分类、trace 纪律、usage 归一化（OpenAI 兼容 + cache/reasoning 细节，`tokencamp.ts:78-120`）、实例级拒绝分类法，都是任何 OpenAI 兼容网关通用的高质量实现；`GenerationResolver` 接口本身是供应商中立的（`src/core/types.ts:77-92`）。

**tokencamp API 耦合**：**高，但集中**。耦合点全部在这一个文件加 CLI 矩阵门禁：endpoint 路径、`/v1/generation/{id}` 结算形状、env 变量名（`TOKENCAMP_API_KEY/BASE_URL`）、`providerFor()` 硬编码 `"tokencamp"`（`tokencamp.ts:244-246`）。**【推断】**换成其他 OpenAI 兼容端点的改造成本是"一个 611 行文件 + 矩阵门禁放宽"；非 OpenAI 兼容供应商需另写 resolver，但 seam（含 agentic 必需的 `beginAttempt`）已定义清楚。

**成熟度**：结算形状 2026-11-26 实测过一次（ADR-0004/#13 修订）；auth 行为实测（401 on bad keys）。但开发环境网关对 `/v1/chat/completions` 全模型 500，**tools 往返从未在线上驱动过**，只对照网关源码核了 wire 形状（ADR-0007 #19 wrap-up）。

**依赖限制**：需要网关提供 per-request 结算端点才能得到 headline 成本；无流式支持；usage 缓存计费语义是"未经首次集成运行验证的 wire 假设"（ADR-0006 #13 修订原文）。

**迁移成本**：中（见上）。

**主要缺口**：无第二个 resolver（无 vendor-direct 对照路径，ADR-0004 有意延后）；内容过滤识别靠消息正则签名，本质脆弱（代码注释自认"conservative"）；无 streaming/吞吐测量。

### 3. Harness 核心（`src/core/runner.ts`、`attempts.ts`、`artifacts.ts`、`budget.ts`、`errors.ts`、`scores.ts`、`run-id.ts`、`src/cli.ts`）

**资产构成**

- `runBenchmark`（263 行）：实例×epoch 展开、全局+供应商双层信号量并发、resume 跳过已完成单元、预算守门员每单元前检查、中止分类（`AbortRunError` 中止运行；transport/content-filter/context-limit 记为实例结局继续跑），`verifyOutcome` 在每个结局记录后调用（`runner.ts:133-226`）。
- AttemptLedger：单发调用一行、agentic scope 内折叠进一行 `rawCalls`（`attempts.ts:37-60`）。
- RunBudget：实际花费到达 `--max-spend-usd` 即拒新尝试，在途完成；agent loop 在回合间也查（`budget.ts`、`loop.ts:250-255`）。
- CLI：价格表加载→矩阵门禁→sandbox 定价门禁→benchmark `preflight`（如 codegen 先拉 Docker 镜像）→产物库初始化→注册 wiring，全部"花一分钱之前"完成（`cli.ts:308-413`）。

**可复用性**：高。这是供应商中立的核心——runner、ledger、预算、resume 纪律不认识 tokencamp；ADR-0001 记录了它参照 OpenRouter 开源 harness 的结构但自建的决策。

**tokencamp API 耦合**：低。仅 manifest/configHash 的字段命名（`tokencampVersion`、`catalogSnapshotSha256`，`artifacts.ts:104-105`）和 CLI 矩阵门禁。

**成熟度**：实现完整、测试充分（runner/attempts/artifacts/budget 各有专测）；resume 拒绝 configHash 漂移、run-id 形状门禁防路径逃逸都有测试钉住（ADR-0008 #22 wrap-up）。**但没有一次真实完整运行**。

**依赖限制**：Bun 专属 API；单机进程内并发，无分布式执行。

**迁移成本**：低。

**主要缺口**：一次运行 = 一个 benchmark × 一个模型（跨模型组合靠 CI matrix 与发布层，`docs/adr/0008` #21 修订）；epoch 墙钟上限是软上限，可超时约 15 分钟（ADR-0007 #19 wrap-up 记录未修）；loop 的 `finalContent`（模型收尾总结）被接线丢弃（同处，记录未修）；resume 不重验证——验证中途失败的行永远 `verification: null`（ADR-0005 #23 wrap-up 决策）。

### 4. 评分器与 judge（`src/core/verifiers/`、`src/benchmarks/model/`）

**资产构成**

- 任务层 4 个确定性 verifier，统一规则 **Quality Gate ⟺ Score = 1.0**（ADR-0005）：`mbpp_unit_tests`（Docker `python:3.12-slim` 无网逐测试执行，可注入 in-memory runner）、`golden_fields_exact`（纯函数）、`drop_em_f1`（纯函数，逐字移植 allennlp 最终版 `drop_eval.py`，含 numpy 四舍五入与 CPython Unicode 语义对齐，**90k+ 用例对拍零分歧**）、`swebench_test_suite`（纯判定，消费沙箱驱动的 per-test 结果）。入口 `runVerifier` 对坏输出全 total：畸形/空输出 = score 0、gate fail、行不丢（`src/core/verifiers/index.ts:73-104`）。
- 模型层 run-level 评分：MCQ 抽取/打分/选项洗牌（MMLU-Pro 5-shot CoT）、HumanEval pass@k 无偏估计量（n<k 报 null，经 Docker 沙箱 exec）、IFEval 25 个检查器 + 四 canonical 指标（strict/loose，punkt 参数与 55 个 langdetect profiles 作为数据 vendored，种子化 PRNG 替代 canonical 的随机性）。
- **无 LLM judge**——ADR-0005 明确否决，fuzzy 任务 judge 是 fog 条目。

**可复用性**：高。四个 verifier 中三个是纯函数零依赖，可直接抽走；DROP/IFEval 的逐字移植 + 对拍方法学是可复制的评分器工程范式。HumanEval/MBPP 的 Docker 执行层（`docker-code-runner.ts` 189 行）也通用。

**tokencamp API 耦合**：零。

**成熟度**：非常高（差异化测试规模见上；IFEval 对 canonical 评分器 1,080 响应逐指令 100% 一致，ADR-0005 #30 修订）。**【推断】**这是全仓库最成熟、迁移成本最低的资产簇。

**依赖限制**：代码执行类 verifier 需要 Docker CLI；langdetect/punkt 数据文件随代码携带（体积大但纯数据）。

**迁移成本**：低（纯函数）/ 低-中（Docker 执行类）。

**主要缺口**：**没有 LLM judge 或任何非确定性评分通道**——若新核心成员的专业任务无法确定性评分（宪章不禁止 judge，本项目 v1 自我排除），需要新建；IFEval 有三处已披露的与 canonical 的细微分歧（ASCII `\w`、严格 JSON.parse、UTF-16 码元，ADR-0005 #30 修订）。

### 5. 成本采集（`src/core/cost.ts`、`src/core/prices.ts`、`src/core/budget.ts`、`prices/prices.json`）

**资产构成**

- 每 raw call 双成本：`settledCostUsd`（从 `GET /v1/generation/{id}` 结算记录提取，键名容错含 `micro_usd`/嵌套包装，`cost.ts:11-105`）+ `computedCostUsd`（用量 × 钉住价格表）；重试折叠 = rawCalls 求和；`settle` 三态标记（settled/missing/unbilled）（`cost.ts:155-201`）。
- Tool Cost = 计费墙钟 × 钉住机器费率（`docker:4cpu:16gb` @ $0.20/h，`prices/prices.json:66-72`、`prices.ts:253-257`）；沙箱启动与验证执行归为 Harness Overhead，不进 CPET 分子。
- 聚合：CPET = 总花费 ÷ 有效任务（gate 通过的尝试行），Waste Share = gate 失败花费占比，未验证花费单独披露，settle 覆盖率披露（`summary.ts:95-131`）。
- 价格表：git 版本化、逐行 provenance、运行间可重钉、运行中禁漂（resume 拒），sha256 进 manifest（`prices.ts:275-309`）。

**可复用性**：中-高。聚合会计（CPET/waste/settle 覆盖率/null 而非虚构）是**有效工作经济性**的直接实现，供应商中立；价格表机制通用。

**tokencamp API 耦合**：中。headline = tokencamp 客户实付结算这一产品立场深植（ADR-0006）；但提取器对键名容错，且**无结算端点时优雅降级**为 computed + `settle:"missing"` 披露——换供应商后成本模块可用，只是头条口径变成 computed。

**成熟度**：单测充分；实测过一次真实结算形状；**从未在规模上运行过**（没有任何真实 run）。

**依赖限制**：无外部依赖。

**迁移成本**：低-中。

**主要缺口**：**HarnessOverhead 在 schema 与 summary 中存在，但 CLI 从未接线**——`cli.ts:388-408` 初始化 `RunArtifactStore` 时不传 `overhead`，真实运行的 overhead 恒为 0（`artifacts.ts:178-181` 默认值）；无速度/吞吐聚合（行级 `latencyMs` 有，summary 无，导致报告 `speed: null`，ADR-0008 #21 修订）；Tool Cost 受宿主机并发争用影响、跨主机不可比（ADR-0007 #19 wrap-up 记录未修）。

### 6. 证据存储（`src/core/artifacts.ts`、`src/core/run-id.ts`、ADR-0002）

**资产构成**

- 运行目录 `<artifact-dir>/<runId>/`：`manifest.json`（format_version、configHash、configSnapshot、git sha、tokencamp 版本、catalog sha）+ `results.jsonl`（append-only 尝试行，含 rawCalls/成本/difficultyTier/stratum）+ `verifications.jsonl`（append-only 判定流，按 `(instanceId, epoch, attempt)` join）+ `summary.json`（运行结束与 resume 时重写）（`artifacts.ts:147-226`）。
- configHash：canonical JSON（键排序）sha256，覆盖 benchmark/model/温度/params（排除 artifactDir/resumeId）/价格表 ref/git sha/网关版本/catalog 快照；runId 与墙钟不哈希（`artifacts.ts:64-108`）。
- resume：重开同目录、configHash 漂移即拒、重放行与判定、跳过已完成单元；截断末行拒绝而非静默丢弃（`artifacts.ts:129-145,204-214`）。
- run-id 形状门禁 `[A-Za-z0-9][A-Za-z0-9._-]*`，所有接受 run id 的接缝统一断言（ADR-0008 #22 wrap-up）。

**可复用性**：高。append-only JSONL + manifest + configHash + resume 纪律是**可独立核查证据链**的现成地基，完全供应商中立。

**tokencamp API 耦合**：仅 manifest 两个字段的命名。

**成熟度**：实现与测试完整；崩溃安全设计（行 append 先于验证、verifications 独立流）。

**依赖限制**：`Bun.file` API；JSONL 在数据量超出 v1 规模时需换流式 parquet（ADR-0002 自认的已知边界）。

**迁移成本**：低。

**主要缺口**：**不存消息级轨迹**——行里只有 `output`（最终输出/patch）、8KB 工具输出截尾与 raw call 元数据，完整 prompt/响应内容不落盘；宪章把"完整原始轨迹"列为增强项，当前 schema 支持不到（`types.ts:240-262` 的行形状）；summary/manifest 用普通 `writeFile` 覆写（发布侧的 `atomic-write.ts` 只保护 report/runs.json）。

### 7. 结果发布（`src/core/report/`、`scripts/{assemble-report,publish-runs,ci-plan,ci-fixture}.ts`、`.github/workflows/`、`ci/plan.json`）

**资产构成**

- Report Payload（format_version 1）：run 身份 + evidence 相对链接 + taskLayer（Pareto 前沿、成本排序、机械化 diagnosis/suggestions）/ modelLayer（tier badge、quality、value、speed:null）；金额 4dp；大批响亮拒绝规则（`payload.ts` 724 行，ADR-0008 #21 修订）。
- 发布管线：`publish-runs.ts` 复制证据→字节级核对→汇编 `report.json`→原子追加 `runs.json`（`atomic-write.ts`），已索引跳过、证据被改即拒（`publish-runs.ts:1-25`）。
- CI：`quality.yml` 可复用质量门（datasets:validate → check → 拉 Docker fixture → test → actionlint）；`benchmarks.yml` 手动 dispatch（dry-run 默认/publish），`ci/plan.json` 是受评审的运行计划文件，展开成 job matrix；发布树是 append-only 分支（`benchmarks-api`）+ Pages 部署；dry-run 用 fixture 走同一发布路径到 `benchmarks-api-dryrun`。

**可复用性**：中-高。"静态 JSON + append-only 分支 + Pages + dry-run fixture 模式"是零后端的发布架构，对任何 benchmark 产品可复制；payload 的质量-成本前沿与机械化建议规则也可复用。

**tokencamp API 耦合**：中。概念框架是 Token/Task Economics 与 CPET 叙事；默认 origin `0xnicholas.github.io/tokencamp-benchmarks/`；env 变量名 tokencamp 专属。payload schema 本身不含 tokencamp 字段。

**成熟度**：发布链路用 fixture **对真实 git remote 端到端证明过**（三次模拟 dispatch、幂等重放，ADR-0008 #22 proof）；但**从未真实发布**：无 Pages、无发布分支、owner 侧 secrets/权限未配置（有意暂缓）。

**依赖限制**：GitHub Actions + Pages 强绑定；agentic 运行需要大磁盘 Docker runner（`BENCH_MIN_DISK_GB` 默认 100，`benchmarks.yml:173-186`）。

**迁移成本**：中（workflow 与分支模型可搬，payload 概念框架需按新成员的产品叙事调整）。

**主要缺口**：跨 run 组合（矩阵总榜）不在发布层——是"runs index 消费者的责任"（ADR-0008 #21 修订），即**前端/消费端尚未存在**于本仓库（渲染方是 tokencamp-www，属 #2 的产品事实）；`generatedAt` 墙钟使 report.json 非字节可复现；`latest` 指针 = 追加顺序而非日期。

### 8. 数据契约

**资产构成**（汇总上文各契约层，便于决策引用）：

| 契约 | 载体 | 版本化 | 消费者 |
|---|---|---|---|
| Task/Model Instance 信封 | `datasets/schema/*.schema.json` + `src/core/datasets.ts`（权威实现，1,085 行） | pins.json sha256 | harness、冻结/校验脚本 |
| 运行产物 | manifest/results/verifications/summary，`format_version: 1` | manifest/summary 各自 format_version | 报告汇编器、校准回填 |
| Report Payload | `src/core/report/payload.ts`，`REPORT_FORMAT_VERSION = 1`（`payload.ts:13`） | format_version + 整体字面量测试 | 公开 API 消费者 |
| runs 索引 | `runs.json` append-only + `latest` | 同 payload | 同上 |
| 价格表/矩阵/运行计划 | `prices/prices.json`、`models/matrix.json`、`ci/plan.json`，各 `format_version: 1` | git + sha256 | CLI/CI |
| 内部 TS 类型 | `src/core/types.ts`（432 行：Benchmark、GenerationResolver、AttemptRecord、ArtifactAttemptRow、ConfigSnapshot 等） | 编译期 | 全仓库 |

**可复用性/成熟度**：契约纪律是本项目最强的工程资产之一——每份机读文件都有 format_version、响亮拒绝与字节钉住；`Benchmark` 接口（`types.ts:344-410`）把 taskConfiguration/instanceTiers/instanceStrata/verifyOutcome/preflight/runScores 等 seam 定义得很干净，新 benchmark 接入面清晰。

**主要缺口**：summary/manifest 的内部演进自由与 report 的公开稳定之间的边界靠纪律维护，无机器可校验的公开 schema 文件（payload 只有 TS 类型 + 字面量测试）；`configSnapshot.taskConfiguration` 类型为 `unknown`（`types.ts:431`），任务配置无结构化 schema。

### 9. 测试

**资产构成**：60 个测试文件、约 15.4k 行，与自有代码量比约 0.87:1。分层：纯单测（runner/成本/聚合/发布/payload 字面量）、冻结 fixture 对拍（DROP 6000 用例 + 90k 模糊、IFEval 392 punkt/189 分词/85 语种/1,080 响应、HumanEval 164 参考解）、数据集不变量测试（`sandbox/dataset-invariants.test.ts`：300 实例/12 repo/114 django 等钉住计数）、真实 Docker 集成测试（无镜像自动跳过）。

**成熟度**：高。实测 697 pass / 13 skip / 0 fail（本机，2026-12-21）；CI 会拉镜像让 13 个 Docker 集成测试真正执行（`quality.yml:42-50`）。测试文化贯穿 ADR：几乎每个构建票都有 wrap-up 修复记录。

**依赖限制**：Docker 集成测试需本地镜像或 CI；无对真实网关的集成测试（需 secrets，从未有过）。

**迁移成本**：低——测试与实现同仓同栈，随代码一起搬。

**主要缺口**：真实 SWE-bench eval 镜像路径的端到端从未跑过（registry 不可达，ADR-0007 #18/#19）；无真实 run 数据下的聚合/报告验证（ADR-0008 暂缓修订自认的 coverage gap）；无性能/规模测试。

### 10. 文档

**资产构成**：8 份 ADR（0001–0008）含按票记日的详细修订（含否决方案与缺陷复盘）；`README.md` + `README_cn.md`；`GLOSSARY.md`（47 个精确词条）；`datasets/README.md`（冻结规则/许可/再冻结手册）；`docs/ci.md`（运行手册，含 owner 一次性设置清单）；`docs/agents/`（issue tracker/标签/领域文档约定）；`docs/research/`（模型与任务数据集两份调研）。

**成熟度**：异常高——ADR 修订与代码同步演化，缺陷与"记录未修"事项都显式在册，是后续决策最可靠的事实来源。

**迁移成本**：零（Markdown）。**【推断】**ADR 叙事与 tokencamp 语境交织（ADR-0004/0006/0008），复用时需按新成员重写决策记录，但"决策+修订"的文档方法本身可直接沿用。

**主要缺口**：无面向外部贡献者的架构导览（README 之外靠 ADR 自愈）；词汇与本主仓库 GLOSSARY 存在局部冲突（#2 已记录："Benchmark family" 恰是其 Task Type 的避免词、"feed" 被 tokencamp-pro 保留）。

## 四、tokencamp API 耦合总图（替换面由小到大）

| # | 耦合点 | 位置 | 替换性质 |
|---|---|---|---|
| 1 | env 变量名、endpoint 路径、结算端点形状、trace 头、`providerFor` 返回值 | `src/core/adapters/tokencamp.ts` | 换实现：单文件 |
| 2 | 矩阵门禁 + 虚拟路由禁令 | `src/cli.ts:293-298`、`tokencamp.ts:151-159`、`src/core/matrix.ts` | 放宽/换数据源 |
| 3 | manifest/configHash 字段命名（`tokencampVersion`、`catalogSnapshotSha256`） | `src/core/artifacts.ts:104-105,118` | 字段改名 → format_version 演进 |
| 4 | headline 成本 = 客户实付结算的立场 | ADR-0006、`src/core/cost.ts` | 无结算端点时降级为 computed（机制已内置） |
| 5 | 价格表/矩阵内容（9 个 tokencamp catalog id、费率） | `prices/prices.json`、`models/matrix.json` | 数据替换，机制不动 |
| 6 | 发布 origin、报告叙事（Token/Task Economics、CPET） | ADR-0008、`payload.ts` | 概念框架调整 |
| 7 | 运行计划中的 tokencamp 模型排除项（`qwen/qwen3-coder-next` 不可路由） | `ci/plan.json:10,21,32` | 数据替换 |

**【推断】**耦合是"一英里深、一英寸宽"：产品立场深（成本=实付、必须走产品路线），但代码触点集中在 #1–#3，harness 核心、评分器、数据集、沙箱、发布管线均可在不动架构的前提下换供应商。

## 五、跨领域主要缺口与迁移风险

1. **零真实运行**：全部聚合、发布、成本会计只被单测与 fixture 验证；首次接触真实数据的所有风险（结算缺失率、成本量级、耗时、失败分布）未知。这是最大的迁移风险——复用者继承的是"未被运行证明"的资产。
2. **无 LLM judge**：确定性评分之外的模糊专业任务需新建评分通道（ADR-0005 的 fog 条目）。
3. **无消息级轨迹**：证据链止于 output + 截尾，宪章信任基线的"完整原始轨迹"增强项需要 schema 演进。
4. **速度维度缺席**：summary 无吞吐/延迟聚合，报告 speed 恒 null。
5. **校准未竟**：4 个任务类型只有 1 个有难度层级；分层报告规则目前只被合成 fixture 触发。
6. **环境依赖**：Bun + Docker（代码执行类验证）+ 大磁盘 runner（SWE-bench 镜像每实例 ~1–2GB）；arm64 digest 未钉；GPQA 运行时拉取。
7. **已知未修缺陷清单**（各 ADR wrap-up 记录，复用前应逐条复核）：epoch 软上限、`finalContent` 丢弃、resume 不重验证、Tool Cost 宿主机争用、harness overhead 未接线、工具输出顺序文件系统相关。

## 六、对复用 / 改造 / 新建决策的事实输入

**【推断】**按迁移成本与成熟度，资产分三档：

- **可直接复用（低成本、高成熟）**：任务/模型数据集与冻结-pins-校验机制（§1）；确定性评分器与对拍方法（§4）；harness 核心——runner/attempts/artifacts/resume/预算（§3、§6）；沙箱驱动与 agent loop（§2 工具部分）；测试基建与 CI 质量门（§9）；ADR/GLOSSARY 文档方法（§10）。
- **需改造后复用（中成本）**：模型接入层（换 resolver + 放宽矩阵门禁，§2、§4 耦合表 #1–#2）；成本模块的 headline 口径（无结算端点时降级，§5）；报告 payload 与发布叙事（按新成员产品承诺重述，§7）；manifest 字段命名演进（§6）。
- **需要新建**：LLM judge（若任务需要）；消息级轨迹存储；速度/吞吐聚合；跨 run 组合层（矩阵比较的消费者侧，本仓库明确不做）；面向新核心成员场景的发布 origin 与 owner 侧配置。

**对宪章 P0 证据链的覆盖度【推断】**：任务→评分→失败→成本→复核材料 的链路中，任务（§1）、评分（§4）、成本（§5）、证据存储（§6）四层有现成实现且互相对齐（同一 configHash 贯穿）；复核材料层（独立复核流程、复核者工件）**不存在于代码中**——本项目只有"分数→证据行"的机器链，没有"人复核"的工件模型。

## 七、无法核实事项（【未知】）

1. tokencamp 网关 tools 调用的线上行为：开发环境 `/v1/chat/completions` 全模型 500，tools 往返只对照网关源码核对过（ADR-0007 #19 wrap-up）；九个矩阵模型的真实 tool-calling 能力未验证。
2. 真实 SWE-bench eval 镜像拉取与运行路径：registry 在开发/本盘点环境均不可达，13 个 Docker 集成测试在本机全部 skip（CI 拉镜像后应执行，本次未验证 CI 实际结果）。
3. 缓存计费 wire 语义（cache read 是否为 input 子集、cache write 如何计费）：ADR-0006 自认"未经首次集成运行验证"。
4. 真实成本量级与运行时长：`ci/plan.json` 的 `maxSpendUsd`（$5/$150/$100）是"未经评审的安全阀"（`ci/plan.json:3`、ADR-0008 暂缓修订），无实测花费数据。
5. 结算记录在大规模运行下的缺失率与延迟分布：只实测过单次形状。
6. `bun.lockb` 为旧版二进制锁文件格式，Bun ≥1.2 的兼容性未验证（CI 钉 1.1.42，无影响）。
