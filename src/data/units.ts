import type { Unit, VocabItem } from "./types.ts";
import { tokenize } from "../lib/grade.ts";

type Row = [phrase: string, gloss: string, english: string, chinese: string, alias?: string[]];

function findSpan(words: string[], phrase: string): { start: number; count: number } {
  const parts = phrase.replace(/[’‘]/g, "'").split(/\s+/);
  const norm = (word: string) => word.toLowerCase();
  for (let start = 0; start <= words.length - parts.length; start += 1) {
    const matched = parts.every((part, offset) => norm(words[start + offset] ?? "") === norm(part));
    if (matched) return { start, count: parts.length };
  }
  throw new Error(`Phrase “${phrase}” is not in: ${words.join(" ")}`);
}

function item(unit: number, n: number, row: Row): VocabItem {
  const [phrase, gloss, english, chinese, aliasForms] = row;
  const words = tokenize(english);
  if (words.length < 6 || words.length > 12) {
    throw new Error(`${phrase} has ${words.length} words: ${english}`);
  }
  const span = findSpan(words, phrase);
  return {
    id: `u${unit}-${String(n).padStart(2, "0")}`,
    phrase,
    gloss,
    english,
    chinese,
    words,
    aliases: aliasForms ? [{ start: span.start, count: span.count, forms: aliasForms }] : undefined,
  };
}

function build(unit: number, rows: Row[]): VocabItem[] {
  return rows.map((row, index) => item(unit, index + 1, row));
}

const daily: Row[] = [
  ["Alignment", "对齐", "We need alignment before the client call tomorrow.", "客户电话前，我们得先把口径对齐。"],
  ["Action Item", "待办事项", "Each action item needs an owner by Friday.", "每个待办都要在周五前定好负责人。"],
  ["Follow up", "跟进", "Please follow up with the vendor this week.", "这周请跟进一下供应商。"],
  ["Keep someone in the loop", "保持知情", "Please keep someone in the loop on the hiring plan.", "招聘计划请让相关同事保持知情。"],
  ["Touch base", "碰头", "Let's touch base after the standup tomorrow.", "明天站会后我们碰个头。"],
  ["Bandwidth", "带宽/精力", "I don't have bandwidth for another project now.", "我现在没有精力再接一个项目。"],
  ["Deliverable", "可交付成果", "The main deliverable is due before the review.", "主要的可交付成果要在评审前交出来。"],
  ["Visibility", "可见度", "This launch needs more visibility with leadership.", "这次发布得让管理层更看得到。"],
  ["Transparent", "透明的", "Let's be transparent about the delay with them.", "延期这件事，我们对他们要说开。"],
  ["Proactive", "主动的", "Please be proactive and flag risks early.", "请主动一些，有风险早点提出来。"],
  ["Reactive", "被动的", "We were too reactive during the outage yesterday.", "昨天出故障时，我们太被动了。"],
  ["Synergy", "协同效应", "The merger should create synergy across both teams.", "合并之后，两个团队之间应该形成协同。"],
  ["Low-hanging fruit", "易实现目标", "Let's grab the low-hanging fruit before the audit.", "审计前，先把容易完成的目标做掉。"],
  ["Win-win", "双赢", "This pricing change is a win-win for both sides.", "这次调价对双方都是双赢。"],
  ["Buy-in", "认同/支持", "We need buy-in from finance before we proceed.", "继续往下做之前，得先拿到财务的认同。"],
  ["Drop the ball", "搞砸", "Please don't drop the ball on the client demo.", "客户演示这场可别搞砸了。"],
  ["Get the ball rolling", "开始", "Let's get the ball rolling on hiring today.", "招聘的事，我们今天就开始吧。"],
  ["On the same page", "共识", "Are we on the same page about the scope?", "关于范围，我们的理解一致吗？"],
  ["Move the needle", "有影响", "This feature will move the needle on retention.", "这个功能会对留存产生实质影响。"],
  ["Deep dive", "深入探讨", "Let's do a deep dive on the churn data.", "我们把流失数据深入过一遍。"],
  ["Loop in", "加入邮件/讨论", "Please loop in legal before we send it.", "发出去之前，请把法务加进邮件。"],
  ["Circle back", "再议", "I'll circle back after I check with finance.", "我和财务确认后，再回来讨论这件事。"],
  ["Table the discussion", "暂缓讨论", "Let's table the discussion until Monday's review.", "这个话题先放到周一的评审再说。"],
  ["Parking lot", "待定事项", "Put that question in the parking lot for now.", "那个问题先放到待定事项里。"],
  ["Walk through", "过一遍", "Can you walk through the new flow with us?", "你能带我们把新流程过一遍吗？"],
  ["Recap", "概述", "I'll recap the decisions at the end today.", "今天结束前，我来概述一下决定。"],
  ["Update", "更新进展", "Please update the team before the client call.", "客户电话之前，请先同步一下进展。"],
  ["FYI", "供参考", "FYI, the workshop moved to Thursday afternoon.", "供你参考，研讨会改到周四下午了。"],
  ["FYR", "供参考", "FYR, I attached the latest pricing sheet.", "供参考，最新报价表我放在附件里了。"],
  ["ASAP", "尽快", "Please review the contract ASAP before signing.", "签字前请尽快把合同看一遍。"],
  ["OOO", "不在办公室", "I'm OOO on Friday, so please contact Alex.", "我周五不在办公室，请联系 Alex。"],
  ["EOD", "今天结束前", "Please send the deck EOD so we can review.", "请在今天结束前把演示文稿发来，我们好审。"],
  ["COB", "下班时", "We need the numbers by COB for the board.", "董事会要用的数字，请在下班前给到。"],
  ["TBD", "待定", "The owner is TBD until Alex returns Monday.", "负责人还没定，等 Alex 周一回来再说。"],
  ["TBA", "待公布", "The speaker is TBA and will be shared soon.", "演讲人待公布，确定后马上同步。"],
  ["NRN", "无需回复", "NRN if the draft already looks fine to you.", "草稿如果没问题，就不用回复了。"],
  ["BTW", "顺便说一下", "BTW, the client asked for a shorter demo.", "顺便说一下，客户希望演示再短一些。"],
  ["AFAIK", "据我所知", "AFAIK, the budget was approved last Tuesday.", "据我所知，预算上周二已经批了。"],
  ["IMO", "在我看来", "IMO, we should delay the launch one week.", "在我看来，发布应该再延一周。"],
  ["PFA", "请见附件", "PFA the revised proposal for your review.", "修订后的提案请见附件，麻烦你看一下。"],
];

const execution: Row[] = [
  ["Milestone", "里程碑", "The next milestone is the beta launch Friday.", "下一个里程碑是周五的测试版发布。"],
  ["Timeline", "时间线", "The timeline slipped after the design review.", "设计评审之后，时间线往后移了。"],
  ["Roll out", "推出", "We will roll out the new portal next month.", "新门户下个月推出。"],
  ["Scope", "范围", "Please keep the scope tight for this sprint.", "这个冲刺的范围请收紧一点。"],
  ["Stakeholder", "利益相关者", "Each stakeholder should review the plan today.", "每位利益相关者今天都该看一下方案。"],
  ["Pipeline", "项目管道", "Our project pipeline is full through next quarter.", "项目管道排到下个季度都满了。"],
  ["Backlog", "待办项", "The backlog grew after we paused two features.", "两个功能暂停后，待办项变多了。"],
  ["Blockers", "阻碍", "Call out blockers at the start of standup.", "站会一开始就把阻碍说出来。"],
  ["Dependency", "依赖项", "This task has a dependency on the API team.", "这个任务还依赖接口组。"],
  ["Resource", "资源", "We need one more resource on the data work.", "数据这块还得再加一个人手。"],
  ["Allocate", "分配", "Please allocate two engineers to the migration.", "请给迁移工作分配两名工程师。"],
  ["Prioritize", "优先处理", "We should prioritize the billing bug this week.", "这周应该优先处理账单上的缺陷。"],
  ["Iteration", "迭代", "This iteration focuses on search and filters.", "这一轮迭代聚焦搜索和筛选。"],
  ["MVP", "最小可行产品", "The MVP only covers login and checkout.", "最小可行产品只做登录和结账。"],
  ["Sign-off", "批准", "We need sign-off from legal before launch.", "上线前需要法务批准。"],
  ["Kick-off", "启动会", "The kick-off is scheduled for Monday morning.", "启动会定在周一上午。"],
  ["Post-mortem", "复盘", "Let's hold a post-mortem after the outage.", "故障之后我们做一次复盘。"],
  ["Workaround", "变通方案", "Use this workaround until the patch ships Friday.", "补丁周五发出前，先用这个变通办法。"],
  ["Scalability", "可扩展性", "Scalability matters before we add more regions.", "再扩区域之前，可扩展性很关键。"],
  ["Bandwidth", "资源容量", "The team lacks bandwidth during the migration.", "迁移期间，团队的资源容量不够。"],
  ["Deliverable", "交付物", "List every deliverable in the project charter.", "把每项交付物都写进项目章程。"],
  ["Deadline", "截止日期", "The deadline moved to next Wednesday morning.", "截止日期改到了下周三上午。"],
  ["Lead time", "前置时间", "Lead time for the hardware is six weeks.", "这批硬件的前置时间是六周。"],
  ["Turnaround time", "处理时间", "Turnaround time for reviews should stay under two days.", "评审的处理时间应控制在两天以内。"],
  ["Value add", "附加值", "Show the value add before asking for more budget.", "申请更多预算前，先把附加值讲清楚。"],
  ["Best practice", "最佳实践", "This checklist is our best practice for releases.", "这份清单是我们发布时的最佳实践。"],
  ["Lessons learned", "经验教训", "Share lessons learned in the Friday retro.", "周五回顾时，把经验教训分享出来。"],
  ["Risk assessment", "风险评估", "Finish the risk assessment before we commit.", "拍板之前，先把风险评估做完。"],
  ["Mitigation plan", "缓解计划", "The mitigation plan covers the top three risks.", "缓解计划覆盖了前三大风险。"],
  ["Contingency plan", "应急计划", "Draft a contingency plan if the vendor slips.", "如果供应商延期，就起草一份应急计划。"],
  ["Go-live", "上线", "Go-live is set for the first Monday of May.", "上线定在五月的第一个周一。"],
  ["Downtime", "停机时间", "Expect brief downtime during the Sunday deploy.", "周日部署时会有短暂停机。"],
  ["Uptime", "正常运行时间", "We kept uptime above target during the sale.", "大促期间，正常运行时间守住了目标。"],
  ["Workflow", "工作流程", "The new workflow removes two approval steps.", "新的工作流程省掉了两步审批。"],
  ["Bottleneck", "瓶颈", "Testing is the bottleneck on this release.", "测试是这次发布的瓶颈。"],
  ["Value stream", "价值流", "Map the value stream before you cut steps.", "砍步骤之前，先把价值流画出来。"],
  ["Lean", "精益", "A lean process will shorten our release cycle.", "更精益的流程能缩短发布周期。"],
  ["Agile", "敏捷", "The team stays agile and ships every two weeks.", "团队保持敏捷，每两周交付一次。"],
  ["Sprint", "冲刺", "This sprint covers billing and the tax fix.", "这个冲刺做账单和税务修复。"],
  ["Scrum", "敏捷开发框架", "We use scrum for planning and daily standup.", "计划和每日站会，我们按敏捷开发框架来走。"],
];

const meetings: Row[] = [
  ["Agenda", "议程", "Please send the agenda before tomorrow's meeting.", "明天开会前，请把议程发出来。"],
  ["Minutes", "会议记录", "I'll share the minutes after this meeting ends.", "会后我把会议记录发出来。"],
  ["Facilitate", "引导", "Can you facilitate the planning session Thursday?", "周四的规划会，你来引导可以吗？"],
  ["Moderate", "主持", "I'll moderate the panel and keep time.", "我来主持这场讨论，并看好时间。"],
  ["Brainstorm", "头脑风暴", "Let's brainstorm names for the new product.", "我们头脑风暴一下新产品的名字。"],
  ["Vote", "投票", "We'll vote on the logo after the break.", "休息之后，我们投票选定标志。"],
  ["Consensus", "共识", "We reached consensus on the launch date.", "发布日期我们已经达成共识。"],
  ["Disagree", "不同意", "I disagree with moving the deadline again.", "我不同意再改截止日期。"],
  ["Takeaway", "收获", "The main takeaway is we need a clearer owner.", "这次最大的收获是，负责人得更明确。"],
  ["Adjourn", "散会", "We'll adjourn once the action items are clear.", "待办事项清楚了，我们就散会。"],
  ["Housekeeping", "行政通知", "A few housekeeping notes before we start today.", "开始之前，有几条行政通知。"],
  ["Icebreaker", "破冰", "We'll start with a short icebreaker for newcomers.", "我们先做一个短破冰，欢迎新同事。"],
  ["Check-in", "进度同步", "The weekly check-in stays on Tuesday mornings.", "每周的进度同步仍在周二上午。"],
  ["One-on-one", "一对一谈话", "Our one-on-one moved to Thursday this week.", "这周的一对一改到周四了。", ["1:1"]],
  ["Stand-up meeting", "站会", "The stand-up meeting starts at nine sharp.", "站会九点整开始。"],
  ["All-hands meeting", "全员大会", "The all-hands meeting is next Friday afternoon.", "全员大会在下周五下午。"],
  ["Town hall", "全员大会", "The town hall will cover the new strategy.", "这场全员大会会讲新的战略。"],
  ["Offsite", "外出会议", "The team offsite is booked for early March.", "团队外出会议订在三月初。"],
  ["Workshop", "研讨会", "The design workshop runs all Wednesday morning.", "设计研讨会占周三整个上午。"],
  ["Webinar", "网络研讨会", "Join the webinar if you miss the live talk.", "如果错过现场，可以去看网络研讨会。"],
  ["Breakout room", "分组讨论室", "Each breakout room will discuss one customer story.", "每个分组讨论室讨论一个客户故事。"],
  ["Q&A", "问答环节", "We'll leave ten minutes for Q&A at the end.", "最后留十分钟做问答。"],
  ["Panel discussion", "小组讨论", "The panel discussion starts right after lunch.", "小组讨论午饭后马上开始。"],
  ["Keynote", "主题演讲", "The keynote will open the conference on Monday.", "主题演讲会在周一为大会开场。"],
  ["Presentation", "演示", "Her presentation covers the roadmap for next year.", "她的演示会讲明年的路线图。"],
  ["Deck", "演示文稿", "Please update the deck before the board meeting.", "董事会之前，请把演示文稿更新一下。"],
  ["Slides", "幻灯片", "Keep the slides short for this client meeting.", "这场客户会的幻灯片请做短一点。"],
  ["Handout", "讲义资料", "Print the handout before people enter the room.", "大家进场前，把讲义印好。"],
  ["Roll call", "点名", "We'll do a quick roll call before we start.", "开始前，我们快速点个名。"],
  ["Roundtable", "圆桌会议", "The roundtable includes leads from every region.", "圆桌会议有各区域的负责人参加。"],
];

const email: Row[] = [
  ["Subject line", "主题行", "Please use a clear subject line on this thread.", "这个邮件串请用一个清楚的主题行。"],
  ["Greeting", "称呼", "Use a warm greeting when you email a client.", "给客户写邮件时，称呼亲切一点。"],
  ["Salutation", "结尾敬语", "End with a formal salutation for this client.", "给这位客户的邮件，结尾要用正式敬语。"],
  ["Attachment", "附件", "The attachment is the signed contract from legal.", "附件是法务已经签好的合同。"],
  ["Enclosed", "附上", "Enclosed is the invoice for last month's work.", "上月工作的发票已附上。"],
  ["Cc", "抄送", "Please cc me when you reply to the vendor.", "回复供应商时，请抄送我。"],
  ["Bcc", "密送", "Please bcc finance on the salary change note.", "薪资调整那封邮件，请密送财务。"],
  ["Reply all", "回复全部", "Please reply all so the whole team sees it.", "请回复全部，好让整个团队都看到。"],
  ["Forward", "转发", "Please forward the thread to our new manager.", "请把这个邮件串转发给新来的经理。"],
  ["Draft", "草稿", "I left a draft in your inbox for review.", "我在你的收件箱里留了一份草稿，请你看一下。"],
  ["Proofread", "校对", "Please proofread the memo before it goes out.", "备忘录发出去之前，请校对一遍。"],
  ["Re:", "关于", "Re: the invoice, please confirm the due date.", "关于这张发票，请确认付款日期。", ["Re", "Re:"]],
  ["Confidential", "机密", "This note is confidential and stays inside the team.", "这封邮件是机密的，只留在团队内部。"],
  ["Disclaimer", "免责声明", "Add the disclaimer before you send it externally.", "外发之前，把免责声明加上。"],
  ["Signature", "签名", "Please add your signature before the email goes out.", "邮件发出前，请加上你的签名。"],
  ["Template", "模板", "Use the template so every update looks consistent.", "用这个模板，每次更新看起来才一致。"],
  ["Bullet points", "项目符号", "Turn the notes into bullet points for the execs.", "把笔记改成项目符号，方便高管看。"],
  ["Executive summary", "执行摘要", "The executive summary should fit on one page.", "执行摘要控制在一页以内。"],
  ["Highlights", "亮点", "I put the highlights at the top of the memo.", "我把亮点放在备忘录的最上面。"],
  ["As per", "根据", "As per your request, I moved the review up.", "根据你的要求，我把评审提前了。"],
  ["In reference to", "关于", "In reference to your note, I updated the plan.", "关于你的留言，我已经把计划更新了。"],
  ["With regards to", "关于", "With regards to pricing, let's talk this afternoon.", "关于价格，我们今天下午谈。"],
  ["I'd like to follow up on", "我想跟进", "I'd like to follow up on yesterday's proposal.", "我想跟进一下昨天的提案。"],
  ["Please advise", "请指教", "Please advise on the vendor choice by Friday.", "供应商怎么选，请在周五前指教。"],
  ["Please confirm", "请确认", "Please confirm the meeting time before noon today.", "请在今天中午前确认会议时间。"],
  ["Your feedback is appreciated", "感谢反馈", "Your feedback is appreciated on the new policy.", "关于新政策，感谢你的反馈。"],
  ["Looking forward to", "期待", "Looking forward to your notes before the review.", "评审之前，期待你的意见。"],
  ["Best regards", "诚挚问候", "Please accept best regards from the project team.", "项目组向你致以诚挚问候。", ["BR"]],
  ["Cheers", "祝好", "Cheers, and thanks for the quick turnaround.", "祝好，也谢谢你这么快处理。"],
  ["RGDS", "问候", "RGDS, and I will send the deck tonight.", "问候，演示文稿我今晚发出。"],
];

const performance: Row[] = [
  ["OKR", "目标与关键结果", "Our OKR for this quarter focuses on retention.", "这个季度的目标与关键结果聚焦留存。"],
  ["KPI", "关键绩效指标", "The main KPI this month is qualified leads.", "这个月的关键绩效指标是合格线索数。"],
  ["Performance review", "绩效评估", "Your performance review is scheduled for next Thursday.", "你的绩效评估安排在下周四。"],
  ["360-degree feedback", "全方位反馈", "360-degree feedback opens for managers next week.", "全方位反馈下周对经理开放。"],
  ["Core competency", "核心竞争力", "Communication is a core competency for this role.", "沟通是这个岗位的核心竞争力。"],
  ["Promotion", "升职", "Her promotion takes effect on the first of June.", "她的升职从六月一日起生效。"],
  ["Bonus", "奖金", "The annual bonus is paid with the March payroll.", "年终奖金随三月的工资一起发。"],
  ["Incentive", "激励", "The incentive rewards teams that ship on time.", "这项激励会奖励按时交付的团队。"],
  ["Career path", "职业路径", "We mapped a career path for every new hire.", "我们给每位新同事都画了职业路径。"],
  ["Mentor", "导师", "Alex will mentor you through the first quarter.", "第一季度由 Alex 做你的导师。"],
  ["Mentee", "学员", "Each mentee meets their mentor twice a month.", "每位学员每月和导师见两次。"],
  ["Sponsor", "支持者", "A sponsor can open doors that a mentor cannot.", "支持者能打开导师打不开的门。"],
  ["Line manager", "直属上级", "Please tell your line manager before you apply.", "申请之前，请先告诉直属上级。", ["LM"]],
  ["Team leader", "团队领导", "Your team leader will approve the travel request.", "出差申请由团队领导审批。", ["TL"]],
  ["N+1", "直属上级", "Please copy your N+1 on the promotion request.", "升职申请请抄送你的直属上级。"],
  ["HR", "人力资源", "HR will send the offer letter by Wednesday.", "人力资源会在周三前发出录用函。"],
  ["Onboarding", "入职", "Onboarding starts the Monday after your start date.", "入职手续从你到岗后的那个周一开始。"],
  ["Orientation", "入职培训", "Orientation covers tools, benefits, and team norms.", "入职培训会讲工具、福利和团队习惯。"],
  ["Probation", "试用期", "Probation lasts three months for this role.", "这个岗位的试用期是三个月。"],
  ["Confirmation", "转正", "Confirmation depends on a strong probation review.", "能不能转正，要看试用期评估是否过关。"],
  ["Resignation", "辞职", "I sent my resignation to HR this morning.", "我今天早上把辞职信发给了人力资源。"],
  ["Layoff", "裁员", "The layoff notice went out to the affected teams.", "裁员通知已经发给受影响的团队。"],
  ["Severance", "遣散费", "Severance is paid within thirty days of the exit.", "遣散费在离职后三十天内支付。"],
  ["Career development", "职业发展", "Career development is part of every quarterly meeting.", "职业发展是每次季度面谈都要谈的。"],
  ["Succession planning", "继任计划", "Succession planning starts with our critical roles.", "继任计划从关键岗位开始排。"],
  ["Talent pool", "人才库", "We keep a talent pool for future team leads.", "我们留着一个人才库，给未来的团队负责人用。"],
  ["High potential", "高潜人才", "We marked her high potential for the next lead role.", "我们把她标成高潜人才，准备接下一个负责人岗位。", ["HiPo"]],
  ["Competency model", "胜任力模型", "The competency model defines what good looks like.", "胜任力模型定义了什么样才算做得好。"],
  ["Performance improvement plan", "绩效改进计划", "HR opened a performance improvement plan this week.", "人力资源这周启动了一份绩效改进计划。", ["PIP"]],
  ["Exit interview", "离职面谈", "Please book the exit interview before your last day.", "最后一天上班前，请把离职面谈约上。"],
];

const business: Row[] = [
  ["ROI", "投资回报率", "The ROI on this campaign looks strong so far.", "这个活动目前的投资回报率看起来不错。"],
  ["P&L", "损益表", "The P&L for this region missed the target.", "这个区域的损益表没有达到目标。"],
  ["Bottom line", "盈亏底线", "The bottom line improved after we cut travel.", "差旅砍下来之后，盈亏底线好转了。"],
  ["Top line", "营收总额", "The top line grew, but profit stayed flat.", "营收总额涨了，利润却没动。"],
  ["Value proposition", "价值主张", "Our value proposition is faster setup for small teams.", "我们的价值主张是让小团队更快上手。"],
  ["Pitch", "推介", "The pitch to the board is only ten minutes.", "给董事会的推介只有十分钟。"],
  ["Proposal", "提案", "The proposal goes to the client on Thursday.", "提案周四交给客户。"],
  ["Contract", "合同", "Legal is still reviewing the contract this week.", "法务这周还在审这份合同。"],
  ["Negotiate", "谈判", "We will negotiate the renewal terms next Tuesday.", "续约条款我们下周二谈。"],
  ["Term sheet", "条款清单", "The term sheet lists price, term, and exit rights.", "条款清单里写了价格、期限和退出权。"],
  ["NDA", "保密协议", "Please sign the NDA before the product demo.", "产品演示之前，请先签保密协议。"],
  ["Partnership", "合作伙伴关系", "This partnership opens a new market this year.", "这段合作伙伴关系今年打开了一个新市场。"],
  ["Vendor", "供应商", "The vendor will deliver hardware by next Friday.", "供应商下周五前把硬件交来。"],
  ["Supplier", "供应商", "Our supplier raised prices for the second time.", "我们的供应商第二次涨价了。"],
  ["Client", "客户", "The client wants a shorter proposal this round.", "客户这轮想要一份更短的提案。"],
  ["Customer", "顾客", "Each customer gets a named owner after signup.", "每位顾客注册之后，都会有一个指定负责人。"],
  ["Prospect", "潜在客户", "This prospect asked for a demo next Wednesday.", "这位潜在客户想在下周三看演示。"],
  ["Lead", "销售线索", "The new lead came from the webinar last night.", "这条新的销售线索来自昨晚的网络研讨会。"],
  ["Pipeline", "销售管道", "Our sales pipeline looks thin for next quarter.", "下个季度的销售管道看起来偏空。"],
  ["Forecast", "预测", "The forecast for Q3 assumes two more deals.", "三季度的预测还指望再成两单。"],
  ["Quarter", "季度", "This quarter trails the Q2 plan on new logos.", "这个季度的新客户数落后于二季度计划。"],
  ["Fiscal year", "财年", "The fiscal year starts in April for our company.", "我们公司的财年从四月开始。", ["FY"]],
  ["Budget", "预算", "The budget for travel is frozen until July.", "差旅预算冻结到七月。"],
  ["Expense", "费用", "Please log every expense before the month closes.", "月底前，请把每笔费用都记上。"],
  ["Revenue", "收入", "Revenue grew, but only in the enterprise segment.", "收入是涨了，但只涨在企业客户这块。"],
  ["Profit", "利润", "Profit fell after we discounted the annual plan.", "年费方案打折之后，利润下降了。"],
  ["Margin", "利润率", "Margin improved once we dropped the free tier.", "取消免费档之后，利润率好了一些。"],
  ["Cost-saving", "成本节约", "This cost-saving plan cuts software we rarely use.", "这项成本节约计划会砍掉很少用的软件。"],
  ["Value-add", "增值", "The value-add is onboarding support for new clients.", "增值的部分是给新客户的上手支持。"],
  ["Long-term strategy", "长期战略", "Our long-term strategy favors fewer, larger accounts.", "我们的长期战略是做更少、但更大的客户。"],
];

export const UNITS: Unit[] = [
  { id: "u1", index: 1, titleZh: "日常沟通与协作", titleEn: "Daily communication", items: build(1, daily) },
  { id: "u2", index: 2, titleZh: "项目管理与执行", titleEn: "Project execution", items: build(2, execution) },
  { id: "u3", index: 3, titleZh: "会议与讨论", titleEn: "Meetings", items: build(3, meetings) },
  { id: "u4", index: 4, titleZh: "邮件与书面沟通", titleEn: "Email and writing", items: build(4, email) },
  { id: "u5", index: 5, titleZh: "绩效与职业发展", titleEn: "Performance and career", items: build(5, performance) },
  { id: "u6", index: 6, titleZh: "商务与谈判", titleEn: "Business and negotiation", items: build(6, business) },
];

const EXPECTED_COUNTS = [40, 40, 30, 30, 30, 30];

function assertBank(units: Unit[]) {
  const english = new Set<string>();
  const ids = new Set<string>();
  units.forEach((unit, index) => {
    if (unit.items.length !== EXPECTED_COUNTS[index]) {
      throw new Error(`${unit.id} has ${unit.items.length} items`);
    }
    for (const entry of unit.items) {
      if (ids.has(entry.id)) throw new Error(`Duplicate id ${entry.id}`);
      ids.add(entry.id);
      if (english.has(entry.english)) throw new Error(`Duplicate sentence: ${entry.english}`);
      english.add(entry.english);
      if (entry.phrase === "Takeawav") throw new Error("Takeawav was not corrected");
    }
  });
}

assertBank(UNITS);

export function unitById(id: string): Unit {
  const unit = UNITS.find((entry) => entry.id === id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}
