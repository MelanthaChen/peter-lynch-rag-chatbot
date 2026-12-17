# 项目交接文档 — Multi-Investor RAG Chatbot（个人版）

> 交接时间：2026-12-17。公开仓库保留 Lynch 应用、署名和六位投资人的来源清单，不分发六人原文或索引。以下是原始技术交接与路线图。

---

## 1. 这是个什么项目（干嘛的）

一个"和传奇投资人对话"的 Web 应用：用户选一位投资人（Peter Lynch、Warren Buffett、Charlie Munger、Benjamin Graham、George Soros、Richard Wyckoff、Jesse Livermore），用他本人的著作/信件/演讲做知识库（RAG），以他的视角和口吻回答问题；同一个界面里还有股票基本面比率 dashboard 和 K-Means 聚类的 long/short 选股名单。终极形态是 **panel 模式**：同时选几个人问同一个问题，他们先各自作答，再互相点评讨论。

它脱胎于 CSYE7380（Gen AI，Prof. Yizhen Zhao）的期末团队项目 Team Lynch（研究 Peter Lynch），现在是你的个人项目：底座来自团队整合版，但 chatbot 后端已换成你自己的 RAG pipeline，署名、README、后续开发都归你。

## 2. 目标是什么

1. **课程层面（已达成）**：满足教授 Final Project 要求——Part I 用团队 Q&A 数据做 chatbot（手写 Transformer 或 RAG 框架），Part II 在同一 UI 集成投资策略；展示时讲代码和 UI 本身，评分看 UI 设计 + 代码实现准确性。2026-12-11 已展示，教授评价很好。
2. **个人产品层面（进行中）**：把它做成你名下独立的、可公开的项目——七位投资人可单选问答，最终实现多人 panel 互聊。
3. **简历层面**：一个能点开的 GitHub repo + 一套讲得清的技术故事（混合检索、RAG 工程化、多 persona 编排），贡献边界诚实（见第 7 节）。

## 3. 教授的原始要求（本体必须守住的部分）

- Part I Chat-Bot：基于团队准备的 Q&A 数据集，用手写 Transformer **或** RAG 框架；UI 与模型连通。
- Part II：同一 UI 集成股票交易/投资策略；用户可选股票；按团队 notebook 做基本面展示或策略回测。
- Team Lynch 的 notebook 规格（三件套）：① Lynch 视角 chatbot；② 全部所选股票的关键财务比率 dashboard（`fin_data_df`，数据来自 `yahooquery.Ticker(...).financial_data`，道指 30 为默认列表，可增删股票）；③ K-Means 聚类的 long/short 名单。教授起始代码要点：debtToEquity 翻转为 equity-to-debt、只留比率列、MinMaxScaler、`KMeans(n_clusters=4, random_state=100)`、散点图 x=Value / y=Quality；notebook 还建议把比率解读写进 Q&A 语料（已做，52 条）。
- 注意：**多人 persona + panel 不在教授要求内**，是你自己的扩展，不影响课程达标。

## 4. 当前状态：做完并验证过的

### 4.1 个人版底座（`lynch-personal/`，已本地提交）
- 来源：团队 repo `manasi-frontend` 分支的整合版（React UI + FastAPI 后端 + 聚类 + dashboard），`lynch_rag/`（你自己的 pipeline）原样保留。
- **关键改造 `chat_backend.py`**：/api/chat 默认走你自己的 pipeline（本地模型、不要 API key）；Jayashree 的 Anthropic 路径保留为环境变量可选项（`CHAT_BACKEND=anthropic`），默认不用——她的 key 已欠费。
- **顺带修复**：团队版 server 从干净 clone 根本启动不了（根目录向量库从未提交、启动 warmup 无保护就崩）；现在 warmup 不抛错，chat 加载失败时 dashboard/聚类照常服务。
- **Persona 接口已留口**：`/api/chat` 接受可选参数 `persona`（默认 `"lynch"`）；未实现的人名干净返回 HTTP 503，不会串话。
- 验证结果（2026-12-17 实测）：后端启动 + /api/health ✅；问 PEG 问题，你的 pipeline 正常作答并返回 5 条来源 ✅；dashboard 接口返回实时 Yahoo 数据（AAPL 价格/PEG 均对）✅；前端 `npm run build` ✅。
- **延迟实话**：本地 FLAN-T5 在助手 VM（1.5 vCPU）上答一题约 49 秒（冷启动约 91 秒）；你的 Mac 会快一些，但本地小模型答题慢是本质问题——见第 6 节 Groq。

### 4.2 你的 Lynch pipeline（`lynch_rag/`，课程期间已完成）
- 语料 1,052 条 Q&A（Psychology 1,000 + Financial Ratios 52），索引元数据在 `lynch_rag/index/metadata.json`。
- 架构：MiniLM-L6-v2 向量（384 维）→ FAISS + BM25 混合检索（RRF 合并）→ 可选 cross-encoder 重排 → 置信门（低于阈值回落到有依据的兜底，不编造）→ 生成链：Groq Llama 3.3-70B（有 key 时）→ 本地 FLAN-T5-base → 抽取式兜底。
- 评测（Recall@5）：自检索 1.000；未见改写题 0.917（12 题中 11 题命中）。数字出处：`lynch_rag/demo_outputs.md`（在 Mac 包里）与评测脚本 `evaluate.py`。

### 4.3 六人来源清单（`corpus_sources/MANIFEST.md`）
下表是历史来源统计，不是公开仓库随附的数据。来源 URL 和待核实的权限信息见 `corpus_sources/MANIFEST.md`：

| Persona | 文件 | 词数 | 内容 |
|---|---|---|---|
| buffett | 48 | 607,167 | 伯克希尔股东信 1977–2024 全套（官网） |
| livermore | 1 | 109,069 | 《Reminiscences of a Stock Operator》1923 公版全本（Gutenberg） |
| wyckoff | 3 | 102,013 | 1910 / 1922 / 1931 三份资料，逐版核实使用权限 |
| graham | 10 | 37,474 | 哥伦比亚商学院官网 1946–47 十讲讲座转录 ⚠️ 见下方注 |
| munger | 2 | 25,311 | 《人类误判心理学》(1995)、《论基础的普世智慧》(1994) |
| soros | 5 | 25,383 | 2009 年 CEU 反身性系列五讲（OSF 官方转录） |

⚠️ Graham 注：哥大公开托管这些转录，但它们 1999 年被 Wiley 再版并带版权声明，MANIFEST 里已标注。公开可读不等于已获再分发或索引许可；按来源和用途单独核实。
⚠️ Livermore 1940 年《How to Trade in Stocks》没有干净公版，未收录（MANIFEST 有记录）。

## 5. 文件地图（接手先看这些）

- `README.md` — 项目说明、架构、运行方式、你的贡献与队友署名、路线图（已重写）。
- `server.py` — FastAPI 后端入口（/api/chat、/api/stocks/dashboard、/api/stocks/clusters、/api/stock/lynch-take 等）。
- `chat_backend.py` — **多人扩展的核心接缝**：`ask(question, history=None, persona="lynch")`，后端可切换，persona 路由就加在这里。
- `lynch_rag/` — 你自己的 pipeline（ingest.py / retriever.py / rag_chain.py / config.py / app.py 是 Streamlit 独立版 / ratio_dashboard.py / index/ 预建索引）。
- `stock_analysis.py` — dashboard 数据层（yahooquery financial_data + key_stats 合并 pegRatio——pegRatio 不在 financial_data 里，这是踩过坑修好的，见第 8 节）。
- `cluster_strategy.py` — K-Means long/short（notebook 方法）。
- `ui/` — React + Vite + Tailwind 前端（ChatPage / DashboardPage / LongShortPage / HomePage）。
- `corpus_sources/MANIFEST.md` — 六人来源清单，仅链接和元数据；原始资料与生成索引均不纳入版本控制。
- 团队原 repo（对照用）：https://github.com/m-jayashreee/peter-lynch-chatbot-final-project （main = 你的 lynch_rag + Jayashree 根目录 app；manasi-frontend = 整合版来源；Diya = 聚类原稿）。

## 6. 怎么跑

整合版（后端 + 前端）：
```bash
cd lynch-personal
# 后端（用 lynch_rag 的 venv 或自建 venv 装 requirements.txt）
uvicorn server:app --port 8000
# 前端（另一个终端）
cd ui && npm ci && npm run dev
```
环境变量：`CHAT_BACKEND=local`（默认，你的 pipeline）/ `=anthropic`（团队原路径，需 ANTHROPIC_API_KEY + 根目录向量库，未验证、不要指望它）；`GROQ_API_KEY`（可选，设了生成层自动切到 Groq Llama 3.3-70B，速度和文风都大幅提升——**panel 模式基本必须有它**，免费额度在 groq.com 注册自取，代码钩子现成）。

独立版（只有你的部分，Streamlit）：`cd lynch_rag && streamlit run app.py`（Mac 一键包另在 `~/workspace/csye7380-final/lynch_rag_mac.zip`）。

## 7. 贡献边界（简历/面试照这个说，诚实且经得起追问）

- **你的**：1,052 条 Lynch 语料（Psychology 1,000 条自建 + 52 条比率解读）、混合检索 RAG pipeline 全套与评测、比率 dashboard 与 PEG 数据修复、个人版的 chat 后端替换与 persona 接缝设计。
- **队友的（README 已署名）**：React UI 整合 Manasi Mhaske & Aayush Kumar；K-Means 聚类 Diya Gandhi；团队版 chatbot 脚手架 Jayashree Murugesan。
- 教授的标准：用 GitHub 上的代码可以，前提是能讲清、能答辩——多人部分是你自己的新代码，这条天然满足。

## 8. 已知的坑（都踩过，别再踩）

1. **模块同名冲突**：`lynch_rag/` 和根目录都有 config.py / retriever.py / rag_chain.py，且用裸 `import config`。chat_backend.py 用临时的 sys.modules/sys.path 切换加载你的 pipeline——扩展时沿用这个模式，不要试图把两套 import 混写。
2. **pegRatio 不在 financial_data 里**：真实 yahooquery 的 financial_data 没有 pegRatio/trailingPE/forwardPE，必须从同一 Ticker 的 key_stats（defaultKeyStatistics）合并（`merge_key_stats` 已实现）。教训来源：第一版 PEG 图用合成数据测过、真实数据却没有这一列——**测试夹具必须长得和真实数据一样**。
3. **团队版根目录的 /api/evaluation/* 是坏的**（evaluate.py 是 0 字节占位）；要评测用 `lynch_rag/evaluate.py`。
4. 本地 chat 是单轮的（adapter 接受 history 但 pipeline 忽略）——panel 的多轮上下文要在编排层自己管。
5. Yahoo 实时抓取在助手 VM 上时通时不通；dashboard 有缓存回落（`data/fin_data_live.csv`），你 Mac 上实测是通的。
6. Lynch 的置信门阈值（config.py `MIN_DENSE_SCORE = 0.22`）是对 Lynch 语料调的；新 persona 用段落语料，阈值要重新调，不要照抄。

## 9. 接下来要做的（你接手后的路线，按序）

**阶段 A — 六人单选问答（下一步）**
1. 切分：每人语料按段落切成约 800–1,200 字符的 passage，带约 150 字符重叠；每段记元数据（persona、源文件、来源标签如 "Berkshire letter 1987"）。
2. 建索引：沿用 Lynch 的配方（MiniLM 向量 + FAISS + BM25 + RRF），**每人一个独立索引**放 `personas/<name>/index/`，格式对齐 `lynch_rag/index/`（faiss.index / bm25.pkl / docs.jsonl / metadata.json）。
3. Persona 配置：每人一份（姓名、年份、一句风格描述、生成提示词：以第一人称作答、只依据检索到的段落、标注来源、语料没有就承认没有——沿用 Lynch 的诚实规则）。
4. 接线：chat_backend 按 persona 路由到对应索引 + 配置；生成层复用现有链（有 GROQ_API_KEY 走 Groq，否则 FLAN-T5）。
5. 验收：每人问一个标志性问题——Buffett 问内在价值、Munger 问心智模型、Graham 问安全边际、Soros 问反身性、Wyckoff 问 tape reading / Composite Man、Livermore 问"坐得住"（sitting tight）；答案对、引用对才算过。
6. 前端：ChatPage 加 persona 选择器（先单选），选项从后端 persona 列表来，不要写死。

**阶段 B — Panel 互聊**
1. 编排：用户多选 persona + 提问 → 第一轮每人独立作答（只看自己的语料，互不可见）→ 第二轮每人看到其他人的答案，用自己的语料和立场点评/反驳 → 按轮次拼成讨论串返回。
2. 上下文管理：每轮把"问题 + 已有发言"压缩后喂给下一位发言者；轮数先定死 2 轮，避免无限聊。
3. 声音区分：靠每人的 persona 提示词 + 各自语料；本地 FLAN-T5 区分不出声音，**这一步之前先注册 Groq 免费 key** 并验证 Llama 3.3-70B 的分角色效果。
4. 前端：多选 UI + 按发言人分气泡/头像的讨论视图。

> **阶段 B 状态（2026-12-17，panel-mode 分支）：已实现。** 后端 `panel.py` + `POST /api/panel`（固定 2 轮；第 1 轮各自独立作答，第 2 轮每人看其他人的第 1 轮答案——发言人标注、抽取式截断——再用"原问题 + 对方答案中至多 3 个关键词"做本语料的新检索后回应；只对第 1 轮回应，不无限聊）；前端 `/panel` 多选页（可用性来自 /api/personas，未建索引者禁用并在结果中列入 unavailable，绝不串话）；只剩 1 人可用时第 2 轮改为对自己答案的压力测试。测试：后端新增 17 个用例（编排顺序、归属、上下文内容、不可用处理、合成索引集成），全套 36 个通过；UI 新增 6 个用例、全套 11 个通过，`npm run build` 通过。实测（真实索引 lynch+wyckoff+livermore 问 "What makes a stock worth buying?"）：6 个 turn 齐全、无 unavailable、总耗时约 95 秒（VM 上 FLAN 两次生成占大头）；Wyckoff/Livermore 第 2 轮因 persona_backend 已知的词法门过严误杀而弃权（已诊断、未在本分支修）。Groq 默认模型已改为该账号实际可用的 `openai/gpt-oss-120b`（可用 `GROQ_MODEL` 环境变量覆盖；该账号目录里没有 llama-3.3-70b）。声音区分仍取决于 Groq key 是否配置，未配置时为本地 FLAN/抽取式效果。

**阶段 C — 收尾**
- 把 Lynch 也迁到同一套 persona 配置结构（现在他是特殊路径），七人统一。
- 每次加新东西同步更新 README 的路线图状态；语料增删同步 MANIFEST。

## 10. 一句话版本

Lynch 底座可运行。其余六位需要先核实来源与使用权限，再私下切分、入库和验收；多人 panel 独立推进。
