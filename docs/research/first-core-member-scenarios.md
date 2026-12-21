# 首个核心成员的候选服务场景研究

- **检索日期**：2026-12-21
- **研究对象**：围绕 **AI 应用构建者** 的 **模型选型** 决策，首个 **核心成员** 可覆盖的候选 **服务场景**（对应 GitHub issue [#12](https://github.com/0xnicholas/benchmarks/issues/12)，父地图 [#11](https://github.com/0xnicholas/benchmarks/issues/11)）
- **证据原则**：核心事实以一手来源为准（benchmark 论文/官方页面、厂商官方定价页、官方 GitHub）；内部已有研究（Mercor 设计研究、tokencamp 资产盘点）作为已核实的事实输入引用。术语遵循 `GLOSSARY.md`。
- **标注约定**：
  - **【官方】**：来源明确写出的陈述或数字；
  - **【观察】**：直接从官方页面、数据结构或仓库中看到的结构；
  - **【推断】**：基于上述证据的分析判断，不代表任何来源方立场；
  - **【待核实】**：存在二手来源说法但本次未能以一手来源确认。
- **边界**：本研究提供候选比较与推荐，不代替人类作出最终选择。

---

## 1. 执行摘要

1. **提出 4 个有事实依据的候选服务场景**（规范名称按 `<行业或专业领域> / <具体任务或工作流>`）：
   - **场景 A：软件工程 / 真实仓库 Issue 修复**（SWE-bench 谱系）
   - **场景 B：客户服务 / 政策约束下的工单解决**（τ-bench 谱系 + Intercom Fin 的市场锚点）
   - **场景 C：企业数据分析 / 自然语言取数与报表工作流**（Spider 2.0 / BIRD 谱系）
   - **场景 D：金融专业服务 / 投研与财务分析交付物**（GDPval / Mercor APEX 谱系）
2. **研究推荐：首选场景 B（客户服务 / 政策约束下的工单解决），备选场景 C。** 核心理由：场景 B 是四个候选中唯一已经存在"按有效工作计价"市场的场景——Intercom Fin 官方定价 $0.99/解决（"答不出不收费"、重开退款），官方页面引用 Anthropic 支持团队约 79% 解决率、月均约 56 万次解决——**有效工作经济性** 的计价单位已被市场验证，与本产品差异化的首要支点直接对齐；同时 τ-bench/τ²-bench 提供开源 harness、确定性数据库终态评分与 pass^k 可靠性指标，**真实工作能力** 与一致性可在首个版本内以低自建成本评估。（[Intercom 定价页](https://www.intercom.com/pricing)、[τ-bench 论文](https://arxiv.org/abs/2406.12045)、[τ²-bench 论文](https://arxiv.org/abs/2506.07982)）
3. **场景 A 证据最成熟但不建议作为首个场景**：任务来源与评分基础设施最完备（SWE-bench Verified 500 题人工核验、Docker harness），但污染问题被 OpenAI 官方明确承认、榜单供给已高度饱和，新进入者难以在该场景建立信任增量；其 FAIL_TO_PASS/PASS_TO_PASS 测试范式与 Docker 冻结环境应作为方法学资产被吸收。（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)）
4. **场景 D 单任务经济价值最高但首个版本交付可行性最低**：GDPval 与 Mercor APEX 证明该形态可行，但它依赖专家网络生产任务与 rubric、依赖 LLM judge 评分，对新团队而言信任基线成本最高；建议列为后续候选，待专家合作渠道（可含行业伙伴）建立后再评估。（[GDPval 论文](https://arxiv.org/abs/2510.04374)、内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））
5. **关键未知**（详见 §6）：真实客服工单语料的伙伴可得性未确认；SWE-bench Verified "2026-02 被 OpenAI 弃用"的说法只有二手来源；τ³-Bench 的细节未取得一手文档；各场景实际单任务运行成本需实测。

---

## 2. 候选场景 A：软件工程 / 真实仓库 Issue 修复

### 2.1 规范场景描述

AI 应用构建者在编码助手/编码 agent 产品中进行 **模型选型**：给定真实开源仓库与一条真实 GitHub issue（问题陈述），**完整任务系统**（模型 + 统一 scaffold + 容器化环境）须产出补丁，以 FAIL_TO_PASS（修复目标问题）与 PASS_TO_PASS（不破坏既有功能）两组测试全部通过为任务成功；成本侧记录 token、时间与运行资源。任务来源范式为"已解决的 issue–PR 对"：SWE-bench 从 12 个流行 Python 开源仓库约 90,000 个 PR 中筛出 2,294 题，OpenAI 与原作者合作发布经 93 名专业开发者三重复核的 500 题人工核验子集 SWE-bench Verified；Scale AI 的 SWE-bench Pro 扩展到 1,865 题、41 个仓库，并设公开集/私有 held-out 集/商业合作集三层以防污染。**【官方】**（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)）

### 2.2 目标用户与真实决策

编码 agent、IDE 助手、DevOps 自动化产品的构建者；真实决策是"我的编码产品在该切换到哪个模型/是否值得为更强模型付溢价"。该决策在市场上有直接的代理指标：SWE-Lancer 把 1,400+ 个 Upwork 真实自由职业任务与 $1M 真实报酬挂钩（$50 的 bug 修复到 $32,000 的功能实现），把模型表现直接映射为货币价值。**【官方】**（[SWE-Lancer 论文](https://arxiv.org/abs/2502.12115)）

### 2.3 经济价值与任务真实性

任务即真实仓库的真实缺陷与功能请求，真实性为该谱系最强项；SWE-Lancer 进一步给出每任务的美元标价。但 SWE-bench Verified 的难度分布偏轻：77.8% 原始样本被标注者估计为 1 小时内可完成，Verified 集中 >1 小时任务不足 10%——与"值得付费的专业工作"的中位数存在差距；SWE-bench Pro 正是为补上长程、企业级复杂度而生（任务可达专业工程师数小时到数天）。**【官方】**（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)）

### 2.4 任务来源可得性

**优。** GitHub issue–PR 对是公开、持续再生的来源；SWE-bench Verified 全量公开，SWE-bench Pro 公开 11 个仓库的子集并保留 held-out/商业集；OpenAI 同时开源了容器化评测 harness 与全部人工标注。**【官方】**（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)）

### 2.5 真实工作能力可评估性

**优。** 程序化测试（F2P + P2P）确定性评分，无需 LLM judge；OpenAI 的核验流程（每题 3 名标注者、取最严重标签、68.3% 样本被剔除）示范了如何把"题不可解/测试不公"这类信任缺陷系统性筛掉。**【官方】**（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)）

### 2.6 有效工作成本可测量性

任务在 Docker 中运行，token/时间/重试可完整记账；SWE-Lancer 提供美元计价锚点。但 OpenAI 官方也记录 scaffold 差异巨大（GPT-4 在 SWE-bench Lite 上 2.7%–28.3% 随 scaffold 变化），说明"共同任务配置"约束在此场景尤为重要，否则成本比较无效。**【官方】**（[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)）

### 2.7 信任基线可满足性

**风险集中项。** OpenAI 官方明确指出：SWE-bench 由公开 GitHub 仓库爬取构成，预训练于互联网文本的基础模型很可能已对任务污染；这是 OpenAI 官方写进发布页的限制。SWE-bench Pro 以私有 held-out + 商业合作仓库应对，但商业集任务细节不可外部核查。另有二手来源称 OpenAI 于 2026-02 起不再推荐 SWE-bench Verified 并转向 SWE-bench Pro——**【待核实】**，本次未取得 OpenAI 一手声明。（[OpenAI SWE-bench Verified 限制段](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)、二手说法见 [MDPI 综述附录](https://www.mdpi.com/2504-4990/8/6/141)）

### 2.8 首个版本交付可行性

高（开源 harness + 公开任务 + 确定性评分），但**差异化低**：官方榜单与第三方复跑已大量存在，新产品在"再做一个 SWE 榜"上没有信任增量；要做增量须转向未覆盖的工作流（如 SWE-bench Pro 的 held-out/商业集路线），而那是重资产路线。**【推断】**

### 2.9 证据来源与主要风险

- 来源：[OpenAI SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)、[SWE-bench Pro 论文](https://arxiv.org/abs/2509.16941)、[SWE-Lancer 论文](https://arxiv.org/abs/2502.12115)。
- 风险：训练污染公开化；榜单饱和导致信任增量低；Python 开源仓库分布不代表构建者客户的私有技术栈；Verified 弃用说法未核实。

---

## 3. 候选场景 B：客户服务 / 政策约束下的工单解决

### 3.1 规范场景描述

AI 应用构建者在客服/支持 agent 产品中进行 **模型选型**：**完整任务系统**（模型 + 统一 agent scaffold + 领域 API 工具 + 政策文档）与 LLM 模拟用户进行多轮对话，须在遵守书面政策（退款规则、身份核验、权限边界）的前提下完成工单目标；评分在对话结束后比较数据库终态与标注目标状态，属确定性判定；可靠性以 pass^k（同一任务 k 次独立试验全部成功的概率）度量。τ-bench（Sierra，ICLR 2025）首发零售与航空域；τ²-bench 扩展为电信域的 dual-control 环境（用户也须操作工具，建模为 Dec-POMDP），并提供从原子组件程序化生成可验证任务的组合式任务生成器。**【官方】**（[τ-bench 论文](https://arxiv.org/abs/2406.12045)、[τ²-bench 论文](https://arxiv.org/abs/2506.07982)）

### 3.2 目标用户与真实决策

构建客服 agent、帮助台自动化、BPO 替代产品的团队；真实决策是"我的客服 agent 用哪个底座模型，能否把人工坐席量降下来"。该决策的商业规模有直接证据：Intercom 官方定价页把 Fin AI Agent 按 **$0.99/解决（outcome）** 计价并承诺"答不出不收费、每会话最多计一次、重开退款"，且引用 Anthropic 支持团队负责人称月均约 560,000 次解决、解决率约 79%——说明"按有效工作付费"已是真实采购口径，而背后的模型选型正是要优化的成本/质量杠杆。**【官方】**（[Intercom 定价页](https://www.intercom.com/pricing)）

### 3.3 经济价值与任务真实性

客服工单是持续性、高频、按件计量的真实工作负载，经济价值可被市场计件价格直接标定（$0.99/解决作为外部参照系）。任务真实性方面，τ-bench 的政策文档与数据库操作来自对真实客服工作流的抽象，但本质是合成环境；τ²-bench 论文的动机正是"真实技术支持中用户也要动手改共享状态"，说明该谱系在主动逼近真实交互结构。**【官方+推断】**（[Intercom 定价页](https://www.intercom.com/pricing)、[τ²-bench 论文](https://arxiv.org/abs/2506.07982)）

### 3.4 任务来源可得性

**良，但有缺口。** τ-bench/τ²-bench 代码与任务公开（Sierra Research GitHub），τ²-bench 的组合式生成器可以程序化扩充任务覆盖；但真实工单语料（对话记录、知识库、政策文档）属企业私有，公开来源没有；行业伙伴若能提供脱敏工单与政策文档，可显著提升任务真实性——Tokencamp 作为 **行业伙伴** 的角色（行业知识、任务来源）与此契合，但本次未确认其持有客服类语料。**【官方+推断】**（[τ²-bench GitHub](https://github.com/sierra-research/tau2-bench)）

### 3.5 真实工作能力可评估性

**优。** 终态数据库比对是确定性评分，不依赖 LLM judge 判质量；pass^k 直接把"偶尔做对"与"稳定做对"分开——τ-bench 报告 gpt-4o 级 agent 任务成功率 <50%，且 retail 域 pass^8 <25%，一致性问题可被量化暴露。τ²-bench 进一步把错误分解为推理错误与沟通/协同错误，支持失败模式分析（**模型选型简报** 的关键内容）。**【官方】**（[τ-bench 论文](https://arxiv.org/abs/2406.12045)、[τ²-bench 论文](https://arxiv.org/abs/2506.07982)）

### 3.6 有效工作成本可测量性

**优，且为四候选中最佳。** 任务天然按"一次会话解决"计量，token、工具调用、会话时长可完整入账；市场已存在每件价格参照（$0.99/解决）使"完成有效工作的成本"可与外部价格直接对照；失败/重试会话的成本天然落入同一计量单位（每次会话即一次成本事件）。**【推断】**，依据 [Intercom 定价页](https://www.intercom.com/pricing) 的计价结构与 τ-bench 的会话式协议。

### 3.7 信任基线可满足性

**良。** 确定性终态评分 + 公开 harness + pass^k 满足可核查与可复现的基本要求；τ²-bench 的用户模拟器与环境耦合（行为受工具与可观察状态约束）提高了模拟保真度。残余风险：LLM 扮演的用户与真实用户分布仍有差距；模拟环境自包含、不接触真实外部系统；τ³-Bench（Sierra + Princeton 银行业务，97 题，程序化数据库状态检查）已在 Mercor 榜单作为合作方 benchmark 出现，说明该谱系在向真实行业纵深演进，但其一手文档本次未取得。**【官方+推断】**（[τ²-bench 论文](https://arxiv.org/abs/2506.07982)、τ³-Banking 条目转引自内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））

### 3.8 首个版本交付可行性

**高。** τ²-bench 开源、可容器化运行；确定性评分省去 judge 校准工程；任务生成器降低任务扩充成本；首版可覆盖 1 个领域（如电信或零售）数十到百余任务，产出首份 **模型选型简报**（真实工作能力筛选 + 有效工作经济性比较 + 失败模式）。**【推断】**

### 3.9 证据来源与主要风险

- 来源：[τ-bench 论文](https://arxiv.org/abs/2406.12045)、[τ²-bench 论文](https://arxiv.org/abs/2506.07982)、[τ²-bench GitHub](https://github.com/sierra-research/tau2-bench)、[Intercom 定价页](https://www.intercom.com/pricing)。
- 风险：Sierra 自身运营榜单（需以"有效工作经济性 + 选型简报"差异化，而非再做一个成功率榜）；合成环境与真实工单分布的差距需随结论披露；模拟用户保真度有限；真实语料依赖伙伴。

---

## 4. 候选场景 C：企业数据分析 / 自然语言取数与报表工作流

### 4.1 规范场景描述

AI 应用构建者在 BI 助手、数据 agent、"对话式取数"产品中进行 **模型选型**：**完整任务系统** 须理解企业级数据库（schema 常超 1,000 列、本地与云混合、多种 SQL 方言），探索元数据、借助执行反馈迭代、多步生成并执行 SQL，交付正确的数据结果。Spider 2.0（ICLR 2025）提供 632 个来自真实企业级数据库用例的 text-to-SQL 工作流问题；BIRD（NeurIPS 2023）提供 12,751 对 text-to-SQL、95 个数据库共 33.4GB、覆盖 37 个专业领域，并显式评测 SQL 执行效率。**【官方】**（[Spider 2.0 论文](https://arxiv.org/abs/2411.07763)、[BIRD 论文](https://arxiv.org/abs/2305.03111)）

### 4.2 目标用户与真实决策

数据平台团队、BI 产品构建者、为业务方提供"自然语言问数"功能的应用团队；真实决策是"取数 agent 底座选哪个模型，准确率与每次查询成本是否达到可上线水平"。**【推断】**（场景存在性由 Spider 2.0/BIRD 的企业导向佐证：[Spider 2.0 论文](https://arxiv.org/abs/2411.07763)）

### 4.3 经济价值与任务真实性

数据库取自真实数据应用（含脏数据、超宽表、外部知识），Spider 2.0 任务源自企业级用例；分析师取数是持续高频工作负载。经济价值的直接货币标定弱于场景 A/B（无公开计件价格），需以分析师工时折算。**【官方+推断】**（[Spider 2.0 论文](https://arxiv.org/abs/2411.07763)、[BIRD 论文](https://arxiv.org/abs/2305.03111)）

### 4.4 任务来源可得性

**良。** 两个 benchmark 的数据集与代码公开；真实企业数据库 schema/数据仍属私有，公开集以外扩充需要新数据源或合成。**【官方】**（[Spider 2.0 站点](https://spider2-sql.github.io/)、[BIRD 论文](https://arxiv.org/abs/2305.03111)）

### 4.5 真实工作能力可评估性

**优。** 执行准确率（execution accuracy）是确定性判定；BIRD 提供人类专家基线 92.96%（ChatGPT 发布时仅 40.08%），Spider 2.0 上最强 o1-preview agent 框架仅 21.3%，头部空间与区分度明确。**【官方】**（[BIRD 论文](https://arxiv.org/abs/2305.03111)、[Spider 2.0 论文](https://arxiv.org/html/2411.07763v2)）

### 4.6 有效工作成本可测量性

**良。** 每次取数任务可记录模型 token、SQL 执行耗时与计算资源；BIRD 已把"SQL 效率"列为评测维度，与成本测量自然衔接；但"一次成功取数"的边界（允许几轮修正、是否计入澄清对话）需要自定义口径。**【官方+推断】**（[BIRD 论文](https://arxiv.org/abs/2305.03111)）

### 4.7 信任基线可满足性

**良。** 确定性执行比对 + 公开 leaderboard 传统；风险：公开数据库已进入训练语料的可能性（benchmark 发布于 2023–2024）；结果对 harness（agent 框架、执行反馈轮数）敏感，须锁定共同任务配置。**【推断】**

### 4.8 首个版本交付可行性

中高。执行类评分工程成熟；但环境搭建（多数据库、方言、数据量）重于场景 B；报表/可视化交付物的质量评估超出确定性执行比对范围，首版应限定在"取数正确性 + 成本"。**【推断】**

### 4.9 证据来源与主要风险

- 来源：[Spider 2.0 论文](https://arxiv.org/abs/2411.07763)、[Spider 2.0 站点](https://spider2-sql.github.io/)、[BIRD 论文](https://arxiv.org/abs/2305.03111)。
- 风险：公开数据污染；企业私有 schema 与公开分布差距；无市场计件价格锚点，经济叙事弱于 B。

---

## 5. 候选场景 D：金融专业服务 / 投研与财务分析交付物

### 5.1 规范场景描述

AI 应用构建者在投研助手、财务分析 copilot、专业服务自动化产品中进行 **模型选型**：**完整任务系统** 须基于附件资料（财务模型、年报、研究材料）产出专业交付物（投资分析、财务备忘录、月末结账计算等），由专家编写的二值 rubric 逐条判定。GDPval（OpenAI）覆盖 9 大 GDP 部门 44 个职业、由平均 14 年经验的专业人士构建任务，开放 220 题 gold 子集与公开自动评分服务；Mercor APEX 系列（投行/咨询/法律/会计）证明该形态可产品化为"世界 → 任务 → rubric → judge"管线。**【官方】**（[GDPval 论文](https://arxiv.org/abs/2510.04374)、内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））

### 5.2 目标用户与真实决策

金融科技、投研工具、会计自动化产品的构建者；真实决策是"模型交付的专业文档能否达到分析师可用的质量，值不值得替换人工初稿"。**【推断】**

### 5.3 经济价值与任务真实性

单任务经济价值为四候选中最高（GDPval 按 GDP 贡献选职业；APEX 锁定投行/咨询等高时薪职业）；GDPval 官方结论：前沿模型交付质量已接近行业专家，且配合人工监督可显著更便宜更快。**【官方】**（[GDPval 论文](https://arxiv.org/abs/2510.04374)）

### 5.4 任务来源可得性

**弱（对新团队）。** GDPval 仅公开 220 题 gold 子集，其余 1,100 题私有；Mercor 的任务生产能力建立在自有专家平台上（数百名平均 10+ 年经验专家、多轮审核管线），新团队无此基础设施；公开网页上没有可再生的投行级任务来源。**【官方+推断】**（[GDPval 论文](https://arxiv.org/abs/2510.04374)、内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））

### 5.5 真实工作能力可评估性

**中。** 依赖专家 rubric + LLM judge；Mercor 的实践表明 judge 必须经人工标注校准（APEX-Accounting 报告 judge F1 = 0.970、标注者 Fleiss κ = 0.857）才可辩护——这是一套需要专家标注预算的配套工程。**【官方】**（内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））

### 5.6 有效工作成本可测量性

**良。** GDPval 官方已分析"模型 + 人工监督 vs 纯专家"的成本速度对比；Mercor Human Baselines 研究给出"前沿模型按每准则成本比初级会计师便宜一个数量级以上"的口径；但交付物返工率（人工修改成本）难以在自动评测中入账。**【官方+推断】**（[GDPval 论文](https://arxiv.org/abs/2510.04374)、内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树））

### 5.7 信任基线可满足性

**最难。** 评分依赖 judge（须校准）、任务私有化要求高（防污染）、发布者需独立复核专家产物；Mercor 自身也存在"所有分数自报、无第三方复现"的证据缺口。新团队在该场景建立信任的成本最高。**【官方+推断】**（内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树） §7.2）

### 5.8 首个版本交付可行性

**低。** 需要专家网络、judge 校准集、领域世界构建三重重资产；GDPval 公开 220 题可作为低成本起点，但题目跨 44 个职业、与"聚焦服务场景"的定位冲突，且公开子集已随公开发布进入污染风险区。**【推断】**

### 5.9 证据来源与主要风险

- 来源：[GDPval 论文](https://arxiv.org/abs/2510.04374)、[GDPval-AA（Artificial Analysis 复跑口径）](https://artificialanalysis.ai/evaluations/gdpval-aa)、内部 Mercor 设计研究（`docs/research/mercor-benchmarks-design.md`，主工作树）。
- 风险：专家依赖、judge 信任链长、与 OpenAI/Mercor 正面重叠、交付物"接近专家"的官方结论若成立反而压缩选型差异空间（区分度下降）。

---

## 6. 横向比较

| 维度 | A：软件工程/Issue 修复 | B：客服/工单解决 | C：数据分析/取数工作流 | D：金融/投研交付物 |
|---|---|---|---|---|
| 目标用户决策密度 | 高 | 高（有 $0.99/解决采购口径佐证） | 中高 | 高但小众 |
| 任务经济价值锚点 | 强（SWE-Lancer $1M 实付） | **强（市场按件计价）** | 中（工时折算） | 强（GDP 加权） |
| 任务来源可得性 | 优（公开可再生） | 良（公开 harness + 生成器；真实语料私有） | 良（公开；扩充受限） | 弱（依赖专家网络） |
| 真实工作能力可评估性 | 优（确定性测试） | 优（终态比对 + pass^k） | 优（执行准确率，有人类基线） | 中（judge 依赖） |
| 有效工作成本可测量性 | 良 | **优（计量单位=有效工作本身）** | 良 | 良（返工成本难入账） |
| 信任基线可满足性 | 差（官方承认污染） | 良 | 良 | 难（judge 校准+私有任务+自报分数） |
| 首版交付可行性 | 高但差异化低 | **高** | 中高 | 低 |
| 竞争/差异化空间 | 饱和 | 中（须避开 Sierra 榜单口径） | 中 | 正面重叠 OpenAI/Mercor |

**推荐排序【推断】**：

1. **首选 B（客户服务 / 政策约束下的工单解决）**：唯一同时具备"市场验证的有效工作计价单位 + 确定性评分 + 开源 harness + 一致性指标 + 明确经济叙事"的候选；与本组合 **有效工作经济性** 差异化支点对齐度最高；首版可在单一领域以数十至百余任务交付首份 **模型选型简报**。
2. **备选 C（企业数据分析 / 取数工作流）**：评估确定性同样优秀且有人类基线，若 B 的真实语料/伙伴路径受阻，C 是最稳妥的替代；短板是经济叙事需自建。
3. **A 作为方法学资产而非首个场景**：吸收其 F2P/P2P 测试范式、人工三审剔除不可解题的流程与 Docker 冻结环境；不在饱和市场做首个发布。
4. **D 列为后续候选**：待专家合作渠道（可经由 **行业伙伴**）与 judge 校准能力建立后再评估；其经济价值证据（GDPval、APEX）应保留为规划输入。

**关键未知**：

- 真实客服工单语料与政策文档能否经行业伙伴获得（决定 B 的任务真实性能否超越合成环境）；
- "OpenAI 已弃用 SWE-bench Verified"仅有二手来源【待核实】，影响 A 的污染叙事强度；
- τ³-Bench 一手文档未取得，B 谱系的最新演进细节不完整；
- 各场景单任务实际运行成本（token × 模型价 × 重试）需实测，本研究未运行任何评测；
- B 场景下 Sierra 官方榜单当前的覆盖范围与更新频率未核实，差异化空间按"经济性简报"假设成立。

---

## 7. 来源清单

> 以下 URL 均于 2026-12-21 检索。内部文档为本仓库既有研究，作为已核实事实输入。

### 7.1 一手来源（论文 / 官方页面 / 官方仓库）

| 标题 | URL | 用途 |
|---|---|---|
| τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains（arXiv:2406.12045） | <https://arxiv.org/abs/2406.12045> | 场景 B：协议、终态评分、pass^k、gpt-4o <50%、pass^8<25% |
| τ²-Bench: Evaluating Conversational Agents in a Dual-Control Environment（arXiv:2506.07982） | <https://arxiv.org/abs/2506.07982> | 场景 B：dual-control、组合式任务生成器、用户模拟器保真 |
| sierra-research/tau2-bench | <https://github.com/sierra-research/tau2-bench> | 场景 B：开源 harness 可得性 |
| Intercom 官方定价页 | <https://www.intercom.com/pricing> | 场景 B：$0.99/outcome、答不出不收费、重开退款、Anthropic 案例（约 56 万次/月、约 79%） |
| Introducing SWE-bench Verified（OpenAI） | <https://openai.com/index/introducing-swe-bench-verified/> | 场景 A：500 题、93 标注者、68.3% 剔除、GPT-4o 33.2%、官方污染声明、scaffold 方差 |
| SWE-Bench Pro（arXiv:2509.16941） | <https://arxiv.org/abs/2509.16941> | 场景 A：1,865 题、公开/held-out/商业三层、抗污染 |
| SWE-Lancer（arXiv:2502.12115） | <https://arxiv.org/abs/2502.12115> | 场景 A：1,400+ Upwork 任务、$1M 实付、$50–$32,000 标价 |
| Spider 2.0（arXiv:2411.07763，ICLR 2025） | <https://arxiv.org/abs/2411.07763> / <https://arxiv.org/html/2411.07763v2> | 场景 C：632 企业级任务、>1,000 列、最佳 21.3% |
| Spider 2.0 官方站点 | <https://spider2-sql.github.io/> | 场景 C：任务与数据可得性 |
| BIRD（arXiv:2305.03111，NeurIPS 2023） | <https://arxiv.org/abs/2305.03111> | 场景 C：12,751 对、95 库 33.4GB、人类 92.96% vs ChatGPT 40.08%、SQL 效率 |
| GDPval（arXiv:2510.04374） | <https://arxiv.org/abs/2510.04374> | 场景 D：44 职业、9 部门、14 年均经验、220 题 gold 公开 + 公开评分服务、接近专家质量 |
| GDPval-AA（Artificial Analysis） | <https://artificialanalysis.ai/evaluations/gdpval-aa> | 场景 D：第三方复跑口径存在的证据 |

### 7.2 二手来源（仅作线索，未支撑核心事实）

| 标题 | URL | 备注 |
|---|---|---|
| MDPI 综述附录（称 OpenAI 2026-02 弃用 SWE-bench Verified） | <https://www.mdpi.com/2504-4990/8/6/141> | 【待核实】未取得 OpenAI 一手声明 |

### 7.3 内部事实输入（本仓库既有研究）

| 文档 | 路径 | 用途 |
|---|---|---|
| Mercor benchmarks 设计研究 | `docs/research/mercor-benchmarks-design.md`（主工作树，检索日 2026-12-19） | 场景 D 的专家管线、judge 校准、APEX 事实；τ³-Banking 转引；自报分数证据缺口 |
| Benchmarks 统一术语 | `GLOSSARY.md` | 场景命名与服务场景/完整任务系统/有效工作经济性等术语口径 |
| tokencamp 产品资产盘点（issue #2 resolution） | 分支 `research/tokencamp-product-assets` 的 `docs/research/tokencamp-product-assets.md` | 既有资产边界：tokencamp-benchmarks 为独立相关项目，与 tokencamp API/结算硬绑定，不预设为首个场景 |

---

*报告结束。检索日期：2026-12-21。*
