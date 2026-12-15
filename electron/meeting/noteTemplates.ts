/**
 * 内置会议纪要结构模板（全中文表述，兼顾中英双语界面展示）。
 *
 * 每个模板定义会议场景说明与固定输出章节（标题与提炼指引），
 * 用于指导会议总结管线输出结构清晰、符合中文商务与研发场景习惯的纪要。
 */

export interface NoteTemplateSection {
  title: string;
  description: string;
}

export type NoteTemplateGroup = '常用' | '商务' | '管理' | '产品' | '招聘' | '团队' | '投资';

export interface NoteTemplate {
  id: string;
  name: string;
  nameEn: string;
  group: NoteTemplateGroup;
  groupEn: string;
  /** 会议场景背景说明，供总结模型优先阅读 */
  context: string;
  sections: NoteTemplateSection[];
}

export const NOTE_TEMPLATE_GROUPS: readonly NoteTemplateGroup[] = [
  '常用',
  '商务',
  '管理',
  '产品',
  '招聘',
  '团队',
  '投资',
];

export const NOTE_TEMPLATES: readonly NoteTemplate[] = [
  {
    id: 'one-to-one',
    name: '一对一沟通 (1 on 1)',
    nameEn: '1 to 1',
    group: '常用',
    groupEn: 'Popular',
    context: '与团队成员的一对一沟通会议。纪要需精炼可执行，重点提炼对方的核心关切、近期进展、阻碍事项以及双向反馈。',
    sections: [
      { title: '核心关切与优先级', description: '当前最紧迫的问题、重点事项或最需要立即关注的工作优先级。' },
      { title: '近期进展与亮点', description: '近期取得的进展、完成的关键事项以及推进顺利的工作成果。' },
      { title: '挑战与阻碍', description: '影响推进的阻塞点、资源缺口、跨团队依赖或需要协助解决的难题。' },
      { title: '双向反馈', description: '对方提出的改进建议或团队反馈，以及我方给出的指导与评价。' },
      { title: '下一步计划与里程碑', description: '明确责任人、具体动作及预期完成时间的后续跟进事项。' },
    ],
  },
  {
    id: 'stand-up',
    name: '每日站会',
    nameEn: 'Stand-Up',
    group: '常用',
    groupEn: 'Popular',
    context: '团队每日站会，快速同步每位成员的已完成工作、今日计划与当前阻碍，简明扼要。',
    sections: [
      { title: '重要通知与公告', description: '会议开场同步的团队公告、排期变动或重要提醒。' },
      { title: '成员进度同步', description: '按成员或模块整理：昨日完成事项、今日推进重点及潜在卡点。' },
      { title: '延伸讨论与协作', description: '进度同步后触发的协作对齐、临时决定或需线下细化的议题。' },
      { title: '待办与跟进事项', description: '需立即推进的任务、对应责任人及截止节点。' },
    ],
  },
  {
    id: 'weekly-team-meeting',
    name: '团队周会',
    nameEn: 'Weekly Team Meeting',
    group: '常用',
    groupEn: 'Popular',
    context: '团队例行周会，复盘本周目标进展、同步阶段成果、识别风险并明确下周分工。',
    sections: [
      { title: '重要同步与公告', description: '公司、部门或团队层面的重要通知与政策变动。' },
      { title: '目标与进度复盘', description: '各项目或业务线相对既定目标的当前完成情况与关键指标。' },
      { title: '本周核心成果', description: '本周交付的重要功能、达成的里程碑或关键突破。' },
      { title: '问题挑战与计划调整', description: '暴露出的核心问题、延期原因及达成一致的调整方案。' },
      { title: '下周重点与责任分工', description: '下周重点工作项、明确责任人及交付节点。' },
    ],
  },
  {
    id: 'customer-discovery',
    name: '客户需求调研',
    nameEn: 'Customer: Discovery',
    group: '常用',
    groupEn: 'Popular',
    context: '与潜在客户的首次沟通或需求访谈。重点记录客户原话中的真实痛点、业务目标、顾虑、预算与时间表，便于后续跟进转化。',
    sections: [
      { title: '客户背景与现状', description: '客户所在行业、业务规模、角色职责以及当前使用的工具或流程。' },
      { title: '核心痛点与需求', description: '客户最迫切想解决的问题、期望达到的效果及关键评估标准。' },
      { title: '疑问与顾虑', description: '客户提出的每一个问题、技术顾虑或商务担忧，便于后续逐一回复。' },
      { title: '预算与采购周期', description: '预算范围、决策链、采购节点及期望上线时间。' },
      { title: '下一步跟进计划', description: '双方约定的后续动作（二次演示、方案资料发送等）及明确时间点。' },
    ],
  },
  {
    id: 'hiring',
    name: '候选人面试',
    nameEn: 'Hiring',
    group: '常用',
    groupEn: 'Popular',
    context: '招聘面试记录。客观提炼候选人的经历背景、岗位匹配技能、求职动机以及到岗与薪资期望等关键信息。',
    sections: [
      { title: '个人背景与履历', description: '教育背景、职业经历、当前岗位职责以及代表性项目或成果。' },
      { title: '专业能力与项目经验', description: '与目标岗位最相关的技术能力、业务理解、协作能力及深度考察结果。' },
      { title: '求职动机与匹配度', description: '候选人的职业诉求、离职原因以及对本岗位和团队的契合度。' },
      { title: '到岗时间与薪资期望', description: '最早可入职时间、当前薪资结构、期望待遇及其他诉求。' },
      { title: '面试官评价', description: '综合评估意见（若个人笔记中有记录则重点保留，无则省略）。' },
      { title: '后续流程安排', description: '告知候选人的后续面试轮次及时间安排。' },
    ],
  },
  {
    id: 'requirements-gathering',
    name: '需求评审与对齐',
    nameEn: 'Requirements Gathering',
    group: '产品',
    groupEn: 'Product',
    context: '与业务方、产品或研发团队进行需求调研与方案评审。重点记录问题背景、方案权衡逻辑以及最终拍板的结论与行动项。',
    sections: [
      { title: '需求背景与目标', description: '要解决的业务问题、背景上下文以及预期达成的核心指标。' },
      { title: '方案讨论与权衡', description: '围绕核心议题探讨的备选方案、技术边界、取舍依据及各方观点。' },
      { title: '最终结论与待办拆解', description: '确认落地的需求范围、排期结论及明确责任人的行动项。' },
    ],
  },
  {
    id: 'product-demo',
    name: '产品演示与反馈',
    nameEn: 'Product Demo',
    group: '产品',
    groupEn: 'Product',
    context: '面向潜在或现有客户的产品演示会议，记录对方的实时反馈、兴趣点、疑问及改进建议。',
    sections: [
      { title: '客户反应与亮点认可', description: '演示过程中客户最认可、印象最深刻的功能或价值点。' },
      { title: '疑问与关注点', description: '客户在功能、性能、安全或集成方面提出的问题与需要澄清的细节。' },
      { title: '改进建议与需求诉求', description: '客户提出的新功能建议、定制需求或体验优化意见。' },
      { title: '后续跟进事项', description: '双方约定的试用安排、资料补充及责任人/时间节点。' },
    ],
  },
  {
    id: 'customer-onboarding',
    name: '客户上线与导入',
    nameEn: 'Customer Onboarding',
    group: '产品',
    groupEn: 'Product',
    context: '新客户项目启动与上线导入会议，记录客户现状、初期反馈、落地风险与实施里程碑。',
    sections: [
      { title: '客户核心信息与目标', description: '客户业务场景、使用团队规模、上线目标与验收标准。' },
      { title: '问题与落地阻碍', description: '客户担心的实施难点、数据迁移或权限对接问题。' },
      { title: '实施计划与下一步', description: '上线时间表、阶段里程碑及双方责任人分工。' },
    ],
  },
  {
    id: 'troubleshooting',
    name: '故障排查与技术支持',
    nameEn: 'Troubleshooting',
    group: '产品',
    groupEn: 'Product',
    context: '针对线上故障或客户问题的排查会议，准确记录问题现象、已尝试方案、定位结果与后续修复计划。',
    sections: [
      { title: '问题现象与影响范围', description: '报错细节、复现条件、发生时间及受影响的用户或业务范围。' },
      { title: '排查过程与根因分析', description: '已验证的排查步骤、尝试过的临时方案及定位到的原因。' },
      { title: '修复方案与后续跟进', description: '待落地的彻底修复、预防措施、责任人与预计修复时间。' },
    ],
  },
  {
    id: 'user-interview',
    name: '用户深度访谈',
    nameEn: 'User Interview',
    group: '产品',
    groupEn: 'Product',
    context: '面向真实用户的产品体验访谈，提炼使用场景、正负反馈及典型原话，支撑产品迭代决策。',
    sections: [
      { title: '用户画像与背景', description: '用户角色、工作流程、接触产品的契机及同时使用的替代工具。' },
      { title: '当前使用习惯', description: '使用频率、高频核心功能及典型使用场景。' },
      { title: '正向反馈与使用痛点', description: '用户最满意的体验以及最困扰、效率低下的环节（附关键原话）。' },
      { title: '产品价值与影响', description: '产品给用户日常工作带来的实际变化与量化收益。' },
      { title: '后续跟进与行动', description: '需转入需求池的改进点及后续回访安排。' },
    ],
  },
  {
    id: 'project-kick-off',
    name: '项目启动会',
    nameEn: 'Project Kick-Off',
    group: '团队',
    groupEn: 'Team',
    context: '新项目启动对齐会，明确项目背景、交付范围、时间节点、角色分工与启动后的首批动作。',
    sections: [
      { title: '项目背景与目标', description: '项目立项原因、核心业务目标与成功衡量标准。' },
      { title: '交付范围与核心产出', description: '本项目需交付的关键模块、文档或阶段性成果。' },
      { title: '里程碑与时间规划', description: '关键评审节点、提测时间、上线窗口及其他重要日期。' },
      { title: '角色分工与责任归属', description: '各子模块或关键环节的直接负责人及协作机制。' },
      { title: '启动后下一步动作', description: '立即启动的首批任务、责任人及下次例会安排。' },
    ],
  },
  {
    id: 'project-sync',
    name: '项目进度同步',
    nameEn: 'Project Sync',
    group: '团队',
    groupEn: 'Team',
    context: '跨团队项目进度对齐会，同步已完成里程碑、暴露阻塞风险并明确下阶段协作动作。',
    sections: [
      { title: '当前项目进度', description: '自上次同步以来完成的任务、达成的里程碑及整体健康度。' },
      { title: '风险与阻塞项', description: '当前卡住进度的关键问题、跨组依赖及应对方案。' },
      { title: '近期计划与里程碑', description: '下一阶段的重点任务、优先级及目标交付时间。' },
      { title: '跨组协作与待办事项', description: '需多方配合的具体事项、责任人与截止日期。' },
    ],
  },
  {
    id: 'sprint-planning',
    name: '迭代规划会 (Sprint)',
    nameEn: 'Sprint Planning',
    group: '团队',
    groupEn: 'Team',
    context: '研发团队迭代规划会议，复盘上期遗留、排序需求池、确定本迭代目标并合理分配人力容量。',
    sections: [
      { title: '上期迭代复盘', description: '上一迭代完成情况、遗留未结事项及需要改进的研发流程问题。' },
      { title: '需求优先级排序', description: '本迭代纳入与延后的需求清单及排序决策依据。' },
      { title: '本迭代核心目标', description: '迭代结束时团队承诺达成的核心交付目标与验收标准。' },
      { title: '任务认领与人力评估', description: '各成员任务分配、工作量评估及容量负载风险。' },
    ],
  },
  {
    id: 'brainstorm',
    name: '头脑风暴与方案共创',
    nameEn: 'Brainstorm',
    group: '团队',
    groupEn: 'Team',
    context: '围绕特定课题开展的创意发散与方案共创会议，系统沉淀讨论主题、关键创意与后续验证方向。',
    sections: [
      { title: '探讨的核心问题', description: '待解决问题的背景、现状以及此前已经尝试过的思路。' },
      { title: '核心讨论方向', description: '讨论中浮现的主要思路维度与归类主题。' },
      { title: '高价值创意与观点', description: '会上最具启发性的具体想法、方案亮点与可行性评价。' },
      { title: '后续探索与验证方向', description: '共识选定优先验证的方向及下一步调研责任人。' },
    ],
  },
  {
    id: 'all-hands',
    name: '全员大会',
    nameEn: 'All Hands Meeting',
    group: '团队',
    groupEn: 'Team',
    context: '公司或大部门全员会议，提炼业务全局数据、战略方向变动、各团队动态以及与自身工作相关的重点。',
    sections: [
      { title: '业务全局与核心成绩', description: '公司整体经营表现、重大突破与市场进展。' },
      { title: '战略方向与重点目标', description: '下阶段战略规划、重点投入方向及策略调整。' },
      { title: '各部门重点动态', description: '核心部门发布的新项目、组织变动或重要进展。' },
      { title: '对本团队与个人的影响', description: '与自身岗位或所在团队直接相关的机会、要求与后续行动。' },
    ],
  },
  {
    id: 'account-management',
    name: '大客户维护与复盘',
    nameEn: 'Account Management',
    group: '商务',
    groupEn: 'Commercial',
    context: '重点客户定期回访与客户成功沟通，评估当前使用满意度、挖掘增购空间并提前识别续约风险。',
    sections: [
      { title: '当前使用情况与满意度', description: '客户当前覆盖团队、使用深度以及对产品服务的真实评价。' },
      { title: '新增诉求与使用痛点', description: '客户提出的新业务场景、未满足需求或服务改进点。' },
      { title: '客户未来规划', description: '客户接下来的业务扩张、新项目计划或组织调整。' },
      { title: '双方约定后续动作', description: '下一步支持、续约或增购跟进计划与明确时间节点。' },
    ],
  },
  {
    id: 'customer-existing',
    name: '老客户回访',
    nameEn: 'Customer: Existing',
    group: '商务',
    groupEn: 'Commercial',
    context: '与现有客户的价值复盘与反馈收集，为产品迭代、客户成功和账户扩展提供一手依据。',
    sections: [
      { title: '整体满意度评价', description: '客户对产品和服务的综合评价、好评点及不满意之处。' },
      { title: '近期使用与业务成效', description: '近期实际使用情况以及产品带来的业务结果。' },
      { title: '问题反馈与支持诉求', description: '遇到的具体问题、需要的技术支持或希望修复的缺陷。' },
      { title: '扩展机会与下一步', description: '潜在增购/转介绍机会以及双方约定的下次跟进时间。' },
    ],
  },
  {
    id: 'pipeline-review',
    name: '销售漏斗复盘',
    nameEn: 'Pipeline Review',
    group: '商务',
    groupEn: 'Commercial',
    context: '销售商机与漏斗评审会，梳理重点商机状态、识别推进障碍并明确成单动作。',
    sections: [
      { title: '漏斗整体现状', description: '当前活跃商机规模、阶段分布及较上次复盘的变化。' },
      { title: '重点商机进展', description: '核心大单的当前推进情况、决策关键人及预计成单时间。' },
      { title: '阻塞点与成单风险', description: '可能导致丢单或延期的风险因素及应对策略。' },
      { title: '推进动作与责任人', description: '下一阶段具体推进动作、资源支持及截止日期。' },
    ],
  },
  {
    id: 'hiring-advanced',
    name: '终面 / 深度面试',
    nameEn: 'Hiring (Advanced)',
    group: '招聘',
    groupEn: 'Recruiting',
    context: '面向关键岗位的终面或深度专业评估，聚焦复杂项目实战、价值观契合度与合作方式。',
    sections: [
      { title: '深度项目与实战成就', description: '过往复杂项目的架构/业务细节、个人主导贡献与复盘深度。' },
      { title: '工作方式与价值观契合', description: '候选人的协作风格、决策原则与团队文化的匹配度。' },
      { title: '面试官综合判断', description: '个人笔记中记录的核心优缺点与录用倾向。' },
      { title: '后续推进与时间节点', description: '背调、Offer 沟通或下轮安排及候选人时间窗口。' },
    ],
  },
  {
    id: 'advisory',
    name: '专家顾问咨询',
    nameEn: 'Advisory',
    group: '管理',
    groupEn: 'Leadership',
    context: '与外部顾问或行业专家的交流会，准确沉淀对方给出的判断、方法论建议及我方落地举措。',
    sections: [
      { title: '背景与咨询议题', description: '本次向顾问请教的核心现状与关键难题。' },
      { title: '专家洞察与核心建议', description: '顾问给出的判断逻辑、实操建议与推荐路径。' },
      { title: '我方落地与行动计划', description: '基于建议拟定的后续验证或执行步骤及负责人。' },
    ],
  },
  {
    id: 'board-meeting',
    name: '董事会会议',
    nameEn: 'Board Meeting',
    group: '管理',
    groupEn: 'Leadership',
    context: '公司董事会或高管治理会议，准确记录战略指导、经营反馈、财务建议与正式决议。',
    sections: [
      { title: '战略指导意见', description: '董事会在市场定位、长期战略与竞争格局方面的建议。' },
      { title: '经营与组织反馈', description: '对运营效率、核心团队建设及执行机制的意见。' },
      { title: '财务与预算建议', description: '在现金流、融资规划或预算分配方面的指导。' },
      { title: '风险提示与增长机会', description: '指出的潜在风险点及建议把握的外部机会。' },
      { title: '正式决议事项', description: '会上通过的重大决策、表决结果及批准方案。' },
    ],
  },
  {
    id: 'investor-current',
    name: '现有投资人沟通',
    nameEn: 'Investor: Current',
    group: '管理',
    groupEn: 'Leadership',
    context: '与现有股东或投资人的进度同步，记录对方建议、行业观察及可提供的资源引荐。',
    sections: [
      { title: '近况同步', description: '开场交流与近期关键进展摘要。' },
      { title: '投资人核心建议', description: '在战略、产品、商业化或融资节奏上的具体建议。' },
      { title: '行业与市场洞察', description: '对方分享的市场趋势、竞品动态或窗口机会。' },
      { title: '资源支持与引荐承诺', description: '对方主动提出可协助引荐的客户、人才或渠道资源。' },
      { title: '我方后续跟进', description: '承诺向投资人补充同步的数据或下一步动作。' },
    ],
  },
  {
    id: 'investor-prospective',
    name: '潜在投资人路演',
    nameEn: 'Investor: Prospective',
    group: '管理',
    groupEn: 'Leadership',
    context: '与潜在投资机构的首次接洽或融资路演，记录机构偏好、核心问答与后续推进节点。',
    sections: [
      { title: '机构背景与切入点', description: '结识渠道、共同联系人及机构基本信息。' },
      { title: '基金规模与投资偏好', description: '基金体量、关注轮次、偏好赛道与单笔投资区间。' },
      { title: '路演核心问答 (Q&A)', description: '投资人重点追问的业务、数据、壁垒或财务问题。' },
      { title: '下一步安排', description: '对方反馈的推进节奏、待补充材料及尽调节点。' },
    ],
  },
  {
    id: 'networking',
    name: '人脉交流与合作初探',
    nameEn: 'Networking',
    group: '管理',
    groupEn: 'Leadership',
    context: '结识行业伙伴或潜在合作方的交流会，记录对方背景、交流干货与潜在合作契机。',
    sections: [
      { title: '对方背景与共同点', description: '对方履历、所在领域、共同联系人及值得记住的信息。' },
      { title: '核心交流话题', description: '探讨的主要观点、行业案例与对方分享的经验。' },
      { title: '潜在合作与跟进机会', description: '达成的互相引荐、资源对接或后续合作方向。' },
    ],
  },
  {
    id: 'vc-pitch',
    name: '项目路演评估 (VC)',
    nameEn: 'VC: Pitch',
    group: '投资',
    groupEn: 'VC',
    context: '面向创业团队的投资评估路演，系统梳理团队、痛点、产品、增长数据与融资条款。',
    sections: [
      { title: '创始团队背景', description: '核心创始人及团队履历、互补性与行业积累。' },
      { title: '痛点与市场空间', description: '解决的核心问题、目标人群规模与市场紧迫性。' },
      { title: '产品与技术壁垒', description: '产品形态、核心实现方式及差异化竞争优势。' },
      { title: '商业模式与增长路径', description: '获客方式、定价策略与规模化路径。' },
      { title: '业务数据与进展', description: '当前用户数、收入、留存等核心验证数据。' },
      { title: '融资计划与历史轮次', description: '本轮融资金额、估值预期及过往融资情况。' },
      { title: '后续尽调与跟进', description: '约定的反馈时间、待核实问题及下一步安排。' },
    ],
  },
  {
    id: 'catch-up-portfolio',
    name: '被投企业投后跟进',
    nameEn: 'Catch-up: Portfolio',
    group: '投资',
    groupEn: 'VC',
    context: '与被投企业创始人的定期投后沟通，跟踪核心增长数据、经营挑战、资金跑道与赋能需求。',
    sections: [
      { title: '业务增长与核心指标', description: '近期增长数据与关键里程碑（未提及则省略）。' },
      { title: '当前经营挑战', description: '团队、产品、获客或交付方面面临的核心瓶颈。' },
      { title: '现金流与跑道情况', description: '烧钱速度、账面现金与下轮融资规划。' },
      { title: '投后赋能与待办事项', description: '需协助解决的具体事项及双方跟进责任人。' },
    ],
  },
  {
    id: 'vc-board-meeting',
    name: '投后董事会 (VC)',
    nameEn: 'VC: Board Meeting',
    group: '投资',
    groupEn: 'VC',
    context: '作为投资方参与被投公司董事会，聚焦 KPI 达成情况、下阶段规划、风险及董事支持事项。',
    sections: [
      { title: '阶段进展与核心 KPI', description: '自上次董事会以来的业务进展与关键数据表现。' },
      { title: '下阶段目标与规划', description: '未来数月的重点战略、产品与营收目标。' },
      { title: '潜在挑战与风险', description: '管理层披露或董事会指出的关键执行风险。' },
      { title: '资源求助与董事支持', description: '公司提出的支持诉求及各董事承诺提供的帮助。' },
      { title: '会议决议与下一步', description: '董事会明确通过的事项及后续跟踪节点。' },
    ],
  },
];

export const QUICK_NOTE_TEMPLATE_IDS: readonly string[] = [
  'one-to-one',
  'stand-up',
  'weekly-team-meeting',
  'requirements-gathering',
  'customer-discovery',
];

export const MODE_DEFAULT_NOTE_TEMPLATE_ID = 'mode-default';

export function noteTemplateById(id: unknown): NoteTemplate | null {
  if (typeof id !== 'string' || !id || id.length > 64) return null;
  return NOTE_TEMPLATES.find((t) => t.id === id) ?? null;
}

export function quickNoteTemplates(): NoteTemplate[] {
  return QUICK_NOTE_TEMPLATE_IDS.map((id) => noteTemplateById(id)).filter((t): t is NoteTemplate => !!t);
}

export function searchNoteTemplates(query: string, templates: readonly NoteTemplate[] = NOTE_TEMPLATES): NoteTemplate[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...templates];
  return templates.filter((t) => {
    const hay = `${t.name} ${t.nameEn} ${t.group} ${t.groupEn} ${t.sections.map((s) => s.title).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function applyNoteTemplate(
  template: NoteTemplate,
  modeContextBlock: string,
): { sections: NoteTemplateSection[]; contextBlock: string } {
  const block = `会议纪要模板：${template.name}\n会议背景：${template.context}\n请严格按照下方指定的章节标题组织内容；若某个章节在会议中未提及，直接省略该章节，切勿编造。`;
  return {
    sections: template.sections.map((s) => ({ ...s })),
    contextBlock: modeContextBlock ? `${block}\n\n${modeContextBlock}` : block,
  };
}
