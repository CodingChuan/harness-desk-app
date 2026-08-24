# Applied Mathematics Terminology Library

**学科：应用数学**  
**状态：独立术语库测试版；已基于 100 篇论文建立首批术语**  
**证据语料：[`applied-mathematics-corpus-100.md`](applied-mathematics-corpus-100.md)**

本库用于随机动力学、随机微分方程、PINN/科学机器学习、数值分析、有限元、控制、反问题、降阶建模和不确定性量化等应用数学论文。它是润色时的受控语言参考，不是自动替换词典。只处理论文中实际出现的术语，并将公式、变量、算子、符号、编号和数值视为受保护对象。

## 快速导航

- [使用规则](#使用规则)
- [随机动力学与随机微分方程](#a-随机动力学与随机微分方程)
- [PINN、神经算子与科学机器学习](#b-pinn神经算子与科学机器学习)
- [数值分析、控制、反问题与不确定性量化](#c-数值分析控制反问题与不确定性量化)
- [维护规则](#维护规则)

## 使用规则

1. 优先保留作者明确给出的定义、假设、函数空间、范数、符号约定及术语区分。
2. 只在术语确实对应同一概念时统一写法；不得为了语言多样性替换具有严格数学含义的术语。
3. 首次出现时按本库建议展开缩写；若目标期刊或作者已定义另一合法形式，以稿件定义为准。
4. 区分定理、命题、引理、推论、假设、条件、估计、界和收敛结论。
5. 不得因词库修改公式、变量、上下标、算子、集合、空间、单位、数字、引用或交叉引用。
6. 词库与论文定义或符号体系冲突时，保留论文写法并写入 `author-checklist.md`。
7. “依据”列的编号对应 100 篇证据语料；编号表示术语凝练时的主题依据，不表示该论文规定了唯一写法。

## A. 随机动力学与随机微分方程

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 数学区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| random dynamical system | random dynamical systems; RDS | random dynamic system | 首次写作 `random dynamical system (RDS)`；复数可用 `RDSs` | 指由基流与 cocycle 构成的动力系统；不要与泛指的 stochastic dynamical model 混用。 | 小写；`dynamical` 不省略 | SD-01, SD-04, SD-24, SD-31, SD-35 |
| stochastic dynamical system | stochastic dynamics; stochastic system | random dynamical system（除非已建立 RDS 结构） | 一般不缩写 | 泛指受随机扰动的动力系统；只有具备相应数学结构时才称 RDS。 | 小写 | SD-16, SD-33, SD-34 |
| stochastic differential equation | stochastic differential equations; SDE | stochastic differentiation equation | 首次写作 `stochastic differential equation (SDE)` | 含随机驱动项的微分方程；与 deterministic differential equation 区分。 | 小写；复数 `SDEs` | SD-06, SD-14, SD-23, SD-30, SD-35 |
| stochastic partial differential equation | stochastic partial differential equations; SPDE | stochastic PDE equation | 首次写作 `stochastic partial differential equation (SPDE)` | 空间变量与时间变量共同出现的随机方程；不要与有限维 SDE 混用。 | 小写；复数 `SPDEs` | SD-03, SD-15, SD-19, SD-20, AM-24 |
| stochastic delay differential equation | stochastic differential delay equation; SDDE | delay stochastic differential equation | 首次写作 `stochastic delay differential equation (SDDE)` | 状态依赖历史值的 SDE；若为 neutral 型需明确写出。 | 小写；复数 `SDDEs` | SD-07, SD-13, SD-23 |
| neutral stochastic differential equation | stochastic neutral differential equation; neutral SDE | neutral-type SDE（定义不清时） | 首次给出全称；缩写沿用论文定义 | 导数项或增量项包含延迟状态的随机方程，不等同于普通 SDDE。 | 小写 | SD-06, SD-12, SD-20, SD-25 |
| stochastic flow | random flow | stochastic flux | 首次出现时按论文定义 | 由随机微分方程生成、满足流性质的映射族；`flow` 不应误改为 `flux`。 | 小写 | SD-31, SD-35 |
| cocycle | random cocycle | cycle | 首次出现时给出 cocycle 性质或引用 | RDS 的演化映射；不是周期意义上的 cycle。 | 小写 | SD-04, SD-05, SD-35 |
| random attractor | stochastic attractor | random attracting set | 首次出现时说明所采用的吸引与不变性定义 | 随机系统中的可测不变吸引集；不要未经定义改成 deterministic attractor。 | 小写 | SD-01, SD-02, SD-03, SD-10, SD-11, SD-17 |
| pullback random attractor | pullback attractor | backward random attractor | 首次写全称；后文可用 `pullback attractor` | 按随基点回拉的方式定义吸引；与 forward attraction 区分。 | 小写 | SD-01, SD-03, SD-10 |
| random exponential attractor | exponential random attractor | exponential random attracting set | 首次写全称 | 具有指数吸引率且通常为有限分形维的随机吸引对象；不等同于一般 random attractor。 | 小写 | SD-04, SD-05 |
| stationary solution | stationary random solution | steady-state solution（除非确为确定性稳态） | 首次出现时说明 stationarity 所对应的时间平移 | 分布或随机基流意义下平稳的解；不必然逐路径恒定。 | 小写 | SD-31 |
| additive noise | additive stochastic noise | additive random noise | 无需缩写 | 噪声幅度不依赖状态；与 multiplicative noise 对照。 | 小写 | SD-03, SD-14, SD-18 |
| multiplicative noise | state-dependent noise | multiplication noise | 无需缩写 | 噪声系数依赖状态；不能仅因乘号出现就判定。 | 小写 | SD-02, SD-04, SD-09, SD-17, SD-34 |
| white noise | Gaussian white noise（仅在确为高斯时） | white-noise process（无须复合时） | 无需缩写 | 广义随机过程；若论文使用 Wiener 过程积分表示，应保持原有表述。 | 通常不加连字符；前置复合修饰时可写 `white-noise-driven` | SD-04, SD-08, SD-09 |
| Lévy noise | Levy noise; Lévy process noise | Levy flight（除非特指） | 首次出现时说明对应 Lévy 过程或 Lévy measure | 允许跳跃的随机驱动；不要与 Gaussian noise 或 Poisson noise 无条件等同。 | 保留重音符号 `Lévy`；专名大写 | SD-06, SD-07, SD-15, SD-19 |
| Poisson jumps | Poisson jump noise; Poissonian jumps | Poisson noise（若强调跳跃机制） | 首次出现时说明计数过程或补偿测度 | 由 Poisson 随机测度产生的跳跃项；是否补偿必须服从原模型。 | `Poisson` 大写 | SD-08, SD-12 |
| fractional Brownian motion | fractional Brownian motions; fBm | fractional Brownian noise（除非指其形式导数） | 首次写作 `fractional Brownian motion (fBm)` | 具有 Hurst 参数的高斯过程；通常不是半鞅，不能默认使用 Itô 规则。 | `Brownian` 大写；缩写 `fBm` | SD-18, SD-26, SD-31 |
| Rosenblatt process | Rosenblatt processes | Rosenblatt noise（未定义时） | 首次出现时说明自相似参数或积分解释 | 非高斯长记忆过程；不要与 fractional Brownian motion 混同。 | `Rosenblatt` 大写 | SD-12 |
| Markovian switching | Markov switching; regime switching | Markovian jump（若指切换状态） | 首次出现时说明有限状态 Markov chain | 由 Markov 链控制的机制切换；与 Lévy jump 或 Poisson jump 区分。 | `Markovian` 大写 | SD-07, SD-09, SD-21 |
| mean-square stability | mean square stability; second-moment stability | average stability | 首次出现时给出所用二阶矩准则 | 关于解的二阶矩稳定性；不推出 almost-sure stability，除非另有证明。 | 作前置修饰时用连字符 `mean-square` | SD-09, SD-11 |
| almost-sure exponential stability | almost surely exponential stability; a.s. exponential stability | certain exponential stability | 首次写作全称，必要时定义 `a.s.` | 以概率 1 成立的路径指数稳定性；与 mean-square stability 区分。 | `almost-sure` 作前置修饰时加连字符 | SD-32 |
| asymptotic stability | stochastic asymptotic stability | long-term stability | 首次出现时明确 in probability、in mean square 或 almost surely | 必须保留论文所用概率意义和扰动范围，不能只写泛化的 stability。 | 小写 | SD-16, SD-21, SD-24 |
| noise-induced transition | noise-induced transitions | noise-driven change | 无需缩写 | 由噪声改变稳态、分布或吸引结构的转变；不自动等同于 bifurcation。 | 前置复合词加连字符 | SD-24, SD-34 |
| exit time | first-exit time; first-passage time（边界定义一致时） | escape time（未定义时） | 首次出现时给出退出域与停时定义 | 随机轨道首次离开指定区域的停时；与 mean exit time 区分。 | `first-exit` 作前置修饰时加连字符 | SD-13 |
| Euler–Maruyama method | Euler-Maruyama scheme; EM method | Euler method | 首次写作 `Euler–Maruyama (EM) method` | SDE 的基本离散格式；不要简化为确定性 Euler method。 | 保留两位人名与连接号 | SD-23 |
| non-Lipschitz coefficient | non-Lipschitz coefficients | nonlinear coefficient | 首次出现时说明违反或替代的 Lipschitz 条件 | 强调正则性条件而非一般非线性；系数可为 drift 或 diffusion。 | `Lipschitz` 大写；前缀 `non-` 加连字符 | SD-02, SD-14, SD-30 |
| variational solution | weak variational solution | variation solution | 首次出现时给出函数空间与测试空间 | 以弱形式或变分恒等式定义的解；不要与 calculus of variations 混淆。 | 小写 | SD-19 |

## B. PINN、神经算子与科学机器学习

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 数学区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| physics-informed neural network | physics-informed neural networks; PINN | physics information neural network | 首次写作 `physics-informed neural network (PINN)` | 通过训练目标或结构嵌入控制方程与约束的神经网络；`physics-informed` 不意味着物理定律被严格满足。 | `physics-informed` 加连字符；复数 `PINNs` | PN-01, PN-02, PN-03, PN-11, PN-16 |
| scientific machine learning | SciML | science machine learning | 首次写作 `scientific machine learning (SciML)` | 融合科学模型、数值方法与机器学习的广义领域；PINN 是其中一类方法。 | 小写；缩写 `SciML` | PN-16, PN-34 |
| forward problem | direct problem | forward-solving problem | 与 `inverse problem` 成对出现时首次明确 | 由已知模型与参数求状态或响应；不要与模型训练的 forward pass 混用。 | 小写 | PN-11, PN-16 |
| inverse problem | parameter-identification problem; inverse PDE problem | reverse problem | 首次出现时说明未知量是参数、源项、边界还是状态 | 由观测反推模型未知量；与 forward problem 区分。 | 小写 | PN-11, PN-26, PN-32 |
| physics residual | PDE residual; governing-equation residual | physical residual | 首次出现时给出残差定义 | 将近似解代入控制方程所得残差；不等同于训练总误差。 | 小写 | PN-11, PN-12, PN-32 |
| residual loss | physics-residual loss; PDE-residual loss | equation error（未定义时） | 首次出现时给出范数或采样平均形式 | 由物理残差构成的损失项；应与 data、initial-condition、boundary-condition loss 分列。 | 复合前置修饰可加连字符 | PN-12, PN-32 |
| data loss | observation loss; measurement loss | dataset loss | 首次出现时说明数据类型与权重 | 观测预测差异构成的损失；不得与验证或测试误差混写。 | 小写 | PN-18, PN-32 |
| initial-condition loss | initial condition loss; IC loss | initial loss | 首次写全称；需要时定义 `IC loss` | 约束初始条件的损失项；不应并入 boundary-condition loss 而不说明。 | 作复合修饰时加连字符 | PN-32 |
| boundary-condition loss | boundary condition loss; BC loss | boundary loss（含义不清时） | 首次写全称；需要时定义 `BC loss` | 约束边界条件的损失项；应说明 Dirichlet、Neumann、Robin 或周期边界。 | 作复合修饰时加连字符 | PN-04, PN-32 |
| collocation point | collocation points; residual point | training point（过于宽泛） | 首次出现时说明采样域 | 用于评估方程残差的点；与观测点和验证点区分。 | 小写 | PN-11, PN-12 |
| automatic differentiation | algorithmic differentiation; AD | automatic derivation | 首次写作 `automatic differentiation (AD)` | 通过计算图精确传播导数的技术；不是符号微分，也不是有限差分。 | 小写；缩写 `AD` | PN-11, PN-16 |
| soft constraint | penalty constraint | weak constraint（除非特指弱形式） | 与 hard constraint 成对定义 | 通过损失惩罚近似施加的约束；不能声称严格满足。 | 小写 | PN-11, PN-16 |
| hard constraint | exact constraint; strongly enforced constraint | rigid constraint | 与 soft constraint 成对定义 | 由解表示或网络结构直接满足的约束；仍需说明适用边界与数值精度。 | 小写 | PN-04, PN-16 |
| loss balancing | loss-term balancing; adaptive loss weighting | loss normalization（若仅归一化） | 首次出现时说明权重规则 | 调节多项损失贡献；与采样自适应和学习率调度区分。 | 小写 | PN-19, PN-32 |
| residual-based adaptive sampling | residual-based adaptive refinement; RAR | random adaptive sampling | 首次写全称并定义缩写 | 依据当前残差重新分配 collocation points；不是一般随机采样。 | `residual-based` 加连字符 | PN-12 |
| gradient-enhanced physics-informed neural network | gradient-enhanced PINN; gPINN | gradient PINN | 首次写作全称并采用论文定义的缩写 | 训练目标额外包含残差梯度或相关导数信息；不要与普通反向传播混同。 | `gradient-enhanced` 与 `physics-informed` 加连字符 | PN-14, PN-20 |
| extended physics-informed neural network | XPINN; extended PINN | extra PINN | 首次写作 `extended physics-informed neural network (XPINN)` | 采用空间—时间域分解的 PINN 框架；不要把所有改进型 PINN 泛称为 XPINN。 | `physics-informed` 加连字符 | PN-01 |
| variational physics-informed neural network | VPINN; hp-VPINN | variation PINN | 首次写作全称并定义具体变体 | 以弱形式或变分残差构造训练目标；与强形式 PINN 区分。 | `physics-informed` 加连字符 | PN-07 |
| neural operator | neural operators | neural operation | 首次出现时说明输入、输出函数空间 | 学习函数到函数的算子映射；不是仅在固定网格上学习有限维向量映射的普通网络。 | 小写 | PN-04, PN-06, PN-21, PN-22, PN-34 |
| operator learning | neural operator learning; operator-learning framework | operation learning | 首次出现时说明目标算子与参数域 | 从函数样本学习解算子或其他算子；与单个 PDE 实例的 solution learning 区分。 | 作前置修饰时可写 `operator-learning` | PN-09, PN-21, PN-23, PN-34 |
| Deep Operator Network | DeepONet | deep operator neural network（若非作者命名） | 首次写作 `Deep Operator Network (DeepONet)` | 一种分支网络—主干网络式算子学习架构；名称按原论文保留。 | 专名 `DeepONet` 大小写固定 | PN-09 |
| Fourier neural operator | Fourier neural operators; FNO | Fourier operator network | 首次写作 `Fourier neural operator (FNO)` | 在频域参数化算子层的神经算子；不要把所有谱方法网络称为 FNO。 | 小写；缩写 `FNO` | PN-06 |
| parametric partial differential equation | parametric PDE; parameterized PDE | parameter PDE | 首次写全称并定义 `PDE` | 系数、几何、源项或边界依赖参数的 PDE 家族；不是仅含待估参数的单一方程。 | `parametric` 与 `parameterized` 选一并统一 | PN-04, PN-21, PN-23, AM-09, AM-18 |
| surrogate model | surrogate; emulator | substitute model | 首次出现时说明代理对象与训练域 | 近似昂贵模型输入—输出关系；应避免超出训练参数域的无依据泛化。 | 小写 | PN-18, AM-09 |
| pre-training | pretraining | pre-train stage | 全文统一 `pre-training` 或 `pretraining` | 正式联合目标训练前的阶段；应与 fine-tuning 的数据和损失设置分开说明。 | 选定一种拼写后全文统一 | PN-19, PN-32 |
| fine-tuning | finetuning; fine tuning | fine adjust | 全文统一 `fine-tuning` | 在预训练参数基础上继续优化的阶段；需说明冻结参数与目标函数。 | 推荐名词/形容词 `fine-tuning` | PN-32 |

## C. 数值分析、控制、反问题与不确定性量化

| 推荐写法 | 可识别变体 | 不建议或易混写法 | 首次出现与缩写 | 数学区分与使用范围 | 拼写规则 | 依据 |
|---|---|---|---|---|---|---|
| finite element method | finite element methods; FEM | finite elements method | 首次写作 `finite element method (FEM)` | 基于网格、试验空间与弱形式的离散方法；`finite element` 作前置修饰时用单数。 | 小写；缩写 `FEM` | AM-01, AM-03, AM-04, AM-10, AM-14, AM-16 |
| mixed finite element method | mixed finite element methods; mixed FEM | mixture finite element method | 首次写全称 | 同时离散多个变量的混合变分方法；不是简单混合多种单场有限元。 | 小写 | AM-05, AM-15, AM-19, AM-20, AM-23, AM-26, AM-28 |
| discontinuous Galerkin method | discontinuous Galerkin methods; DG method | discrete Galerkin method | 首次写作 `discontinuous Galerkin (DG) method` | 允许单元界面函数不连续的 Galerkin 离散；与 continuous FEM 区分。 | `Galerkin` 大写；缩写 `DG` | AM-01 |
| space–time finite element method | space-time finite element method; space–time FEM | spatiotemporal finite element method（若非作者用语） | 首次写全称 | 将空间与时间共同离散为有限元域；与先空间后时间的 fully discrete method 区分。 | 全文统一短横线或 en dash | AM-10, AM-11 |
| immersed finite element method | immersed FEM | embedded finite element method（除非特指） | 首次写全称 | 界面不贴合背景网格的界面问题离散；与 interface-fitted method 区分。 | 小写 | AM-12 |
| unfitted finite element method | interface-unfitted finite element method | non-fitted FEM | 首次写全称 | 网格不要求贴合界面；若为特定 CutFEM 或 XFEM 应保留具体名称。 | `interface-unfitted` 加连字符 | AM-17 |
| Galerkin method | Galerkin approximation; Galerkin scheme | Galerkin algorithm | 首次出现时说明试验与测试空间 | 通过正交或弱残差条件构造近似；不能自动等同于 finite element method。 | `Galerkin` 大写 | AM-18, AM-22 |
| finite volume element method | finite volume element methods; FVEM | finite volume method（若实际使用试函数空间） | 首次写作 `finite volume element method (FVEM)` | 结合有限体积局部守恒与有限元空间；与纯 finite volume method 区分。 | 小写；缩写 `FVEM` | AM-21 |
| a priori error estimate | a priori error estimates | prior error estimate | 首次出现时说明范数与网格尺度 | 不依赖已计算数值解的理论误差界；与 a posteriori estimate 区分。 | `a priori` 不加连字符 | AM-05, AM-15 |
| a posteriori error estimate | a posteriori error estimates; residual-based estimator | posterior error estimate | 首次出现时说明估计量与可靠性/有效性 | 利用数值解或残差构造的误差估计；常用于自适应加密。 | `a posteriori` 不加连字符 | AM-02, AM-03, AM-11, AM-26 |
| error analysis | error estimate; error bound（按具体含义） | error evaluation（若指理论分析） | 首次出现时给出误差范数与收敛阶 | `analysis` 是完整论证；`estimate` 是具体界；`bound` 是不等式上界，三者不宜随意互换。 | 小写 | AM-01, AM-03, AM-04, AM-07 |
| superconvergence | superconvergent estimate | super convergence | 首次出现时说明特殊点、投影或后处理条件 | 比整体理论阶更高的局部或后处理收敛；必须保留成立条件。 | 通常写作一个词 | AM-26, AM-28 |
| adaptive finite element method | adaptive FEM; AFEM | self-adaptive FEM | 首次写作 `adaptive finite element method (AFEM)` | 依据误差指示器执行求解—估计—标记—加密循环。 | 小写；缩写 `AFEM` | AM-11 |
| optimal control problem | PDE-constrained optimal control problem; OCP | optimization control problem | 首次出现时说明状态方程、目标泛函与约束 | 以控制变量优化目标且受状态方程约束；不要与一般参数优化混同。 | 小写；需要时定义 `OCP` | AM-01, AM-03, AM-04, AM-06, AM-10 |
| state equation | governing state equation | status equation | 与 control 和 adjoint equation 首次成组定义 | 给定控制后决定状态变量的方程。 | 小写 | AM-03, AM-10, AM-14 |
| adjoint equation | costate equation（控制理论语境） | assistant equation | 首次出现时说明由哪一拉格朗日量导出 | 用于梯度计算或最优性系统的伴随问题；与原 state equation 区分。 | 小写 | AM-01, AM-03, AM-15 |
| control variable | control; decision variable（语境一致时） | controlled variable（若实际指输入） | 首次出现时明确 admissible set | 优化中可选择的变量；`controlled variable` 往往指受影响的状态量。 | 小写 | AM-06, AM-14, AM-16 |
| state constraint | state constraints | status constraint | 首次出现时说明逐点、积分或几乎处处意义 | 直接限制状态变量的约束；与 control constraint 区分。 | 小写 | AM-14 |
| pointwise observation | point observation; pointwise measurement | point-by-point observation | 首次出现时说明空间点、时间点及观测算子 | 在离散位置取得的观测，常导致低正则性伴随源项。 | 小写 | AM-06 |
| inverse problem | inverse PDE problem; parameter-estimation problem | reverse problem | 首次出现时说明未知量、观测算子与噪声模型 | 从间接或含噪观测恢复参数、源项、边界或状态。 | 小写 | AM-08 |
| regularization | regularisation（英式） | normalization（除非确指归一化） | 首次出现时说明正则项、参数与选择方法 | 稳定病态反问题或抑制复杂度；不是数据归一化。 | 全文统一美式或英式拼写 | AM-08 |
| reduced-order model | reduced-order modeling; ROM | low-order model（可能指低阶离散） | 首次写作 `reduced-order model (ROM)` | 在低维空间近似高维系统；与降低离散精度的 low-order method 区分。 | `reduced-order` 加连字符；复数 `ROMs` | AM-09, AM-18, AM-22, AM-27 |
| proper orthogonal decomposition | POD | proper orthogonal decomposition method | 首次写作 `proper orthogonal decomposition (POD)` | 从快照提取能量最优正交基；应说明内积、截断准则与训练样本。 | 小写；缩写 `POD` | AM-22 |
| Galerkin reduced-order model | Galerkin ROM; projection-based ROM | Galerkin low-order model | 首次写全称并定义 `ROM` | 将控制方程投影到降维基上；与 nonintrusive ROM 区分。 | `Galerkin` 大写；`reduced-order` 加连字符 | AM-18 |
| nonintrusive reduced-order model | non-intrusive ROM; data-driven ROM（不完全同义） | black-box ROM（除非作者定义） | 首次出现时说明不访问离散算子 | 不需修改或直接访问高保真求解器内部算子的 ROM。 | 全文统一 `nonintrusive` 或 `non-intrusive` | AM-09 |
| uncertainty quantification | UQ | uncertainty qualification | 首次写作 `uncertainty quantification (UQ)` | 传播、表征或反演输入不确定性及其输出影响；需说明 aleatory/epistemic 范围。 | 小写；缩写 `UQ` | AM-22, AM-24 |
| stochastic Galerkin method | stochastic Galerkin method; SG method | random Galerkin method | 首次写作 `stochastic Galerkin (SG) method` | 在随机维度采用基展开并执行 Galerkin 投影；与 Monte Carlo sampling 区分。 | `Galerkin` 大写 | AM-18, AM-22 |
| polynomial chaos expansion | polynomial chaos; PCE | polynomial chaotic expansion | 首次写作 `polynomial chaos expansion (PCE)` | 用与随机变量分布匹配的正交多项式展开随机响应。 | 小写；缩写 `PCE` | AM-22 |
| random coefficient | random coefficients; stochastic coefficient | random parameter（若系数是随机场） | 首次出现时说明随机变量或随机场表示 | PDE 系数本身含不确定性；与 additive forcing noise 区分。 | 小写 | AM-18, AM-24 |
| operator splitting | splitting method; fractional-step method（方法一致时） | operator separation | 首次出现时列出被拆分算子与组合次序 | 将复杂演化算子分为可依次求解的子算子；需保留 splitting order。 | 小写 | AM-13, AM-29, AM-30 |
| fully discrete method | fully discrete scheme | full discrete method | 首次出现时说明空间与时间离散 | 空间和时间均离散后的方法；与 semidiscrete method 区分。 | `fully discrete` 通常不加连字符，作复合前置修饰时可统一处理 | AM-02, AM-20 |

## 维护规则

- 新增术语前先确认其在稿件或可靠论文中具有稳定、可区分的技术含义。
- 新增条目应至少填写推荐写法、数学区分与来源；无法确认的词不进入主表，先记录到作者核查事项。
- 语料扩充后使用新的证据编号或版本，不静默改变旧编号所指论文。
- 不把单篇论文自创的方法名泛化为整个学科的通用术语。
