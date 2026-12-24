# Praxis 对外命名可用性研究

- **检索与快照日期**：2026-12-24（所有 RDAP、USPTO、WIPO、包管理器与 GitHub 查询均在 2026-12-24 完成；域名注册局 RDAP 数据库自身的更新时间戳见原始响应，通常为 2026-12-24T12:28Z–12:30Z）
- **对应票据**：Wayfinder 研究票 #26「核验 Praxis 的对外命名可用性」；前置决策 #15「确定首个核心成员的产品名称」与命名关系 #10
- **已有约束（本研究不改变）**：家族对外名为 **Benchmarks**；首个核心成员产品名为 **Praxis**，组合语境规范全名 **Benchmarks / Praxis**，中文语境保留英文 `Praxis`；定位是为 AI 应用构建者提供**模型选型证据**的完整任务系统评测，初始服务场景为「专业服务 / 跨应用知识工作交付」（含投行、管理咨询、公司法）；`tokencamp-benchmarks` 为独立相关项目。见票据 #26、#15、#10（`https://github.com/0xnicholas/benchmarks/issues/26`、`/issues/15`、`/issues/10`）。
- **研究边界**：只核验名称可用性、重名与混淆风险，不涉及视觉设计、不改动产品语义。**本报告不是商标法律意见，也不是法律 clearance（商标可注册/可用性法律审查）**；注册局与包名结果均为时点快照，可能随时变化。
- **标注约定**：
  - **【官方】**：官方产品页、官方商标公告列表、官方论文摘要或官方仓库 README 直接写明的事实；
  - **【观察】**：从注册局 API（USPTO、WIPO GBD、RDAP）、包管理器 registry API、GitHub REST API 或 HTTP 状态直接读到的记录/状态码；
  - **【推断】**：基于上述证据作出的混淆风险判断与命名建议，不代表任何注册局或第三方法律立场。

---

## 1. 执行摘要与建议

**建议：限定使用（qualified use），并设置首次公开发布前的商标律师 clearance 硬门槛；不推荐裸名「继续使用」，「更换名称（rename）」作为明确备选保留在触发条件中。**

核心理由（详见后文证据）：

1. **裸 `Praxis` 在 AI / 法律 / 评测三个方向都已经高度拥挤，不具备独立裸品牌的干净性：**
   - 法律 AI 已有 YC 公司 **Praxis**（官网 <https://runpraxis.ai/>，YC 官方公司页 <https://www.ycombinator.com/companies/praxis>），为律所提供从线索到收款的全流程 AI agents，直接覆盖法律科技受众；另有 2026-12-08 才注册域名的 **Praxis Agent** 美国法律研究 MCP 服务（<https://praxisai.legal/>）。【官方】【观察】
   - AI 模型与高知名度技术项目同名：**Runway Praxis-1**（27B 开放权重机器人世界动作模型，2026 年 11 月官方研究发布，<https://runwayml.com/research/praxis-1-video-pretraining-to-robot-control>）、**Praxis Proxy / Praxis AI Gateway / Red Hat OpenShift AI Praxis ExtProc**、多个名为 **Praxis AI** 的初创公司，以及 Google 维护的 JAX 神经网络库 **PyPI `praxis`**。【官方】【观察】
   - **已有直接叫 `PRAXIS` 的 benchmark**：ACL Anthology 官方收录的 EMNLP 2026 Findings 论文 **“PRAXIS: A 68-Industry Benchmark for Pragmatic-Form Bias in Suggestion Mining”**（<https://aclanthology.org/2026.findings-emnlp.741/>）及配套 Hugging Face 数据集 `au-hf/praxis`（`pretty_name: PRAXIS`，tag `benchmark`）【官方】；另有一篇 2026 年 2 月公开期刊论文把面向**模型选型与部署决策**的多智能体评测框架命名为 **PRAXIS**（展开为 Production Real-world Agent eXecution Intelligence Suite，<https://ijsrem.com/download/praxis-a-production-benchmarking-framework-for-multi-agent-ai-systems/fulltext.pdf>），用途描述与 Praxis 的模型选型定位高度重叠（但该论文期刊权威性低、未印 DOI、文中所列 GitHub 仓库今日 404，可信度须单独打折，见 §2.1）。【官方】【观察】【推断】
2. **商标空间拥挤且已有异议与排除条款实例：**
   - USPTO 中严格 `wordmark = "PRAXIS"`（忽略大小写）的记录共 **90** 条，其中 **27** 条 `alive`（`alive=true`），其中类号含 IC 009/041/042 的共 **16** 条。【观察】（`https://tmsearch.uspto.gov/`，查询体见附录 A）
   - ETS 持有有效注册 **`PRAXIS`**（US Reg. **4479538** / SN **85340767**，TSDR 状态“The registration has been renewed.”），商品/服务覆盖 IC 009 考试电子出版物、IC 041 标准化测试准备/实施/评分，以及 IC 042 **“administering computer-delivered teacher certification assessments”**；ETS 官网明确把 `PRAXIS®` 列为 Primary Brands（Program/Assessments），`praxis.org` 也在 ETS 名下（名称服务器 `ns2.ets.org`、`ns3.ets.org`）。【官方】【观察】（<https://www.ets.org/legal/trademarks/owned.html>、`https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=85340767`、`https://rdap.publicinterestregistry.org/rdap/domain/praxis.org`）
   - 欧盟与英国已有覆盖 **“AI software”** 的 `PRAXIS` 注册或在途文字标：EUTM `019328633`（图形，Registered，IC 009 “AI software” 等）、EUTM `019341593`（**Word 文字标**，IC 009 “AI software” 等，officeStatus `Appeal pending`）、UK `UK00004352842`（图形，Registered，IC 009 “ai software” 等）。此外马德里国际注册 IR `936197`（Registered，IC 042 计算机与软件设计开发）指定包括德国、法国、意大利、西班牙、葡萄牙在内的多个国家。【观察】（经 WIPO Global Brand Database 官方接口读取）
   - 多起在途 `PRAXIS` 软件/数据标处于**异议（opposed / TTAB opposition）或上诉（appeal）**状态；香港 Polymer IPR Holdings 的 USPTO 申请 SN `98979457`（IC 009/042 数据分析、AI/NLP API 软件）已进入 TTAB 异议程序，且商品描述明确排除了“教师执照/认证测试准备与评分”“医疗病历”“字体”三类在先权利领域——这是 PRAXIS 在软件与测试领域边界需要靠排除条款划界的直接证据。【观察】
   - 组合短语 **`BENCHMARKS PRAXIS`**、**`PRAXIS BENCHMARKS`**、**`RUNPRAXIS`** 在本次 USPTO wordmark 检索中均为 **0** 条结果。【观察】
3. **裸域名和裸包名基本被占，但家族限定的复合名称空间仍然可用：**
   - 已注册：`praxis.com`、`praxis.ai`、`praxis.org`（ETS）、`praxis.io`、`praxis.dev`；家族裸域名 `benchmarks.ai` 已是一个在线 **Directory of AI Benchmarks**（<https://benchmarks.ai/>），`benchmarks.com` 与 `benchmarks.dev` 也已注册。【观察】
   - 未注册（2026-12-24 注册局 RDAP 404）：**`benchmarks-praxis.com`**、`praxis-benchmarks.com`、**`praxis-benchmarks.ai`**、`praxis-benchmarks.org` 等。
   - 已占用的包名/命名空间：PyPI `praxis`（Google）、PyPI **`praxis-ai`**（一个 AI agent CI 评测门禁工具，其说明明确写道因 PyPI 上 `praxis` 已被占用而改用 `praxis-ai`）、PyPI **`praxis-eval`**（机器人策略评测 harness）、PyPI **`benchmarks`**（描述为 **“A library for building agentic benchmarks”**）；npm `praxis`、`praxis-ai`、`benchmarks`；GitHub org `praxis`、`praxis-ai`、`runpraxis`、`benchmarks`；Docker Hub 命名空间 `praxis`、`benchmarks`；Hugging Face handle `praxis`、`praxis-ai`；crates.io `praxis`。【观察】
   - **仍空缺的发布标识**：PyPI / npm 包名 **`benchmarks-praxis`**（均 404）、`praxis-benchmarks`（均 404）；GitHub 仓库 **`0xnicholas/benchmarks-praxis`**（404，项目方自有账号下可直接创建）以及 **`0xnicholas/praxis`**（404）；Docker Hub `praxis-benchmarks`（`/u/` 页 404）；Hugging Face handle `praxis-benchmarks`（404）。【观察】
   - 项目自有的 `0xnicholas/benchmarks` 仓库已经存在并可访问，家族主渠道不依赖新抢注任何第三方组织名。【观察】

**为什么选“限定使用”而不是裸名“继续使用”或立即“更换名称”：**
- 不选裸名继续使用：法律 AI 同场景撞名、EMNLP 2026 LLM benchmark 同名、Runway `Praxis-1` 模型同名，叠加裸包名/裸域名不可得，裸 `Praxis` 无法承担清晰独立的来源识别。【推断】
- 暂保留 `Praxis`（家族限定形式）的合理性：法律 AI `Praxis`（`runpraxis.ai`）做的是律所行政运营（intake、跟单、开票），与“评测第三方模型/agent 完成专业任务并给出模型选型证据”属于相邻而非同一产品类别；ETS `PRAXIS®` 的保护重点在教师执照标准化测试；组合短语 `BENCHMARKS PRAXIS` 在 USPTO 未见记录，复合域名与复合包名仍空缺。因此在家族全名约束、禁用易撞名变体、渠道标识统一和律师 clearance 前提下，保留 #15 的命名具有可行性。【推断】
- 把“更换名称”保留为触发式备选：`Praxis` 在 benchmark 检索词里已不再唯一（EMNLP PRAXIS、多智能体评测 PRAXIS、PraxisMemBench、PraxisBench），商标排他范围预计较窄。如果项目目标包含取得强排他的注册商标，或律师 clearance 发现高风险冲突，应在首次公开发布前改名（此时改名成本最低）。【推断】

---

## 2. 主要产品、AI 项目与 benchmark 重名核验

### 2.1 直接 benchmark / 评测命名冲突（与 Praxis 同处评测语境）

| 名称 | 主体 / 出处与日期 | 覆盖与定位（官方陈述） | 与本产品的冲突点与核验备注 | 来源（访问日期 2026-12-24） |
|---|---|---|---|---|
| **PRAXIS**（PRAXIS: A 68-Industry Benchmark for Pragmatic-Form Bias in Suggestion Mining） | Upadhyay 等，*Findings of EMNLP 2026*（2026-10，Budapest），ACL Anthology ID `2026.findings-emnlp.741` | 英文消费者评论 benchmark，把 suggestion mining 重构为语用形式偏差的测量；174,860 条银色语料（覆盖 68 个行业）、15,000 条人工标注金标集（1,000 条三标注员一致性子集），评估 4 个模型族 | **【官方】直接以 `PRAXIS` 为 LLM 评测 benchmark 名并发表于 ACL 顶会 Findings。** 任务内容（评论建议挖掘）不同于 Praxis 的专业交付评测，但在“PRAXIS benchmark”“Praxis eval”学术与数据集检索中直接争位。配套 HF 数据集 `au-hf/praxis` 的 README 明确写 “Data for PRAXIS: A 68-Industry Benchmark...”，`pretty_name: PRAXIS`、tag 含 `benchmark` | [ACL Anthology 页面](https://aclanthology.org/2026.findings-emnlp.741/)、[DOI](https://doi.org/10.18653/2026.findings-emnlp.741)、[HF 数据卡](https://huggingface.co/datasets/au-hf/praxis)（其 [raw README](https://huggingface.co/datasets/au-hf/praxis/raw/main/README.md) 已抓取核对） |
| **PRAXIS**（展开：**Production Real-world Agent eXecution Intelligence Suite**） | Sandeep Nutakki（独立研究者，西雅图），IJSREM Vol. 10 Issue 2，2026-02（文内标注 Date: January 2026） | 自称“Production Benchmarking Framework for Multi-Agent AI Systems”：500 题（推理 200 / 工具 200 / 协作 100），12 种 agent 配置 × 5 个基础模型，衡量 accuracy-latency-cost Pareto 前沿、冷启动、吞吐等；明确目标是 **model selection, agent configuration, and resource allocation**；§9.2 未来工作含 domain-specific suites (**legal, medical, financial**) | **【官方】名称与“用 benchmark 支持模型选型”用途双重撞车。** 但该来源可信度有明确缺陷：【观察】页脚 `DOI:` 为空、案例公司匿名为 FinCorp、期刊（IJSREM，ISSN 2582-3930）非公认顶级 venue；§9.1 所列仓库 `https://github.com/sandeepnutakki/praxis-bench` 经 GitHub API 于 2026-12-24 返回 **404 Not Found**（不存在、已删除或转私有），所声称的“open-source release”未能核实到公开代码。即使不采信其实验结果，该公开 PDF 已构成名称使用事实 | [IJSREM fulltext PDF](https://ijsrem.com/download/praxis-a-production-benchmarking-framework-for-multi-agent-ai-systems/fulltext.pdf)、[IJSREM 下载页](https://ijsrem.com/download/praxis-a-production-benchmarking-framework-for-multi-agent-ai-systems)、GitHub API `repos/sandeepnutakki/praxis-bench`（404） |
| **PraxisBench** / **PRAXIS: Policy-State Control for Lifecycle Guardrails of Web Agents** | OpenReview 页面 ID `F1PdFGnBPa`（搜索结果显示日期 2026-02-19；第三方论文索引显示为 ICLR 2027 在审稿） | 搜索索引中的 PDF 摘要片段与章节片段显示：讨论 web agent 生命周期 guardrails，含 `PraxisBench`（由 domains、decision-point types、atomic rules 组成的 benchmark），并与“fixed action-level evaluation”比较 | **【部分核验】OpenReview HTML 与 PDF 在本机环境均返回 403 浏览器验证页（见 §7 限制）**，未能直接通读 PDF 全文；以下事实来自搜索引擎抓取的 `openreview.net/pdf?id=F1PdFGnBPa` 原文片段与高校论文索引页交叉印证，证据强度低于直接读取原文。若引用到对外材料，建议主 agent 在普通浏览器复核一次 PDF | [OpenReview PDF URL](https://openreview.net/pdf?id=F1PdFGnBPa)、[OpenReview forum URL](https://openreview.net/forum?id=F1PdFGnBPa) |
| **PRAXIS**（Physical Reasoning, Adaptation, and eXecution In Situ）— A Capability-Factored Dataset and Benchmark for Robot Learning | GitHub 仓库 `Physical-Super-Intelligence/PRAXIS`（创建于 2026-08-31，2026-09-21 最后 push） | README 称其为面向 General Physical Intelligence 的独立 benchmark，评估 embodied agents 的认知、空间、记忆、交互恢复、规划与 agentic 决策能力；20 个任务族、policy 与 world model 两个 track、10+ 能力轴、排行榜与反事实配对 | **【官方】机器人/具身智能评测领域已有名为 `PRAXIS` 的独立 benchmark 项目。** 当前 GitHub star 数为 0，公开影响力尚小，但占用了机器人学习评测语境中的 `PRAXIS` 项目名 | [GitHub 仓库](https://github.com/Physical-Super-Intelligence/PRAXIS)（README 经 GitHub API 核对）、[README 所列项目页](https://physical-agi.github.io/PRAXIS/)（FetchURL 返回空正文，未直接渲染） |
| **praxis-eval**（PyPI 包与 Python 评测框架） | Chaoqi Liu；PyPI 首传 `2026-05-22T19:44:25Z`，最新版本 `0.2.0`（上传于 `2026-10-30`）；GitHub `Chaoqi-LIU/praxis-eval`（11 stars） | 独立的机器人策略评测包：`pip install praxis-eval`，`from praxis_eval import EvalConfig, evaluate`；内置 LIBERO、RoboCasa、RoboMimic、MetaWorld、SimplerEnv、MS-HAB 等 benchmark 套件 | **【观察】PyPI 包名 `praxis-eval` 与 import 名 `praxis_eval` 已被占用且用途就是 evaluation framework。** 复数形式 `praxis-evals` 虽在 PyPI/npm 显示 404，但与 `praxis-eval` 仅差一个 `s`，不建议采用 | [PyPI JSON](https://pypi.org/pypi/praxis-eval/json)、[PyPI 项目页](https://pypi.org/project/praxis-eval/)、[官方文档](https://chaoqi-liu.com/praxis-eval/)、[GitHub](https://github.com/Chaoqi-LIU/praxis-eval) |
| **praxis-bench**（CLI 命令）与 **Praxis Benchmarks**（仓库标题） | GitHub `praxis-proxy/benchmarks`（其组织 `praxis-proxy` 维护 AI/cloud-native 代理） | README 标题 “Praxis Benchmarks”；`praxis-bench` 是对 Praxis 代理做负载压测并生成对比报告的共享性能测试工具，子命令含 `praxis-bench`、`praxis-bench visualize`、`praxis-bench compare` | **【官方】`Praxis Benchmarks` 作为仓库标题、`praxis-bench` 作为工具命令已被使用。** 即使 npm/PyPI 上 `praxis-bench` 包名当前 404，选用该名字会与本项目（performance/压测 benchmark vs 专业任务质量 benchmark）产生直接含义混淆；另外 GitHub 上有其 fork `jordigilh/praxis-benchmarks`（API 确认 `fork: true`） | [praxis-proxy/benchmarks](https://github.com/praxis-proxy/benchmarks)、[jordigilh/praxis-benchmarks](https://github.com/jordigilh/praxis-benchmarks) |
| **PraxisMemBench** | GitHub `QMMMS/PraxisMemBench`（创建 2026-10-20）；HF 数据集 `QMMMS/PraxisMemBench`（422 downloads） | 面向持久个人助手的 harness-based benchmark，评估 personal memory 与 procedural memory 管理，含 daily-life 与 work trajectories、Tool/Memory QA/Artifact 任务 | 名称不是纯 `Praxis`，但前缀和主题（助手在任务中的程序性记忆与经验应用）接近，会在长名搜索中相邻 | [GitHub](https://github.com/QMMMS/PraxisMemBench)、[HF 数据集 API 检索](https://huggingface.co/api/datasets?search=praxis&limit=20) |
| Corsac 目录中的 **“Praxis AI benchmark and evals / Praxis”** 条目 | 第三方研究目录 Corsac（页面标注 Company facts · 2026-11-30） | 页面标题 `Praxis AI benchmark and evals - Corsac`，正文说明 “Praxis sells AI agents that handle administrative work for law firms...”，官方网址写 `runpraxis.ai`，并映射 3 个工作流（Inquiry handoff accuracy、Lawyer approval coverage、Invoice payment status） | **【观察】这是第三方为法律 AI 公司 Praxis 建立的目录/评测条目，不是该公司自命名的 benchmark。** 但它说明：在法律 AI 评测目录中，关键词 `Praxis` 已经指向一家被评测的律所 AI 厂商。第三方目录的事实陈述（公司功能、官网）已与 `runpraxis.ai` 官网核对一致 | [Corsac 条目](https://corsac.ai/evals/praxis) |

### 2.2 AI 产品、模型与研究代号重名

| 名称 | 主体与官方域名 | 官方核验到的产品/项目内容 | 与 Praxis 的接近程度 | 来源（访问日期 2026-12-24） |
|---|---|---|---|---|
| **Praxis（律所运营 AI agents）** | YC 公司 **Praxis**（YC 官方页；官网 <https://runpraxis.ai/>；GitHub org `runpraxis` 显示名 `Praxis`） | 官网 H1：**“Your law firm runs autonomously. From first inquiry to paid invoice.”** 模块 Intake / Onboarding / Matter / Billing；“Praxis does the work around the client, so your team can stay on the law”，律师做 reviewer。YC 页写明 AI agents run law firm operations、地点 San Francisco、Team size 2、early access 指向 `runpraxis.ai/waitlist` | **高（法律行业与 AI agent 场景交叉）。** 对方做律所行政运营而非专业交付评测，但都会触达法律科技购买者；我们的公司法场景与对方的律所客户生态高度重叠。RDAP 显示 `runpraxis.ai` 注册于 `2026-08-27`（远早于本报告） | [官网](https://runpraxis.ai/)、[YC 官方公司页](https://www.ycombinator.com/companies/praxis)、[GitHub org](https://github.com/runpraxis)、[RDAP](https://rdap.identitydigital.services/rdap/domain/runpraxis.ai) |
| **Praxis Agent（美国法律研究 MCP）** | 官网 <https://praxisai.legal/> | 面向 AI agents 和律师的法律研究 agent / 远程 MCP server，工具含 `ask_praxis`、`search_case_law`、citation `Cite check`、匿名化 `genericize` 等；按答案付费（$29/月、$79/月等套餐） | **高（法律 AI agent 同名，且名字直接是 Praxis Agent）。** RDAP 显示 `praxisai.legal` 注册于 **`2026-12-08`**（上线很新，仍在早期） | [官网](https://praxisai.legal/)、[RDAP](https://rdap.identitydigital.services/rdap/domain/praxisai.legal) |
| **Runway Praxis-1** | Runway 官方研究页、官方 GitHub `runwayml/praxis-1-oss`、HF `runwayml` | 2026 年 11 月发布的技术报告与开源权重模型：`Praxis-1` 为 27B 参数开放权重 world action model（由视频预训练转向机器人控制），在 NVIDIA RoboLab-120 榜单的 world action model / 开源机器人基础模型类别居首（自报 46.2%）；HF 有 `runwayml/praxis-1-*` 权重及 `runwayml/praxis-1-eval`（“Praxis-1 evaluation sets”，191 downloads）；NVIDIA NeMo Automodel 仓库也有 `praxis-1-libero` 教程 | **高（AI 圈模型名与版本号冲突）。** 若我们把版本或子集命名为 `Praxis-1`，将直接撞上 Runway 模型版本名；“Praxis eval”搜索结果还会混入 Praxis-1 的评测数据集 | [Runway 官方技术报告](https://runwayml.com/research/praxis-1-video-pretraining-to-robot-control)、[GitHub](https://github.com/runwayml/praxis-1-oss)、[arXiv](https://arxiv.org/abs/2612.04352)（见 §10 来源说明）、HF API 检索 |
| **Praxis AI（制造业推理 agents）** | YC 公司 **Praxis AI**（`praxis-tech.ai`；YC 页 `ycombinator.com/companies/praxis-ai`） | YC 官方页：Founded 2024，Batch **Fall 2024**，Status Active，Location New York；做制造业 reasoning agents / 工程 copilot，预测与预防机器故障 | 中。名称为 “Praxis AI”，`praxis-tech.ai` 域名已注册（2024-03-20），但行业为制造运维 | [YC 官方公司页](https://www.ycombinator.com/companies/praxis-ai)、[RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-tech.ai) |
| **Praxis AI（Human-First Digital Twins / 企业 agent）** | <https://praxis-ai.com/>（`praxis-ai.com`） | 官网展示 Digital Twins、focused agents、IP Vault、Praxis Shield、Praxis Superbrain；示例含法律数字人 **LawQi**、Professional Services 场景与教育者工作 agent，自称服务 180+ 组织、覆盖 3 个国家 | 中。直接名称为 “Praxis AI”，且触及法律与专业服务 agent；其 `praxis-ai.com` 域名 2022 年已注册 | [官网](https://praxis-ai.com/)、[RDAP](https://rdap.verisign.com/com/v1/domain/praxis-ai.com) |
| **Praxis Agents OS** | <https://www.praxis-agents.ai/>（`praxis-agents.ai`） | 企业 AI agents 操作系统（官网自称 Open-Source Operating System for Governed AI Agents / AI Agents for Your Business，在用户自己的云环境跨工具运行 agents） | 中。名字 `Praxis Agents` 与 AI agent 执行平台直接相关 | [官网](https://www.praxis-agents.ai/)、[RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-agents.ai) |
| **Praxis Solutions / KAIA（金融分析 AI）** | <https://www.praxissolutions.com/kaia/> | 官方页与官方新闻稿显示：Praxis Solutions 面向 wealth and asset managers 提供咨询、定制软件与 AI 服务，工具 KAIA（Kapital AI Analyst）被描述为 “AI-Powered Investment Analysis”、“It does the work that a junior investment analyst would do” | 中（金融/投资分析知识工作邻近）。**核验限制**：`praxissolutions.com` 在本环境直连 FetchURL 失败，信息来自其官方域名页面的检索摘要与 PR Newswire 发布稿标题/正文片段 | [官方 KAIA 页](https://www.praxissolutions.com/kaia/)、[官方新闻页](https://www.praxissolutions.com/news/introducing-kaia-ai-powered-financial-analysts)、[PR Newswire 稿](https://www.prnewswire.com/news-releases/introducing-kaia-praxis-solutions-unveils-ai-powered-financial-analysts-for-wealth-and-asset-managers-302326912.html) |
| **Praxis Proxy / Praxis AI Gateway / Praxis ExtProc** | GitHub `praxis-proxy/praxis`、`praxis-proxy/ai`；OpenDataHub `opendatahub-io/praxis-extproc`；Red Hat OpenShift AI 文档 | `praxis-proxy/praxis` 描述 “AI and cloud-native proxy server and framework”（135 stars）；`praxis-proxy/ai` 为 “AI Gateway”；`opendatahub-io/praxis-extproc` README 确认其为运行 Praxis 管线的 Envoy External Processor server；Red Hat OpenShift AI 3.6 官方文档有 “Praxis ExtProc for Models-as-a-Service” 章节与容器镜像 `rhoai/odh-praxis-extproc-rhel9` | 中（AI 开发者基础设施命名冲突）。Red Hat 文档页与 Red Hat Catalog 直连分别返回 403/未取正文，功能描述由 GitHub 官方仓库 README 与 Red Hat 官方文档搜索摘要、Catalog 页面标题交叉确认 | [praxis-proxy/praxis](https://github.com/praxis-proxy/praxis)、[praxis-proxy/ai](https://github.com/praxis-proxy/ai)、[opendatahub-io/praxis-extproc](https://github.com/opendatahub-io/praxis-extproc)、[Red Hat 文档页](https://docs.redhat.com/documentation/red_hat_openshift_ai/3.6/configure-praxis_extproc_for_models_as_a_service)、[Red Hat Catalog](https://catalog.redhat.com/en/software/containers/rhoai/odh-praxis-extproc-rhel9/6a9a80a3f534d599dc436d49) |
| **Google Praxis（PyPI / GitHub）** | PyPI `praxis`、`github.com/google/praxis` | PyPI `praxis`（`info.summary`: “Functionalities such as a layers for building neural networks in Jax.”，`author`: PAX team，邮箱 `pax-dev@google.com`）；GitHub 仓库 200 stars | 直接阻断 Python 生态裸包名 `praxis`；搜索 “Praxis” 在开发者群体中大量指向 Google JAX 库 | [PyPI JSON](https://pypi.org/pypi/praxis/json)、[GitHub](https://github.com/google/praxis) |
| 学术缩写 **PRAXIS / Praxis-VLM / PRAXIST** | arXiv 2511.22074、arXiv 2605.23169、arXiv 2512.22113、arXiv 2503.16965、GitHub `sapientinc/PRAXIST` | 多个 agent/AI 研究使用 PRAXIS 缩写：① 2511.22074 的 **PRAXIS = Procedural Recall for Agents with eXperiences Indexed by State**（LLM agent 程序记忆检索机制，在 REAL web browsing benchmark 上评估，ICLR 2026 MemAgents Workshop / WWW '26 workshop）；② 2605.23169 的生物研究 agent 框架 PRAXIS（用 case distillation 与可验证流程）；③ 2512.22113 的 PRAXIS 云故障根因分析 agent 编排器（DSN 2026 接收，摘要还提到正在整理 RCA benchmark）；④ Praxis-VLM 视觉决策模型；⑤ `sapientinc/PRAXIST`（3,646 stars，autonomous research system） | 中（研究文献缩写密集）。读者在论文与 GitHub 中搜索 `PRAXIS agent` 会得到多个不同对象 | [arXiv:2511.22074](https://arxiv.org/abs/2511.22074)、[arXiv:2605.23169](https://arxiv.org/abs/2605.23169)、[arXiv:2512.22113](https://arxiv.org/abs/2512.22113)、[arXiv:2503.16965](https://arxiv.org/html/2503.16965v2)、[sapientinc/PRAXIST](https://github.com/sapientinc/PRAXIST) |

### 2.3 非 AI 但高知名度的同名品牌（影响大众联想与商标边界）

| 品牌 | 官方证据 | 影响 | 来源（2026-12-24 访问） |
|---|---|---|---|
| **ETS Praxis / PRAXIS®（教师认证考试系列）** | ETS 官方商标页将 `PRAXIS®` 列在 **Primary Brands — Program/Assessments**，`THE PRAXIS SERIES®` 列为 **Assessments/Tests**；ETS 官方考试站 <https://praxis.ets.org/>。`praxis.org` 的 RDAP 名称服务器为 `ns2.ets.org`、`ns3.ets.org`，访问 `https://praxis.org` 时服务端最终 Location 指向 `https://www.ets.org:443/praxis/`（返回 HTTP 421 的响应中已暴露 ETS 域名跳转目标） | 大众语境中 `Praxis` 的最强单一品牌联想就是“标准化考试/测评”。我们做的是 AI benchmark，虽有区别但同属测试评估语义，需重点防范联想混淆与商标近似判断（见 §3.1） | [ETS 官方商标列表](https://www.ets.org/legal/trademarks/owned.html)、[ETS Praxis 官方站](https://praxis.ets.org/)、[praxis.org RDAP](https://rdap.publicinterestregistry.org/rdap/domain/praxis.org) |
| **Praxis Precision Medicines（CNS 生物医药）** | 官网 <https://praxismedicines.com/> 活跃（官网新闻标题含 “Announces Inducement Grants Under Nasdaq Listing Rule 5635(c)(4)”，确认 Nasdaq 上市身份）；WIPO 中持有 EUTM `019282946`（IC 042）与 Madrid IR `1749751`（IC 042） | 医药行业跨类共存，但说明 `PRAXIS` 单词商标已被多家大型企业持有 | [官网](https://praxismedicines.com/) |
| **Praxis EMR（医疗病历软件）** | 官网 `praxisemr.com`（可访问，含 “Praxis Agents: Intelligent Messaging” 页面标题）；USPTO Reg. **2944969**（SN `78226025`）IC 009 “MEDICAL COMPUTER SOFTWARE FOR USE BY PHYSICIANS IN CHARTING MEDICAL REPORTS”，权利人 INFOR*MED MEDICAL INFORMATION SYSTEMS INC.（AKA Praxis EMR） | 在 IC 009 软件类持有早期注册（2005 年注册）的 `PRAXIS` 所有者之一；其他软件申请的排除条款专门绕开 medical charting | [官网](https://www.praxisemr.com/intelligent-messaging.html)、[USPTO TSDR](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=78226025) |

---

## 3. 商标检索结果（注册局一手数据，非法律 clearance）

### 3.1 USPTO（美国）

**数据源与查询口径（2026-12-24 查询）：**
- 官方搜索入口：<https://tmsearch.uspto.gov/>。其前端官方配置文件 `https://tmsearch.uspto.gov/configuration.json` 指向后端 `serviceUrlSearchElastic`（配置值为 `https://tmsearch.uspto.gov/prod-stage-v1-0-0/`，本研究同时在 `https://tmsearch.uspto.gov/prod-v1-0-0/tmsearch` 上执行了查询，两者均返回同一结构的数据）。
- 该接口是 USPTO 网页应用自用的未公开文档内部 JSON 接口（非正式公开 API），返回 Elasticsearch 风格信封 `{hits: {totalValue, hits: [{id, source}]}}`。
- 单件案卷官方详情通过 USPTO 官方 TSDR 代理 URL 复核：`https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=<SN>`（返回 `metadata.wordmark`、`caseStatus`、`statusDate`、`registrationNumber`、`classes[].goodsAndServices`，无需 API key 即可读取，本研究已逐件调用核对下表重点案卷）。

**精确数量（查询体见附录 A.1）：**
- 对索引字段 `wordmark` 做 term 匹配 `praxis`（小写 token）：共 **264** 条（含多词标与连字符标）。
- 在其中筛选 `wordmark` 去空格后大写恰等于 `PRAXIS`：**90** 条记录；其中 `alive = true` 的 **27** 条。
- 27 条 alive 精确 `PRAXIS` 中，`internationalClass` 与 `IC 009` / `IC 041` / `IC 042` 有交集的 **16** 条（其中也有类号重叠但商品无关的记录，例如 Reg. 1605064 只是 art gallery services）。
- 精确短语查询（`query_string` `"..."`，`default_field: wordmark`）：**`"BENCHMARKS PRAXIS"` → 0**；**`"PRAXIS BENCHMARKS"` → 0**；**`"RUNPRAXIS"` → 0**（`totalValue = 0`）。

**27 条 alive 精确 `PRAXIS` 中最相关的记录（重点案卷均经 TSDR 代理复核原文）：**

| 序列号 (SN) / 注册号 (Reg.) | 权利人 | 状态（官方 TSDR `caseStatus` / `alive`） | 相关 Nice 类与商品/服务摘录（原文摘录） | 与本产品的关联（【推断】） | 官方记录 URL |
|---|---|---|---|---|---|
| SN **85340767** / Reg. **4479538** | **Educational Testing Service (ETS)** | `The registration has been renewed.`（`alive: true`，2014-02-11 注册） | IC 009: 可下载测试报名表、练习卷、学习指南等电子出版物；IC 041: **“Standardized testing services, namely, preparing, administering and scoring of standardized tests; information in the field of training and educational testing for teacher certification requirements.”**；IC 042: **“Information services in the field of state teacher certification requirements; administering computer-delivered teacher certification assessments.”** | **最重要的一件在先注册。** 它同时覆盖测试/评分（IC 41）和计算机化测评实施（IC 42），并非仅限纸质考试。虽然服务对象是人类教师资格而非 AI 模型，但 IC 42 的“测评管理/评分”与我们 benchmark 评估在功能措辞上有接近面，必须由商标律师判断 | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=85340767) |
| SN **98242068**（无注册号） | Educational Testing Service (ETS) | **Abandoned**（`statusDate` 2026-06-01；`caseStatus`: “Abandoned because no Statement of Use or Extension Request timely filed after Notice of Allowance was issued.”） | 曾申请 IC 009（测试电子出版物）、IC 016（印刷测试材料）、IC 041（标准化测试）、IC 042 等 | **反证提醒**：不能用“ETS 的某件 PRAXIS 申请 abandoned”来推断 Praxis 可用——真正有效且已续展的是 Reg. 4479538，以及下条 `THE PRAXIS SERIES` | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=98242068) |
| SN **77635168**（`THE PRAXIS SERIES`，非纯 PRAXIS 但属 ETS 主商标家族） | Educational Testing Service (ETS) | `alive: true`（USPTO 搜索记录） | IC 042: **“Providing temporary use of non-downloadable on-line software for the administration of a series of examinations for teacher licensure and teacher certification”**；另含 IC 009 电子出版物等 | ETS 对“在线考试管理软件”也有注册商标覆盖 | 在 [USPTO 搜索](https://tmsearch.uspto.gov/) 以 SN 77635168 查询 |
| SN **78226025** / Reg. **2944969** | INFOR*MED MEDICAL INFORMATION SYSTEMS INC.（AKA Praxis EMR） | Registered，`alive: true`（2005-04-26 注册） | IC 009: `MEDICAL COMPUTER SOFTWARE FOR USE BY PHYSICIANS IN CHARTING MEDICAL REPORTS` | IC 009 软件类在先注册，商品限医疗病历软件 | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=78226025) |
| SN **98979457**（无注册号） | Polymer IPR Holdings Limited（中国香港） | `alive: true`（statusCode 801）；TSDR `caseStatus`: **“Opposition papers have been filed with the Trademark Trial and Appeal Board.”**（TTAB 异议中） | IC 009/038/042（基于 44(e)）：含统计分析、投资组合分析、数据建模、数据集，以及 IC 042 **“providing online non-downloadable computer software for use as an application programming interface (API) for use in the fields of artificial intelligence, natural language processing ... machine learning ...”**；所有商品/服务均附排除：*“None of the aforementioned being in the fields of test preparation, test information and test scoring for teacher licensure, teacher certification, medical charting, or printing type fonts.”* | **极有价值的边界证据**：① 宽泛软件/AI API 口径的 PRAXIS 申请正遭第三方异议；② 申请人主动排除了教师测试、医疗病历与字体软件，对应 ETS、Praxis EMR、Heidelberger/Monotype 的在先领域 | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=98979457) |
| SN **98551250**（无注册号） | Polymer IPR Holdings Limited | `alive: true`（statusCode 801，在审） | IC 016/035/036/041：含金融集体投资风险分析、压力测试、组合分析教育工作坊等（同样带上述排除条款） | 若未来服务场景表述延伸到金融分析培训/测试服务，需一并评估 | 在 [USPTO 搜索](https://tmsearch.uspto.gov/) 以 SN 98551250 查询 |
| SN **99912076**（无注册号） | Praxis Dental, Inc. | `alive: true`（statusCode 641，2026-06-29 申请，在审） | IC 042: **“Software as a service (SAAS) services featuring software for search engine optimization management, workflow coordination, task organization, and business productivity.”** | 2026 年新申请的 IC 042 工作流/任务组织 SaaS 标，说明裸 `PRAXIS` 的 SaaS 申请仍在不断出现 | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99912076) |
| SN **73760587** / Reg. 1605064、SN **78589317** / Reg. 3111545、SN **77669429** / Reg. 3748583、SN **88637309** / Reg. 6046591、SN **86205261** / Reg. 4714857 等 | Heidelberger Druckmaschinen AG（3111545，IC 009 字体软件）、其他墨西哥/个人企业等 | `alive: true`（statusCode 700/701，已注册） | IC 009 字体生成/显示/打印软件（3111545）、IC 042 软硬件设计开发（3748583、6046591）等 | 证明 IC 009/042 已存在多件不同行业的有效 `PRAXIS` 注册，不能假定我们能以裸 `PRAXIS` 垄断软件类名称 | 例：[SN 78589317 TSDR](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=78589317)、[SN 77669429 TSDR](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=77669429) |

**与 AI / 软件相近的复合（非精确 `PRAXIS`）alive 词标（在同次 264 条 token 结果中筛选，并经 TSDR 核对状态）：**

| 词标 | SN | 类号 | 状态（TSDR / 搜索记录） | 商品/服务要点（TSDR 原文摘录） | 来源 |
|---|---|---|---|---|---|
| **PRAXIS AI** | `99159999` | IC 042 | Suspended（`Application remains suspended.`，`alive: true`） | “Artificial intelligence as a service (AIAAS) featuring software using artificial intelligence for analyzing data and interacting with humans.” | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99159999) |
| **PRAXIS ROBOTICS** | `50125066` | IC 009, 010 | New application awaiting assignment（`alive: true`；申请人为 Clearpath IP Holdings, Inc.） | IC 009: 用于运行和控制机器人的 AI 录制/下载软件 | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=50125066) |
| **PRAXIS INTELLIGENCE** | `50002091` | IC 009, 042 | `alive: true` | IC 009: 用于无人机、车辆与机器的 AI 视觉感知与决策模型软件等 | 在 [USPTO 搜索](https://tmsearch.uspto.gov/) 查 SN 50002091 |
| **ZYTER PRAXIS** | `99743256` | IC 042 | Office action suspension（`alive: true`） | **“SaaS ... featuring software for a vertical AI execution system for regulated enterprises ... AI orchestration ... human review ... outcome measurement”**（含金融、医疗、保险等受监管行业的 AI 执行、测量） | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99743256) |
| **PRAXIS APPLICATIONS** | `50137880` | IC 042 | New application awaiting assignment（`alive: true`） | “SaaS services featuring software using artificial intelligence (AI) for Training simulators.” | [TSDR JSON](https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=50137880) |

**对法律 AI `Praxis`（`runpraxis.ai`）商标状态的核查结论：**
- 本次 USPTO wordmark 检索中：`RUNPRAXIS` 为 **0**；27 条 alive 精确 `PRAXIS` 的权利人中**没有**任何一家显然对应 `runpraxis.ai` 律所运营 AI 公司（已逐一查看 27 条 `ownerFullText`）。【观察】
- **边界**：① 对方可能以其他法人主体、创始人个人名义或以图形+文字组合（wordmark 字段不完全等于 PRAXIS）申请而未被我方筛选条件捕获；② 美国商标权利可源于商业使用（普通法 rights）而不要求注册。`runpraxis.ai` 官网已公开展示客户证言、YC 背书并招募早期客户，因此**不能因其未见 USPTO 记录就假定对方无商标权利**——【推断】法律场景中的普通法混淆风险仍需律师做使用在先与声誉检索。

**家族词 `BENCHMARKS` 的 USPTO 情况：**
- 对 `wordmark` 做 term 匹配 `benchmarks` 共 **84** 条；其中 `alive = true` 且 `wordmark` 恰为 `BENCHMARKS` 或 `BENCHMARK` 的仅 **2** 条，且两者词标都是 `BENCHMARKS`：SN `73767285`（Registrant: Center for Creative Leadership，IC 041 领导力发展/管理培训）与 SN `78573227`（IC 035 工作条件与员工激励商业调查研究）。【观察】
- 【推断】没有查到 IC 009/042 直接针对 benchmark 软件/模型评测的活 `BENCHMARKS` 精确标，说明 `Benchmarks` 用作 benchmark 家族名时商标显著性偏弱（接近行业通用/描述词）——这降低了家族词本身的单一来源独占性预期，但不改变 `Benchmarks / Praxis` 作为组合标识降低混淆的作用。

### 3.2 欧盟（EUIPO）、英国（UKIPO）与马德里国际注册（WIPO GBD 数据）

**数据源与访问说明：**
- EUIPO `api.euipo.europa.eu` 需要开发者 OAuth client credentials（本环境无凭据），`euipo.europa.eu/eSearch/` 与 TMview（`tmdn.org/tmview`）从本环境直连超时/SSL EOF；UK IPO 的 `trademarks.ipo.gov.uk/ipo-tmtext` 返回 403 Service Captcha。
- 因此改用 **WIPO Global Brand Database（官方）** 的网页前端接口读取官方局数据：公开入口 <https://branddb.wipo.int/en/similarname>，后端 `POST https://api.gbd.globaldb.prd.web1.wipo.int/search`、`GET https://api.gbd.globaldb.prd.web1.wipo.int/docsidx`、`GET https://api.gbd.globaldb.prd.web1.wipo.int/doc`（访问日期均为 2026-12-24）。
- 记录深链格式为 `https://branddb.wipo.int/en/similarname/brand/<ST13>`（已在浏览器/HTTP 测试中确认返回 200 应用页面；在普通浏览器打开时 WIPO 可能要求先完成页面自带的 Altcha 人机验证）。下表同时附 EUIPO eSearch 的官方记录深链作为交叉查阅入口（**EUIPO 原生页面本次未直连抓取，记录内容均以 WIPO GBD 返回字段为准**）。

**筛选口径与精确数量：**
- 检索条件：`brandName`（strategy `Exact`）= `PRAXIS`，加 `office`（strategy `any_of`）分别为 `EM`（欧盟知识产权局）、`WO`（WIPO 马德里国际注册）、`GB`（英国）。
- 在返回记录中筛选 `brandName` 数组首元素去空格后大写恰为 `PRAXIS`，且 `/docsidx` 的 `status` 字段为 `Registered` 或 `Pending`：
  - **EM（EUTM）：11** 条，其中 Nice 类号含 009/041/042 的 **6** 条；
  - **WO（马德里 IR）：4** 条，其中与 009/041/042 有交集的 **4** 条；
  - **GB（英国）：15** 条，其中与 009/041/042 有交集的 **4** 条。
- 注意：summary `status = Pending` 的一部分记录，在 `/doc` 的 `officeStatus` 中显示为 `Appeal pending` 或 `Application opposed`（已在下表用 `officeStatus` 原值标注，说明它们仍在争议程序中而非已核准注册）。

| 注册局 / ST13 | 申请号 / 注册号 | 标志形式与权利人 | 状态（`/doc` 的 `officeStatus`）与申请日 | 相关 Nice 类与商品/服务（英文原文摘录） | 官方记录深链（WIPO GBD） |
|---|---|---|---|---|---|
| EUIPO（EM）<br>`EM500000019328633` | `019328633` / `019328633` | Figurative（图形，含 PRAXIS 字样）<br>Praxis Medicine Europe AB | `Registered`<br>2026-03-11 | IC 009: **“AI software \| Collaboration software platforms [software] \| Computer programs for ... searching online databases ... Computer search engine software ...”** | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000019328633)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/019328633) |
| EUIPO（EM）<br>`EM500000019341593` | `019341593` | **Word（纯文字标）**<br>Praxis Medicine Europe AB | **`Appeal pending`**（summary 显示 `Pending`）<br>2026-04-01 | IC 009: **“AI software \| Collaboration software platforms [software]”**、数据库检索、搜索引擎软件等 | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000019341593)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/019341593) |
| EUIPO（EM）<br>`EM500000019217456` | `019217456` | Figurative<br>**PRAXIS TECH LTD** | **`Application opposed`**（summary 显示 `Pending`）<br>2025-07-14 | IC 009: 电子设备大类，其中含 **“Testing and quality control equipment”**（排除物理门禁、楼宇对讲、安防摄像头等硬件类商品）；IC 042: **“IT services”、“Science and technology services”、“Testing, authentication and quality control”**（同样附安防类排除） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000019217456)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/019217456) |
| EUIPO（EM）<br>`EM500000002505576` | `002505576` / `002505576` | Word<br>Niels Kramp | `Registered`<br>2001-12-18 | IC 041/042（与 IC 035）但明确限定在牙科、牙医与医疗健康服务：如教育、培训（仅限牙科/医疗）、医疗服务与牙科相关的 legal services | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000002505576)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/002505576) |
| EUIPO（EM）<br>`EM500000004041968` | `004041968` / `004041968` | Word<br>Monotype GmbH | `Registered`<br>2004-09-24 | IC 009（与 IC 016）：Typefaces, fonts and type designs recorded on computer/digital media（字体软件/数据） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000004041968)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/004041968) |
| EUIPO（EM）<br>`EM500000019282946` | `019282946` / `019282946` | Figurative<br>Praxis Precision Medicines, Inc. | `Registered`<br>2025-11-27（注册日 2025-12-12，到期日 2035-11-27） | IC 042：神经与中枢神经系统疾病研发、药品研发咨询、医药与神经领域医学科研信息服务 | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/EM500000019282946)、[EUIPO 交叉链接](https://euipo.europa.eu/eSearch/#details/trademarks/019282946) |
| WIPO 马德里 IR<br>`WO500000000936197` | IR **`936197`** | Figurative<br>INVOLYS SA | `Registered`<br>2007-06-19 | IC 042: “scientific and technological services and research and design relating thereto \| industrial analysis and research services \| **design and development of computers and software**”<br>指定国（`designatedCountries`）：`OA, TN, DE, DZ, EG, ES, FR, IT, PT`（含德国、西班牙、法国、意大利、葡萄牙等欧盟成员国及 OAPI 多国） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/WO500000000936197)、[Madrid Monitor 检索入口](https://www3.wipo.int/madrid/monitor/en/) |
| WIPO 马德里 IR<br>`WO500000001106414` | IR **`1106414`** | Figurative<br>STA GRUPA, akciju sabiedrība | `Registered`<br>2011-12-09 | IC 009（与 IC 035）：视频/图像处理软件等（安防/图像分析向）；指定国 `RU, UA` | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/WO500000001106414) |
| WIPO 马德里 IR<br>`WO500000001354266` | IR **`1354266`** | Figurative<br>SENSE FOR MONEY PTE LTD | `Registered`<br>2016-11-23 | IC 041（与 IC 028, 035）：金融教育、实操培训、教学工作坊等；指定国 `EM, IN, PH, TR, VN` | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/WO500000001354266) |
| WIPO 马德里 IR<br>`WO500000001749751` | IR **`1749751`** | Figurative<br>Praxis Precision Medicines, Inc. | `Registered`<br>2023-08-02 | IC 042（与 EUTM `019282946` 同权利人的神经/药物研发方向；本条未单独展开全部语种商品原文） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/WO500000001749751) |
| 英国（GB）<br>`GB50UK00004352842` | `UK00004352842` | Figurative<br>Praxis Medicine Europe AB | `Registered`<br>2026-03-11 | IC 009: **“ai software \| collaboration software platforms [software]”**、数据库与搜索软件等 | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/GB50UK00004352842) |
| 英国（GB）<br>`GB50UK00004367972` | `UK00004367972` | **Word**<br>Praxis Medicine Europe AB | **`Opposed`**（summary 显示 `Pending`）<br>2026-04-01 | IC 009: **“ai software”**、协作平台软件、搜索软件等（与 EUTM `019341593` 同一申请人的对应申请，正遭异议） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/GB50UK00004367972) |
| 英国（GB）<br>`GB50UK00003663749` | `UK00003663749` / `UK00003663749` | Figurative<br>Natlabs Ltd | `Registered`<br>2021-07-02 | IC 009: “software \| collaboration software platforms [software] \| bioinformatics software ... training software ... office software” 等 | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/GB50UK00003663749) |
| 英国（GB）<br>`GB50UK00904041968` | `UK00904041968` | Word<br>Monotype GmbH | `Registered`<br>2004-09-24 | IC 009, 016（字体相关记录，本条未单独展开商品原文） | [WIPO GBD](https://branddb.wipo.int/en/similarname/brand/GB50UK00904041968) |

**WIPO GBD 侧的重要交叉观察（【观察】+【推断】）：**
1. **EUTM / UK 已有明确含“AI software”的注册标与在途纯文字标**：`019328633` 与 `UK00004352842`（图形组合标）已注册；纯文字标 `019341593`（EUTM）与 `UK00004367972`（UK）正在上诉/异议程序中。它们覆盖的“AI software”非常宽泛——AI 软件本身正是我们评测对象所运行的领域，虽则“评测软件”与“法律/协作 AI 软件”是否构成类似商品/服务需律师按 Nice 分类相似性（CF similarity）与混淆可能性判断，但比字体、牙科等跨类标更接近。
2. **争议程序高发**：抽查记录中出现 `Application opposed`（EUTM `019217456`）、`Appeal pending`（EUTM `019341593`）、`Opposed`（UK `04367972`）、USPTO TTAB opposition（SN `98979457`），且各案商品都带详细排除条款。说明 `PRAXIS` 在软件与测试相关类别不是一个空旷、容易注册宽口径商标的空间。
3. `PRAXIS TECH LTD` 的 EUTM `019217456` 从商品描述看是电子安防/控制类方向（排除门禁、摄像头等条款指向与安防品牌划界），**没有证据表明它属于 `runpraxis.ai` 那家律所运营 AI 公司**；不能仅凭名称相近把两者混为一谈。

### 3.3 中国及其他地区覆盖情况

- **WIPO GBD 的局覆盖缺口**：`/dbinfo` 的 `office` facet 前 25 名为 `US, JP, BR, KR, GB, FR, MX, IN, DE, EM, AU, CA, ID, WO, IT, ES, TH, MY, PE, VN, SG, NZ, PH, PY, PT`；`office = CN` 检索结果为 **0**。即 **WIPO GBD 不含中国国家知识产权局（CNIPA）国内直接申请/注册数据集合**。【观察】
- **指定中国的马德里 IR 侧面查询**：在 WIPO GBD 用 `brandName`（Exact）= `PRAXIS` + `designation`（any_of）含 `CN` 检索，`numFound = 8`；其中 `brandName` 精确为 `PRAXIS` 的 3 条记录分别为 IR `1094446`（KEY 1 Distribution LLC）、IR `814801`（Demag Ergotech GmbH）、IR `1263641`（Illumina Inc.），这 3 条在 WIPO GBD 中 `status` **全部显示为 `Expired`**。【观察】
- **结论边界**：这只能证明这 3 条马德里国际注册在 WIPO GBD 快照中显示失效（IR 失效也不必然等于 CNIPA 国内延伸保护状态——需以 CNIPA 为准），**完全不能排除 CNIPA 国内直接注册的 `PRAXIS` 或中文近似商标仍在有效期内**。中国市场商标可用性属于**未完成核验项**，须列入律师 CNIPA 核查清单。
- 新加坡、印度、澳大利亚、加拿大等其他法域未逐一做独立局内注册审查；本报告的国际商标覆盖以美国（直接查 USPTO）+ 欧盟/英国/马德里指定国（经 WIPO GBD）为主，并明确不把它表述为全球法律 clearance。

---

## 4. 相关域名可用性快照（RDAP 一手数据）

**查询方法与口径（访问日期 2026-12-24）：**
- TLD 的 RDAP 服务器以 IANA 官方 bootstrap 文件 `https://data.iana.org/rdap/dns.json` 为基准。查询时发现：
  - `.com` → `https://rdap.verisign.com/com/v1/domain/<domain>`（Verisign 官方注册局）
  - `.ai` → IANA 当前指向 `https://rdap.identitydigital.services/rdap/domain/<domain>`（Identity Digital；早期直连旧地址 `rdap.nic.ai` 在本环境 TLS EOF，以 IANA bootstrap 为准）
  - `.org` → `https://rdap.publicinterestregistry.org/rdap/domain/<domain>`
  - `.dev` → `https://pubapi.registry.google/rdap/domain/<domain>`（Google Registry）
  - `.io` 未在 `dns.json` 返回 bootstrap 条目，使用 `https://rdap.identitydigital.services/rdap/domain/<domain>` 查询并获得了标准 RDAP JSON（200 与带 `errorCode: 404` 的 JSON 响应）
- **HTTP 404 的含义**：在注册局 RDAP 中未找到该域名的当前注册记录（未注册状态），**不等于已为你预留**——他人可在任何时刻注册，域名转售/溢价不属于 RDAP 能判断的事项；HTTP 200 只说明域名已注册，不说明它正在作为活跃产品网站使用。下表“到期时间”均取自 RDAP `events` 的 `expiration`（不代表届时一定掉落，原注册人可续费）。

### 4.1 已注册的域名（不可直接注册）

| 域名 | RDAP 状态码 | 注册时间（registration） | 到期时间（expiration） | 名称服务器 / 当前站点观察 | RDAP 查询 URL |
|---|---|---|---|---|---|
| `praxis.com` | 200 | 1996-05-31 | 2031-05-30 | NS `ns75.worldnic.com` 等 | [Verisign RDAP](https://rdap.verisign.com/com/v1/domain/praxis.com) |
| `praxis.ai` | 200 | 2017-12-16 | 2027-04-02 | NS **`ns3.afternic.com`、`ns4.afternic.com`**（Afternic 域名停放/交易市场 NS）——【推断】很可能挂在二级市场或停放页，但本次未验证挂牌售价与能否成交 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/praxis.ai) |
| `praxis.org` | 200 | 1994-10-24 | 2027-10-23 | NS **`ns2.ets.org`、`ns3.ets.org`**（ETS 自有 DNS） | [PIR RDAP](https://rdap.publicinterestregistry.org/rdap/domain/praxis.org) |
| `praxis.io` | 200 | 2013-07-09 | 2027-07-09 | NS `ns1.mddservices.com` 等 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/praxis.io) |
| `praxis.dev` | 200 | 2019-03-09 | 2028-03-09 | NS `lewis.ns.cloudflare.com` 等 | [Google RDAP](https://pubapi.registry.google/rdap/domain/praxis.dev) |
| `runpraxis.ai` | 200 | **2026-08-27** | 2028-08-27 | Cloudflare NS；访问 `https://runpraxis.ai` 返回 **200**，页面正是 YC 法律 AI 公司 Praxis 的官网 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/runpraxis.ai) |
| `runpraxis.com` | 200 | 2026-02-07 | 2027-02-07 | Cloudflare NS | [Verisign RDAP](https://rdap.verisign.com/com/v1/domain/runpraxis.com) |
| `getpraxis.ai` | 200 | 2026-02-10 | 2028-02-10 | GoDaddy NS（`domaincontrol.com`） | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/getpraxis.ai) |
| `getpraxis.com` | 200 | 2017-01-25 | 2027-01-25 | `domaincontrol.com` NS | [Verisign RDAP](https://rdap.verisign.com/com/v1/domain/getpraxis.com) |
| `praxis-ai.com` | 200 | 2022-09-29 | 2028-09-29 | AWS DNS；访问 `https://praxis-ai.com/` 返回 200，为 Praxis AI（Digital Twins / agents）官网 | [Verisign RDAP](https://rdap.verisign.com/com/v1/domain/praxis-ai.com) |
| `praxis-tech.ai` | 200 | 2024-03-20 | 2028-03-20 | `domaincontrol.com` NS；YC Praxis AI（制造业 agent）联系域名 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-tech.ai) |
| `praxis-agents.ai` | 200 | 2026-03-26 | 2028-03-26 | `domaincontrol.com` NS；访问 `https://praxis-agents.ai/` 200，为 Praxis Agents OS 官网 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-agents.ai) |
| `praxisai.legal` | 200 | **2026-12-08** | 2027-12-08 | Cloudflare NS；`https://praxisai.legal/` 返回 200，为 Praxis Agent 法律 MCP 官网 | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/praxisai.legal) |
| `benchmarks.com` | 200 | 1994-09-09 | 2028-09-08 | NS `ns1.infoserv.com` 等（本机直连页面 TLS EOF，未确认页面内容） | [Verisign RDAP](https://rdap.verisign.com/com/v1/domain/benchmarks.com) |
| `benchmarks.ai` | 200 | 2017-12-15 | 2028-01-08 | Porkbun NS；访问 <https://benchmarks.ai/> 返回 **200**，页面标题/正文为 **“Directory of AI Benchmarks”**（18 benchmarks, 155 methods, 283 results） | [Identity Digital RDAP](https://rdap.identitydigital.services/rdap/domain/benchmarks.ai) |
| `benchmarks.dev` | 200 | 2022-11-08 | 2027-11-08 | Google Domains/Cloud DNS（`ns-cloud-*.googledomains.com`） | [Google RDAP](https://pubapi.registry.google/rdap/domain/benchmarks.dev) |

### 4.2 未注册的域名（注册局 RDAP 返回 HTTP 404）

以下每个域名均在 2026-12-24 查询了对应注册局 RDAP URL（规则同 §4.1），返回 `HTTP 404`（Identity Digital 返回 JSON `"title": "Object not found"` 或 `errorCode: 404`；Verisign / Google / PIR 均返回 404）：

| 域名 | 结果 | 精确 RDAP URL | 备注（【推断】） |
|---|---|---|---|
| **`benchmarks-praxis.com`** | 未注册（404） | [RDAP](https://rdap.verisign.com/com/v1/domain/benchmarks-praxis.com) | **首选独立域名候选**：语序与规范全名 `Benchmarks / Praxis` 一致，带家族限定且不含 `praxis-bench` 冲突 |
| **`praxis-benchmarks.com`** | 未注册（404） | [RDAP](https://rdap.verisign.com/com/v1/domain/praxis-benchmarks.com) | 可作备选或防御性跳转域名 |
| `praxisbenchmarks.com` | 未注册（404） | [RDAP](https://rdap.verisign.com/com/v1/domain/praxisbenchmarks.com) | 连写较长，不如带连字符清晰 |
| `benchmarkspraxis.com`（`benchmarks-praxis.com` 的连写形式） | 未注册（404） | [benchmarkspraxis.com RDAP](https://rdap.verisign.com/com/v1/domain/benchmarkspraxis.com) | 连写域名也空缺 |
| **`praxis-benchmarks.ai`** | 未注册（404） | [RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-benchmarks.ai) | 若需 `.ai` 域名的防御选项可用；主站建议仍以家族属性更强的形式为主 |
| `praxisbenchmarks.ai` | 未注册（404） | [RDAP](https://rdap.identitydigital.services/rdap/domain/praxisbenchmarks.ai) | 同上 |
| `praxis-benchmarks.dev` | 未注册（404） | [RDAP](https://pubapi.registry.google/rdap/domain/praxis-benchmarks.dev) | 开发者向可选 |
| `praxis-benchmarks.io` | 未注册（404） | [RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-benchmarks.io) | 可选 |
| `praxis-benchmarks.org` | 未注册（404） | [RDAP](https://rdap.publicinterestregistry.org/rdap/domain/praxis-benchmarks.org) | 开源/研究向可选 |
| `praxis-evals.com` / `praxis-evals.ai` / `praxis-evals.dev` / `praxisevals.com` | 未注册（均 404） | [`.com` RDAP](https://rdap.verisign.com/com/v1/domain/praxis-evals.com)、[`.ai` RDAP](https://rdap.identitydigital.services/rdap/domain/praxis-evals.ai) | 虽然域名未注册，但名字与 PyPI 上已存在的 `praxis-eval` 评测包只差一个 `s`，**不建议选用** |
| `praxis-bench.com` / `praxisbench.com` / `praxisbench.ai` / `praxisbench.io` | 未注册（均 404） | [praxis-bench.com RDAP](https://rdap.verisign.com/com/v1/domain/praxis-bench.com)、[praxisbench.com RDAP](https://rdap.verisign.com/com/v1/domain/praxisbench.com) | 虽然未注册，但 `praxis-bench` 已是 `praxis-proxy` 压测 CLI 名称，**不建议选用** |

**域名结论：**
- 裸 `praxis.*` 与裸 `benchmarks.ai/.com` 都不可注册（`praxis.ai` 即便在 Afternic 挂售也属于付费收购，未核实价格与可成交性，不应纳入依赖项）。
- 若采用限定使用方案：**优先不绑定独立域名，使用项目自有域名下的路径**（如 family 站点的 `/praxis/`），并在 family 站点的页面 title/H1 写全 `Benchmarks / Praxis`。若团队希望为成员配置独立域名，首选注册 **`benchmarks-praxis.com`**，可选同时注册 `praxis-benchmarks.com` 做 301 跳转（均为 2026-12-24 快照结果，注册前需在注册商再次确认实时状态与价格）。**避免** `runpraxis.*`（法律 AI Praxis 已用 `runpraxis.ai`，`runpraxis.com` 也已被他人注册）与含 `praxis-1` 的域名。

---

## 5. 发布渠道命名空间快照

所有查询均于 2026-12-24 完成。GitHub API 经 `gh api` 鉴权调用（匿名直连 `api.github.com` 在本环境返回 403，换用鉴权后成功）。对 404 的解释为“查询时该资源不存在”，但 GitHub/npm 等平台可能依据自身政策保留某些名称（如商标、重名或品牌保留规则），因此 **API 404 最终仍以实际创建/发布动作成功为准**。

### 5.1 GitHub（代码与 Releases 主渠道）

| 对象 | 查询结果（HTTP / API 字段） | 已存在对象的性质（官方 API 字段） | URL |
|---|---|---|---|
| 账号/组织 `praxis` | 200，`type: Organization` | 组织 `praxis`，下有 `praxis/praxis`（305 stars，描述 “Praxis is a framework that focuses on both the design and implementation aspects of creating APIs”，2026-12-08 仍在 push） | [github.com/praxis](https://github.com/praxis) |
| 账号/组织 `Praxis-ai` | 200，`type: Organization`（login `Praxis-ai`） | 组织显示名 `praxis/ai` | [github.com/Praxis-ai](https://github.com/Praxis-ai) |
| 账号/组织 `praxisai` | 200，`type: Organization` | 组织显示名 `praxisAI` | [github.com/praxisai](https://github.com/praxisai) |
| 账号/组织 `runpraxis` | 200，`type: Organization` | 组织显示名 `Praxis`（法律 AI 公司同名组织） | [github.com/runpraxis](https://github.com/runpraxis) |
| 账号/组织 `benchmarks` | 200，`type: Organization` | 组织显示名 **`Open Benchmarks`** | [github.com/benchmarks](https://github.com/benchmarks) |
| 账号/组织 `praxis-benchmarks`、`praxisbenchmarks`、`praxis-evals`、`praxis-bench`、`praxisbench` | 均 **404 Not Found** | 查询时无对应用户或组织（是否受平台保留规则限制未实测创建） | 例：`https://api.github.com/users/praxis-benchmarks` |
| 仓库 `0xnicholas/benchmarks` | **200** | 本项目的现有仓库（`stargazers_count: 0`，最后 push `2026-12-23T16:23:07Z`）——**已在项目方控制下** | [github.com/0xnicholas/benchmarks](https://github.com/0xnicholas/benchmarks) |
| 仓库 `0xnicholas/praxis`、`0xnicholas/praxis-benchmarks`、`0xnicholas/benchmarks-praxis` | 均 **404 Not Found** | 项目方自有账号下这三个仓库名当前均未创建 | `https://api.github.com/repos/0xnicholas/<repo>` |

### 5.2 npm 与 PyPI（软件包渠道）

| 包名 | npm registry 结果（`https://registry.npmjs.org/<pkg>`） | PyPI JSON 结果（`https://pypi.org/pypi/<pkg>/json`） | 占用方说明 |
|---|---|---|---|
| `praxis` | **200**（占用） | **200**（占用） | npm：描述 “A Flux mini-framework with react-router”（最后修改 2022-06-24）；PyPI：Google PAX/JAX 层库 |
| `praxis-ai` | **200**（占用） | **200**（占用） | npm：描述 “Phased-autonomy harness layer for Claude Code...”（最后修改 2026-10-15，对应 GitHub `thestark77/praxis-ai`）；**PyPI：描述 “CI reliability gate for AI agents”**，README 说明其会在每个 PR 上用 agent-specific task evals 做攻击测试并跑回归用例，控制台命令也叫 `praxis`，并明确写着 *“The PyPI distribution name is `praxis-ai` because `praxis` is already occupied on PyPI.”*（见 [PyPI 页](https://pypi.org/project/praxis-ai/)）——**这是与我们最近的 AI agent 评测方向先例，而且它已经占据了 `praxis-ai`** |
| `benchmarks` | **200**（占用） | **200**（占用） | npm：描述 “Node.JS community benchmarks result sets”；PyPI：`info.summary` 为 **“A library for building agentic benchmarks.”**（`version: 0.1.0`）——**家族裸名 `benchmarks` 在 PyPI 上直接被一个“构建 agentic benchmark 的库”占用** |
| `praxis-eval` | 未单独查该名 npm（非推荐项） | **200**（占用） | PyPI：Chaoqi Liu 的机器人策略评测包（见 §2.1） |
| `praxis-benchmarks` | **404**（未占用） | **404**（未占用） | 组合包名可用候选之一 |
| **`benchmarks-praxis`** | **404**（未占用） | **404**（未占用） | **首选复合包名候选**（与规范全名 `Benchmarks / Praxis` 语序一致；Python 导入名可写作 `benchmarks_praxis`） |
| `praxis-evals` / `praxisevals` | 均 **404** | `praxis-evals` 为 **404** | 不建议用：与已占用评测包 `praxis-eval` 仅差一个字母 |
| `praxis-bench` | **404**（npm 与 PyPI 均 404） | **404** | 不建议用：与 Praxis-proxy 的 `praxis-bench` CLI 同名（见 §2.1） |
| `praxisbench` | **404**（npm） | **404**（PyPI） | 不建议用：`praxisbench` 与多个 `PraxisBench` 项目近似 |
| `benchmarks-praxis` | **404** | **404** | 同首选候选 |

**npm scope 的特别限制（重要）：**
- 查询 `https://registry.npmjs.org/@praxis%2Fcore` 和 `https://registry.npmjs.org/@benchmarks%2Fpraxis` 返回 **404**（这两个具体包不存在）；搜索 `https://registry.npmjs.org/-/v1/search?text=scope:praxis&size=5` 与 `scope:benchmarks` 均返回 `total: 0`（没有公开包使用该 scope）。【观察】
- **但 scope 本身是否已被注册为 npm 组织无法据此确认**：`https://www.npmjs.com/org/praxis` 与 `https://www.npmjs.com/org/benchmarks` 在本环境均返回 **403**（Cloudflare/反爬页），`registry.npmjs.org/-/user/org.couchdb.user:praxis` 返回 **401**（随机不存在的对照用户也返回 401，说明该端点现在统一要求鉴权）。【观察】
- 因此**不要把 `@praxis/...` 或 `@benchmarks/...` 当作已确认可用的命名空间**；若用 npm，优先使用无 scope 复合名 `benchmarks-praxis`（或先由有 npm 权限的维护者确认自有 org scope 后发布在自有 scope 下）。

### 5.3 Hugging Face、Docker Hub、crates.io 与社交媒体

| 平台 | 已占用（200 或跳转） | 未占用 / 当前 404 | 来源与核验说明（2026-12-24） |
|---|---|---|---|
| Hugging Face 账号 / 组织 handle | `https://huggingface.co/praxis` 返回 **200** 并跳转至 `https://huggingface.co/Praxis`（页面 `<title>` 为 `Praxis (dev)`）；`https://huggingface.co/praxis-ai` 返回 **200**；`https://huggingface.co/runwayml` 返回 **200**（Runway 官方模型 org） | `https://huggingface.co/praxis-benchmarks`、`/praxisbenchmarks`、`/praxis-evals`、`/praxisbench` 均返回 **HTTP 404** | 直接 HTTP 请求核验。HF 数据集关键词检索 `https://huggingface.co/api/datasets?search=praxis&limit=20` 返回 200，前 20 个含 `au-hf/praxis`（EMNLP PRAXIS 数据）、`QMMMS/PraxisMemBench`、`runwayml/praxis-1-eval` 等——**即使能抢注某个带 `praxis` 的 handle，HF 的 `praxis` 检索结果也已经很杂，建议在自有组织 namespace 下发布**（例如 `<org>/benchmarks-praxis`） |
| Docker Hub 命名空间 | `https://hub.docker.com/u/praxis` 返回 **200**（`<title>` 为 `praxis`）；`https://hub.docker.com/u/benchmarks` 返回 **200**（`<title>` 为 `benchmarks`） | `/u/praxis-ai`、`/u/praxis-benchmarks`、`/u/praxisbenchmarks`、`/u/praxis-bench`、`/u/praxisbench`、`/u/praxis-evals` 均返回 **404** | **校准说明**：Docker Hub 的 `/v2/repositories/<ns>/` 对不存在的 namespace 也会返回 200 且 `count: 0`（用随机名 `zz-no-such-ns-7f3k9p2q` 对照验证过），因此本报告以 `/u/<name>` HTML 状态（200 vs 404，并用随机对照 404 验证）判断命名空间占用。建议容器镜像发在 `ghcr.io/0xnicholas/...`（GitHub Container Registry） |
| crates.io（Rust crate） | `https://crates.io/api/v1/crates/praxis` 返回 **200**（`id: "praxis"`，累计 downloads 123） | 未查询复合 crate（本项目主要技术栈若以 Python 为主可不用） | crates.io 官方 API |
| X (Twitter) / LinkedIn / 国内社交平台 handle | 未核验 | 未核验 | X/LinkedIn 未登录抓取不可靠或有登录墙，本次**不对社交账号可用性作任何断言**；决策前应由运营人员登录各平台逐一确认（如 X 上 `@praxis` 显然属于被高度争抢的单词 handle，但不能未经实测写进已核验结论） |

---

## 6. 混淆风险分析（区分事实与推断）

### 6.1 风险矩阵（【推断】基于前文【官方】【观察】事实）

| 混淆对象 | 混淆类型 | 风险等级（推断） | 触发场景与机制 | 主要缓解手段 |
|---|---|---|---|---|
| **法律 AI `Praxis`（`runpraxis.ai`）与 `Praxis Agent`（`praxisai.legal`）** | 产品来源混淆 + 评测对象混淆 | **高（法律/专业服务场景内）** | 对方做律所 AI 运营 agents，我们做含公司法任务的专业交付评测，都面向“法律 + AI”关注者；Corsac 目录已把 `Praxis` 用作厂商/被评测对象条目。读者看到“Praxis 基准/Praxis 报告”可能误以为：(a) 是 Praxis 法律 AI 公司发布的评测；(b) 是我们在给 Praxis 公司的 agent 打分；(c) 我们与它有官方合作 | 强制使用全名 `Benchmarks / Praxis`；固定紧邻描述语（独立第三方 benchmark，用于模型选型）；不单独以 `Praxis` 作报告标题；法律结果页加非关联声明；法务检索对方普通法权利与使用范围 |
| **ETS `PRAXIS®` / `THE PRAXIS SERIES®`** | 测评品牌联想 + 注册商标近似判断 | **中高（商标 clearance 层面）；中低（普通读者功能混淆层面）** | 普通大众听到 `Praxis` 容易想到教师资格考试；ETS 在 IC 041 测试实施/评分与 IC 042 计算机化测评管理软件/服务上持有有效注册。我们评测的是 AI 系统而非人类考生，功能上不直接竞争，但同属测试评估语义；且第三方申请主动排除 ETS 测试业务的实践说明商标审查边界敏感 | 文案中绝不使用 `Praxis exam`、`Praxis test`、`Praxis certification` 或教师考试类比；不使用 ®；发布前由律师出具 IC 41/42 混淆与侵权风险意见 |
| **Runway `Praxis-1` 及 `praxis-1-eval` 数据集** | 模型名 vs 模型评测名混淆 | **中高（AI/模型圈层）** | Runway `Praxis-1` 是 2026-11 高曝光开源模型，HF 上已有 `runwayml/praxis-1-eval`；若我们出现 `Praxis-1` 版本号或“Praxis-1 eval”字样，读者极易以为是 Runway 模型或针对 Runway 模型的评测 | 版本命名禁用 `Praxis-1`；统一用 `Benchmarks / Praxis v<版本号>` 或日期快照 |
| **EMNLP 2026 `PRAXIS` 与其他 benchmark（`PraxisBench`、`praxis-eval`、`PraxisMemBench`、IJSREM `PRAXIS`）** | benchmark 学术检索混淆 | **中高（研究者与 benchmark 聚合检索）** | 在 Google Scholar、arXiv、Papers-with-Code 类聚合站、HF 数据集搜索中输入 `PRAXIS benchmark` 或 `praxis-eval`，首先命中的很可能不是我们的产品（例如 EMNLP 2026 的 68 行业评论 benchmark 或 PyPI 的 `praxis-eval`） | 论文/技术报告正式名写 `Benchmarks / Praxis`；发布元数据使用带家族前缀的 package/repo slug `benchmarks-praxis`；在 README/论文 related work 中主动区分同名 PRAXIS 工作 |
| **Praxis Proxy / Red Hat Praxis ExtProc / Praxis AI Gateway 与 `praxis-bench` 压测工具** | 软件工具与 benchmark 性能测试混淆 | **中（开发者工程圈）** | 开发者搜 `praxis-bench` 会找到 Praxis-proxy 的负载压测 CLI（cargo 包 `praxis-proxy-benchmarks`）；我们的工程包若叫 `praxis-bench` 会与之直接重叠 | 不使用 `praxis-bench` 作为包名或 CLI 默认品牌；若提供 CLI，考虑 `benchmarks-praxis`（或自有 org scope 下明确子命令，避免裸 `praxis-bench`） |
| **Praxis AI（制造 agent YC 公司 / Digital Twins `praxis-ai.com`）与 `PRAXIS AI` USPTO 申请** | 泛 AI 产品同名 | **中** | `praxis-ai` 在 npm 和 PyPI 均已被占；USPTO 有在审（suspended）的 `PRAXIS AI` 标 | 不把产品对外名写成 `Praxis AI`（#15 定的是 `Praxis`，不应为加后缀而扩大冲突） |
| **Google PyPI `praxis` / `praxis.org`（ETS）等基础设施占用** | 渠道与域名归属混淆 | **已确定存在（事实）** | 包名、域名和 GitHub org 裸名不可获得；若勉强在文档中让用户 `pip install praxis`，装到的是 Google 的 JAX 网络层库 | 发布包名固定为 `benchmarks-praxis`，文档安装命令与 import 名严格对应，绝不写 `pip install praxis` |
| **与 `tokencamp-benchmarks` 的关系混淆** | 家族成员 vs 独立相关项目混淆 | **低（可通过现有规则完全控制）** | GLOSSARY 与 #15 已明确 `tokencamp-benchmarks` 是独立相关项目，Tokencamp 是行业伙伴而非家族成员 | 正式名称不带 `tokencamp`；伙伴身份仅以 `Industry partner` 署名披露；主仓库放在 `0xnicholas/benchmarks` 或项目主体明确的自有组织下，不放第三方伙伴组织名下 |

### 6.2 关于独占商标保护预期的现实判断（【推断】）

- 即使限定使用方案在法律 clearance 后可行，`Praxis` 单独作为商标的可保护范围也注定偏窄：它是常见学术/哲学词汇，在美国已有 27 个 alive 精确词标（跨多个不同所有人并存），在 EU/UK 也存在多个不同所有人的并存记录与反对程序。其他人仍可在不冲突的具体商品/服务上注册或使用 PRAXIS 变体。
- 同样，`Benchmarks` 是描述性很强的家族词（PyPI 上 `benchmarks` 已经是一个 agentic benchmark 库，且 `benchmarks.ai` 是第三方 AI benchmark 目录）。
- 因此，采用 `Benchmarks / Praxis` 的品牌策略应把价值放在**家族统一身份 + 方法学与信任基线 + 稳定结果出处（域名/仓库/作者归属）**上，而不是指望对 `Praxis` 或 `Benchmarks` 单词本身的排他垄断。如果团队商业战略的核心诉求恰恰是“一个可以独立注册、排他性强、搜索完全独占的产品品牌”，那么**更换名称（rename）比长期限定使用更匹配**——这是选择“限定使用”还是“更换名称”时真正的决策分野。

---

## 7. 建议方案对比与“限定使用”精确条件

### 7.1 三档选项对比（【推断】）

| 方案 | 含义 | 优势 | 代价 / 风险 | 结论 |
|---|---|---|---|---|
| A. 继续使用（裸名独立使用） | 对外单独叫 `Praxis`，不强制带 `Benchmarks /`，域名包名尽量贴近裸名 | 叫法短 | 裸域名、GitHub org、PyPI/npm 包名均已不可得；裸 `Praxis` 在 LLM benchmark（EMNLP PRAXIS）、模型选型评测框架（IJSREM PRAXIS）、法律 AI（runpraxis.ai）、知名模型（Runway Praxis-1）四处撞车；商标排他性极弱 | **不推荐** |
| **B. 限定使用（推荐）** | 保留 Praxis 与语义，但对外正式身份锁定为 **`Benchmarks / Praxis`**，包名/域名/仓库 slug 采用家族前缀复合形式，遵守禁用变体规则，并以首次公开发布前律师 clearance 为硬门槛 | 尊重 #15 决策与 GLOSSARY 语义；组合短语 `BENCHMARKS PRAXIS` 当前 USPTO 为 0；家族前缀能借助既有 `0xnicholas/benchmarks` 仓库与家族身份承载来源识别；复合包名与复合域名今日仍可注册 | 仍需承担一定学术检索噪音与商标共存/异议风险；不能指望独占注册裸 `PRAXIS`；法律场景文案需长期克制 | **有条件推荐**（条件见 7.2） |
| C. 更换名称（rename） | 放弃 `Praxis` 作为成员产品名，另选新词（仍按 #10 以 `Benchmarks / <新名>` 组合） | 有机会找到排他性更强、搜索噪音更小、域名包名更干净的成员词 | 推翻 #15 与 GLOSSARY 既有表述，需要重新做一轮同样的命名可用性核验；目前尚未对任何替代词做可用性验证（本报告不凭空给出“可用的替代名”） | **保留为触发式备选**：在 §7.2 C8 的律师 clearance 或 §7.3 任一红线触发时执行；公开发布前改最便宜 |

### 7.2 若采纳“限定使用（B）”，必须同时满足的精确命名条件（C1–C8）

以下条款可直接作为父票决议（resolution）的约束条件：

- **C1（强制家族限定形式）**
  - 产品对外规范名称始终是 **`Benchmarks / Praxis`**（中文语境同样保留 `Benchmarks / Praxis` 或按 #15 允许的语境保留英文 `Praxis`，但**报告封面、页面 `<title>`、H1、数据集卡 `pretty_name`、包描述、模型/榜单卡片标题等正式识别位置一律写全 `Benchmarks / Praxis`**，不单独把裸 `Praxis` 当作标题）。
  - 正文第二次提及可以简称 `Praxis`，但首次出现必须写全名并紧跟描述性副标（见 C3）。
  - 与 Tokencamp 的关系严格按 GLOSSARY：Tokencamp 仅以 **Industry partner / 行业伙伴** 身份署名披露；名称中**不得**出现 `tokencamp`，也不使用 `tokencamp-praxis` 之类的名称，以保持与独立相关项目 `tokencamp-benchmarks` 的区分。
- **C2（禁用的高风险变体与版本名）**
  - **禁用 `Praxis-1` 作为版本或子集名**（撞 Runway Praxis-1 模型）。版本号采用 `Benchmarks / Praxis v0.1`、`Benchmarks / Praxis v1.0` 或明确日期快照（如 `Benchmarks / Praxis 2026-XX`）。
  - **不把产品名写成 `Praxis AI`、`Praxis Agent`、`Praxis Agents`、`Praxis OS`、`Praxis Labs`**（分别撞上在审 USPTO 标 `PRAXIS AI`、`praxisai.legal` 的 Praxis Agent、`praxis-agents.ai` / `PRAXIS OS`、已注册的 `PRAXIS LABS`）。
  - 服务场景名称遵循 GLOSSARY 的 `<行业或专业领域> / <具体任务或工作流>`（如 `公司法 / 跨应用交付` 作为场景元数据），**不要**另造 `Praxis Law`、`Praxis Legal`、`Praxis Finance` 等看似独立产品的新子品牌（尤其 `Praxis Legal` 会进一步撞上 `praxisai.legal` 与法律 AI `Praxis`）。
- **C3（固定定位描述与非关联声明）**
  - 每次首次提及 `Benchmarks / Praxis` 时，紧邻固定描述（中英文择一或并列）：
    - 英文：`an independent evaluation benchmark for general knowledge-work AI systems, providing model-selection evidence`
    - 中文：`面向通用知识工作 AI 系统的独立评测基准，为模型选型提供证据`
  - 在公司法 / 法律相关结果页、对比文章或媒体报道页脚固定加一行非关联说明：`Benchmarks / Praxis is an evaluation benchmark and is not affiliated with, endorsed by, or a product of any AI vendor or product named Praxis (including legal AI products named Praxis).`
  - **文案禁用词**：在描述本产品时避免使用 `exam`、`certification exam`、`Praxis test`、`teacher certification`、教师执照考试类比，或任何容易让读者以为我们向人类提供职业资格认证/考试服务的表述。
- **C4（商标符号与权利声明）**
  - 在律师 clearance 完成前：**不使用 ®**（尤其是裸 `PRAXIS` 上绝对不得加 ®——它是 ETS、Praxis EMR、Monotype 等在先在美注册商标）。在未确认可注册前，如需标识也仅在律师建议下使用 `™`。
  - 不对 `Benchmarks` 或裸 `Praxis` 单独作排他性商标宣称；如需申请注册商标，优先让律师评估 **`Benchmarks / Praxis` 组合标识**（以及图形/版式标识）而非裸 `PRAXIS` 文字标，并以 USPTO / EUIPO / CNIPA 官方申请策略意见为准。
- **C5（代码仓库、包名与 CLI 命名）**
  - **GitHub 主仓库**：继续使用项目方已控制的 [`0xnicholas/benchmarks`](https://github.com/0xnicholas/benchmarks)，Praxis 代码/任务包/文档放在该仓库的子目录（如 `praxis/` 或按 monorepo 架构约定的目录）。这样零新增 org 冲突，且自然携带家族身份。若确需拆独立仓库，使用 **`0xnicholas/benchmarks-praxis`**（2026-12-24 GitHub API 404，项目方账号下当前可建）或 `0xnicholas/praxis`（同日 404；优先前者以保持家族前缀）；**不要**尝试抢注 `github.com/praxis`、`github.com/benchmarks` 等 org（已确认被占）。
  - **Python / npm 包名**：统一首选 **`benchmarks-praxis`**（2026-12-24 PyPI 与 npm 均 404；Python 模块/导入名用 `benchmarks_praxis`）；备选 `praxis-benchmarks`（同日 PyPI/npm 404，但语序与全名相反，非首选）。
  - **明确不用的包名**：`praxis`（被 Google 占）、`praxis-ai`（被一个做 AI agent PR task-eval 的 CI 门禁包占用）、`praxis-eval`（被机器人策略评测包占用）、不建议 `praxis-evals`（与 `praxis-eval` 仅差一个 `s`）与 `praxis-bench`（与 Praxis-proxy 压测 CLI 同名）、不依赖未核实归属的 `@praxis` 或 `@benchmarks` npm scope。
  - **CLI 命令名**：若提供命令行工具，命令名也建议用 `benchmarks-praxis`（避免裸 `praxis` 与其他工具的 shell 命令冲突——PyPI `praxis-ai` 的 CLI 命令就叫 `praxis`）。
- **C6（域名策略）**
  - 首选使用项目 family 站点子路径（如 `https://<family-domain>/praxis/`），页面 title 为 `Benchmarks / Praxis`。
  - 若决定注册独立域名：首选 **`benchmarks-praxis.com`**，可选同时注册 **`praxis-benchmarks.com`** 做跳转（两者在 2026-12-24 均为注册局 RDAP 404）。如果坚持 `.ai` 后缀，可选 `praxis-benchmarks.ai`（同日 404），但须知晓其裸 `benchmarks.ai` 已被第三方 AI benchmark 目录占用。
  - 避开 `runpraxis.*`、`getpraxis.*`、`praxis-ai.*`、`praxis-bench.*`、`praxisbench.*`、`praxis-1.*` 与任何 `praxis-evals.*` 域名。
  - RDAP 404 不锁名：决定后应在注册商实时确认可用与价格后**立即注册**，再对外公开域名计划。包名同理——在首个真实可安装版本准备好时及时按平台政策发布，不要发布违反平台反抢注（squatting）政策的空包，但也别在发布前拖延太久导致他人占位。
- **C7（Hugging Face、容器镜像与数据/榜单 URL）**
  - Hugging Face 数据集、模型适配器或空间（Space）发布在**项目方自有组织 handle 下**（例如 `<org>/benchmarks-praxis`），裸 handle `praxis` 已被占；若未来确想单独注册 HF handle，`praxis-benchmarks` 在今日页面为 404，但仍应在名称/卡片元数据中写全 `Benchmarks / Praxis`。
  - 容器镜像优先发布在 GitHub Container Registry 的自有账号路径下（如 `ghcr.io/0xnicholas/benchmarks-praxis`）；Docker Hub 裸 `praxis` 与 `benchmarks` 命名空间均已占用。
  - 社交媒体 handle（X、LinkedIn、微信公众号等）在确定上线日期前由人工登录平台核验并尽量与 `benchmarks-praxis` / `benchmarkspraxis` 保持一致；本次研究未验证社交 handle 可用性。
- **C8（首次公开发布前的商标律师 clearance 硬门槛）**
  - 当前票据只做名称可用性研究，不能替代法律审查。**必须在首次公开评测发布（public release）之前**，聘请熟悉科技与软件商标的律师完成正式 clearance（建议至少覆盖首发销售/传播市场：美国 USPTO 全类关联检索 + 普通法/互联网使用检索；欧盟 EUIPO 与英国 UKIPO 原生库；中国 CNIPA 英文 `PRAXIS` 与中文音译/近似词在 Nice 009、035、041、042 类的检索，并按实际商业模式考虑 036/045 边界）。
  - 交给律师重点审查的具体案卷与主体清单（编号均已在本报告中由官方接口核实）：
    - 美国：ETS Reg. `4479538` / SN `85340767`（IC 041/042 测试与计算机化测评）与 SN `77635168`（`THE PRAXIS SERIES`，IC 042）；Praxis EMR Reg. `2944969` / SN `78226025`；Polymer IPR SN `98979457`（TTAB 异议案及其排除条款）与 SN `98551250`；Praxis Dental SN `99912076`（IC 042 SaaS）；在审复合标 `PRAXIS AI`（SN `99159999`）、`ZYTER PRAXIS`（SN `99743256`）、`PRAXIS ROBOTICS`（SN `50125066`）。
    - 欧盟 / 马德里 / 英国：EUTM `019328633`（Registered，IC 009 AI software）、EUTM `019341593`（Word，IC 009 AI software，`Appeal pending`）、EUTM `002505576`、EUTM `004041968`、EUTM `019217456`（`Application opposed`）；Madrid IR `936197`（Registered，IC 042 软件设计开发，指定 DE/ES/FR/IT/PT 等国）；UK `UK00004352842`（Registered，IC 009 AI software）、UK `UK00003663749`（Registered，IC 009 软件）、UK `UK00004367972`（Word，`Opposed`）。请律师同时在 EUIPO/UKIPO 原生库复核最新状态（本次这些案卷来自 WIPO GBD）。
    - 未注册/普通法使用主体（互联网与行业调研）：`runpraxis.ai`（YC 法律 AI Praxis，律所运营 agents）、`praxisai.legal`（Praxis Agent 法律 MCP）、`praxis-ai.com`（Praxis AI Digital Twins/agents）、`praxis-agents.ai`、Runway `Praxis-1`（商标/模型命名权利，如适用）以及 PyPI `praxis-ai`（AI agent CI 评测门禁）。
  - 明确告知律师我们的产品**不做什么**：不向人类考生提供教师考试或职业资格考试；不以律师执业主体名义提供法律意见（我们是评测方法/证据产品，评测输出不是法律咨询服务）。这有助于律师划清与 ETS（测试服务）及法律服务类主体（如法律服务咨询）的边界。

### 7.3 触发“更换名称（rename）”的红线条件

在首次公开发布前若发生以下任一情况，建议放弃 `Praxis`、执行改名（并返回 #15 / GLOSSARY 更新成员名），而不是继续追加文案补丁：

1. **律师 clearance 出具不利意见**：认为 `Benchmarks / Praxis` 在目标国家与 Nice 009/041/042 仍存在高混淆或侵权风险（尤其是 ETS 的 IC 042 测评服务/管理软件权利、Praxis Medicine Europe AB 的 `019341593` 纯文字标若获注册或 `019328633` 的覆盖范围、或 `runpraxis.ai` 法律 AI 的普通法在先使用主张），且对方拒绝共存（coexistence）或共存协议成本/限制不可接受。
2. **目标渠道占位失败**：决策落地时，推荐的核心标识（`0xnicholas/benchmarks` 主仓子目录之外所需的 `benchmarks-praxis` PyPI/npm 包名、`benchmarks-praxis.com` 域名等）已被他人抢注，且非我方原因无法取得，导致外部渠道名被迫退回裸 `praxis` 或与法律 AI 高度近似的名字。
3. **项目品牌目标与“弱排他 + 永久带前缀”不匹配**：团队决定该核心成员未来需要作为独立商业产品单独融资、独立售卖并持有强注册商标，或上线前小样本用户测试显示目标用户（AI 应用构建者 / 法律科技团队）听到 `Praxis` 时第一反应主要是“那个律所 AI 公司”“ETS 考试”或“Runway 的 Praxis-1 模型”，且加 `Benchmarks /` 前缀仍无法纠正——此时应在公开首发前改名，避免发布后付出迁移排行榜链接、论文引用与包依赖的成本。
4. **替代名称流程**：若触发改名，新候选名应沿用本次报告同样的核验流水线（官方商标库 USPTO + WIPO GBD + 目标国 CNIPA/EUIPO、RDAP 域名、npm/PyPI/GitHub/HF/Docker 命名空间、LLM benchmark/arXiv 重名、法律/金融/咨询场景 AI 产品重名），不凭直觉直接拍板。本次研究未预先验证任何替代成员名，故不提供“现成可用替代名”清单。

---

## 8. 检索覆盖与限制汇总（诚实边界）

| 领域 | 已直接覆盖并核验的一手来源 | 未覆盖 / 受限部分（因此结论中不能推断什么） |
|---|---|---|
| 商标 — 美国 | USPTO Trademark Search 后端索引（264 条 token `praxis`、90 条精确 `PRAXIS`、27 条 alive、IC 9/41/42 16 条；短语 `BENCHMARKS PRAXIS`/`PRAXIS BENCHMARKS`/`RUNPRAXIS` 为 0；`BENCHMARKS` alive 精确 2 条）+ 重点案卷经 USPTO 官方 TSDR JSON 代理逐件复核 | ① 仅做精确词与部分复合词检索，未做全面**发音近似、拼写近似**（如 `PRAXYS`、`PRAXIX`）与图形近似检索；② 未读取 TTABVUE 卷宗判断 Polymer 异议的对手方与法律依据（仅知 TSDR 状态为 TTAB opposition）；③ 未评估普通法 first-use 日期与商标共存协议全文。内部接口 `prod-v1-0-0/tmsearch` 非 USPTO 正式公开文档 API，未来字段可能变动 |
| 商标 — 欧盟 / 英国 / 马德里 | WIPO Global Brand Database 官方后端（聚合官方局数据），读取 EM/WO/GB 的精确 `PRAXIS` 记录、Nice 类、英文商品服务原文、`officeStatus` | EUIPO eSearch 原生站、TMview 在本环境超时；UK IPO 原生文本检索 403 Captcha。因此 EU/UK 记录未在 EUIPO/UKIPO 原生网页逐条二次核对最新状态；本报告给出了 EUIPO eSearch 官方深链供律师交叉复核 |
| 商标 — 中国 CNIPA 与其他法域 | 查明 WIPO GBD 不含 CNIPA 独立 office 数据集；侧面查询了指定 CN 的马德里 IR（3 条精确 PRAXIS 在 GBD 均 `Expired`） | **未直接查询 CNIPA 国内商标库**，也未逐一覆盖澳、加、新、日、韩、印等独立局。不能据此说“中国商标无冲突” |
| 域名 | Verisign / Identity Digital / PIR / Google Registry 官方 RDAP（含 IANA bootstrap 校验）对 30 余个域名逐一查询 | 404 仅代表未注册快照，不保证未来不被他人注册；`praxis.ai` 是否在 Afternic 挂售、售价多少未验证；`benchmarks.com` 网页正文未成功抓取（但 RDAP 注册事实已确认） |
| 发布渠道 | GitHub 鉴权 REST API（用户/组织、仓库、README 原文）、npm registry JSON、PyPI JSON、Hugging Face 公开 API 与页面状态、Docker Hub `/u/` 页面与 API（含随机对照校准）、crates.io API | npm scope 组织归属未核实（网页 403、user 端点 401）；GitHub 名称保留政策只能在实际创建时验证；X/LinkedIn/微信等社交 handle 未验证；Docker Hub 仓库列表 API 不能单独证明 namespace 空闲（已用对照实验规避误判） |
| 产品与论文重名 | 官网直接抓取（`runpraxis.ai`、`praxisai.legal`、`praxis-ai.com`、`runwayml.com` 技术报告、`praxismedicines.com`、`benchmarks.ai`）、YC 官方公司页、ACL Anthology 官方摘要页、arXiv 官方摘要页、GitHub 官方 README、PyPI 官方说明 | OpenReview 全文被 403 验证墙拦截（`PraxisBench` 依据搜索索引 PDF 片段交叉核验，标为部分核验）；`praxissolutions.com` 直连失败（依据官方域名的索引摘要与 PR Newswire 稿）；IJSREM 的 PRAXIS 论文本身来源可信度低且其所列 GitHub 仓库 404；产品收录截止与媒体曝光度以检索时可见页面为准，新创公司 stealth 产品可能未被发现 |

---

## 9. 附录 A：可复现的官方查询与精确请求体

以下均为 2026-12-24 实际执行并取得对应结果的查询，便于复核者重跑。注意商标与 RDAP 记录随时会变化，未来重跑结果不同属正常现象，不应反推本报告快照有误。

### A.1 USPTO 商标搜索请求（POST JSON）

端点：`POST https://tmsearch.uspto.gov/prod-v1-0-0/tmsearch`（请求头需 `Content-Type: application/json`，浏览器式 `User-Agent`，`Origin: https://tmsearch.uspto.gov`，`Referer: https://tmsearch.uspto.gov/`）

1. 全部含 token `praxis` 的记录（取前 500 条并指定返回字段以减小载荷）：
   ```json
   {
     "query": { "bool": { "must": [ { "term": { "wordmark": "praxis" } } ] } },
     "_source": ["id", "wordmark", "alive", "internationalClass", "registrationId", "ownerFullText", "filedDate", "goodsAndServices", "statusCode", "registrationDate"],
     "from": 0, "size": 500, "track_total_hits": true
   }
   ```
   返回 `hits.totalValue = 264`；在客户端对 `hits[].source.wordmark` 做 `strip().upper() == "PRAXIS"` 过滤得到 90 条，`alive == true` 得到 27 条。
2. 精确短语检查（把 `"query"` 中的字符串分别替换为 `"BENCHMARKS PRAXIS"`、`"PRAXIS BENCHMARKS"`、`"RUNPRAXIS"`）：
   ```json
   {
     "query": { "bool": { "must": [ { "query_string": { "query": "\"BENCHMARKS PRAXIS\"", "default_field": "wordmark" } } ] } },
     "from": 0, "size": 20, "track_total_hits": true
   }
   ```
   三个短语的 `hits.totalValue` 均为 `0`。
3. 家族词 `benchmarks`：同 1 结构将 `wordmark` term 改为 `"benchmarks"`，`size: 200`，返回 `totalValue = 84`；客户端过滤 `alive == true` 且 `wordmark` 为 `BENCHMARKS`/`BENCHMARK` 得 2 条。
4. 单案卷 TSDR 官方代理 GET（无需 key）：
   `GET https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=85340767`（把数字换成其他序列号即可）。
   注：TSDR 专用官方 API（`tsdrapi.uspto.gov`）要求 USPTO API key；上述 `tmsearch.uspto.gov/tsdr-api-v1-0-0/` 是 USPTO 商标搜索网页自身的详情代理（地址直接来自 USPTO `configuration.json` 的 `detailsUrl` 字段）。

### A.2 WIPO Global Brand Database 查询条件

- 公开界面入口：<https://branddb.wipo.int/en/similarname>（`/en/quicksearch` 在当前前端路由中重定向到 `/en/similarname`）。
- 使用接口（网页前端同源调用，需先完成页面自带的 Altcha PoW 验证取得会话 cookie `session_id` 与 `HashSearch` 请求头，响应体为前端以会话派生密钥 AES-ECB 加密的 JSON）：
  - 列表检索：`POST https://api.gbd.globaldb.prd.web1.wipo.int/search`
  - 摘要批量详情：`GET https://api.gbd.globaldb.prd.web1.wipo.int/docsidx?st13=<ST13>&images=false&lang=en`（可多个 `st13` 参数）
  - 单件完整详情：`GET https://api.gbd.globaldb.prd.web1.wipo.int/doc?st13=<ST13>&lang=en&images=false`
- 检索请求核心结构（以 `EM` 为例，`WO`、`GB` 替换 `office` 值即可）：
  ```json
  {
    "sort": "score desc", "start": 0, "rows": 200,
    "asStructure": {
      "boolean": "AND",
      "bricks": [
        { "key": "brandName", "value": "PRAXIS", "strategy": "Exact" },
        { "key": "office", "value": ["EM"], "strategy": "any_of" }
      ]
    }
  }
  ```
  指定中国的马德里 IR 查询把第二个 brick 换成 `{ "key": "designation", "value": ["CN"], "strategy": "any_of" }`。
- 记录永久查询入口（浏览器中打开）：`https://branddb.wipo.int/en/similarname/brand/<ST13>`。

### A.3 RDAP 与包管理器查询 URL 模板

- RDAP：
  - `GET https://rdap.verisign.com/com/v1/domain/<name>.com`（404 = 未注册）
  - `GET https://rdap.identitydigital.services/rdap/domain/<name>.ai`（IANA `dns.json` 对 `.ai` 指向的 RDAP；404 且 JSON `title: Object not found` = 未注册）
  - `GET https://rdap.publicinterestregistry.org/rdap/domain/<name>.org`
  - `GET https://pubapi.registry.google/rdap/domain/<name>.dev`
- npm：`GET https://registry.npmjs.org/<package>`（200 = 包存在，404 = 包不存在）
- PyPI：`GET https://pypi.org/pypi/<package>/json`（200 = 存在，404 = 不存在）
- GitHub（鉴权）：`GET https://api.github.com/users/<handle>`、`GET https://api.github.com/repos/<owner>/<repo>`
- Docker Hub（用于判断命名空间是否存在）：`GET https://hub.docker.com/u/<namespace>`（HTML 200 且 `<title>` 为对应名 vs 404；不要单独依赖 `/v2/repositories/<ns>/`）
- Hugging Face handle：`GET https://huggingface.co/<handle>`（注意 `praxis` 会 301/重定向到大小写规范的 `/Praxis`）；数据集搜索 `GET https://huggingface.co/api/datasets?search=praxis&limit=20`。

---

## 10. 主要来源索引（按类别汇总，访问日期均为 2026-12-24）

- **官方商标公告 / 官方商标局接口**
  - ETS 官方商标清单（`PRAXIS®` Primary Brands / Program/Assessments）：<https://www.ets.org/legal/trademarks/owned.html>
  - USPTO Trademark Search：<https://tmsearch.uspto.gov/>（配置 `https://tmsearch.uspto.gov/configuration.json`；查询接口 `POST https://tmsearch.uspto.gov/prod-v1-0-0/tmsearch`）
  - USPTO TSDR 数据代理示例（其他 SN 见正文表格）：
    - ETS Reg 4479538（SN 85340767）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=85340767>
    - ETS abandoned 申请（SN 98242068）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=98242068>
    - Praxis EMR（SN 78226025）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=78226025>
    - Polymer IPR（SN 98979457）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=98979457>
    - Praxis Dental（SN 99912076）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99912076>
    - `PRAXIS AI`（SN 99159999）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99159999>
    - `ZYTER PRAXIS`（SN 99743256）：<https://tmsearch.uspto.gov/tsdr-api-v1-0-0/tsdr-api?serialNumber=99743256>
  - WIPO Global Brand Database：<https://branddb.wipo.int/en/similarname>（各记录 `https://branddb.wipo.int/en/similarname/brand/<ST13>` 深链见 §3.2 表格）
  - IANA RDAP bootstrap：<https://data.iana.org/rdap/dns.json>
- **AI / benchmark 官方一手来源**
  - ACL Anthology PRAXIS 论文页：<https://aclanthology.org/2026.findings-emnlp.741/> 及 HF 数据集 <https://huggingface.co/datasets/au-hf/praxis>
  - IJSREM PRAXIS 多智能体评测框架 PDF：<https://ijsrem.com/download/praxis-a-production-benchmarking-framework-for-multi-agent-ai-systems/fulltext.pdf>
  - Runway Praxis-1 官方研究页与仓库：<https://runwayml.com/research/praxis-1-video-pretraining-to-robot-control>、<https://runwayml.com/product/robotics>、<https://github.com/runwayml/praxis-1-oss>
  - Praxis 法律 AI（YC 公司与官网）：<https://runpraxis.ai/>、<https://www.ycombinator.com/companies/praxis>
  - Praxis AI（制造业 YC 公司）：<https://www.ycombinator.com/companies/praxis-ai>
  - Praxis AI（Digital Twins）：<https://praxis-ai.com/>
  - Praxis Agent 法律 MCP：<https://praxisai.legal/>
  - Praxis Agents OS：<https://www.praxis-agents.ai/>
  - Praxis Solutions / KAIA：<https://www.praxissolutions.com/kaia/>、<https://www.prnewswire.com/news-releases/introducing-kaia-praxis-solutions-unveils-ai-powered-financial-analysts-for-wealth-and-asset-managers-302326912.html>
  - Praxis-proxy / Red Hat Praxis ExtProc：<https://github.com/praxis-proxy/praxis>、<https://github.com/praxis-proxy/benchmarks>、<https://github.com/opendatahub-io/praxis-extproc>、<https://docs.redhat.com/documentation/red_hat_openshift_ai/3.6/configure-praxis_extproc_for_models_as_a_service>
  - `praxis-eval` 评测包与文档：<https://pypi.org/project/praxis-eval/>、<https://github.com/Chaoqi-LIU/praxis-eval>、<https://chaoqi-liu.com/praxis-eval/>
  - PyPI `praxis`（Google）与 `praxis-ai`（CI 评测门禁）与 `benchmarks`：<https://pypi.org/pypi/praxis/json>、<https://pypi.org/project/praxis-ai/>、<https://pypi.org/pypi/benchmarks/json>、<https://github.com/google/praxis>
  - 机器人 PRAXIS benchmark：<https://github.com/Physical-Super-Intelligence/PRAXIS>
  - PraxisMemBench：<https://github.com/QMMMS/PraxisMemBench>、<https://huggingface.co/api/datasets?search=praxis&limit=20>
  - OpenReview `F1PdFGnBPa`（部分核验，见 §2.1）：<https://openreview.net/forum?id=F1PdFGnBPa>、<https://openreview.net/pdf?id=F1PdFGnBPa>
  - arXiv 研究缩写：<https://arxiv.org/abs/2511.22074>、<https://arxiv.org/abs/2605.23169>、<https://arxiv.org/abs/2512.22113>、<https://arxiv.org/html/2503.16965v2>
  - Corsac 第三方法律 AI 目录条目（仅作目录使用证据）：<https://corsac.ai/evals/praxis>
- **域名与基准站点**
  - RDAP 精确链接已逐一列于 §4.1 / §4.2 表格；
  - 已在线占位的 `benchmarks.ai` AI benchmark 目录：<https://benchmarks.ai/>
  - ETS Praxis 官方站与域名：<https://praxis.ets.org/>、<https://praxis.org/>
