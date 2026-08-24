# Computer Science Terminology Library

**学科：计算机科学**  
**状态：独立术语库测试版；已基于 100 篇论文建立首批术语**  
**证据语料：[`computer-science-corpus-100.md`](computer-science-corpus-100.md)**

本库用于人工智能、机器学习、算法与复杂度、分布式系统、网络安全、云计算、数据库、信息检索、软件工程和人机交互等计算机科学论文。它是润色时的受控语言参考，不是自动替换词典。只处理稿件中实际出现的术语；代码、命令、API、类名、函数名、变量、数据集名、模型专名、版本号、数值、引用和交叉引用均按受保护对象处理。

## 快速导航

- [使用规则](#使用规则)
- [人工智能与机器学习](#a-人工智能与机器学习)
- [算法、复杂度与计算模型](#b-算法复杂度与计算模型)
- [系统、软件与其他计算机科学](#c-系统软件与其他计算机科学)
- [维护规则](#维护规则)

## 使用规则

1. 优先保留作者对模型、算法、数据集、任务、指标、协议和威胁模型的明确定义。
2. 只在术语确实对应同一概念时统一写法，不为追求语言多样性替换技术专名。
3. 首次出现时按本库建议展开缩写；作者定义、官方项目拼写和目标期刊规范优先。
4. 严格区分训练集、验证集和测试集，以及参数、超参数、模型架构和训练流程。
5. 严格区分理论保证、经验结果、启发式方法和近似算法，不提高算法性质或安全结论。
6. 不得因词库修改代码、命令、接口、标识符、公式、数值、版本、引用或模型/数据集官方名称。
7. 词库与论文定义或官方名称冲突时，保留论文写法并写入 `author-checklist.md`。
8. “依据”列编号对应 100 篇证据语料；编号表示术语凝练时的主题依据，不表示单篇论文规定了唯一写法。

## A. 人工智能与机器学习

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 技术区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| artificial intelligence | AI | artificial intelligent | 首次写作 `artificial intelligence (AI)` | 指使计算系统执行通常需要智能行为的广义领域；不要把单一机器学习模型等同于整个 AI。 | 小写；缩写 `AI` | AI-01, AI-05, AI-14 |
| machine learning | ML | machine-learning（作名词时） | 首次写作 `machine learning (ML)` | 从数据学习预测或决策规律的领域；与基于显式规则的算法区分。 | 作名词通常不加连字符；前置修饰可写 `machine-learning model` | AI-15, AI-27, AI-39 |
| deep learning | DL | deep machine learning | 首次写作 `deep learning (DL)`，若后文很少出现可不缩写 | 使用多层神经网络进行表示学习；不是所有机器学习方法的同义词。 | 小写 | AI-01, AI-13, AI-15, AI-40 |
| neural network | artificial neural network; NN | neural networking | 首次出现时按稿件需要定义 `neural network (NN)` | 由参数化层或计算单元组成的函数模型；网络类型应进一步明确。 | 小写；复数 `neural networks` 或 `NNs` | AI-15, AI-27, AI-37, AI-40 |
| model architecture | network architecture; architecture | model structure（可识别但不总同义） | 首次出现时说明关键层与连接方式 | 指模型组件及连接设计；与已训练参数、训练流程和部署架构区分。 | 小写 | AI-01, AI-23, AI-40 |
| model parameter | trainable parameter; weight | hyperparameter | 首次出现时说明是否可训练 | 由训练数据优化得到的量；与训练前选择的 hyperparameter 区分。 | 小写；复数 `parameters` | AI-04, AI-27 |
| hyperparameter | hyper-parameter | model parameter | 首次出现时说明选择方法 | 训练前或外层优化确定的配置，如学习率、批大小和层数。 | 推荐写作一个词 `hyperparameter` | AI-21, AI-40 |
| training set | training data; training dataset | train set（非正式） | 与 validation set、test set 首次成组定义 | 用于拟合模型参数的数据；不能用 test set 反向选择参数。 | 小写 | AI-04, AI-21, AI-40 |
| validation set | validation data; development set; dev set | test set | 首次出现时说明其用于调参与模型选择 | 用于训练过程之外的模型选择或停止准则；与最终 test set 区分。 | 小写 | AI-21, AI-40 |
| test set | test data; holdout test set | validation set | 首次出现时说明冻结与独立性 | 仅用于最终泛化评估的数据；不应用于训练或后验调参。 | 小写 | AI-21, AI-40 |
| supervised learning | supervised machine learning | supervision learning | 无需缩写 | 使用带目标标签的数据学习映射；与 unsupervised 和 self-supervised learning 区分。 | 小写 | AI-01, AI-15 |
| unsupervised learning | unsupervised machine learning | non-supervised learning | 无需缩写 | 在无人工目标标签条件下发现结构；不等同于 self-supervised learning。 | 小写 | AI-15 |
| self-supervised learning | self-supervised representation learning; SSL | self supervision learning | 首次写作 `self-supervised learning (SSL)`，仅当不会与 semi-supervised learning 混淆 | 从数据本身构造监督信号；必须与 semi-supervised learning 的少量人工标签设定区分。 | `self-supervised` 加连字符 | AI-17, AI-18, AI-21, AI-24 |
| semi-supervised learning | semisupervised learning | self-supervised learning | 首次写全称 | 联合少量标注数据与大量未标注数据；与 self-supervised 预训练不是同一概念。 | 全文统一 `semi-supervised` | AI-24 |
| representation learning | feature learning | representation extraction | 首次出现时说明表示空间与学习目标 | 从数据学习特征表示，而不是使用完全手工设计特征。 | 小写 | AI-04, AI-21, AI-24 |
| feature extraction | feature learning（仅在特征由模型学习时） | feature selection | 首次出现时说明特征来源 | 将输入转换为表示；与从既有特征中筛选子集的 feature selection 区分。 | 小写 | AI-15, AI-21 |
| embedding | vector embedding; latent representation | embedded vector | 首次出现时说明对象、维度与训练方式 | 对象在连续向量空间中的表示；不要与软件系统中的 embedding 操作混用。 | 小写 | AI-04, AI-08 |
| pre-training | pretraining | pre-train | 全文选择 `pre-training` 或 `pretraining` 并统一 | 在目标任务训练前使用大规模数据或辅助目标学习初始参数。 | 推荐名词/形容词 `pre-training` | AI-04, AI-08, AI-23 |
| fine-tuning | finetuning; fine tuning | fine adjustment | 首次出现时说明更新哪些参数 | 在预训练模型基础上针对目标任务继续优化；与只训练新分类头区分。 | 推荐名词/形容词 `fine-tuning` | AI-04, AI-08 |
| transfer learning | knowledge transfer | transferred learning | 首次出现时说明源域、目标域与迁移对象 | 将源任务或源域学到的表示/参数用于目标任务；与一般预训练不完全同义。 | 小写 | AI-04, AI-23 |
| natural language processing | NLP | natural-language process | 首次写作 `natural language processing (NLP)` | 处理、理解或生成自然语言的计算方法领域。 | 小写；缩写 `NLP` | AI-01, AI-02, AI-04, AI-11 |
| large language model | large-scale language model; LLM | large linguistic model | 首次写作 `large language model (LLM)` | 以大规模语料和参数训练的语言模型；`large` 的具体规模应服从论文语境。 | 小写；复数 `LLMs` | AI-03, AI-07, AI-12 |
| transformer | Transformer architecture | transformer neural network | 首次出现时说明所用变体 | 基于注意力机制的序列或通用架构；普通名词语境通常小写。 | 普通方法名小写；作者定义专名按原文 | AI-01, AI-04, AI-06, AI-11 |
| self-attention | intra-attention | self attention | 首次出现时说明 query、key、value 的来源 | 同一序列内部计算注意力；与 cross-attention 区分。 | 加连字符 `self-attention` | AI-01, AI-11 |
| attention mechanism | attention; attention layer | attentional mechanism（除非沿用来源） | 首次出现时说明注意力作用对象 | 按输入相关权重聚合信息的机制；不要把所有加权操作称为 attention。 | 小写 | AI-02, AI-06, AI-11 |
| computer vision | CV | computer visualization | 首次写作 `computer vision (CV)`，若后文很少出现可不缩写 | 从图像或视频中感知、理解和推断的领域；与 visualization 区分。 | 小写 | AI-15, AI-16, AI-19 |
| convolutional neural network | convolutional network; CNN | convolution neural network | 首次写作 `convolutional neural network (CNN)` | 使用卷积层提取局部结构的网络；不能仅因处理图像就称 CNN。 | 小写；复数 `CNNs` | AI-15, AI-16, AI-24 |
| vision transformer | ViT | visual transformer（若非具体作者命名） | 首次写作 `vision transformer (ViT)` | 将 Transformer 类架构用于视觉表示；具体 patch、position encoding 等设置应保留。 | 普通名词小写；缩写 `ViT` | AI-06, AI-20, AI-22, AI-23 |
| graph neural network | graph neural networks; GNN | graphical neural network | 首次写作 `graph neural network (GNN)` | 在图结构上通过消息传递、谱算子或其他图运算学习表示；应说明具体范式。 | 小写；复数 `GNNs` | AI-27, AI-28, AI-29, AI-31 |
| generative adversarial network | generative adversarial networks; GAN | generative adversary network | 首次写作 `generative adversarial network (GAN)` | 由生成器与判别器对抗训练的生成模型；与一般 generative model 区分。 | 小写；复数 `GANs` | AI-34, AI-35 |
| diffusion model | score-based diffusion model; denoising diffusion model | diffuse model | 首次出现时说明前向扰动与反向生成过程 | 通过逐步加噪与学习逆过程生成样本；与物理扩散方程模型区分。 | 小写 | AI-33, AI-38 |
| reinforcement learning | RL | reinforced learning | 首次写作 `reinforcement learning (RL)` | 智能体通过状态、动作和奖励交互学习策略；与 supervised learning 区分。 | 小写；缩写 `RL` | AI-06, AI-28, AI-29, AI-37 |
| policy | control policy; decision policy | strategy（未定义时） | 首次出现时说明 deterministic 或 stochastic policy | 将状态或观测映射为动作分布/动作的规则；与价值函数区分。 | 小写 | AI-06, AI-37 |
| reward | reward signal; return（非同义） | feedback score | 首次出现时区分即时 reward 与累计 return | 环境提供的即时标量反馈；return 通常指折扣累计奖励。 | 小写 | AI-06, AI-37 |
| data augmentation | training-data augmentation | data enhancement | 首次出现时列明变换及标签保持假设 | 通过合法变换扩充训练样本；不等同于生成全新数据集。 | 小写 | AI-05, AI-24, AI-34 |
| contrastive learning | contrastive representation learning | comparison learning | 首次出现时说明正负样本和目标函数 | 通过拉近正对、分离负对或等价目标学习表示。 | 小写 | AI-21, AI-34 |
| multimodal learning | multimodal machine learning; multimodal fusion | multi-modal learning | 首次出现时列出模态与融合阶段 | 联合两种或以上信息模态；应区分 early、late 或 intermediate fusion。 | 全文统一 `multimodal` | AI-07 |
| generalization | generalisation（英式） | generalizability（含义可能更广） | 首次出现时说明分布内、分布外或跨域条件 | 模型在未见数据或新分布上的表现；不能用训练集性能代替。 | 全文统一美式或英式拼写 | AI-21, AI-40 |
| overfitting | over-fitting | overtraining（不完全同义） | 无需缩写 | 模型对训练数据拟合过强而泛化下降；应以训练—验证差异等证据判断。 | 推荐一个词 `overfitting` | AI-21, AI-40 |
| robustness | model robustness; adversarial robustness | stability（除非数学定义一致） | 首次出现时说明扰动类型、半径和指标 | 对噪声、分布变化或对抗扰动保持性能的能力；必须给出具体威胁或扰动模型。 | 小写 | AI-28, AI-31, AI-40 |
| baseline | baseline model; reference method | benchmark | 首次出现时说明选择理由和实现版本 | 用于比较的参照方法；benchmark 通常指标准化任务、数据或评测体系。 | 小写 | AI-21, AI-40 |
| benchmark | benchmark dataset; benchmark suite | baseline | 首次出现时说明任务、划分和指标 | 标准化评测对象或套件；不是某个单独对比模型。 | 小写 | AI-21, AI-40 |
| inference | model inference; prediction | interference | 首次出现时说明离线、在线或自回归方式 | 训练后使用模型产生预测或生成输出的过程；与统计推断含义需按语境区分。 | 小写 | AI-03, AI-12 |

## B. 算法、复杂度与计算模型

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 技术区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| algorithm | algorithms | algorithm model | 首次出现时说明输入、输出与终止条件 | 解决一类问题的有限步骤过程；具体实现与抽象算法应区分。 | 小写 | AL-01, AL-02, AL-15 |
| problem instance | instance; input instance | problem sample | 首次出现时说明实例编码 | 计算问题的一组具体输入；与问题类本身区分。 | 小写 | AL-01, AL-20 |
| input size | instance size | data size（若编码长度才是关键） | 首次出现时定义所采用的规模参数 | 复杂度分析中的输入编码长度或结构规模；不能默认等于样本数。 | 小写 | AL-15, AL-29 |
| time complexity | running-time complexity; computational time complexity | time cost（非正式） | 首次出现时说明计算模型 | 算法运行步数随输入规模的渐近增长。 | 小写 | AL-01, AL-12, AL-15 |
| space complexity | memory complexity | storage cost（非正式） | 首次出现时说明是否计入输入存储 | 额外内存或总内存随输入规模的渐近增长。 | 小写 | AL-29 |
| worst-case complexity | worst-case running time | maximum complexity | 首次出现时说明对哪些实例取最大值 | 同一输入规模上最坏实例的复杂度；与 average-case、expected complexity 区分。 | `worst-case` 加连字符 | AL-10, AL-18 |
| average-case complexity | average complexity | mean-case complexity | 首次出现时给出实例分布 | 关于指定输入分布的平均复杂度；无分布时不应声称 average-case。 | `average-case` 加连字符 | AL-18 |
| amortized complexity | amortised complexity | average complexity | 首次出现时说明操作序列与势能/聚合方法 | 对一串操作平均分摊的最坏保证；不是概率意义的平均复杂度。 | 全文统一美式或英式拼写 | AL-05, AL-29 |
| polynomial-time algorithm | polynomial time algorithm; polytime algorithm | polynomial algorithm | 首次出现时给出关于输入规模的多项式界 | 运行时间被输入规模的某个多项式控制；`pseudo-polynomial` 必须另行区分。 | 前置修饰加连字符 | AL-07, AL-15 |
| linear-time algorithm | linear time algorithm | linear algorithm | 首次出现时给出规模变量 | 时间复杂度为输入规模的线性阶；需说明是否为期望或摊还时间。 | 前置修饰加连字符 | AL-15 |
| computational complexity | computation complexity; complexity | computing complexity（不推荐） | 首次出现时说明所研究资源 | 描述解决问题所需时间、空间、查询或通信等资源。 | 小写 | AL-01, AL-08, AL-30 |
| NP-hard | NP hard | non-polynomial hard | 首次出现时给出归约类型或引用 | 至少与 NP 中最难问题一样难；NP-hard 问题不必属于 NP。 | 固定写法 `NP-hard` | AL-01, AL-10, AL-20 |
| NP-complete | NP complete | NP-hard（不等同） | 首次出现时说明属于 NP 且为 NP-hard | 同时属于 NP 且为 NP-hard 的判定问题。 | 固定写法 `NP-complete` | AL-10, AL-20 |
| approximation algorithm | approximate algorithm | approximated algorithm | 首次出现时说明适用优化问题 | 在可证明资源范围内返回近似最优解；与无保证 heuristic 区分。 | 小写 | AL-01, AL-02, AL-03, AL-14 |
| approximation ratio | performance ratio; approximation factor | accuracy ratio | 首次出现时明确最小化/最大化的比值方向 | 算法解质量与最优值之间的理论保证；零或负目标值时需谨慎定义。 | 小写 | AL-02, AL-06, AL-11 |
| polynomial-time approximation scheme | PTAS | polynomial approximation scheme | 首次写作 `polynomial-time approximation scheme (PTAS)` | 对任意固定误差参数给出多项式时间算法；运行时间可对误差参数非多项式。 | `polynomial-time` 加连字符 | AL-07 |
| fully polynomial-time approximation scheme | FPTAS | fully polynomial approximation scheme | 首次写作 `fully polynomial-time approximation scheme (FPTAS)` | 运行时间同时对输入规模和误差参数倒数为多项式。 | 固定连字符；缩写 `FPTAS` | AL-07 |
| randomized algorithm | randomised algorithm | random algorithm | 首次出现时说明随机源和成功概率 | 在执行中使用随机比特或随机采样；应报告期望性能或高概率保证。 | 全文统一美式或英式拼写 | AL-05, AL-07, AL-13, AL-18 |
| deterministic algorithm | deterministic method | certain algorithm | 与 randomized algorithm 对照时首次定义 | 相同输入和状态产生相同执行路径与输出。 | 小写 | AL-05, AL-13 |
| expected running time | expected time complexity | average running time（若平均的是随机性而非输入） | 首次出现时说明期望针对算法随机性还是输入分布 | 对随机变量取期望的运行时间；与 worst-case deterministic bound 区分。 | 小写 | AL-05, AL-13 |
| with high probability | w.h.p.; with probability tending to one | with a high possibility | 首次使用时定义概率下界和随规模的变化 | 概率随输入规模趋近 1 的保证；不能只用含糊的“很可能”。 | 缩写 `w.h.p.` 需定义 | AL-05, AL-18 |
| graph | network（仅在语境定义一致时） | graph network | 首次出现时定义有向/无向、加权/无权及是否允许多重边 | 由顶点与边组成的离散结构；应用网络与抽象 graph 的属性需明确。 | 小写 | AL-01, AL-03, AL-30 |
| vertex | node | vertice | 首次出现时选定 `vertex` 或 `node` 并统一 | 图的基本对象；数学图论优先 vertex，系统网络语境常用 node。 | 复数 `vertices` | AL-01, AL-25 |
| edge | arc（有向图语境） | link（数学定义未说明时） | 首次出现时说明有向性和权重 | 连接顶点的关系；有向图可用 arc，但全文应统一。 | 复数 `edges` | AL-03, AL-05 |
| subgraph | sub-graph | subset graph | 首次出现时说明 induced、spanning 或一般子图 | 由原图部分顶点和边构成；induced subgraph 有额外边闭包要求。 | 推荐一个词 `subgraph` | AL-01, AL-04, AL-17 |
| shortest path | minimum path（若目标是权重和） | short path | 首次出现时说明边权、负权与可达性 | 使路径总权重最小的路径；未加权图中才可等同于最少边数。 | 小写 | AL-20 |
| graph partitioning | graph partition; vertex partitioning | graph segmentation（算法语境未定义时） | 首次出现时给出目标函数和平衡约束 | 将顶点或边划分为若干部分的优化问题族。 | 小写 | AL-02, AL-06, AL-11, AL-14 |
| parameterized complexity | parameterised complexity | parameter complexity | 首次出现时定义参数 `k` | 研究输入规模与选定参数共同决定的复杂度；与模型参数数量无关。 | 全文统一美式或英式拼写 | AL-27 |
| fixed-parameter tractable | FPT | fixed parameter polynomial | 首次写作 `fixed-parameter tractable (FPT)` | 运行时间可写成 `f(k)n^{O(1)}` 的参数化问题/算法。 | `fixed-parameter` 加连字符 | AL-27 |
| dynamic algorithm | fully dynamic algorithm; incremental algorithm; decremental algorithm | dynamic programming algorithm | 首次出现时说明允许的更新操作 | 维护随输入更新而变化的解；与 dynamic programming 是不同概念。 | 小写 | AL-05, AL-28 |
| online algorithm | online method | real-time algorithm（不等同） | 首次出现时说明输入到达和决策时机 | 在未来输入未知时逐步决策；与流式算法和实时约束区分。 | 小写 | AL-18 |
| data structure | data structures | data architecture | 首次出现时说明支持的操作及复杂度 | 组织数据并支持查询/更新的抽象结构；与数据库 schema 区分。 | 小写 | AL-29 |
| heuristic | heuristic algorithm | approximation algorithm（无理论保证时） | 首次出现时说明经验规则和停止准则 | 追求实用解但通常无可证明近似保证；不要误称 approximation algorithm。 | 小写 | AL-09, AL-16 |

## C. 系统、软件与其他计算机科学

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 技术区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| distributed system | distributed computing system | distribution system | 首次写作全称；需要时定义 `DS` | 组件通过网络通信并协同完成任务的系统；与并行共享内存系统区分。 | 小写 | CS-01, CS-04, CS-14 |
| node | process; replica（仅在具体角色一致时） | vertex（系统角色语境） | 首次出现时说明节点角色 | 分布式系统中的计算或存储参与者；node、process、replica 不应无条件互换。 | 小写 | CS-01, CS-04, CS-08 |
| concurrency | concurrent execution | parallelism | 首次出现时说明执行模型 | 多个任务在重叠时间内推进；parallelism 强调同一时刻实际并行执行。 | 小写 | CS-14 |
| parallelism | parallel execution | concurrency | 与 concurrency 对照时定义 | 在多个处理单元上同时执行计算；并发程序不一定并行。 | 小写 | CS-13, CS-14 |
| fault tolerance | fault-tolerant operation | failure tolerance | 首次出现时说明故障模型 | 系统在部分组件故障下继续满足规定服务的能力。 | 名词不加连字符；前置修饰 `fault-tolerant` | CS-01, CS-03, CS-04, CS-14 |
| Byzantine fault | Byzantine failure | Byzantine error | 首次出现时定义任意或恶意行为模型 | 故障节点可产生任意且不一致的行为；与 crash fault 区分。 | `Byzantine` 大写 | CS-07 |
| crash fault | crash failure; fail-stop fault（更强假设） | system crash（过于宽泛） | 首次出现时说明是否为 fail-stop | 节点停止执行的故障；fail-stop 还要求其他节点可可靠检测。 | 小写 | CS-04, CS-14 |
| consensus | distributed consensus; consensus protocol | agreement algorithm（未定义时） | 首次出现时列明 agreement、validity 与 termination 条件 | 多个参与者对单一值或日志顺序达成一致；投票并不自动满足共识性质。 | 小写 | CS-01, CS-03, CS-04, CS-08 |
| quorum | quorum set; voting quorum | majority（仅在多数 quorum 时） | 首次出现时说明交集条件和规模 | 足以作出系统决策的参与者集合；不一定是简单多数。 | 小写 | CS-08 |
| replication | data replication; state-machine replication | duplication | 首次出现时说明副本一致性和故障目标 | 在多个节点维护状态副本以提高可用性或容错性。 | 小写 | CS-04, CS-08 |
| checkpoint | system checkpoint; recovery checkpoint | check point | 首次出现时说明一致性与持久化范围 | 用于故障恢复的已保存执行状态；分布式一致 checkpoint 需额外保证。 | 推荐一个词 `checkpoint` | CS-04, CS-14 |
| availability | service availability | accessibility | 首次出现时给出时间窗口和度量 | 系统可接受请求并按约定响应的程度；与 reliability 和 durability 区分。 | 小写 | CS-02, CS-05 |
| reliability | system reliability | robustness | 首次出现时给出故障概率或任务时间 | 系统在规定条件和时间内无失效运行的能力；不等同于 availability。 | 小写 | CS-04 |
| scalability | system scalability | expandability | 首次出现时说明 scale-up 或 scale-out | 资源或负载增长时维持性能/效率的能力；应给出规模维度。 | 小写 | CS-05, CS-09 |
| latency | response time（含义可能更宽） | delay time | 首次出现时说明端到端、排队或网络延迟 | 一次操作从请求到响应的时间；与吞吐量是不同指标。 | 小写 | CS-08, CS-15 |
| throughput | processing rate | through-put | 首次出现时给出单位与测量窗口 | 单位时间完成的操作或传输的数据量；高 throughput 不保证低 latency。 | 推荐一个词 `throughput` | CS-08, CS-15 |
| cloud computing | cloud-computing environment | cloud computation | 首次出现时说明服务与部署模型 | 通过网络按需提供共享计算资源的模式；与单纯远程服务器区分。 | 名词不加连字符；前置修饰可加连字符 | CS-02, CS-05, CS-09 |
| authentication | identity authentication | authorization | 首次出现时说明凭据与主体 | 验证主体身份；authorization 决定已验证主体可执行的操作。 | 小写 | CS-02, CS-05, CS-12 |
| authorization | access authorization; access control | authentication | 与 authentication 成对定义 | 授予或拒绝访问资源的权限决策。 | 美式 `authorization` 或英式 `authorisation` 全文统一 | CS-05 |
| threat model | adversary model; attacker model | threat-modeling result | 首次出现时列出攻击者能力、目标和信任边界 | 安全结论成立所依赖的攻击者假设；不能在实验后放宽。 | 名词 `threat model`；前置修饰可加连字符 | CS-02, CS-12, CS-15 |
| attack surface | attack surfaces | attack area | 首次出现时说明系统边界 | 攻击者可能利用的接口、入口和暴露组件集合。 | 小写 | CS-02, CS-13 |
| database management system | DBMS | database system（语境可能更宽） | 首次写作 `database management system (DBMS)` | 管理数据定义、存储、查询、事务和权限的软件系统。 | 小写；缩写 `DBMS` | CS-16, CS-26, CS-27 |
| database schema | schema; logical schema | database structure（过于宽泛） | 首次出现时说明 conceptual、logical 或 physical level | 定义数据实体、关系、约束和组织方式的结构。 | 小写 | CS-16, CS-27, AI-03 |
| transaction | database transaction | operation（过于宽泛） | 首次出现时说明事务边界 | 作为一个逻辑工作单元执行的一组数据库操作。 | 小写 | CS-16, CS-27 |
| ACID properties | atomicity, consistency, isolation, and durability; ACID | ACID principle | 首次展开四项后定义 `ACID` | 数据库事务的四类性质；其中 consistency 与分布式一致性不是同一层面的术语。 | 缩写 `ACID` 大写 | CS-16, CS-27 |
| consistency model | data consistency model | consensus model | 首次出现时说明 strong、eventual、causal 等具体语义 | 规定副本读写可观察行为；与共识协议和 ACID consistency 区分。 | 小写 | CS-16, CS-27 |
| database index | index structure; indexing structure | database directory | 首次出现时说明键、结构与查询类型 | 以额外存储换取查询加速的数据结构；与 information-retrieval indexing 区分。 | 小写 | CS-26, CS-27 |
| information retrieval | IR | information searching | 首次写作 `information retrieval (IR)` | 从文档或对象集合中检索与需求相关的信息。 | 小写；缩写 `IR` | CS-20, CS-21, CS-25, CS-27 |
| precision | positive predictive value（分类语境） | accuracy | 首次出现时给出分子分母 | 检索结果中相关项所占比例；与 recall、accuracy 区分。 | 小写 | CS-20, CS-21, CS-25 |
| recall | sensitivity（特定分类语境） | retrieval rate（未定义时） | 首次出现时给出分子分母 | 所有相关项中被成功检索的比例。 | 小写 | CS-20, CS-21, CS-25 |
| software engineering | SE | software development（范围更窄） | 首次写作 `software engineering (SE)`，若后文很少出现可不缩写 | 系统化开发、验证、维护和演化软件的工程学科。 | 小写 | CS-17, CS-19, CS-23, CS-24 |
| software architecture | system architecture（范围可能更广） | software structure（未定义时） | 首次出现时说明组件、连接器与约束 | 软件系统的高层结构及设计决策；与模型的 neural-network architecture 区分。 | 小写 | CS-17, CS-19 |
| code clone | code clones; duplicated code | copy code | 首次出现时说明 clone 类型或检测准则 | 代码片段之间具有指定语法或语义相似性；不能仅凭共同关键词判定。 | 小写 | CS-22 |
| program analysis | static analysis; dynamic analysis（具体类型） | programme analysis（除英式拼写选择外） | 首次出现时说明静态、动态或混合方式 | 自动推断程序行为或性质的技术；与人工 code review 区分。 | 全文统一美式或英式拼写 | CS-20, CS-22 |
| compiler | compilation system | code translator（过于宽泛） | 首次出现时说明源语言、目标语言与阶段 | 将源程序转换为目标表示的软件系统；解释器不是默认同义词。 | 小写 | CS-26, CS-29 |
| human–computer interaction | human-computer interaction; HCI | human–machine interaction（范围可能不同） | 首次写作 `human–computer interaction (HCI)` | 研究人与交互式计算系统之间设计、使用和评价的领域。 | 全文统一连字符或 en dash；缩写 `HCI` | CS-17, CS-18, CS-25 |
| usability | system usability | user-friendliness（非正式） | 首次出现时说明有效性、效率、满意度及使用情境 | 特定用户在特定情境中完成目标的使用质量。 | 小写 | CS-17, CS-18, CS-25 |

## 维护规则

- 新增术语前确认其在稿件、官方技术文档或可靠论文中具有稳定且可区分的含义。
- 新条目至少填写推荐写法、技术区分和证据来源；无法确认的词先进入作者核查事项。
- 模型、算法、数据集、协议和软件的官方专名按其发布方拼写保存，不擅自普通名词化。
- 语料扩充时使用新的证据编号或版本，不静默改变既有编号所指论文。
