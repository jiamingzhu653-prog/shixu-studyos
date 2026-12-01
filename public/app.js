(() => {
  'use strict';

  // PERMANENT NEVER-CHANGING STORAGE KEYS (Zero data loss across all website updates)
  const PERMANENT_VAULT_KEY = 'shixu_account_vault_permanent';
  const PERMANENT_SESSION_KEY = 'shixu_session_permanent';
  const LEGACY_VAULT_KEYS = ['shixu_raw_store_v3', 'shixu_raw_store_v2'];
  const IDB_NAME = 'shixu_vault_db';
  const IDB_STORE = 'kv';

  const SYSTEM_COLORS = ['#0071E3', '#34C759', '#FF9500', '#FF3B30', '#30B0C7', '#5856D6'];
  const EXAM_PRESETS = [
    { name: '全国考研初试', tag: '考试倒计时', days: 90, color: '#0071E3' },
    { name: '国家公务员笔试', tag: '考试倒计时', days: 60, color: '#FF9500' },
    { name: '雅思冲刺考试', tag: '语言目标', days: 45, color: '#34C759' },
    { name: 'CPA 专业阶段', tag: '资格考试', days: 120, color: '#0071E3' },
    { name: '国家统一法考', tag: '资格考试', days: 100, color: '#FF3B30' },
    { name: '全国普通高考', tag: '考试倒计时', days: 180, color: '#30B0C7' }
  ];

  const WEEKDAYS_SHORT = ['日', '一', '二', '三', '四', '五', '六'];
  const TAB_TITLES = {
    today: '学习序列',
    mistakes: '错题本',
    groups: '学习小组',
    exams: '目标倒计时',
    desktop: 'iOS 桌面与组件'
  };

  // Safe date helpers (hardened against invalid dates / NaN)
  function isValidDateISO(str) {
    return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
  }
  function formatDateISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function todayKey() { return formatDateISO(new Date()); }
  function parseDateISO(str) {
    if (!isValidDateISO(str)) return new Date(new Date().setHours(0, 0, 0, 0));
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function shiftDateISO(baseStr, deltaDays) {
    const d = parseDateISO(baseStr);
    d.setDate(d.getDate() + deltaDays);
    return formatDateISO(d);
  }
  function addDaysStr(days) { return shiftDateISO(todayKey(), days); }
  function currentMonthKey(dateStr = todayKey()) { return (isValidDateISO(dateStr) ? dateStr : todayKey()).slice(0, 7); }
  function shiftMonthKey(ym, deltaMonths) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + deltaMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  function normalizeAccount(acc) {
    return String(acc || '').trim().toLowerCase().slice(0, 40);
  }

  // Safe localStorage wrapper (prevents QuotaExceededError / Safari Private crashes)
  let memoryVaultFallback = null;
  function safeStorageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeStorageSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch { return false; }
  }
  function safeStorageRemove(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  // Modern UTF-8 Base64 (replaces deprecated unescape/escape)
  function encodeB64Json(obj) {
    try {
      const bytes = new TextEncoder().encode(JSON.stringify(obj));
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    } catch { return ''; }
  }
  function decodeB64Json(str) {
    try {
      const bin = atob(str);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch { return null; }
  }

  async function hashPassword(account, password) {
    const msg = `shixu::v1::${normalizeAccount(account)}::${String(password || '')}`;
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < msg.length; i++) {
      h ^= msg.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16)}`;
  }

  const STYLE_PACKS = {
    apple: {
      id: 'apple',
      name: '苹果原生',
      badge: '默认',
      desc: '极简克制的高级毛玻璃质感，保留原始标准表达与交互。',
      swatchBg: 'linear-gradient(135deg, #0077ED, #005AC1)',
      swatchIcon: '',
      lightMeta: '#F5F5F7',
      darkMeta: '#000000',
      authTitle: '时序 · 统一学习账户',
      tabs: { today: '今日', mistakes: '错题本', groups: '小组', exams: '倒计时', desktop: '桌面' },
      dayTitles: { today: '今日学习', yesterday: '昨日复盘', tomorrow: '明日计划', customSuffix: '任务' },
      countdownEmptyTitle: '尚未设定考试或目标倒计时',
      countdownEmptyDesc: '设定考试或目标日期，首页与锁屏自动倒数。',
      countdownEmptyBtn: '+ 设定目标倒计时',
      progressMeta: '进度',
      tileProgressToday: '今日进度',
      tileProgressOther: '当日进度',
      tileFocus: '今日专注',
      tileFocusCta: '开启专注计时 ›',
      tileFocusRunning: '计时运行中 ›',
      focusRingLabel: '专注',
      focusSheetTitle: '沉浸专注计时',
      focusDefaultLabel: '专注学习',
      focusLivePrefix: '专注进行中',
      taskSeqLabel: '任务序列',
      manageCatsBtn: '管理大标题',
      addTaskBtn: '+ 添加任务',
      taskEmptyTitleSuffix: '暂无安排',
      taskEmptyDesc: '先自定义任务大标题（如专业课、数学、英语），再安排当日或每日重复任务。',
      catSheetTitle: '自定义任务大标题',
      catSheetDesc: '自由命名你的学习模块大标题（如：专业课、数据结构、民法总论、雅思精听），任务将自动归类到对应大标题下。',
      catPlaceholder: '例如：专业课 · 计算机组成原理',
      hudCheckin: '今日打卡完成',
      hudAllDone: '全部任务达成',
      groupSub: '多人共学 · 互相监督',
      groupTitle: '学习小组',
      groupCreateBtn: '+ 建组',
      groupJoinBtn: '邀请码加入',
      groupProgressLabel: '今日小组总达成率',
      groupCodeLabel: '小组邀请码',
      groupMemberTitle: '组员今日进度',
      groupMemberHint: '点击成员头像可互相「拍一拍催学」或「点赞鼓励」',
      groupFeedTitle: '小组打卡动态',
      groupFeedPlaceholder: '发一条学习心得或打卡状态给组员…',
      groupEmptyTitle: '尚未创建或加入学习小组',
      groupEmptyDesc: '创建一个学习小组设定共同考试倒计时，生成专属邀请码与链接邀请同伴一起每日打卡监督。',
      groupEmptyCreate: '创建第一个小组',
      nudgeText: (name) => `拍了拍 ${name}：该学习打卡啦`,
      cheerText: (name) => `给 ${name} 送上了鼓励`,
      nudgeHud: (name) => `已拍一拍提醒 ${name}`,
      cheerHud: (name) => `已鼓励 ${name}`,
      examSub: '距离目标 · 精准追踪',
      examTitle: '目标倒计时',
      examAddBtn: '+ 新目标',
      wallpaperFallback: '前往「今日」添加你的学习任务清单',
      reviewLabel: '错题复习',
      reviewNotebook: '错题复习本',
      reviewRound: (i, n) => `第 ${i}/${n} 轮复习`,
      addReviewBtn: '+ 错题复习'
    },
    kitty: {
      id: 'kitty',
      name: '粉萌凯蒂',
      badge: '护眼柔粉',
      desc: '低饱和莫兰迪干枯玫瑰与暖奶杏护眼纸质感，温柔甜美且久看不伤眼。',
      swatchBg: 'linear-gradient(135deg, #D98A9E, #B8647C)',
      swatchIcon: '🎀',
      lightMeta: '#FAF5F4',
      darkMeta: '#191416',
      authTitle: '时序 · 凯蒂甜心自习室',
      tabs: { today: '今日', mistakes: '错题本', groups: '搭子', exams: '心愿', desktop: '装扮' },
      dayTitles: { today: '今日份努力', yesterday: '昨日小复盘', tomorrow: '明日小期待', customSuffix: '小计划' },
      countdownEmptyTitle: '还没有定下心愿倒数日哦',
      countdownEmptyDesc: '设一个期待的考试或闪光日，每天一起倒数变优秀。',
      countdownEmptyBtn: '+ 许下第一个心愿日',
      progressMeta: '元气进度',
      tileProgressToday: '今日小目标',
      tileProgressOther: '当日小目标',
      tileFocus: '元气专注',
      tileFocusCta: '开启元气番茄钟 ›',
      tileFocusRunning: '认真变优秀中 ›',
      focusRingLabel: '元气',
      focusSheetTitle: '元气番茄钟',
      focusDefaultLabel: '认真变优秀',
      focusLivePrefix: '元气专注中',
      taskSeqLabel: '甜心计划表',
      manageCatsBtn: '可爱分类',
      addTaskBtn: '+ 记小目标',
      taskEmptyTitleSuffix: '还没有写下小计划',
      taskEmptyDesc: '先建几个喜欢的大标题分类（如专业课、单词本、复盘日记），开启今日自律吧。',
      catSheetTitle: '自定义甜心分类大标题',
      catSheetDesc: '自由命名你的专属学习分类，给每个科目挑一个喜欢的马卡龙标记色。',
      catPlaceholder: '例如：专业课笔记 / 英语单词本',
      hudCheckin: '太棒啦！完成一个小目标，奖励小红花',
      hudAllDone: '全部小目标 100% 达成，今天超级闪耀',
      groupSub: '闺蜜搭子 · 温柔互督',
      groupTitle: '搭子自习室',
      groupCreateBtn: '+ 建自习室',
      groupJoinBtn: '暗号入组',
      groupProgressLabel: '今日自习室元气达成率',
      groupCodeLabel: '自习室暗号',
      groupMemberTitle: '搭子今日进度',
      groupMemberHint: '点头像可「轻轻戳一下催学」或「贴贴夸夸」',
      groupFeedTitle: '自习室甜心动态',
      groupFeedPlaceholder: '和搭子分享今天的自律小确幸…',
      groupEmptyTitle: '还没有和搭子组建自习室哦',
      groupEmptyDesc: '拉上你的备考搭子或闺蜜，一起定下倒数日，每天互相打气不摆烂。',
      groupEmptyCreate: '创建甜心自习室',
      nudgeText: (name) => `轻轻戳了戳 ${name}：别摸鱼啦，一起变优秀呀`,
      cheerText: (name) => `给 ${name} 贴了一枚小红花，今天超自律`,
      nudgeHud: (name) => `已轻轻戳了戳 ${name} 去学习`,
      cheerHud: (name) => `已给 ${name} 贴上小红花夸夸`,
      examSub: '闪闪发光 · 心愿倒数',
      examTitle: '心愿倒数日',
      examAddBtn: '+ 新心愿',
      wallpaperFallback: '打开时序写下今日份小目标吧',
      reviewLabel: '错题小本',
      reviewNotebook: '甜心错题本',
      reviewRound: (i, n) => `第 ${i}/${n} 轮温习`,
      addReviewBtn: '+ 记错题'
    },
    xianxia: {
      id: 'xianxia',
      name: '问鼎修仙',
      badge: '国风玉瓷',
      desc: '宣纸玉瓷与玄墨流金国风美学，备考如渡劫，打卡即破境飞升。',
      swatchBg: 'linear-gradient(135deg, #213B32, #B87324)',
      swatchIcon: '仙',
      lightMeta: '#F6F2E9',
      darkMeta: '#0D1110',
      authTitle: '时序 · 问道修行录',
      tabs: { today: '修行', mistakes: '心魔录', groups: '宗门', exams: '渡劫', desktop: '玉简' },
      dayTitles: { today: '今日修行', yesterday: '昨日悟道', tomorrow: '明日闭关', customSuffix: '功课' },
      countdownEmptyTitle: '尚未立下渡劫飞升之期',
      countdownEmptyDesc: '定下大考飞升之日，玉简与首页日夜警醒道心。',
      countdownEmptyBtn: '+ 立下渡劫之期',
      progressMeta: '修为圆满度',
      tileProgressToday: '今日功课',
      tileProgressOther: '当日功课',
      tileFocus: '闭关打坐',
      tileFocusCta: '开启闭关打坐 ›',
      tileFocusRunning: '闭关参悟中 ›',
      focusRingLabel: '打坐',
      focusSheetTitle: '闭关打坐计时',
      focusDefaultLabel: '闭关参悟',
      focusLivePrefix: '正在闭关参悟',
      taskSeqLabel: '修行功课簿',
      manageCatsBtn: '功法大纲',
      addTaskBtn: '+ 立功课',
      taskEmptyTitleSuffix: '尚未排定功课',
      taskEmptyDesc: '先立下你的功法大标题（如专业课剑诀、高数心法、英语真经），开启今日悟道。',
      catSheetTitle: '自定义功法大纲',
      catSheetDesc: '自由命名你的修行功法大标题，不同科目的日常功课将归于各自玉卷之下。',
      catPlaceholder: '例如：专业课心法 / 高数剑诀',
      hudCheckin: '功课圆满，道心更稳，修为精进一分',
      hudAllDone: '功课悉数圆满，隐有破境飞升之象',
      groupSub: '同门道友 · 结伴飞升',
      groupTitle: '宗门道友',
      groupCreateBtn: '+ 创宗门',
      groupJoinBtn: '令牌入门',
      groupProgressLabel: '今日宗门总修为达成率',
      groupCodeLabel: '宗门令牌',
      groupMemberTitle: '同门今日修为',
      groupMemberHint: '点击道友头像可「传音催修」或「拱手道贺」',
      groupFeedTitle: '宗门问道传音壁',
      groupFeedPlaceholder: '留下一句悟道心得或闭关宣言…',
      groupEmptyTitle: '尚未创立或拜入任何宗门',
      groupEmptyDesc: '创立一方修行宗门立下共同渡劫之期，凭宗门令牌邀同道中人结伴飞升。',
      groupEmptyCreate: '创立一方宗门',
      nudgeText: (name) => `向 ${name} 发出一道传音符：大劫将至，速来修行`,
      cheerText: (name) => `向 ${name} 拱手道贺：道友精进神速，飞升可期`,
      nudgeHud: (name) => `已向 ${name} 发出传音符催修`,
      cheerHud: (name) => `已向 ${name} 拱手道贺`,
      examSub: '大劫将至 · 问鼎飞升',
      examTitle: '渡劫倒数',
      examAddBtn: '+ 立新劫',
      wallpaperFallback: '前往修行录立下今日功课',
      reviewLabel: '心魔错题',
      reviewNotebook: '心魔破障录',
      reviewRound: (i, n) => `第 ${i}/${n} 重参悟`,
      addReviewBtn: '+ 录心魔'
    }
  };

  const REVIEW_PRESETS = {
    ebbinghaus: {
      id: 'ebbinghaus',
      name: '艾宾浩斯曲线',
      short: '艾宾浩斯 6 轮',
      desc: '默认从明日起自动排入首日 +1/+2/+4/+7/+15 天时间轴',
      offsets: [0, 1, 2, 4, 7, 15]
    },
    ebbinghaus_long: {
      id: 'ebbinghaus_long',
      name: '长效强化 7 轮',
      short: '强化 7 轮',
      desc: '默认从明日起自动排入首日 +1/+2/+4/+7/+15/+30 天深度巩固',
      offsets: [0, 1, 2, 4, 7, 15, 30]
    },
    sprint: {
      id: 'sprint',
      name: '考前高频巩固',
      short: '高频 4 轮',
      desc: '默认从明日起自动排入首日 +1/+3/+7 天密集复盘',
      offsets: [0, 1, 3, 7]
    },
    single: {
      id: 'single',
      name: '单日专项复习',
      short: '单日复习',
      desc: '仅在选定日期复习一次',
      offsets: [0]
    }
  };

  const MISTAKE_REASONS = ['概念混淆', '公式遗忘', '计算粗心', '审题遗漏', '思路卡壳', '易混考点'];

  const MASTERY_LEVELS = {
    weak: { id: 'weak', label: '未掌握', cls: 'is-weak', next: 'reviewing' },
    reviewing: { id: 'reviewing', label: '待巩固', cls: 'is-reviewing', next: 'mastered' },
    mastered: { id: 'mastered', label: '已掌握', cls: 'is-mastered', next: 'weak' }
  };

  const CLOSE_ICON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

  function sheetCloseBtn() {
    return `<button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${CLOSE_ICON_SVG}</button>`;
  }

  function tomorrowKey() {
    return shiftDateISO(todayKey(), 1);
  }

  function generateReviewDates(startDate, presetId = 'ebbinghaus') {
    const base = isValidDateISO(startDate) ? startDate : tomorrowKey();
    const preset = REVIEW_PRESETS[presetId] || REVIEW_PRESETS.ebbinghaus;
    return Array.from(new Set(preset.offsets.map((d) => shiftDateISO(base, d)))).sort();
  }

  function isReviewTask(task) {
    return Boolean(task && task.taskType === 'review');
  }

  function getMistakeKind(task) {
    if (!isReviewTask(task)) return '';
    return task.mistakeKind === 'wrong_question' ? 'wrong_question' : 'knowledge_point';
  }

  function isWrongQuestionTask(task) {
    return getMistakeKind(task) === 'wrong_question';
  }

  function isKnowledgePointTask(task) {
    return getMistakeKind(task) === 'knowledge_point';
  }

  // Auto-rollover: any unfinished 'wrong_question' whose date < today automatically shifts to today!
  function rolloverUnfinishedWrongQuestions(s, today = todayKey()) {
    if (!s || !Array.isArray(s.tasks)) return false;
    let changed = false;
    for (const t of s.tasks) {
      if (!isWrongQuestionTask(t)) continue;
      const curDate = isValidDateISO(t.date) ? t.date : today;
      if (curDate < today && !isTaskDoneOnDate(t, curDate)) {
        if (!isValidDateISO(t.originDate)) t.originDate = curDate;
        t.date = today;
        t.reviewDates = [today];
        const origMs = parseDateISO(t.originDate).getTime();
        const todayMs = parseDateISO(today).getTime();
        t.rolloverCount = Math.max(1, Math.round((todayMs - origMs) / 86400000));
        changed = true;
      }
    }
    return changed;
  }

  function getReviewRoundInfo(task, dateStr) {
    if (!isReviewTask(task)) return null;
    if (isWrongQuestionTask(task)) {
      return { round: 1, total: 1, isWrongQuestion: true };
    }
    const dates = Array.isArray(task.reviewDates) && task.reviewDates.length ? task.reviewDates : [task.date];
    const idx = dates.indexOf(dateStr);
    return {
      round: idx >= 0 ? idx + 1 : 1,
      total: dates.length,
      isWrongQuestion: false
    };
  }

  // Real Ebbinghaus Forgetting Curve Retention & Priority Engine: R(t) = e^(-t / S)
  function computeEbbinghausMetrics(task, today = todayKey()) {
    if (isWrongQuestionTask(task)) {
      const targetDate = isValidDateISO(task.date) ? task.date : tomorrowKey();
      const tom = shiftDateISO(today, 1);
      const roll = Number(task.rolloverCount) || 0;
      const isDueToday = targetDate <= today;
      let dueStatus = 'upcoming';
      let dueLabel = targetDate === tom ? `明日提醒订正 (${formatShortMD(targetDate)})` : `排期 ${formatShortMD(targetDate)} 订正`;
      let badgeCls = 'is-safe';
      let urgencyScore = 40;
      if (isDueToday && roll > 0) {
        dueStatus = 'overdue';
        dueLabel = `顺延第 ${roll} 天 · 今日待订正`;
        badgeCls = 'is-urgent';
        urgencyScore = 240 + roll * 15;
      } else if (isDueToday) {
        dueStatus = 'due';
        dueLabel = '今日提醒订正';
        badgeCls = 'is-warn';
        urgencyScore = 195;
      } else if (targetDate === tom) {
        dueStatus = 'upcoming';
        badgeCls = 'is-warn';
        urgencyScore = 80;
      }
      return {
        retentionPct: isDueToday ? 35 : 70,
        dueStatus,
        dueLabel,
        badgeCls,
        urgencyScore,
        doneRounds: 0,
        totalRounds: 1,
        nextDate: targetDate,
        isDueNow: isDueToday,
        isWrongQuestion: true
      };
    }

    const dates = Array.isArray(task.reviewDates) && task.reviewDates.length ? task.reviewDates : [task.date || today];
    const doneSet = new Set(Array.isArray(task.completedDates) ? task.completedDates : []);
    const doneRounds = dates.filter((d) => doneSet.has(d)).length;
    const totalRounds = dates.length;
    const mastery = MASTERY_LEVELS[task.mastery] ? task.mastery : 'weak';

    // Determine overdue / due today / upcoming status
    const overdueDates = dates.filter((d) => d < today && !doneSet.has(d));
    const isDueToday = dates.includes(today) && !doneSet.has(today);
    const nextDate = dates.find((d) => d >= today && !doneSet.has(d)) || dates[dates.length - 1];

    // Days elapsed since last review (or creation)
    const lastTs = Number(task.lastReviewedAt) || Number(task.createdAt) || Date.now();
    const hoursElapsed = Math.max(0, (Date.now() - lastTs) / 3600000);
    const daysElapsed = hoursElapsed / 24;

    // Memory stability S (in days) grows with mastery and completed rounds
    const baseStability = mastery === 'mastered' ? 22 : (mastery === 'reviewing' ? 5.2 : 1.7);
    const stability = baseStability + doneRounds * 1.45;
    const rawR = Math.exp(-daysElapsed / Math.max(1, stability));
    let retentionPct = Math.round(rawR * 100);
    if (overdueDates.length > 0 && mastery !== 'mastered') {
      retentionPct = Math.max(12, retentionPct - Math.min(28, overdueDates.length * 12));
    }
    if (isDueToday && mastery === 'weak' && doneRounds === 0) {
      retentionPct = Math.min(retentionPct, 48);
    }
    retentionPct = Math.min(99, Math.max(12, retentionPct));

    let dueStatus = 'upcoming';
    let dueLabel = `下次 ${formatShortMD(nextDate)}`;
    let badgeCls = 'is-safe';
    if (mastery === 'mastered' && !isDueToday && overdueDates.length === 0) {
      dueStatus = 'mastered';
      dueLabel = `已牢记 · 留存 ${retentionPct}%`;
      badgeCls = 'is-safe';
    } else if (overdueDates.length > 0) {
      dueStatus = 'overdue';
      dueLabel = `已逾期 · 留存 ${retentionPct}%`;
      badgeCls = 'is-urgent';
    } else if (isDueToday) {
      dueStatus = 'due';
      dueLabel = `今日待复 · 留存 ${retentionPct}%`;
      badgeCls = retentionPct < 55 ? 'is-urgent' : 'is-warn';
    } else {
      dueStatus = 'upcoming';
      dueLabel = `留存 ${retentionPct}% · ${formatShortMD(nextDate)}`;
      badgeCls = retentionPct < 55 ? 'is-warn' : 'is-safe';
    }

    // Higher urgencyScore = appears earlier in the Ebbinghaus Auto-Scroll Review Queue
    let urgencyScore = (100 - retentionPct);
    if (dueStatus === 'overdue') urgencyScore += 140 + overdueDates.length * 15;
    else if (dueStatus === 'due') urgencyScore += 110;
    if (mastery === 'weak') urgencyScore += 55;
    else if (mastery === 'reviewing') urgencyScore += 22;
    else urgencyScore -= 35;

    return {
      retentionPct,
      dueStatus,
      dueLabel,
      badgeCls,
      urgencyScore,
      doneRounds,
      totalRounds,
      nextDate,
      isDueNow: dueStatus === 'overdue' || dueStatus === 'due',
      isWrongQuestion: false
    };
  }

  function buildEbbinghausReviewQueue(tasks, { scope = 'ebbinghaus', category = 'all' } = {}) {
    const today = todayKey();
    // Ebbinghaus forgetting-curve rolling review cabin focuses on knowledge_point entries
    let list = (tasks || []).filter((t) => isKnowledgePointTask(t));
    if (category && category !== 'all') {
      list = list.filter((t) => (t.category || '未分组') === category);
    }
    const enriched = list.map((t) => ({ task: t, metrics: computeEbbinghausMetrics(t, today) }));

    let filtered = enriched;
    if (scope === 'due') {
      filtered = enriched.filter((x) => x.metrics.isDueNow);
    } else if (scope === 'weak') {
      filtered = enriched.filter((x) => (x.task.mastery || 'weak') !== 'mastered');
    } else if (scope === 'ebbinghaus') {
      // Prioritize unmastered or due items; fall back to all if everything is mastered
      const active = enriched.filter((x) => x.metrics.isDueNow || (x.task.mastery || 'weak') !== 'mastered');
      filtered = active.length ? active : enriched;
    }

    filtered.sort((a, b) => {
      if (b.metrics.urgencyScore !== a.metrics.urgencyScore) return b.metrics.urgencyScore - a.metrics.urgencyScore;
      return (b.task.createdAt || 0) - (a.task.createdAt || 0);
    });
    return filtered;
  }

  function formatShortMD(dateStr) {
    if (!isValidDateISO(dateStr)) return dateStr;
    const [, m, d] = dateStr.split('-').map(Number);
    return `${m}/${d}`;
  }

  function getPack() {
    return STYLE_PACKS[state.stylePack] || STYLE_PACKS.apple;
  }

  function getXianxiaRealm(streak) {
    if (streak >= 30) return '化神大能';
    if (streak >= 15) return '元婴境';
    if (streak >= 7) return '金丹境';
    if (streak >= 3) return '筑基境';
    if (streak >= 1) return '炼气圆满';
    return '炼气初期';
  }

  function getHeroThemeMotifSVG() {
    if (state.stylePack === 'kitty') {
      return `
        <svg class="hero-theme-motif" width="46" height="32" viewBox="0 0 46 32" fill="none" aria-hidden="true">
          <path d="M23 16C18 8 6 5 4 14C2 23 15 26 23 18C31 26 44 23 42 14C40 5 28 8 23 16Z" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.75)" stroke-width="1.6"/>
          <circle cx="23" cy="16" r="4.8" fill="rgba(255,255,255,0.9)"/>
        </svg>
      `;
    }
    if (state.stylePack === 'xianxia') {
      return `
        <svg class="hero-theme-motif" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <circle cx="22" cy="22" r="18" stroke="rgba(226,184,107,0.45)" stroke-width="1.4"/>
          <circle cx="22" cy="22" r="12" stroke="rgba(226,184,107,0.28)" stroke-width="1"/>
          <path d="M22 8C25 14 25 18 22 22C19 18 19 14 22 8ZM22 36C25 30 25 26 22 22C19 26 19 30 22 36ZM8 22C14 19 18 19 22 22C18 25 14 25 8 22ZM36 22C30 19 26 19 22 22C26 25 30 25 36 22Z" fill="rgba(226,184,107,0.38)"/>
        </svg>
      `;
    }
    return '';
  }

  const CHEVRON_DOWN_SVG = `
    <svg class="category-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 6l4 4 4-4"/>
    </svg>
  `;

  function loadCollapsedCategories() {
    try {
      const raw = safeStorageGet('shixu_collapsed_cats');
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveCollapsedCategories() {
    try {
      safeStorageSet('shixu_collapsed_cats', JSON.stringify(Array.from(state.collapsedCategories)));
    } catch {}
  }

  const USER_PREFS_KEY = 'shixu_user_prefs_v1';
  const DEFAULT_USER_PREFS = {
    introEnabled: true,
    introStyle: 'themed', // 'themed' (theme-matched high-fps) | 'classic' (original Scheme A Aurora)
    introExitMode: 'default', // 'default' | 'timed' | 'hold'
    introDurationMs: 3000, // 1500 | 3000 | 5000 | 8000 (for 'timed' mode)
    introSubtitle: '',
    themeMode: safeStorageGet('shixu_theme') || 'auto', // 'light' | 'dark' | 'auto'
    defaultMistakeKind: 'knowledge_point', // 'wrong_question' | 'knowledge_point'
    defaultFocusMin: 25,
    springMotion: true,
    heroCompact: false
  };

  function loadUserPrefs() {
    try {
      const raw = safeStorageGet(USER_PREFS_KEY);
      if (!raw) return { ...DEFAULT_USER_PREFS };
      const p = JSON.parse(raw);
      return {
        introEnabled: p.introEnabled !== false,
        introStyle: p.introStyle === 'classic' ? 'classic' : 'themed',
        introExitMode: ['default', 'timed', 'hold'].includes(p.introExitMode) ? p.introExitMode : 'default',
        introDurationMs: [1500, 3000, 5000, 8000].includes(Number(p.introDurationMs)) ? Number(p.introDurationMs) : 3000,
        introSubtitle: typeof p.introSubtitle === 'string' ? p.introSubtitle.slice(0, 32) : '',
        themeMode: ['light', 'dark', 'auto'].includes(p.themeMode) ? p.themeMode : DEFAULT_USER_PREFS.themeMode,
        defaultMistakeKind: p.defaultMistakeKind === 'wrong_question' ? 'wrong_question' : 'knowledge_point',
        defaultFocusMin: [15, 25, 45, 60].includes(Number(p.defaultFocusMin)) ? Number(p.defaultFocusMin) : 25,
        springMotion: p.springMotion !== false,
        heroCompact: Boolean(p.heroCompact)
      };
    } catch {
      return { ...DEFAULT_USER_PREFS };
    }
  }

  function applyMotionPreference(enabled) {
    document.documentElement.classList.toggle('reduce-motion', !enabled);
  }

  function saveUserPrefs(patch = {}) {
    state.prefs = { ...state.prefs, ...patch };
    applyMotionPreference(state.prefs.springMotion !== false);
    try {
      safeStorageSet(USER_PREFS_KEY, JSON.stringify(state.prefs));
      idbSet('userPrefs', state.prefs);
    } catch {}
    return state.prefs;
  }

  const initialPrefs = loadUserPrefs();
  applyMotionPreference(initialPrefs.springMotion !== false);
  function resolveEffectiveTheme(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  const TAB_ORDER = ['today', 'mistakes', 'groups', 'exams'];

  const state = {
    mode: 'auto', // 'server' | 'supabase' | 'local'
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    offlineReady: false,
    userId: '',
    authMode: 'login',
    authModeExplicit: false,
    prefs: initialPrefs,
    stylePack: STYLE_PACKS[safeStorageGet('shixu_style_pack')] ? safeStorageGet('shixu_style_pack') : 'apple',
    theme: resolveEffectiveTheme(initialPrefs.themeMode),
    activeTab: 'today',
    lastTabIndex: 0,
    navDirection: 'right',
    quickCreateOpen: false,
    taskFilter: 'all', // 'all' | 'review' | 'todo'
    mistakeKindFilter: 'all', // 'all' | 'wrong_question' | 'knowledge_point'
    mistakeFilter: 'all', // 'all' | 'due' | 'weak' | 'reviewing' | 'mastered'
    mistakeSubject: 'all',
    mistakeSearch: '',
    lastMistakeCategory: safeStorageGet('shixu_last_mistake_cat') || '',
    collapsedCategories: loadCollapsedCategories(),
    selectedDate: todayKey(),
    viewMonth: currentMonthKey(),
    showMonthCalendar: false,
    kpDockExpanded: false,
    activeGroupId: null,
    pendingInvite: null,
    pendingRestore: null,
    data: null,
    scriptableCode: '',
    lastSyncedAt: null,
    autoReview: {
      active: false,
      mode: 'card', // 'card' | 'stream'
      scope: 'ebbinghaus', // 'ebbinghaus' | 'due' | 'weak' | 'all'
      speed: 'normal', // 'slow' (8s/24pxs) | 'normal' (5s/40pxs) | 'fast' (3s/64pxs)
      playing: true,
      autoReveal: true,
      loop: true,
      index: 0,
      revealed: false,
      elapsedMs: 0,
      rafId: null,
      lastTickTs: 0,
      scrollCarry: 0,
      queueIds: []
    },
    focus: {
      presetMin: initialPrefs.defaultFocusMin,
      remainingSec: initialPrefs.defaultFocusMin * 60,
      endAt: null,
      running: false,
      label: '专注学习',
      timerId: null
    }
  };

  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('shixu_permanent_sync') : null;

  // DOM refs
  const appShell = document.getElementById('app-shell');
  const modalPage = document.getElementById('modal-page');
  const topNav = document.getElementById('top-nav');
  const mainScroll = document.getElementById('main-scroll');
  const viewContainer = document.getElementById('view-container');
  const compactTitle = document.getElementById('nav-compact-title');
  const navAvatar = document.getElementById('nav-avatar');
  const navUsername = document.getElementById('nav-username');
  const navFocusBtn = document.getElementById('nav-focus-btn');
  const navFocusLabel = document.getElementById('nav-focus-label');
  const liveFocusIsland = document.getElementById('live-focus-island');
  const liveFocusIslandLabel = document.getElementById('live-focus-island-label');
  const liveFocusIslandClock = document.getElementById('live-focus-island-clock');
  const liquidDockWrap = document.getElementById('liquid-dock-wrap');
  const tabLiquidIndicator = document.getElementById('tab-liquid-indicator');
  const quickCreatePopover = document.getElementById('quick-create-popover');
  const quickCreateBackdrop = document.getElementById('quick-create-backdrop');
  const fabAdd = document.getElementById('fab-add');
  const hudPill = document.getElementById('hud-pill');
  const hudDot = document.getElementById('hud-dot');
  const hudText = document.getElementById('hud-text');
  const hudAction = document.getElementById('hud-action');
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const sheetPanel = document.getElementById('sheet-panel');
  const sheetContent = document.getElementById('sheet-content');
  const importBackupInput = document.getElementById('import-backup-input');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function daysUntil(dateStr) {
    if (!isValidDateISO(dateStr)) return 0;
    const now = parseDateISO(todayKey());
    const target = parseDateISO(dateStr);
    return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 86400000));
  }

  function calcProgress(startDate, targetDate) {
    const start = parseDateISO(startDate).getTime();
    const end = parseDateISO(targetDate).getTime();
    const now = parseDateISO(todayKey()).getTime();
    if (!start || !end || end <= start) return 100;
    return Math.min(100, Math.max(4, Math.round(((now - start) / (end - start)) * 100)));
  }

  function formatDateCN(dateStr = todayKey()) {
    const d = parseDateISO(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日 星期${WEEKDAYS_SHORT[d.getDay()]}`;
  }

  function getRelativeDayTitle(dateStr) {
    const p = getPack().dayTitles;
    const today = todayKey();
    if (dateStr === today) return p.today;
    if (dateStr === shiftDateISO(today, -1)) return p.yesterday;
    if (dateStr === shiftDateISO(today, 1)) return p.tomorrow;
    const d = parseDateISO(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日${p.customSuffix}`;
  }

  function timeAgo(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return '刚刚';
    if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
    return `${Math.floor(diff / 86400)} 天前`;
  }

  function formatTimer(sec) {
    const safe = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  }

  function genId(prefix) { return `${prefix}_${Math.random().toString(36).slice(2, 10)}`; }
  function genInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function isTaskOnDate(task, dateStr) {
    if (Array.isArray(task.reviewDates) && task.reviewDates.length > 0) {
      return task.reviewDates.includes(dateStr);
    }
    if (!task.repeatDaily) return task.date === dateStr;
    return dateStr >= task.date;
  }

  function isTaskDoneOnDate(task, dateStr) {
    if (Array.isArray(task.completedDates)) return task.completedDates.includes(dateStr);
    return Boolean(task.done && task.date === dateStr);
  }

  // Daily actionable tasks = normal study tasks + wrong_question correction tasks.
  // Repeating knowledge_point items live in their own independent Ebbinghaus review queue!
  function isDailyActionTask(task) {
    return Boolean(task) && !isKnowledgePointTask(task);
  }

  function getDayStats(tasks, dateStr) {
    const list = (tasks || []).filter((t) => isDailyActionTask(t) && isTaskOnDate(t, dateStr));
    const done = list.filter((t) => isTaskDoneOnDate(t, dateStr)).length;
    const total = list.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { list, done, total, pct };
  }

  function getKnowledgePointsOnDate(tasks, dateStr) {
    const today = todayKey();
    const kps = (tasks || []).filter((t) => isKnowledgePointTask(t));
    const onDate = kps.filter((t) => isTaskOnDate(t, dateStr));
    const done = onDate.filter((t) => isTaskDoneOnDate(t, dateStr)).length;
    const overdue = dateStr === today
      ? kps.filter((t) => {
          const doneSet = new Set(Array.isArray(t.completedDates) ? t.completedDates : []);
          const dates = Array.isArray(t.reviewDates) && t.reviewDates.length ? t.reviewDates : [t.date];
          return dates.some((d) => d < today && !doneSet.has(d)) && !onDate.includes(t);
        })
      : [];
    const combined = onDate.concat(overdue);
    const pending = combined.filter((t) => !isTaskDoneOnDate(t, dateStr)).length;
    return { list: combined, scheduledList: onDate, done, total: combined.length, pending, overdueCount: overdue.length };
  }

  // Real consecutive-day streak computation from actual completedDates
  function computeRealStreak(tasks) {
    const completedDaySet = new Set();
    for (const t of tasks || []) {
      for (const d of t.completedDates || []) {
        if (isValidDateISO(d)) completedDaySet.add(d);
      }
    }
    if (completedDaySet.size === 0) return 0;
    let cursor = todayKey();
    if (!completedDaySet.has(cursor)) {
      const yest = shiftDateISO(cursor, -1);
      if (!completedDaySet.has(yest)) return 0;
      cursor = yest;
    }
    let streak = 0;
    while (completedDaySet.has(cursor)) {
      streak++;
      cursor = shiftDateISO(cursor, -1);
    }
    return streak;
  }

  function ringSVG(pct, size, strokeWidth, color, extraId = '') {
    const r = (size - strokeWidth) / 2;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - Math.min(100, Math.max(0, pct)) / 100);
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${strokeWidth}" />
        <circle ${extraId ? `id="${extraId}"` : ''} class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${strokeWidth}"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" data-circumference="${c.toFixed(2)}" />
      </svg>
    `;
  }

  // Floating HUD Pill with optional Undo Action
  let hudTimer = null;
  let hudActionHandler = null;
  function showHud(text, dotColor = 'var(--green)', actionOpts = null) {
    hudText.textContent = text;
    hudDot.style.background = dotColor;
    if (actionOpts && typeof actionOpts.onClick === 'function') {
      hudAction.textContent = actionOpts.label || '撤销';
      hudAction.classList.remove('hidden');
      hudPill.classList.add('has-action');
      hudActionHandler = actionOpts.onClick;
    } else {
      hudAction.classList.add('hidden');
      hudPill.classList.remove('has-action');
      hudActionHandler = null;
    }
    hudPill.classList.add('is-visible');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      hudPill.classList.remove('is-visible');
      hudActionHandler = null;
    }, actionOpts ? 4200 : 2400);
  }

  hudAction.addEventListener('click', () => {
    const fn = hudActionHandler;
    hudActionHandler = null;
    hudPill.classList.remove('is-visible');
    if (fn) fn();
  });

  async function copyText(str, okMsg) {
    try {
      await navigator.clipboard.writeText(str);
      showHud(okMsg || '已复制到剪贴板');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showHud(okMsg || '已复制到剪贴板');
    }
  }

  // =========================================================================
  // Resilient IndexedDB Mirror + Permanent Local Vault
  // =========================================================================

  function openVaultDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbGet(key) {
    try {
      const db = await openVaultDB();
      if (!db) return null;
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch { return null; }
  }

  async function idbSet(key, val) {
    try {
      const db = await openVaultDB();
      if (!db) return;
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  function createEmptyStore() {
    return {
      schemaVersion: 4,
      lastRolloverDate: todayKey(),
      users: [],
      categories: [],
      exams: [],
      tasks: [],
      groups: [],
      feeds: []
    };
  }

  function migrateStore(raw) {
    if (!raw || typeof raw !== 'object') return createEmptyStore();
    const s = {
      schemaVersion: 4,
      lastRolloverDate: isValidDateISO(raw.lastRolloverDate) ? raw.lastRolloverDate : todayKey(),
      users: Array.isArray(raw.users) ? raw.users : [],
      categories: Array.isArray(raw.categories) ? raw.categories : [],
      exams: Array.isArray(raw.exams) ? raw.exams : [],
      tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
      groups: Array.isArray(raw.groups) ? raw.groups : [],
      feeds: Array.isArray(raw.feeds) ? raw.feeds : []
    };
    for (const u of s.users) {
      if (!u.account) u.account = normalizeAccount(u.name || u.id);
    }
    for (const t of s.tasks) {
      if (!t.category) t.category = t.subject || '未分组';
      if (!isValidDateISO(t.date)) t.date = todayKey();
      if (!Array.isArray(t.completedDates)) t.completedDates = t.done ? [t.date] : [];
    }
    return s;
  }

  async function initPermanentStorage() {
    let raw = null;
    try { raw = JSON.parse(safeStorageGet(PERMANENT_VAULT_KEY) || 'null'); } catch {}
    if (!raw) raw = await idbGet('vault');
    if (!raw) {
      for (const legacyKey of LEGACY_VAULT_KEYS) {
        try {
          const legacy = JSON.parse(safeStorageGet(legacyKey) || 'null');
          if (legacy && Array.isArray(legacy.users) && legacy.users.length > 0) { raw = legacy; break; }
        } catch {}
      }
    }
    const migrated = migrateStore(raw);
    memoryVaultFallback = migrated;
    safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(migrated));
    idbSet('vault', migrated);

    let session = null;
    try { session = JSON.parse(safeStorageGet(PERMANENT_SESSION_KEY) || 'null'); } catch {}
    if (!session) session = await idbGet('session');
    if (session && session.userId) {
      state.userId = session.userId;
    } else {
      const legacyUid = safeStorageGet('shixu_raw_user_id');
      if (legacyUid && migrated.users.some((u) => u.id === legacyUid)) {
        state.userId = legacyUid;
        saveSession(legacyUid);
      }
    }

    if (!safeStorageGet('shixu_style_pack')) {
      const savedPack = await idbGet('stylePack');
      if (savedPack && STYLE_PACKS[savedPack]) applyStylePack(savedPack);
    }
  }

  function saveSession(userId, account = '') {
    state.userId = userId || '';
    if (userId) {
      const sess = { userId, account: normalizeAccount(account), savedAt: Date.now() };
      safeStorageSet(PERMANENT_SESSION_KEY, JSON.stringify(sess));
      idbSet('session', sess);
    } else {
      safeStorageRemove(PERMANENT_SESSION_KEY);
      idbSet('session', null);
    }
  }

  function getLocalStore() {
    let s = null;
    try { s = JSON.parse(safeStorageGet(PERMANENT_VAULT_KEY) || 'null'); } catch {}
    if (!s && memoryVaultFallback) s = memoryVaultFallback;
    s = migrateStore(s);
    const today = todayKey();
    let changed = false;
    if (s.lastRolloverDate !== today) {
      for (const u of s.users) u.focusMinutesToday = 0;
      s.lastRolloverDate = today;
      changed = true;
    }
    if (rolloverUnfinishedWrongQuestions(s, today)) {
      changed = true;
    }
    if (changed) {
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
    }
    return s;
  }

  const CLOUD_OVERRIDE_KEY = 'shixu_cloud_override';
  const CLOUD_POLICY_KEY = 'shixu_cloud_policy'; // 'auto' | 'manual'
  const CLOUD_DIRTY_KEY = 'shixu_cloud_dirty';
  const CLOUD_LOCAL_TS_KEY = 'shixu_cloud_local_ts';
  const CLOUD_REMOTE_TS_KEY = 'shixu_cloud_remote_ts';
  let cloudPushTimer = null;
  let lastCloudProbeAt = 0;

  function getCloudSyncPolicy() {
    return safeStorageGet(CLOUD_POLICY_KEY) === 'manual' ? 'manual' : 'auto';
  }

  function setCloudSyncPolicy(mode) {
    safeStorageSet(CLOUD_POLICY_KEY, mode === 'manual' ? 'manual' : 'auto');
  }

  function isCloudDirty() {
    return safeStorageGet(CLOUD_DIRTY_KEY) === '1';
  }

  function markCloudDirty(ts = Date.now()) {
    safeStorageSet(CLOUD_DIRTY_KEY, '1');
    safeStorageSet(CLOUD_LOCAL_TS_KEY, String(ts));
  }

  function clearCloudDirty(remoteTs = Date.now()) {
    safeStorageSet(CLOUD_DIRTY_KEY, '0');
    safeStorageSet(CLOUD_REMOTE_TS_KEY, String(remoteTs));
    state.lastSyncedAt = Date.now();
  }

  function scheduleCloudPush(userId, delayMs = 2500) {
    if (!userId || !getSupabaseConfig()) return;
    if (!navigator.onLine || getCloudSyncPolicy() === 'manual') return;
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => {
      flushCloudPush(userId).catch(() => {});
    }, delayMs);
  }

  async function flushCloudPush(userId) {
    if (!userId || !getSupabaseConfig() || !navigator.onLine) return false;
    const s = getLocalStore();
    const updatedAt = await pushAccountToSupabase(s, userId);
    await pushUserGroupsToSupabase(s, userId);
    if (updatedAt) clearCloudDirty(updatedAt);
    return true;
  }

  function saveLocalStore(s, toastMsg) {
    memoryVaultFallback = s;
    safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
    idbSet('vault', s);
    if (bc) bc.postMessage({ type: 'sync', toastMsg, fromUserId: state.userId });
    if (state.mode === 'supabase' && state.userId) {
      markCloudDirty(Date.now());
      scheduleCloudPush(state.userId, 2500);
    }
  }

  // =========================================================================
  // Supabase Zero-Cost Ultra-Low-Bandwidth Cloud Sync (Accounts + Groups)
  // =========================================================================

  function normalizeSupabaseUrl(raw) {
    return String(raw || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
  }

  function getSupabaseConfig() {
    const cfg = window.SHIXU_CLOUD_CONFIG || {};
    let url = normalizeSupabaseUrl(cfg.supabaseUrl);
    let key = String(cfg.supabaseAnonKey || '').trim();
    if (!url || !key) {
      try {
        const raw = safeStorageGet(CLOUD_OVERRIDE_KEY);
        if (raw) {
          const ov = JSON.parse(raw);
          url = normalizeSupabaseUrl(ov.supabaseUrl);
          key = String(ov.supabaseAnonKey || '').trim();
        }
      } catch {}
    }
    return url && key ? { url, key } : null;
  }

  function buildSupabaseHeaders(key, extra = {}) {
    const h = {
      apikey: key,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...extra
    };
    // Only send Authorization: Bearer for legacy JWT (eyJ...) keys; new sb_publishable_ keys use apikey only
    if (!String(key).startsWith('sb_')) {
      h.Authorization = `Bearer ${key}`;
    }
    return h;
  }

  async function sbFetch(path, options = {}) {
    const cfg = getSupabaseConfig();
    if (!cfg) throw new Error('Supabase 未配置');
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...options,
      headers: buildSupabaseHeaders(cfg.key, options.headers || {})
    });
    if (!res.ok) throw new Error(`云端同步失败 (${res.status})`);
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  async function pushAccountToSupabase(s, userId) {
    const user = s.users.find((u) => u.id === userId);
    if (!user || !user.account) return 0;
    const nowTs = Date.now();
    const userTasks = s.tasks.filter((t) => t.userId === user.id);
    const row = {
      account: user.account,
      user_id: user.id,
      name: user.name,
      avatar: user.avatar,
      color: user.color,
      password_hash: user.passwordHash || '',
      streak: computeRealStreak(userTasks),
      focus_minutes_today: user.focusMinutesToday || 0,
      last_rollover_date: s.lastRolloverDate || todayKey(),
      payload: {
        categories: s.categories.filter((c) => c.userId === user.id),
        exams: s.exams.filter((e) => e.userId === user.id),
        tasks: userTasks
      },
      updated_at: nowTs
    };
    // return=minimal -> 0-byte response body (cuts upload roundtrip data in half!)
    await sbFetch('shixu_accounts?on_conflict=account', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row)
    });
    state.lastSyncedAt = Date.now();
    return nowTs;
  }

  function buildMyMemberSnapshot(s, userId) {
    const user = s.users.find((u) => u.id === userId);
    if (!user) return null;
    const today = todayKey();
    const uTasks = s.tasks.filter((t) => t.userId === userId);
    const mySt = getDayStats(uTasks, today);
    return {
      id: user.id,
      account: user.account,
      name: user.name,
      avatar: user.avatar,
      color: user.color,
      streak: computeRealStreak(uTasks),
      done: mySt.done,
      total: mySt.total,
      pct: mySt.pct,
      date: today
    };
  }

  function mergeFeedsList(remoteFeeds = [], localFeeds = [], groupId = '') {
    const map = new Map();
    const ingest = (list) => {
      for (const f of Array.isArray(list) ? list : []) {
        if (!f || !f.id) continue;
        const gid = groupId || f.groupId;
        const prev = map.get(f.id);
        if (!prev) {
          map.set(f.id, {
            ...f,
            groupId: gid,
            likedBy: Array.isArray(f.likedBy) ? Array.from(new Set(f.likedBy)) : []
          });
        } else {
          prev.likedBy = Array.from(new Set([...(prev.likedBy || []), ...(Array.isArray(f.likedBy) ? f.likedBy : [])]));
          if ((f.createdAt || 0) > (prev.createdAt || 0)) prev.createdAt = f.createdAt;
        }
      }
    };
    ingest(remoteFeeds);
    ingest(localFeeds);
    return Array.from(map.values())
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-60);
  }

  function applyRemoteGroupRowToStore(s, rg, myUserId, { preserveMyMembership = false } = {}) {
    if (!rg || !rg.id) return null;
    const oldIdx = s.groups.findIndex((x) => x.id === rg.id || (rg.invite_code && x.inviteCode === rg.invite_code));
    const oldGrp = oldIdx >= 0 ? s.groups[oldIdx] : null;
    const oldId = oldGrp ? oldGrp.id : rg.id;

    const remoteMemberIds = Array.isArray(rg.member_ids) ? rg.member_ids : [];
    const remoteSnapKeys = rg.member_snapshots && typeof rg.member_snapshots === 'object' ? Object.keys(rg.member_snapshots) : [];
    const mergedMemberIds = Array.from(new Set([...remoteMemberIds, ...remoteSnapKeys].filter(Boolean)));
    if (preserveMyMembership && myUserId && !mergedMemberIds.includes(myUserId)) {
      mergedMemberIds.push(myUserId);
    }

    const mergedSnaps = { ...(oldGrp && oldGrp.memberSnapshots ? oldGrp.memberSnapshots : {}), ...(rg.member_snapshots || {}) };
    if (myUserId && mergedMemberIds.includes(myUserId)) {
      const mySnap = buildMyMemberSnapshot(s, myUserId);
      if (mySnap) mergedSnaps[myUserId] = mySnap;
    }

    const mergedGrp = {
      id: rg.id,
      inviteCode: rg.invite_code,
      name: rg.name,
      examName: rg.exam_name,
      targetDate: rg.target_date,
      notice: rg.notice,
      ownerId: rg.owner_id,
      memberIds: mergedMemberIds,
      memberSnapshots: mergedSnaps,
      createdAt: (oldGrp && oldGrp.createdAt) || Number(rg.updated_at) || Date.now(),
      remoteUpdatedAt: Number(rg.updated_at) || Date.now()
    };

    if (oldIdx === -1) s.groups.push(mergedGrp);
    else s.groups[oldIdx] = mergedGrp;

    // Remap any local feeds from an old duplicate invite-code group ID to the canonical cloud ID
    const localFeeds = s.feeds.filter((f) => f.groupId === rg.id || (oldId !== rg.id && f.groupId === oldId));
    const mergedFeeds = mergeFeedsList(rg.feeds || [], localFeeds, rg.id);
    s.feeds = s.feeds.filter((f) => f.groupId !== rg.id && f.groupId !== oldId).concat(mergedFeeds);

    if (state.activeGroupId === oldId && oldId !== rg.id) {
      state.activeGroupId = rg.id;
    }
    return mergedGrp;
  }

  // Hydrate profile snapshots for any memberIds missing from memberSnapshots (even if they have 0 tasks / 0 progress!)
  async function hydrateMissingMemberSnapshots(s, memberIds = [], snaps = {}) {
    if (state.mode !== 'supabase' || !getSupabaseConfig() || !navigator.onLine) return false;
    const missing = (Array.isArray(memberIds) ? memberIds : []).filter((uid) => {
      if (!uid) return false;
      if (s.users.some((u) => u.id === uid)) return false;
      const existing = snaps && snaps[uid];
      return !existing || !existing.name;
    });
    if (!missing.length) return false;
    try {
      const inList = missing.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
      const rows = await sbFetch(`shixu_accounts?user_id=in.(${encodeURIComponent(inList)})&select=user_id,account,name,avatar,color,streak`);
      if (!Array.isArray(rows) || !rows.length) return false;
      let filled = false;
      const today = todayKey();
      for (const r of rows) {
        if (!r || !r.user_id) continue;
        const prev = snaps[r.user_id] || {};
        snaps[r.user_id] = {
          id: r.user_id,
          account: r.account || prev.account || '',
          name: r.name || prev.name || '小组成员',
          avatar: r.avatar || prev.avatar || (r.name ? r.name.slice(0, 1) : '友'),
          color: r.color || prev.color || '#0071E3',
          streak: Number(r.streak) || 0,
          done: prev.date === today ? (Number(prev.done) || 0) : 0,
          total: prev.date === today ? (Number(prev.total) || 0) : 0,
          pct: prev.date === today ? (Number(prev.pct) || 0) : 0,
          date: prev.date || today
        };
        filled = true;
      }
      return filled;
    } catch {
      return false;
    }
  }

  async function broadcastGroupUpdate(groupId, updatedAt, fromUserId, preview = '') {
    const cfg = getSupabaseConfig();
    if (!cfg || !navigator.onLine || !groupId) return;
    const payload = { groupId, updatedAt, fromUserId, preview: String(preview || '').slice(0, 60) };
    // Send lightweight ~80-byte REST broadcast so peers viewing Group tab update in <150ms even if sender is on Today tab!
    await fetch(`${cfg.url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.key),
      body: JSON.stringify({
        messages: [{ topic: `shixu_grp_${groupId}`, event: 'grp_updated', payload }]
      })
    }).catch(() => {});
  }

  // Conflict-free Read-Merge-Write for a single group: NEVER overwrites another member's join, snapshot, or messages!
  async function mergeAndPushGroupToSupabase(groupId, userId, { broadcastPreview = '', leaveUserId = '', inviteCode = '' } = {}) {
    if (state.mode !== 'supabase' || !getSupabaseConfig() || !navigator.onLine) return null;
    const s = getLocalStore();
    const cleanCode = String(inviteCode || '').trim().toUpperCase();
    const localGrp = s.groups.find((g) => g.id === groupId || (cleanCode && g.inviteCode === cleanCode));
    const effectiveCode = cleanCode || (localGrp && localGrp.inviteCode) || '';

    // Fetch latest remote row by id OR invite_code (auto-heals any split invite-code groups!)
    let remoteRow = null;
    try {
      if (groupId) {
        const byId = await sbFetch(`shixu_groups?id=eq.${encodeURIComponent(groupId)}&select=*`);
        if (byId && byId[0]) remoteRow = byId[0];
      }
      if (!remoteRow && effectiveCode) {
        const byCode = await sbFetch(`shixu_groups?invite_code=eq.${encodeURIComponent(effectiveCode)}&select=*`);
        if (byCode && byCode[0]) remoteRow = byCode[0];
      }
    } catch {}

    if (!localGrp && !remoteRow && !leaveUserId) return null;

    const canonicalId = remoteRow ? remoteRow.id : (localGrp ? localGrp.id : groupId);
    const oldId = localGrp ? localGrp.id : canonicalId;

    const mergedSnaps = {
      ...(remoteRow && remoteRow.member_snapshots ? remoteRow.member_snapshots : {}),
      ...(localGrp && localGrp.memberSnapshots ? localGrp.memberSnapshots : {})
    };

    let mergedMemberIds = Array.from(new Set([
      ...(remoteRow && Array.isArray(remoteRow.member_ids) ? remoteRow.member_ids : []),
      ...(localGrp && Array.isArray(localGrp.memberIds) ? localGrp.memberIds : []),
      ...Object.keys(mergedSnaps)
    ].filter(Boolean)));

    if (leaveUserId) {
      mergedMemberIds = mergedMemberIds.filter((id) => id !== leaveUserId);
      delete mergedSnaps[leaveUserId];
    } else if (userId) {
      if (!mergedMemberIds.includes(userId)) mergedMemberIds.push(userId);
      const mySnap = buildMyMemberSnapshot(s, userId);
      if (mySnap) mergedSnaps[userId] = mySnap;
    }

    // Ensure every member in mergedMemberIds has a real display profile (even with 0 tasks / 0 progress)
    await hydrateMissingMemberSnapshots(s, mergedMemberIds, mergedSnaps);

    const localFeeds = s.feeds.filter((f) => f.groupId === canonicalId || (oldId !== canonicalId && f.groupId === oldId));
    const mergedFeeds = mergeFeedsList(remoteRow ? remoteRow.feeds : [], localFeeds, canonicalId);
    const nowTs = Date.now();

    const rowToSave = {
      id: canonicalId,
      invite_code: (remoteRow && remoteRow.invite_code) || effectiveCode || genInviteCode(),
      name: (localGrp && localGrp.name) || (remoteRow && remoteRow.name) || '学习小组',
      exam_name: (localGrp && localGrp.examName) || (remoteRow && remoteRow.exam_name) || '共同目标',
      target_date: (localGrp && localGrp.targetDate) || (remoteRow && remoteRow.target_date) || addDaysStr(60),
      notice: (localGrp && localGrp.notice) || (remoteRow && remoteRow.notice) || '每天按计划完成打卡，互相监督。',
      owner_id: (remoteRow && remoteRow.owner_id) || (localGrp && localGrp.ownerId) || userId,
      member_ids: mergedMemberIds,
      member_snapshots: mergedSnaps,
      feeds: mergedFeeds,
      updated_at: nowTs
    };

    // Write back with 0-byte response body!
    await sbFetch('shixu_groups?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rowToSave)
    });

    // Save merged remote state back into local store without re-triggering push loop
    if (!leaveUserId) {
      applyRemoteGroupRowToStore(s, rowToSave, userId, { preserveMyMembership: true });
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
    }

    // Fire ~80-byte Realtime Broadcast ping so active peers see the update immediately!
    broadcastGroupUpdate(canonicalId, nowTs, userId || leaveUserId, broadcastPreview);
    return rowToSave;
  }

  const lastGroupPushFp = new Map();
  async function pushUserGroupsToSupabase(s, userId) {
    const myGroups = s.groups.filter((g) => g.memberIds.includes(userId));
    const mySnap = buildMyMemberSnapshot(s, userId);
    for (const g of myGroups) {
      const gFeeds = s.feeds.filter((f) => f.groupId === g.id);
      const lastFeedId = gFeeds.length ? gFeeds[gFeeds.length - 1].id : '';
      const hasMySnap = Boolean(g.memberSnapshots && g.memberSnapshots[userId]);
      const fp = JSON.stringify({ snap: mySnap, cnt: gFeeds.length, last: lastFeedId, mCnt: g.memberIds.length, hasMySnap });
      if (hasMySnap && g.remoteUpdatedAt && lastGroupPushFp.get(g.id) === fp) continue;
      const saved = await mergeAndPushGroupToSupabase(g.id, userId, { inviteCode: g.inviteCode }).catch(() => null);
      if (saved) lastGroupPushFp.set(saved.id, fp);
    }
  }

  function refreshActiveGroupViewPreservingInput() {
    if (!state.userId) return;
    const input = document.getElementById('input-group-feed');
    const wasFocused = Boolean(input && document.activeElement === input);
    const draft = input ? input.value : '';
    const selStart = wasFocused && typeof input.selectionStart === 'number' ? input.selectionStart : draft.length;

    applyBootstrapData(buildLocalBootstrap(state.userId), false);

    if (draft) {
      const nextInput = document.getElementById('input-group-feed');
      if (nextInput) {
        nextInput.value = draft;
        if (wasFocused) {
          nextInput.focus();
          try { nextInput.setSelectionRange(selStart, selStart); } catch {}
        }
      }
    }
  }

  // Ultra-low-bandwidth group probe: checks ONLY (id, updated_at) (~45 bytes) and downloads ONLY changed groups!
  let lastGroupProbeAt = 0;
  async function syncGroupsLightweight({ force = false, onlyGroupId = '', silent = true } = {}) {
    if (state.mode !== 'supabase' || !state.userId || !getSupabaseConfig() || !navigator.onLine) return false;
    const now = Date.now();
    if (!force && !onlyGroupId && now - lastGroupProbeAt < 4000) return false;
    if (!onlyGroupId) lastGroupProbeAt = now;

    let s = getLocalStore();
    let changed = false;

    try {
      if (onlyGroupId) {
        const rows = await sbFetch(`shixu_groups?id=eq.${encodeURIComponent(onlyGroupId)}&select=*`);
        if (rows && rows[0]) {
          const grp = applyRemoteGroupRowToStore(s, rows[0], state.userId);
          if (grp) await hydrateMissingMemberSnapshots(s, grp.memberIds, grp.memberSnapshots);
          changed = true;
        }
      } else {
        const filterParam = encodeURIComponent(JSON.stringify([state.userId]));
        const metaRows = await sbFetch(`shixu_groups?member_ids=cs.${filterParam}&select=id,invite_code,updated_at`);
        const toFetchIds = [];
        const seenCodes = new Set();

        for (const r of metaRows || []) {
          if (r.invite_code) seenCodes.add(r.invite_code);
          const localG = s.groups.find((g) => g.id === r.id || (r.invite_code && g.inviteCode === r.invite_code));
          const remoteTs = Number(r.updated_at) || 0;
          if (!localG || remoteTs > (Number(localG.remoteUpdatedAt) || 0) || localG.id !== r.id) {
            toFetchIds.push(r.id);
          }
        }

        // Auto-heal: if local has a group whose invite_code wasn't in cloud member_ids yet, merge-push BEFORE rendering so we are NEVER dropped!
        const myLocalGroups = s.groups.filter((g) => g.memberIds.includes(state.userId));
        const me = s.users.find((u) => u.id === state.userId);
        for (const lg of myLocalGroups) {
          if (lg.inviteCode && !seenCodes.has(lg.inviteCode)) {
            const byCode = await sbFetch(`shixu_groups?invite_code=eq.${encodeURIComponent(lg.inviteCode)}&select=*`).catch(() => []);
            const targetId = byCode && byCode[0] ? byCode[0].id : lg.id;
            const healed = await mergeAndPushGroupToSupabase(targetId, state.userId, {
              inviteCode: lg.inviteCode,
              broadcastPreview: byCode && byCode[0] ? `${me ? me.name : '新成员'} 加入了小组` : ''
            }).catch(() => null);
            if (healed) {
              s = getLocalStore();
              seenCodes.add(lg.inviteCode);
              changed = true;
            }
          }
        }

        for (const gid of toFetchIds) {
          const rows = await sbFetch(`shixu_groups?id=eq.${encodeURIComponent(gid)}&select=*`);
          if (rows && rows[0]) {
            const grp = applyRemoteGroupRowToStore(s, rows[0], state.userId);
            if (grp) await hydrateMissingMemberSnapshots(s, grp.memberIds, grp.memberSnapshots);
            changed = true;
          }
        }

        // Also hydrate any local group that has memberIds missing snapshots
        for (const lg of s.groups.filter((g) => g.memberIds.includes(state.userId))) {
          if (!lg.memberSnapshots) lg.memberSnapshots = {};
          const filled = await hydrateMissingMemberSnapshots(s, lg.memberIds, lg.memberSnapshots);
          if (filled) changed = true;
        }
      }

      if (changed) {
        memoryVaultFallback = s;
        safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
        idbSet('vault', s);
        refreshActiveGroupViewPreservingInput();
        if (!silent) showHud('小组动态与成员进度已更新', 'var(--green)');
      } else if (!silent) {
        showHud('小组已是最新（仅校验 45 字节，0 KB 流量）', 'var(--green)');
      }
      return changed;
    } catch {
      return false;
    }
  }

  // Foreground-Only Event-Driven Realtime WebSocket (ONLY open while user views Group tab!)
  // Zero background connections, zero polling, zero traffic when on other tabs or screen locked!
  const groupRt = {
    ws: null,
    groupId: '',
    connected: false,
    hbTimer: null,
    reconnectTimer: null,
    retries: 0,
    refSeq: 1
  };

  function updateGroupRealtimePill() {
    const pill = document.getElementById('group-rt-badge');
    if (!pill) return;
    if (groupRt.connected) {
      pill.textContent = '● 实时同步中';
      pill.style.color = 'var(--green)';
    } else if (!state.isOnline) {
      pill.textContent = '○ 离线模式';
      pill.style.color = 'var(--text-tertiary)';
    } else {
      pill.textContent = '↻ 刷新动态';
      pill.style.color = 'var(--accent)';
    }
  }

  function disconnectGroupRealtime() {
    if (groupRt.reconnectTimer) {
      clearTimeout(groupRt.reconnectTimer);
      groupRt.reconnectTimer = null;
    }
    if (groupRt.hbTimer) {
      clearInterval(groupRt.hbTimer);
      groupRt.hbTimer = null;
    }
    if (groupRt.ws) {
      const oldWs = groupRt.ws;
      groupRt.ws = null;
      try { oldWs.close(); } catch {}
    }
    groupRt.groupId = '';
    groupRt.connected = false;
    groupRt.retries = 0;
    updateGroupRealtimePill();
  }

  function manageGroupRealtime() {
    const shouldConnect = Boolean(
      state.mode === 'supabase'
      && state.isOnline
      && state.data
      && state.data.user
      && state.activeTab === 'groups'
      && document.visibilityState === 'visible'
      && state.activeGroupId
      && getSupabaseConfig()
    );

    if (!shouldConnect) {
      if (groupRt.ws || groupRt.connected || groupRt.reconnectTimer) disconnectGroupRealtime();
      return;
    }

    const targetGroupId = state.activeGroupId;
    if (groupRt.ws && groupRt.groupId === targetGroupId && (groupRt.ws.readyState === WebSocket.OPEN || groupRt.ws.readyState === WebSocket.CONNECTING)) {
      updateGroupRealtimePill();
      return;
    }

    disconnectGroupRealtime();
    const cfg = getSupabaseConfig();
    if (!cfg) return;

    const wsUrl = `${cfg.url.replace(/^http/i, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(cfg.key)}&vsn=1.0.0`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      return;
    }
    groupRt.ws = ws;
    groupRt.groupId = targetGroupId;

    ws.onopen = () => {
      if (groupRt.ws !== ws) { try { ws.close(); } catch {} return; }
      const joinRef = String(groupRt.refSeq++);
      ws.send(JSON.stringify({
        topic: `realtime:shixu_grp_${targetGroupId}`,
        event: 'phx_join',
        payload: { config: { broadcast: { self: false } } },
        ref: joinRef
      }));
      // Lightweight 25s heartbeat ONLY while Group tab is actively open on screen
      groupRt.hbTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(groupRt.refSeq++) }));
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      if (groupRt.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.event === 'phx_reply' && msg.payload && msg.payload.status === 'ok' && msg.topic === `realtime:shixu_grp_${targetGroupId}`) {
        groupRt.connected = true;
        groupRt.retries = 0;
        updateGroupRealtimePill();
      } else if (msg.event === 'broadcast' && msg.payload && msg.payload.event === 'grp_updated') {
        const pl = msg.payload.payload || {};
        if (pl.fromUserId && pl.fromUserId === state.userId) return;
        const gid = pl.groupId || targetGroupId;
        syncGroupsLightweight({ force: true, onlyGroupId: gid, silent: true }).then((updated) => {
          if (updated && pl.preview) showHud(pl.preview, 'var(--accent)');
        });
      }
    };

    ws.onclose = () => {
      if (groupRt.ws === ws) {
        if (groupRt.hbTimer) { clearInterval(groupRt.hbTimer); groupRt.hbTimer = null; }
        groupRt.ws = null;
        groupRt.connected = false;
        updateGroupRealtimePill();
        if (state.activeTab === 'groups' && document.visibilityState === 'visible' && state.isOnline && groupRt.retries < 2) {
          groupRt.retries += 1;
          groupRt.reconnectTimer = setTimeout(() => {
            groupRt.reconnectTimer = null;
            manageGroupRealtime();
          }, 4000);
        }
      }
    };
    ws.onerror = () => {
      try { ws.close(); } catch {}
    };
  }

  async function pullAccountFromSupabase(account, passwordHash) {
    const rows = await sbFetch(`shixu_accounts?account=eq.${encodeURIComponent(normalizeAccount(account))}&select=*`);
    if (!rows || !rows.length) return null;
    const row = rows[0];
    if (passwordHash && row.password_hash && row.password_hash !== passwordHash) {
      throw new Error('密码不正确，请重试');
    }
    const s = getLocalStore();
    const existing = s.users.find((u) => u.account === row.account);
    const hydratedUser = {
      id: row.user_id,
      account: row.account,
      name: row.name,
      avatar: row.avatar,
      color: row.color,
      passwordHash: row.password_hash,
      streak: row.streak || 0,
      focusMinutesToday: row.last_rollover_date === todayKey() ? (row.focus_minutes_today || 0) : 0,
      createdAt: existing ? existing.createdAt : Date.now()
    };
    if (existing) Object.assign(existing, hydratedUser);
    else s.users.push(hydratedUser);

    const p = row.payload || {};
    s.categories = s.categories.filter((c) => c.userId !== hydratedUser.id).concat(p.categories || []);
    s.exams = s.exams.filter((e) => e.userId !== hydratedUser.id).concat(p.exams || []);
    s.tasks = s.tasks.filter((t) => t.userId !== hydratedUser.id).concat(p.tasks || []);
    rolloverUnfinishedWrongQuestions(s, todayKey());

    // Filter server-side by Postgres JSONB containment so we ONLY fetch this user's own groups!
    const filterParam = encodeURIComponent(JSON.stringify([hydratedUser.id]));
    const myGroups = await sbFetch(`shixu_groups?member_ids=cs.${filterParam}&select=*`).catch(() => []);
    for (const rg of myGroups || []) {
      const mIds = Array.isArray(rg.member_ids) ? rg.member_ids : [];
      if (!mIds.includes(hydratedUser.id)) continue;
      const grp = applyRemoteGroupRowToStore(s, rg, hydratedUser.id);
      if (grp) await hydrateMissingMemberSnapshots(s, grp.memberIds, grp.memberSnapshots);
    }

    memoryVaultFallback = s;
    safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
    idbSet('vault', s);
    clearCloudDirty(Number(row.updated_at) || Date.now());
    return hydratedUser;
  }

  // Ultra-Low-Bandwidth Smart Sync:
  // 1) Probes ONLY updated_at (~35 bytes) before downloading anything.
  // 2) Respects offline edits (pushes if local is newer; pulls ONLY if remote is newer).
  // 3) Also runs lightweight ~45-byte group version check so peer joins/messages stay fresh!
  async function syncWithCloudSmart({ force = false, silent = true } = {}) {
    if (state.mode !== 'supabase' || !state.userId || !getSupabaseConfig()) return { status: 'disabled' };
    if (!navigator.onLine) {
      if (!silent) showHud('当前处于离线状态，联网后自动省流同步', 'var(--orange)');
      return { status: 'offline' };
    }
    if (!force && getCloudSyncPolicy() === 'manual') return { status: 'manual_skip' };
    const now = Date.now();
    if (!force && now - lastCloudProbeAt < 30000 && !isCloudDirty()) return { status: 'throttled' };
    lastCloudProbeAt = now;

    const localUser = getLocalStore().users.find((u) => u.id === state.userId);
    if (!localUser || !localUser.account) return { status: 'no_user' };

    try {
      // ~35-byte account version check!
      const probe = await sbFetch(`shixu_accounts?account=eq.${encodeURIComponent(normalizeAccount(localUser.account))}&select=updated_at`);
      const remoteTs = probe && probe[0] ? Number(probe[0].updated_at) || 0 : 0;
      const localTs = Number(safeStorageGet(CLOUD_LOCAL_TS_KEY)) || 0;
      const lastRemoteTs = Number(safeStorageGet(CLOUD_REMOTE_TS_KEY)) || 0;
      const dirty = isCloudDirty();

      if (dirty && (localTs >= remoteTs || remoteTs === 0)) {
        await flushCloudPush(state.userId);
        await syncGroupsLightweight({ force: true, silent: true });
        if (!silent) showHud('本地最新修改已省流上传至云端', 'var(--green)');
        return { status: 'pushed' };
      }

      if (remoteTs > lastRemoteTs && remoteTs > 0) {
        await pullAccountFromSupabase(localUser.account, null);
        await syncGroupsLightweight({ force: true, silent: true });
        applyBootstrapData(buildLocalBootstrap(state.userId), false);
        if (!silent) showHud('已从云端拉取其他设备最新进度', 'var(--green)');
        return { status: 'pulled' };
      }

      if (remoteTs === 0) {
        await flushCloudPush(state.userId);
        if (!silent) showHud('账户首次云端备份已完成', 'var(--green)');
        return { status: 'pushed' };
      }

      const grpUpdated = await syncGroupsLightweight({ force: true, silent: true });
      state.lastSyncedAt = Date.now();
      if (!silent) {
        showHud(
          grpUpdated ? '已同步小组最新成员与消息' : '已是云端最新（本次仅校验约 80 字节，0 KB 流量消耗）',
          'var(--green)'
        );
      }
      return { status: grpUpdated ? 'groups_pulled' : 'up_to_date' };
    } catch (err) {
      if (!silent) showHud(err.message || '云端同步暂不可用，数据已保存在本机', 'var(--orange)');
      return { status: 'error' };
    }
  }

  // =========================================================================
  // Local Data Operations (Full Parity with Server Mode)
  // =========================================================================

  function ensureLocalCategory(s, userId, name, color) {
    const clean = String(name || '').trim().slice(0, 18);
    if (!clean) return null;
    let existing = s.categories.find((c) => c.userId === userId && c.name === clean);
    if (!existing) {
      const userCats = s.categories.filter((c) => c.userId === userId);
      existing = {
        id: genId('cat'),
        userId,
        name: clean,
        color: color || SYSTEM_COLORS[userCats.length % SYSTEM_COLORS.length]
      };
      s.categories.push(existing);
    }
    return existing;
  }

  function buildLocalBootstrap(userId) {
    const s = getLocalStore();
    const user = userId ? s.users.find((u) => u.id === userId) : null;
    const today = todayKey();
    const safeUsers = s.users.map((u) => {
      const uTasks = s.tasks.filter((t) => t.userId === u.id);
      return { id: u.id, account: u.account, name: u.name, avatar: u.avatar, color: u.color, streak: computeRealStreak(uTasks) };
    });
    if (!user) {
      return { today, user: null, users: safeUsers, categories: [], tasks: [], exams: [], groups: [] };
    }
    const categories = s.categories.filter((c) => c.userId === user.id);
    const tasks = s.tasks
      .filter((t) => t.userId === user.id)
      .map((t) => ({
        ...t,
        category: t.category || t.subject || '未分组',
        completedDates: Array.isArray(t.completedDates) ? t.completedDates : (t.done ? [t.date] : []),
        done: isTaskDoneOnDate(t, today)
      }));

    const exams = s.exams
      .filter((e) => e.userId === user.id)
      .map((e) => ({ ...e, daysLeft: daysUntil(e.targetDate), progress: calcProgress(e.startDate, e.targetDate) }))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.daysLeft - b.daysLeft);

    const groups = s.groups
      .filter((g) => g.memberIds.includes(user.id))
      .map((g) => {
        const uniqueMemberIds = Array.from(new Set([
          ...(Array.isArray(g.memberIds) ? g.memberIds : []),
          ...Object.keys(g.memberSnapshots || {})
        ].filter(Boolean)));
        const members = uniqueMemberIds.map((uid, idx) => {
          const localU = s.users.find((u) => u.id === uid);
          if (localU) {
            const uTasks = s.tasks.filter((t) => t.userId === uid);
            const st = getDayStats(uTasks, today);
            return {
              id: localU.id, account: localU.account, name: localU.name, avatar: localU.avatar, color: localU.color,
              streak: computeRealStreak(uTasks), done: st.done, total: st.total, pct: st.pct
            };
          }
          const snap = g.memberSnapshots && g.memberSnapshots[uid];
          if (snap) {
            const sameDay = snap.date === today;
            const safeName = snap.name || '小组成员';
            return {
              id: uid,
              account: snap.account || '',
              name: safeName,
              avatar: snap.avatar || safeName.slice(0, 1),
              color: snap.color || SYSTEM_COLORS[idx % SYSTEM_COLORS.length],
              streak: Number(snap.streak) || 0,
              done: sameDay ? (Number(snap.done) || 0) : 0,
              total: sameDay ? (Number(snap.total) || 0) : 0,
              pct: sameDay ? (Number(snap.pct) || 0) : 0
            };
          }
          // Even if a peer has 0 tasks / no progress / snapshot not yet hydrated, ALWAYS display them in the member list!
          return {
            id: uid,
            account: '',
            name: '小组成员',
            avatar: '友',
            color: SYSTEM_COLORS[idx % SYSTEM_COLORS.length],
            streak: 0,
            done: 0,
            total: 0,
            pct: 0
          };
        });

        const totalTasks = members.reduce((a, m) => a + m.total, 0);
        const doneTasks = members.reduce((a, m) => a + m.done, 0);
        const feeds = s.feeds
          .filter((f) => f.groupId === g.id)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 30)
          .map((f) => {
            const u = s.users.find((x) => x.id === f.userId)
              || (g.memberSnapshots && g.memberSnapshots[f.userId])
              || { name: '成员', avatar: '学', color: '#0071E3' };
            return { ...f, userName: u.name, userAvatar: u.avatar, userColor: u.color };
          });
        return {
          ...g,
          daysLeft: daysUntil(g.targetDate),
          members,
          totalTasks,
          doneTasks,
          teamPct: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
          feeds
        };
      });

    const { passwordHash, ...safeUser } = user;
    safeUser.streak = computeRealStreak(tasks);
    return { today, user: safeUser, users: safeUsers, categories, tasks, exams, groups };
  }

  function buildAccountSnapshot(userId) {
    const s = getLocalStore();
    const user = s.users.find((u) => u.id === userId);
    if (!user) return null;
    return {
      v: 4,
      exportedAt: Date.now(),
      user: { ...user },
      categories: s.categories.filter((c) => c.userId === user.id),
      exams: s.exams.filter((e) => e.userId === user.id),
      tasks: s.tasks.filter((t) => t.userId === user.id),
      groups: s.groups.filter((g) => g.memberIds.includes(user.id)).map((g) => ({
        name: g.name, inviteCode: g.inviteCode, examName: g.examName, targetDate: g.targetDate, notice: g.notice
      }))
    };
  }

  function mergeSnapshotIntoLocal(snap) {
    const s = getLocalStore();
    const acc = normalizeAccount(snap.user.account);
    let user = s.users.find((u) => u.account === acc);
    if (!user) {
      user = {
        id: snap.user.id || genId('u'),
        account: acc,
        name: snap.user.name || acc,
        avatar: (snap.user.name || acc).slice(0, 1),
        color: snap.user.color || SYSTEM_COLORS[s.users.length % SYSTEM_COLORS.length],
        passwordHash: snap.user.passwordHash || '',
        streak: snap.user.streak || 0,
        focusMinutesToday: snap.user.focusMinutesToday || 0,
        createdAt: snap.user.createdAt || Date.now()
      };
      s.users.push(user);
    } else {
      user.name = snap.user.name || user.name;
      user.avatar = user.name.slice(0, 1);
      if (snap.user.passwordHash) user.passwordHash = snap.user.passwordHash;
    }

    for (const c of snap.categories || []) ensureLocalCategory(s, user.id, c.name, c.color);
    for (const e of snap.exams || []) {
      if (!s.exams.some((x) => x.userId === user.id && x.name === e.name && x.targetDate === e.targetDate)) {
        s.exams.push({ ...e, id: genId('ex'), userId: user.id });
      }
    }
    for (const t of snap.tasks || []) {
      const existing = s.tasks.find((x) => x.userId === user.id && x.title === t.title && x.date === t.date);
      if (!existing) {
        s.tasks.push({ ...t, id: genId('t'), userId: user.id });
      } else {
        existing.completedDates = Array.from(new Set([...(existing.completedDates || []), ...(t.completedDates || [])]));
      }
    }
    for (const g of snap.groups || []) {
      let grp = s.groups.find((x) => x.inviteCode === g.inviteCode);
      if (!grp) {
        grp = {
          id: genId('g'), name: g.name, inviteCode: g.inviteCode || genInviteCode(),
          examName: g.examName || '共同目标', targetDate: g.targetDate || addDaysStr(60),
          notice: g.notice || '每天按计划完成打卡。', ownerId: user.id, memberIds: [user.id], createdAt: Date.now()
        };
        s.groups.push(grp);
      } else if (!grp.memberIds.includes(user.id)) {
        grp.memberIds.push(user.id);
      }
    }

    saveLocalStore(s);
    return user;
  }

  async function localApi(path, method = 'GET', body = {}) {
    const s = getLocalStore();
    const today = todayKey();

    if (method === 'POST' && path === '/api/reset') {
      saveLocalStore(createEmptyStore());
      return { ok: true };
    }

    if (method === 'POST' && path === '/api/auth/register') {
      const account = normalizeAccount(body.account);
      const name = String(body.name || body.account || '').trim().slice(0, 16);
      const password = String(body.password || '');
      if (account.length < 2) throw new Error('请输入至少 2 位统一账号');
      if (!name) throw new Error('请输入显示昵称');
      if (password.length < 4) throw new Error('请设置至少 4 位密码');

      if (state.mode === 'supabase') {
        const existingRemote = await sbFetch(`shixu_accounts?account=eq.${encodeURIComponent(account)}&select=account`).catch(() => []);
        if (existingRemote && existingRemote.length) throw new Error('该云端账号已注册，请直接切至「登录账户」');
      }
      if (s.users.some((u) => u.account === account)) throw new Error('该统一账号已存在，请直接切至「登录账户」');

      const passwordHash = await hashPassword(account, password);
      const user = {
        id: genId('u'), account, name, avatar: name.slice(0, 1),
        color: SYSTEM_COLORS[s.users.length % SYSTEM_COLORS.length],
        passwordHash, streak: 0, focusMinutesToday: 0, createdAt: Date.now()
      };
      s.users.push(user);

      if (body.joinCode) {
        const code = String(body.joinCode).trim().toUpperCase();
        let grp = s.groups.find((g) => g.inviteCode === code);
        if (!grp && body.sharedGroup && body.sharedGroup.name) {
          grp = {
            id: genId('g'), name: body.sharedGroup.name, inviteCode: code,
            examName: body.sharedGroup.examName || '共同目标',
            targetDate: body.sharedGroup.targetDate || addDaysStr(60),
            notice: body.sharedGroup.notice || '每天按计划完成打卡。',
            ownerId: user.id, memberIds: [user.id], createdAt: Date.now()
          };
          s.groups.push(grp);
        } else if (grp && !grp.memberIds.includes(user.id)) {
          grp.memberIds.push(user.id);
        }
        if (grp) {
          s.feeds.push({ id: genId('f'), groupId: grp.id, userId: user.id, type: 'join', text: '加入了学习小组', createdAt: Date.now(), likedBy: [] });
        }
      }
      saveLocalStore(s);
      if (state.mode === 'supabase' && navigator.onLine) {
        pushAccountToSupabase(s, user.id).then((ts) => { if (ts) clearCloudDirty(ts); }).catch(() => {});
      }
      return { user };
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const account = normalizeAccount(body.account);
      const password = String(body.password || '');
      if (!account) throw new Error('请输入统一账号');
      const pwdHash = await hashPassword(account, password);

      if (state.mode === 'supabase') {
        const pulled = await pullAccountFromSupabase(account, pwdHash);
        if (pulled) return { user: pulled };
      }

      const user = s.users.find((u) => u.account === account);
      if (!user) {
        throw new Error(
          state.mode === 'supabase'
            ? '云端未找到该账号，请检查账号或先注册'
            : '当前设备未找到该账号；若从旧手机换机而来，请点击「导入账户备份文件」'
        );
      }
      if (user.passwordHash && user.passwordHash !== pwdHash) throw new Error('密码不正确，请重试');
      return { user };
    }

    if (method === 'POST' && path === '/api/account/import') {
      const snap = body.snapshot;
      if (!snap || !snap.user || !snap.user.account) throw new Error('无效的账户备份文件');
      if (snap.user.passwordHash && typeof body.password === 'string') {
        const checkHash = await hashPassword(snap.user.account, body.password);
        if (checkHash !== snap.user.passwordHash) throw new Error('账户密码验证未通过');
      }
      return { user: mergeSnapshotIntoLocal(snap) };
    }

    // Categories CRUD
    if (method === 'POST' && path === '/api/categories') {
      const uid = body.userId || state.userId;
      const name = String(body.name || '').trim().slice(0, 18);
      if (!name) throw new Error('请输入任务大标题');
      const category = ensureLocalCategory(s, uid, name, body.color);
      saveLocalStore(s);
      return { category };
    }

    const cMatch = path.match(/^\/api\/categories\/([^/]+)$/);
    if (cMatch && method === 'PATCH') {
      const cat = s.categories.find((c) => c.id === cMatch[1]);
      if (!cat) throw new Error('大标题不存在');
      const oldName = cat.name;
      if (typeof body.name === 'string' && body.name.trim()) {
        const nextName = body.name.trim().slice(0, 18);
        cat.name = nextName;
        for (const t of s.tasks) {
          if (t.userId === cat.userId && (t.category === oldName || t.subject === oldName)) {
            t.category = nextName;
            t.subject = nextName;
          }
        }
      }
      if (typeof body.color === 'string' && body.color) cat.color = body.color;
      saveLocalStore(s);
      return { category: cat };
    }

    if (cMatch && method === 'DELETE') {
      const idx = s.categories.findIndex((c) => c.id === cMatch[1]);
      if (idx !== -1) {
        const [rem] = s.categories.splice(idx, 1);
        for (const t of s.tasks) {
          if (t.userId === rem.userId && t.category === rem.name) {
            t.category = '未分组';
            t.subject = '未分组';
          }
        }
      }
      saveLocalStore(s);
      return { ok: true };
    }

    // Tasks CRUD + Restore
    if (method === 'POST' && path === '/api/tasks/restore') {
      const t = body.task;
      if (t && t.id && !s.tasks.some((x) => x.id === t.id)) {
        s.tasks.unshift(t);
        if (t.category && t.category !== '未分组') ensureLocalCategory(s, t.userId, t.category);
        saveLocalStore(s);
      }
      return { task: t };
    }

    if (method === 'POST' && path === '/api/tasks') {
      const uid = body.userId || state.userId;
      const title = String(body.title || '').trim().slice(0, 60);
      if (!title) throw new Error('请输入任务名称');
      const categoryName = String(body.category || body.subject || '未分组').trim().slice(0, 18) || '未分组';
      if (categoryName !== '未分组') ensureLocalCategory(s, uid, categoryName, body.categoryColor);

      const isReview = body.taskType === 'review';
      const mistakeKind = isReview
        ? (body.mistakeKind === 'wrong_question' ? 'wrong_question' : 'knowledge_point')
        : '';
      const isWrongQ = isReview && mistakeKind === 'wrong_question';
      const taskDate = isValidDateISO(body.date) ? body.date : (isReview ? tomorrowKey() : today);
      const cleanReviewDates = isReview && !isWrongQ && Array.isArray(body.reviewDates)
        ? Array.from(new Set(body.reviewDates.filter((d) => isValidDateISO(d)))).sort()
        : [];
      const task = {
        id: genId('t'),
        userId: uid,
        title,
        category: categoryName,
        subject: categoryName,
        taskType: isReview ? 'review' : 'normal',
        mistakeKind,
        originDate: isWrongQ ? taskDate : '',
        rolloverCount: 0,
        reviewPreset: isWrongQ ? 'correct_once' : (isReview ? String(body.reviewPreset || 'ebbinghaus').slice(0, 20) : ''),
        reviewDates: isWrongQ ? [taskDate] : (isReview ? (cleanReviewDates.length ? cleanReviewDates : [taskDate]) : []),
        mistakeNote: isReview ? String(body.mistakeNote || '').trim().slice(0, 400) : '',
        mistakeReason: isReview ? String(body.mistakeReason || '').trim().slice(0, 24) : '',
        mastery: isWrongQ ? '' : (isReview && MASTERY_LEVELS[body.mastery] ? body.mastery : (isReview ? 'weak' : '')),
        reviewCount: isReview ? Math.max(0, Number(body.reviewCount) || 0) : 0,
        lastReviewedAt: isReview ? (Number(body.lastReviewedAt) || Date.now()) : 0,
        durationMin: Math.min(360, Math.max(5, Number(body.durationMin) || 30)),
        repeatDaily: isReview ? false : Boolean(body.repeatDaily),
        date: taskDate,
        completedDates: [],
        createdAt: Date.now()
      };
      s.tasks.unshift(task);
      saveLocalStore(s);
      return { task };
    }

    const tMatch = path.match(/^\/api\/tasks\/([^/]+)$/);
    if (tMatch && method === 'PATCH') {
      const task = s.tasks.find((t) => t.id === tMatch[1]);
      if (!task) throw new Error('任务不存在');

      if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim().slice(0, 60);
      if (typeof body.category === 'string' && body.category.trim()) {
        const cat = body.category.trim().slice(0, 18);
        task.category = cat;
        task.subject = cat;
        if (cat !== '未分组') ensureLocalCategory(s, task.userId, cat);
      }
      if (typeof body.durationMin === 'number' && body.durationMin >= 5) {
        task.durationMin = Math.min(360, Math.round(body.durationMin));
      }
      if (typeof body.repeatDaily === 'boolean') task.repeatDaily = body.repeatDaily;
      if (isValidDateISO(body.scheduledDate)) task.date = body.scheduledDate;
      if (body.taskType === 'review' || body.taskType === 'normal') {
        task.taskType = body.taskType;
        if (task.taskType === 'normal') {
          task.mistakeKind = '';
          task.originDate = '';
          task.rolloverCount = 0;
          task.reviewDates = [];
          task.reviewPreset = '';
          task.mistakeNote = '';
          task.mistakeReason = '';
          task.mastery = '';
        } else {
          task.repeatDaily = false;
        }
      }
      if (task.taskType === 'review' && (body.mistakeKind === 'wrong_question' || body.mistakeKind === 'knowledge_point')) {
        task.mistakeKind = body.mistakeKind;
        if (task.mistakeKind === 'wrong_question') {
          task.reviewPreset = 'correct_once';
          task.reviewDates = [task.date];
          task.mastery = '';
          if (!isValidDateISO(task.originDate)) task.originDate = task.date;
        } else {
          task.originDate = '';
          task.rolloverCount = 0;
          if (!MASTERY_LEVELS[task.mastery]) task.mastery = 'weak';
        }
      }
      if (typeof body.reviewPreset === 'string' && !isWrongQuestionTask(task)) task.reviewPreset = body.reviewPreset.slice(0, 20);
      if (Array.isArray(body.reviewDates)) {
        const cleanDates = Array.from(new Set(body.reviewDates.filter((d) => isValidDateISO(d)))).sort();
        task.reviewDates = isWrongQuestionTask(task) ? [task.date] : cleanDates;
      }
      if (typeof body.mistakeNote === 'string') task.mistakeNote = body.mistakeNote.trim().slice(0, 400);
      if (typeof body.mistakeReason === 'string') task.mistakeReason = body.mistakeReason.trim().slice(0, 24);
      if (!isWrongQuestionTask(task) && (body.mastery === '' || MASTERY_LEVELS[body.mastery])) task.mastery = body.mastery;
      if (typeof body.reviewCount === 'number' && body.reviewCount >= 0) task.reviewCount = Math.round(body.reviewCount);
      if (typeof body.lastReviewedAt === 'number' && body.lastReviewedAt > 0) task.lastReviewedAt = body.lastReviewedAt;
      if (body.bumpReview === true) {
        task.reviewCount = (Number(task.reviewCount) || 0) + 1;
        task.lastReviewedAt = Date.now();
      }

      // Wrong-question mode: checking it off completes correction & automatically removes the task!
      if (body.done === true && isWrongQuestionTask(task)) {
        const removed = JSON.parse(JSON.stringify(task));
        const idx = s.tasks.findIndex((t) => t.id === task.id);
        if (idx !== -1) s.tasks.splice(idx, 1);
        const u = s.users.find((x) => x.id === task.userId);
        for (const g of s.groups.filter((gr) => gr.memberIds.includes(task.userId))) {
          s.feeds.push({
            id: genId('f'),
            groupId: g.id,
            userId: task.userId,
            type: 'checkin',
            text: `完成错题订正「${task.category} · ${task.title}」`,
            createdAt: Date.now(),
            likedBy: []
          });
        }
        const toastMsg = `${u ? u.name : '成员'} 完成了错题订正：${task.title.slice(0, 14)}`;
        saveLocalStore(s, toastMsg);
        return { ok: true, autoDeleted: true, removed };
      }

      const targetDate = isValidDateISO(body.date) ? body.date : today;
      if (!Array.isArray(task.completedDates)) task.completedDates = [];
      const prev = task.completedDates.includes(targetDate);
      if (typeof body.done === 'boolean') {
        if (body.done && !prev) task.completedDates.push(targetDate);
        if (!body.done && prev) task.completedDates = task.completedDates.filter((d) => d !== targetDate);
      }

      let toastMsg = null;
      if (!prev && body.done === true && targetDate === today) {
        const u = s.users.find((x) => x.id === task.userId);
        const st = getDayStats(s.tasks.filter((t) => t.userId === task.userId), today);
        for (const g of s.groups.filter((gr) => gr.memberIds.includes(task.userId))) {
          const text = st.done === st.total && st.total > 0
            ? `完成了今日全部 ${st.total} 项学习任务，达成率 100%`
            : `打卡「${task.category} · ${task.title}」`;
          s.feeds.push({ id: genId('f'), groupId: g.id, userId: task.userId, type: 'checkin', text, createdAt: Date.now(), likedBy: [] });
        }
        toastMsg = `${u ? u.name : '成员'} 刚刚完成打卡：${task.title.slice(0, 14)}`;
      }
      saveLocalStore(s, toastMsg);
      return { task };
    }

    if (tMatch && method === 'DELETE') {
      const idx = s.tasks.findIndex((t) => t.id === tMatch[1]);
      let removed = null;
      if (idx !== -1) [removed] = s.tasks.splice(idx, 1);
      saveLocalStore(s);
      return { ok: true, removed };
    }

    // Exams CRUD
    if (method === 'POST' && path === '/api/exams') {
      const uid = body.userId || state.userId;
      if (body.pinned !== false) for (const e of s.exams) if (e.userId === uid) e.pinned = false;
      const exam = {
        id: genId('ex'), userId: uid, name: String(body.name || '').trim().slice(0, 30),
        tag: String(body.tag || '核心目标').trim().slice(0, 12),
        startDate: today, targetDate: body.targetDate, color: body.color || '#0071E3',
        pinned: body.pinned !== false
      };
      s.exams.push(exam);
      saveLocalStore(s);
      return { exam };
    }

    const eMatch = path.match(/^\/api\/exams\/([^/]+)$/);
    if (eMatch && method === 'PATCH') {
      const ex = s.exams.find((e) => e.id === eMatch[1]);
      if (!ex) throw new Error('目标不存在');
      if (typeof body.name === 'string' && body.name.trim()) ex.name = body.name.trim().slice(0, 30);
      if (typeof body.tag === 'string' && body.tag.trim()) ex.tag = body.tag.trim().slice(0, 12);
      if (isValidDateISO(body.targetDate)) ex.targetDate = body.targetDate;
      if (typeof body.color === 'string' && body.color) ex.color = body.color;
      if (body.pinned === true) {
        for (const e of s.exams) if (e.userId === ex.userId) e.pinned = false;
        ex.pinned = true;
      }
      saveLocalStore(s);
      return { exam: ex };
    }

    if (eMatch && method === 'DELETE') {
      const idx = s.exams.findIndex((e) => e.id === eMatch[1]);
      if (idx !== -1) {
        const [rem] = s.exams.splice(idx, 1);
        if (rem.pinned) {
          const next = s.exams.find((e) => e.userId === rem.userId);
          if (next) next.pinned = true;
        }
      }
      saveLocalStore(s);
      return { ok: true };
    }

    // Focus
    if (method === 'POST' && path === '/api/focus/complete') {
      const u = s.users.find((x) => x.id === (body.userId || state.userId));
      if (u) {
        const mins = Math.min(240, Math.max(1, Number(body.minutes) || 25));
        u.focusMinutesToday = (u.focusMinutesToday || 0) + mins;
        for (const g of s.groups.filter((gr) => gr.memberIds.includes(u.id))) {
          s.feeds.push({ id: genId('f'), groupId: g.id, userId: u.id, type: 'focus', text: `完成了 ${mins} 分钟沉浸专注「${body.label || '专注学习'}」`, createdAt: Date.now(), likedBy: [] });
        }
      }
      saveLocalStore(s);
      return { ok: true };
    }

    // Groups (Instant Conflict-Free Merge-Push + Event-Driven Realtime Broadcast)
    if (method === 'POST' && path === '/api/groups') {
      const ownerId = body.userId || state.userId;
      let inviteCode = genInviteCode();
      while (s.groups.some((g) => g.inviteCode === inviteCode)) inviteCode = genInviteCode();
      const mySnap = buildMyMemberSnapshot(s, ownerId);
      const group = {
        id: genId('g'), name: String(body.name || '').trim().slice(0, 24), inviteCode,
        examName: String(body.examName || '共同备考目标').trim().slice(0, 24),
        targetDate: body.targetDate || addDaysStr(60),
        notice: String(body.notice || '每天按计划完成打卡，互相监督。').trim().slice(0, 60),
        ownerId, memberIds: [ownerId],
        memberSnapshots: mySnap ? { [ownerId]: mySnap } : {},
        createdAt: Date.now()
      };
      s.groups.push(group);
      s.feeds.push({ id: genId('f'), groupId: group.id, userId: ownerId, type: 'join', text: `创建了学习小组「${group.name}」，邀请码 ${inviteCode}`, createdAt: Date.now(), likedBy: [] });
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
      if (state.mode === 'supabase' && navigator.onLine) {
        await mergeAndPushGroupToSupabase(group.id, ownerId).catch(() => {});
      }
      return { group };
    }

    if (method === 'POST' && path === '/api/groups/join') {
      const uid = body.userId || state.userId;
      const code = String(body.inviteCode || '').trim().toUpperCase();
      let grp = null;

      // Always prefer live cloud group by invite_code first so peers share the EXACT same canonical group ID!
      if (state.mode === 'supabase' && navigator.onLine && code) {
        const remote = await sbFetch(`shixu_groups?invite_code=eq.${encodeURIComponent(code)}&select=*`).catch(() => []);
        if (remote && remote.length) {
          grp = applyRemoteGroupRowToStore(s, remote[0], uid);
        }
      }
      if (!grp) grp = s.groups.find((g) => g.inviteCode === code);

      if (!grp && body.sharedGroup && body.sharedGroup.name) {
        const mySnap = buildMyMemberSnapshot(s, uid);
        grp = {
          id: genId('g'), name: body.sharedGroup.name, inviteCode: code || genInviteCode(),
          examName: body.sharedGroup.examName || '共同备考目标',
          targetDate: body.sharedGroup.targetDate || addDaysStr(60),
          notice: body.sharedGroup.notice || '每天按计划完成打卡。',
          ownerId: uid, memberIds: [uid],
          memberSnapshots: mySnap ? { [uid]: mySnap } : {},
          createdAt: Date.now()
        };
        s.groups.push(grp);
        s.feeds.push({ id: genId('f'), groupId: grp.id, userId: uid, type: 'join', text: `通过邀请链接加入了「${grp.name}」`, createdAt: Date.now(), likedBy: [] });
        memoryVaultFallback = s;
        safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
        idbSet('vault', s);
        if (state.mode === 'supabase' && navigator.onLine) {
          const u = s.users.find((x) => x.id === uid);
          await mergeAndPushGroupToSupabase(grp.id, uid, { broadcastPreview: `${u ? u.name : '新成员'} 加入了小组` }).catch(() => {});
        }
        return { group: grp };
      }
      if (!grp) throw new Error('未找到该邀请码对应的学习小组，请确认邀请码');
      const u = s.users.find((x) => x.id === uid);
      if (!grp.memberIds.includes(uid)) {
        grp.memberIds.push(uid);
        s.feeds.push({ id: genId('f'), groupId: grp.id, userId: uid, type: 'join', text: `加入小组，共同冲刺「${grp.examName}」`, createdAt: Date.now(), likedBy: [] });
      }
      const mySnap = buildMyMemberSnapshot(s, uid);
      if (mySnap) grp.memberSnapshots = { ...(grp.memberSnapshots || {}), [uid]: mySnap };
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
      if (state.mode === 'supabase' && navigator.onLine) {
        await mergeAndPushGroupToSupabase(grp.id, uid, { broadcastPreview: `${u ? u.name : '新成员'} 加入了小组` }).catch(() => {});
      }
      return { group: grp };
    }

    const gfMatch = path.match(/^\/api\/groups\/([^/]+)\/feed$/);
    if (gfMatch && method === 'POST') {
      const text = String(body.text || '').trim().slice(0, 100);
      if (!text) throw new Error('请输入动态内容');
      const uid = body.userId || state.userId;
      const u = s.users.find((x) => x.id === uid);
      s.feeds.push({ id: genId('f'), groupId: gfMatch[1], userId: uid, type: 'note', text, createdAt: Date.now(), likedBy: [] });
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
      if (bc) bc.postMessage({ type: 'sync', toastMsg: `${u ? u.name : '成员'}：${text}`, fromUserId: uid });
      if (state.mode === 'supabase' && navigator.onLine) {
        await mergeAndPushGroupToSupabase(gfMatch[1], uid, { broadcastPreview: `${u ? u.name : '组员'}：${text.slice(0, 26)}` }).catch(() => {});
      }
      return { ok: true };
    }

    const glMatch = path.match(/^\/api\/groups\/([^/]+)\/leave$/);
    if (glMatch && method === 'POST') {
      const uid = body.userId || state.userId;
      const grp = s.groups.find((g) => g.id === glMatch[1]);
      if (grp) {
        grp.memberIds = grp.memberIds.filter((id) => id !== uid);
        if (grp.memberIds.length === 0) s.groups = s.groups.filter((g) => g.id !== grp.id);
        memoryVaultFallback = s;
        safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
        idbSet('vault', s);
        if (state.mode === 'supabase' && navigator.onLine) {
          await mergeAndPushGroupToSupabase(glMatch[1], '', { leaveUserId: uid }).catch(() => {});
        }
      }
      return { ok: true };
    }

    const nMatch = path.match(/^\/api\/groups\/([^/]+)\/nudge$/);
    if (nMatch && method === 'POST') {
      const grp = s.groups.find((g) => g.id === nMatch[1]);
      const fromUser = s.users.find((u) => u.id === body.fromUserId);
      const toUser = s.users.find((u) => u.id === body.toUserId)
        || (grp && grp.memberSnapshots && grp.memberSnapshots[body.toUserId])
        || { name: '组员' };
      if (!fromUser) throw new Error('成员不存在');
      const kind = body.kind === 'cheer' ? 'cheer' : 'nudge';
      const p = getPack();
      const text = kind === 'cheer' ? p.cheerText(toUser.name) : p.nudgeText(toUser.name);
      s.feeds.push({ id: genId('f'), groupId: nMatch[1], userId: fromUser.id, type: kind, text, createdAt: Date.now(), likedBy: [] });
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
      if (bc) bc.postMessage({ type: 'sync', toastMsg: `${fromUser.name}：${text}`, fromUserId: fromUser.id });
      if (state.mode === 'supabase' && navigator.onLine) {
        await mergeAndPushGroupToSupabase(nMatch[1], fromUser.id, { broadcastPreview: `${fromUser.name}：${text.slice(0, 26)}` }).catch(() => {});
      }
      return { ok: true };
    }

    const lMatch = path.match(/^\/api\/feeds\/([^/]+)\/like$/);
    if (lMatch && method === 'POST') {
      const f = s.feeds.find((x) => x.id === lMatch[1]);
      if (f) {
        const uid = body.userId || state.userId;
        if (!Array.isArray(f.likedBy)) f.likedBy = [];
        const i = f.likedBy.indexOf(uid);
        if (i === -1) f.likedBy.push(uid);
        else f.likedBy.splice(i, 1);
        memoryVaultFallback = s;
        safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
        idbSet('vault', s);
        if (state.mode === 'supabase' && navigator.onLine && f.groupId) {
          mergeAndPushGroupToSupabase(f.groupId, uid).catch(() => {});
        }
      }
      return { ok: true };
    }

    const uMatch = path.match(/^\/api\/users\/([^/]+)$/);
    if (uMatch && method === 'PATCH') {
      const target = s.users.find((u) => u.id === uMatch[1]);
      if (!target) throw new Error('账户不存在');
      if (typeof body.name === 'string') {
        const cleanName = body.name.trim().slice(0, 16);
        if (!cleanName) throw new Error('显示昵称不能为空');
        target.name = cleanName;
      }
      if (typeof body.avatar === 'string') {
        const cleanAvatar = Array.from(body.avatar.trim()).slice(0, 2).join('');
        target.avatar = cleanAvatar || target.name.slice(0, 1).toUpperCase();
      }
      if (typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color.trim())) {
        target.color = body.color.trim();
      }
      if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
        if (body.newPassword.length < 4) throw new Error('新密码至少需要 4 位');
        target.passwordHash = await hashPassword(target.account, body.newPassword);
      }
      // Refresh this user's snapshot across all joined groups
      const mySnap = buildMyMemberSnapshot(s, target.id);
      if (mySnap) {
        for (const g of s.groups.filter((gr) => gr.memberIds.includes(target.id))) {
          g.memberSnapshots = { ...(g.memberSnapshots || {}), [target.id]: mySnap };
        }
      }
      memoryVaultFallback = s;
      safeStorageSet(PERMANENT_VAULT_KEY, JSON.stringify(s));
      idbSet('vault', s);
      if (bc) bc.postMessage({ type: 'sync', fromUserId: target.id });
      if (state.mode === 'supabase') {
        markCloudDirty(Date.now());
        if (navigator.onLine) {
          pushAccountToSupabase(s, target.id)
            .then((ts) => { if (ts) clearCloudDirty(ts); })
            .then(() => pushUserGroupsToSupabase(s, target.id))
            .catch(() => {});
        }
      }
      const { passwordHash, ...safeUser } = target;
      return { user: safeUser };
    }

    return { ok: true };
  }

  async function api(path, options = {}) {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};
    if (state.mode !== 'server') return localApi(path, method, body);
    const res = await fetch(`.${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const text = await res.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch { payload = { raw: text }; }
    if (!res.ok) throw new Error(payload.error || '请求失败');
    return payload;
  }

  function syncThemeMeta() {
    const p = getPack();
    const isDark = state.theme === 'dark';
    const metaTheme = document.getElementById('meta-theme-color');
    const metaStatus = document.getElementById('meta-status-bar');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? p.darkMeta : p.lightMeta);
    if (metaStatus) metaStatus.setAttribute('content', isDark ? 'black-translucent' : 'default');
  }

  function applyTheme(mode) {
    const nextMode = ['light', 'dark', 'auto'].includes(mode) ? mode : 'auto';
    saveUserPrefs({ themeMode: nextMode });
    if (nextMode === 'light' || nextMode === 'dark') {
      safeStorageSet('shixu_theme', nextMode);
    } else {
      safeStorageRemove('shixu_theme');
    }
    const effective = resolveEffectiveTheme(nextMode);
    state.theme = effective;
    document.documentElement.setAttribute('data-theme', effective);
    syncThemeMeta();
    const sunEl = document.getElementById('theme-icon-sun');
    const moonEl = document.getElementById('theme-icon-moon');
    if (sunEl) sunEl.classList.toggle('hidden', effective === 'dark');
    if (moonEl) moonEl.classList.toggle('hidden', effective !== 'dark');
  }

  if (window.matchMedia) {
    try {
      const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
      const onSystemThemeChange = () => {
        if (state.prefs.themeMode === 'auto') {
          applyTheme('auto');
          if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
        }
      };
      if (typeof darkMq.addEventListener === 'function') darkMq.addEventListener('change', onSystemThemeChange);
    } catch {}
  }

  function applyStylePack(packId) {
    const id = STYLE_PACKS[packId] ? packId : 'apple';
    state.stylePack = id;
    safeStorageSet('shixu_style_pack', id);
    idbSet('stylePack', id);
    document.documentElement.setAttribute('data-style', id);
    syncThemeMeta();
    if (id === 'xianxia') getXianxiaSwordImage();

    const p = getPack();
    const tabMap = { today: 'tab-btn-today', mistakes: 'tab-btn-mistakes', groups: 'tab-btn-groups', exams: 'tab-btn-exams', desktop: 'tab-btn-desktop' };
    for (const [key, domId] of Object.entries(tabMap)) {
      const lbl = document.querySelector(`#${domId} .tab-label`);
      if (lbl && p.tabs[key]) lbl.textContent = p.tabs[key];
    }
    if (!state.focus.running) {
      const defaults = Object.values(STYLE_PACKS).map((x) => x.focusDefaultLabel);
      if (defaults.includes(state.focus.label)) state.focus.label = p.focusDefaultLabel;
    }
  }

  // =========================================================================
  // Scheme A: Apple Intelligence Aurora Entrance Animation (60fps GPU-Only)
  // =========================================================================

  let introTimers = [];
  let introRafId = null;
  let introCleanupFn = null;
  let xianxiaSwordImgCache = null;

  function getXianxiaSwordImage() {
    if (!xianxiaSwordImgCache) {
      const img = new Image();
      img.decoding = 'async';
      img.src = './assets/xianxia-sword.webp';
      xianxiaSwordImgCache = img;
    }
    return xianxiaSwordImgCache;
  }

  function cleanupIntroAnimation() {
    introTimers.forEach((id) => clearTimeout(id));
    introTimers = [];
    if (introRafId) {
      cancelAnimationFrame(introRafId);
      introRafId = null;
    }
    if (typeof introCleanupFn === 'function') {
      try { introCleanupFn(); } catch {}
      introCleanupFn = null;
    }
    const prev = document.getElementById('apple-intro-overlay');
    if (prev) prev.remove();
  }

  function playXianxiaAnimeSwordIntro({ user, subText, pillText, promptText, exitMode, autoDelayMs, reduced }) {
    const realm = getXianxiaRealm(user.streak || 0);
    const swordImg = getXianxiaSwordImage();

    const overlay = document.createElement('div');
    overlay.id = 'apple-intro-overlay';
    overlay.className = 'apple-intro-overlay is-themed-intro is-xianxia-anime';
    overlay.dataset.introStyle = 'themed';
    overlay.dataset.introTheme = 'xianxia';
    overlay.dataset.exitMode = exitMode;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `欢迎回来，道友 ${user.name}`);

    const showAutoBar = exitMode === 'timed' || exitMode === 'default';
    overlay.innerHTML = `
      <canvas class="ti-xa-canvas" id="ti-xa-canvas" aria-hidden="true"></canvas>
      <div class="ti-xa-copy">
        <div class="ti-xa-kicker">
          <span class="ti-xa-seal">剑</span>
          <span class="ti-xa-realm">时序仙途 · ${esc(realm)}</span>
        </div>
        <h2 class="ti-xa-title">时序</h2>
        <div class="ti-xa-user">道友 ${esc(user.name)}</div>
        <div class="ti-xa-rule"></div>
        <div class="ti-xa-sub">${esc(subText)}</div>
        <div class="ti-xa-pill tabular">${esc(pillText)}</div>
      </div>
      <div class="ti-xa-hint">
        <div class="ti-xa-hint-pill">
          <span class="ti-xa-pulse-dot"></span>
          <span>${esc(promptText)}</span>
        </div>
        ${showAutoBar ? '<div class="ti-xa-autobar"><div class="ti-xa-autobar-fill" id="ti-xa-autobar-fill"></div></div>' : ''}
      </div>
    `;

    viewContainer.classList.remove('is-intro-settled');
    viewContainer.classList.add('is-intro-underlay');
    document.body.appendChild(overlay);

    const cv = overlay.querySelector('#ti-xa-canvas');
    const ctx = cv ? cv.getContext('2d', { alpha: true }) : null;
    const autoBarFill = overlay.querySelector('#ti-xa-autobar-fill');

    // Reduced-motion accessibility fallback: gentle fade
    if (!cv || !ctx || reduced) {
      let done = false;
      const finishReduced = () => {
        if (done) return;
        done = true;
        overlay.style.transition = 'opacity 360ms ease';
        overlay.style.opacity = '0';
        viewContainer.classList.remove('is-intro-underlay');
        viewContainer.classList.add('is-intro-settled');
        introTimers.push(setTimeout(() => {
          cleanupIntroAnimation();
          viewContainer.classList.remove('is-intro-settled');
        }, 380));
      };
      overlay.addEventListener('click', finishReduced);
      if (exitMode !== 'hold') introTimers.push(setTimeout(finishReduced, autoDelayMs));
      return;
    }

    // Offscreen volumetric mist veil, specular blade glint & pre-rendered soft cloud/eraser sprites
    const veilCanvas = document.createElement('canvas');
    const veilCtx = veilCanvas.getContext('2d');
    const glintCanvas = document.createElement('canvas');
    const glintCtx = glintCanvas.getContext('2d');
    const cloudSprites = [];
    const cloudConfigs = [
      { r: 165, g: 192, b: 186, lobes: 7 },
      { r: 122, g: 158, b: 154, lobes: 6 },
      { r: 205, g: 220, b: 215, lobes: 8 },
      { r: 44,  g: 74,  b: 76,  lobes: 6 }
    ];
    cloudConfigs.forEach((cfg, idx) => {
      const c = document.createElement('canvas');
      const sz = 256;
      c.width = sz; c.height = sz;
      const g = c.getContext('2d');
      for (let i = 0; i < cfg.lobes; i++) {
        const ang = (i / cfg.lobes) * Math.PI * 2 + idx * 0.7;
        const dist = i === 0 ? 0 : 28 + ((i * 23 + idx * 17) % 34);
        const cx = sz * 0.5 + Math.cos(ang) * dist;
        const cy = sz * 0.5 + Math.sin(ang) * dist * 0.65;
        const rad = 64 + ((i * 19 + idx * 11) % 36);
        const grad = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
        grad.addColorStop(0, `rgba(${cfg.r},${cfg.g},${cfg.b},0.32)`);
        grad.addColorStop(0.5, `rgba(${cfg.r},${cfg.g},${cfg.b},0.13)`);
        grad.addColorStop(1, `rgba(${cfg.r},${cfg.g},${cfg.b},0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(cx, cy, rad, 0, Math.PI * 2);
        g.fill();
      }
      cloudSprites.push(c);
    });

    // Safari/WebKit-native soft radial cloud eraser (mathematically seamless volumetric mist opening)
    const eraserSprite = document.createElement('canvas');
    {
      const sz = 160;
      eraserSprite.width = sz; eraserSprite.height = sz;
      const g = eraserSprite.getContext('2d');
      const rg = g.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.02, sz * 0.5, sz * 0.5, sz * 0.5);
      rg.addColorStop(0, 'rgba(0,0,0,1)');
      rg.addColorStop(0.38, 'rgba(0,0,0,1)');
      rg.addColorStop(0.68, 'rgba(0,0,0,0.48)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, sz, sz);
    }

    let W = window.innerWidth || 390;
    let H = window.innerHeight || 844;
    let dpr = Math.min(window.devicePixelRatio || 2, 2);
    let dustMotes = [];
    let cloudPuffs = [];
    const mistRipParticles = [];
    const swordTrail = [];

    function initEntities() {
      dustMotes = [];
      for (let i = 0; i < 32; i++) {
        dustMotes.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.9 + Math.random() * 1.9,
          vx: (Math.random() - 0.5) * 8,
          vy: -5 - Math.random() * 11,
          a: 0.16 + Math.random() * 0.42,
          warm: Math.random() > 0.65,
          ph: Math.random() * Math.PI * 2
        });
      }
      cloudPuffs = [];
      for (let i = 0; i < 22; i++) {
        const layer = i < 8 ? 0 : (i < 16 ? 1 : 2);
        cloudPuffs.push({
          layer,
          sprite: (i + layer) % cloudSprites.length,
          x: (i / 22) * (W + 260) - 130 + (Math.random() - 0.5) * 60,
          y: layer === 0 ? H * (0.28 + Math.random() * 0.42)
            : layer === 1 ? H * (0.14 + Math.random() * 0.72)
            : H * (0.54 + Math.random() * 0.36),
          sx: (layer === 2 ? 1.55 : 2.05) + Math.random() * 1.25,
          sy: (layer === 2 ? 0.85 : 1.05) + Math.random() * 0.55,
          speed: (layer === 0 ? 7 : layer === 1 ? 14 : 21) * (i % 2 === 0 ? 1 : -0.65),
          alpha: layer === 0 ? 0.46 : layer === 1 ? 0.64 : 0.44
        });
      }
    }

    function resize() {
      W = window.innerWidth || 390;
      H = window.innerHeight || 844;
      dpr = Math.min(window.devicePixelRatio || 2, 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      veilCanvas.width = Math.round(W * dpr);
      veilCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      veilCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initEntities();
    }
    resize();

    const onResize = () => resize();
    let pointerX = 0, pointerY = 0, smoothPX = 0, smoothPY = 0;
    const onPointerMove = (e) => {
      pointerX = (e.clientX / Math.max(1, W) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, H) - 0.5) * 2;
    };
    window.addEventListener('resize', onResize, { passive: true });
    overlay.addEventListener('pointermove', onPointerMove, { passive: true });
    introCleanupFn = () => {
      window.removeEventListener('resize', onResize);
      overlay.removeEventListener('pointermove', onPointerMove);
    };

    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInCubic = (t) => t * t * t;
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOutExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

    // Upper-Right to Lower-Right sword cleave trajectory (贯穿划破迷雾)
    function cutXAtY(y) {
      const ny = y / H;
      const startFrac = W > 560 ? 0.78 : 0.84;
      const spanFrac = W > 560 ? 0.16 : 0.21;
      return W * (startFrac - spanFrac * ny) + Math.sin(ny * Math.PI) * 10;
    }

    function spawnSlashSpray(x, y, vx, vy, count) {
      for (let i = 0; i < count; i++) {
        const side = Math.random() > 0.35 ? -1 : 1;
        const spd = 45 + Math.random() * 190;
        mistRipParticles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 26,
          vx: side * spd + vx * 0.08,
          vy: (Math.random() - 0.5) * 70 + vy * 0.14,
          r: 3 + Math.random() * 14,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.50,
          isInk: Math.random() < 0.26,
          isGold: Math.random() < 0.14
        });
      }
    }

    function drawMountainRidge(g, baseY, amp, freq, seed, color) {
      g.beginPath();
      g.moveTo(-20, H + 10);
      for (let x = -20; x <= W + 20; x += 16) {
        const y = baseY
          - Math.sin(x * freq + seed) * amp * 0.62
          - Math.sin(x * freq * 2.3 + seed * 1.7) * amp * 0.26
          - Math.cos(x * freq * 0.45 + seed * 0.5) * amp * 0.34;
        g.lineTo(x, y);
      }
      g.lineTo(W + 20, H + 10);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }

    function drawInkWorld(g, t, px, py) {
      const sky = g.createLinearGradient(0, 0, W * 0.3, H);
      sky.addColorStop(0, '#091517');
      sky.addColorStop(0.36, '#12272A');
      sky.addColorStop(0.72, '#1E3C3C');
      sky.addColorStop(1, '#102122');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);

      const moonX = W * 0.72 + px * 10;
      const moonY = H * 0.24 + py * 8;
      const glow = g.createRadialGradient(moonX, moonY, 8, moonX, moonY, W * 0.65);
      glow.addColorStop(0, 'rgba(218, 236, 226, 0.30)');
      glow.addColorStop(0.32, 'rgba(130, 184, 174, 0.14)');
      glow.addColorStop(0.7, 'rgba(42, 86, 86, 0.05)');
      glow.addColorStop(1, 'rgba(10, 22, 24, 0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);

      // Silky feathered diagonal god-rays (晨曦透雾)
      g.save();
      g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const rx = W * (0.38 + i * 0.24) + Math.sin(t * 0.35 + i) * 14 + px * 8;
        const rw = 90 + i * 32;
        g.save();
        g.translate(rx, -20);
        g.rotate(0.20);
        const rg = g.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
        rg.addColorStop(0, 'rgba(204, 234, 224, 0)');
        rg.addColorStop(0.5, 'rgba(204, 234, 224, 0.085)');
        rg.addColorStop(1, 'rgba(204, 234, 224, 0)');
        g.fillStyle = rg;
        g.fillRect(-rw * 0.5, 0, rw, H * 0.78);
        g.restore();
      }
      g.restore();

      drawMountainRidge(g, H * 0.62 + py * 6, 48, 0.0085, 1.2 + px * 0.04, 'rgba(26, 52, 54, 0.72)');
      drawMountainRidge(g, H * 0.73 + py * 12, 62, 0.011, 3.8 + px * 0.08, 'rgba(15, 34, 36, 0.84)');
      drawMountainRidge(g, H * 0.86 + py * 16, 44, 0.014, 6.2 + px * 0.12, 'rgba(9, 20, 22, 0.92)');
    }

    function drawCloudLayer(g, layerIdx, dt, px, py, driftBoost) {
      for (const p of cloudPuffs) {
        if (p.layer !== layerIdx) continue;
        p.x += p.speed * dt * (1 + driftBoost);
        if (p.x > W + 240) p.x = -240;
        if (p.x < -240) p.x = W + 240;
        const sp = cloudSprites[p.sprite];
        const w = 195 * p.sx;
        const h = 142 * p.sy;
        const par = (layerIdx + 1) * 7;
        g.save();
        g.globalAlpha = p.alpha;
        g.drawImage(sp, p.x - w * 0.5 + px * par, p.y - h * 0.5 + py * par * 0.5, w, h);
        g.restore();
      }
    }

    function drawAnimeSword(targetCtx, cx, cy, heightPx, rotRad, scaleX, alpha, glintProgress, auraStrength, shadowAlpha) {
      if (!swordImg.complete || !swordImg.naturalWidth) return;
      const aspect = swordImg.naturalWidth / swordImg.naturalHeight;
      const sw = heightPx * aspect;
      const sh = heightPx;

      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.rotate(rotRad);
      targetCtx.scale(scaleX, 1);
      targetCtx.globalAlpha = alpha;

      if (auraStrength > 0.01) {
        const aura = targetCtx.createRadialGradient(0, -sh * 0.14, 2, 0, -sh * 0.14, sw * 2.2);
        aura.addColorStop(0, `rgba(176, 232, 214, ${0.22 * auraStrength})`);
        aura.addColorStop(0.45, `rgba(110, 178, 166, ${0.09 * auraStrength})`);
        aura.addColorStop(1, 'rgba(110, 178, 166, 0)');
        targetCtx.fillStyle = aura;
        targetCtx.beginPath();
        targetCtx.ellipse(0, -sh * 0.08, sw * 1.9, sh * 0.46, 0, 0, Math.PI * 2);
        targetCtx.fill();
      }

      if (shadowAlpha > 0) {
        targetCtx.shadowColor = `rgba(4, 12, 14, ${shadowAlpha})`;
        targetCtx.shadowBlur = 18;
        targetCtx.shadowOffsetX = -6;
        targetCtx.shadowOffsetY = 10;
      }

      targetCtx.drawImage(swordImg, -sw * 0.5, -sh * 0.5, sw, sh);
      targetCtx.shadowColor = 'transparent';
      targetCtx.shadowBlur = 0;

      if (glintProgress >= 0 && glintProgress <= 1) {
        const gw = Math.max(4, Math.ceil(sw));
        const gh = Math.max(4, Math.ceil(sh));
        if (glintCanvas.width !== gw || glintCanvas.height !== gh) {
          glintCanvas.width = gw;
          glintCanvas.height = gh;
        }
        glintCtx.clearRect(0, 0, gw, gh);
        glintCtx.globalCompositeOperation = 'source-over';
        glintCtx.drawImage(swordImg, 0, 0, gw, gh);
        glintCtx.globalCompositeOperation = 'source-in';
        const bandY = gh * (0.72 - glintProgress * 0.88);
        const lg = glintCtx.createLinearGradient(0, bandY - 38, gw, bandY + 38);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.45, 'rgba(225, 252, 245, 0.34)');
        lg.addColorStop(0.5, 'rgba(255, 255, 255, 0.62)');
        lg.addColorStop(0.55, 'rgba(218, 248, 240, 0.28)');
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        glintCtx.fillStyle = lg;
        glintCtx.fillRect(0, 0, gw, gh);

        targetCtx.globalCompositeOperation = 'lighter';
        targetCtx.globalAlpha = alpha * 0.65;
        targetCtx.drawImage(glintCanvas, -sw * 0.5, -sh * 0.5, sw, sh);
      }
      targetCtx.restore();
    }

    let phase = 'idle';
    let animTime = 0;
    let elapsedIdle = 0;
    let slashT = 0;
    let impactTriggered = false;
    let homeRevealed = false;
    let prevPlungeY = -999;

    function getSwordPose(tIdle, tSlash) {
      const hoverXFrac = W > 560 ? 0.68 : 0.74;
      const baseX = W * hoverXFrac + smoothPX * 14;
      const baseY = H * 0.49 + Math.sin(tIdle * 1.65) * 9.5 + smoothPY * 10;
      const baseRot = -0.22 + Math.sin(tIdle * 1.15) * 0.032 + smoothPX * 0.05;
      const baseH = Math.min(H * 0.52, 410);

      if (phase === 'idle') {
        return {
          x: baseX, y: baseY, h: baseH, rot: baseRot,
          scaleX: 1 - Math.abs(Math.sin(tIdle * 0.9)) * 0.045,
          alpha: 1, visible: true,
          aura: 0.85 + Math.sin(tIdle * 2.2) * 0.15,
          plungeProgress: 0
        };
      }
      if (tSlash < 0.12) {
        const p = tSlash / 0.12;
        const vib = Math.sin(tSlash * 150) * (1 - p * 0.3) * 2.6;
        return {
          x: baseX + vib, y: baseY + p * 10, h: baseH * (1 + p * 0.03),
          rot: baseRot - p * 0.12, scaleX: 1, alpha: 1, visible: true,
          aura: 1.0 + p * 0.6, plungeProgress: 0
        };
      }
      if (tSlash < 0.38) {
        const p = easeInCubic((tSlash - 0.12) / 0.26);
        const x = baseX + (W * 0.90 - baseX) * p;
        const y = (baseY + 10) + (-H * 0.34 - (baseY + 10)) * p;
        const rot = (baseRot - 0.12) + (0.36 - (baseRot - 0.12)) * easeOutCubic(p);
        return {
          x, y, h: baseH * (1.03 - p * 0.14), rot,
          scaleX: 1 - p * 0.08,
          alpha: 1 - Math.max(0, (p - 0.78) / 0.22),
          visible: true, aura: 1.3, plungeProgress: 0
        };
      }
      if (tSlash < 0.46) {
        return {
          x: W * 0.88, y: -H * 0.26, h: baseH * 1.12, rot: Math.PI + 0.24,
          scaleX: 1, alpha: 0, visible: false, aura: 1.2, plungeProgress: 0
        };
      }
      if (tSlash < 0.80) {
        const raw = (tSlash - 0.46) / 0.34;
        const p = easeOutCubic(raw);
        const y = -H * 0.24 + (H * 1.48) * p;
        const x = cutXAtY(Math.max(0, Math.min(H, y)));
        return {
          x, y, h: baseH * (1.16 + Math.sin(raw * Math.PI) * 0.08),
          rot: Math.PI + 0.21, scaleX: 1.02,
          alpha: raw > 0.82 ? Math.max(0, 1 - (raw - 0.82) / 0.18) : 1,
          visible: true, aura: 1.35,
          plungeProgress: clamp01((y + H * 0.08) / (H * 1.16))
        };
      }
      return {
        x: cutXAtY(H) - 10, y: H * 1.3, h: baseH, rot: Math.PI + 0.21,
        scaleX: 1, alpha: 0, visible: false, aura: 0, plungeProgress: 1
      };
    }

    function carveMistOpening(g, tSlash, plungeProgress) {
      if (tSlash < 0.46 || plungeProgress <= 0.01) return;
      const maxY = plungeProgress * (H + 40);
      const openElapsed = Math.max(0, tSlash - 0.54);
      const openProg = easeInOutCubic(clamp01(openElapsed / 0.88));

      const leftSweep = W * 1.32 * Math.pow(openProg, 1.04);
      const rightSweep = W * 0.62 * easeOutCubic(openProg);
      const seamHalf = 6 + 14 * Math.sin(Math.min(1, plungeProgress) * Math.PI * 0.5);

      const leftEdgePts = [];
      const rightEdgePts = [];
      for (let y = -24; y <= maxY + 24; y += 22) {
        const cx = cutXAtY(Math.max(0, Math.min(H, y)));
        const lag = (y / H) * 58 * (1 - openProg);
        const wobbleL = Math.cos(y * 0.018 - tSlash * 3.4) * (8 + openProg * 18);
        const wobbleR = Math.sin(y * 0.020 + tSlash * 3.8) * (8 + openProg * 16);
        leftEdgePts.push({ x: cx - seamHalf - Math.max(0, leftSweep - lag) + wobbleL, y });
        rightEdgePts.push({ x: cx + seamHalf + rightSweep + wobbleR, y });
      }

      g.save();
      g.globalCompositeOperation = 'destination-out';
      const stampSize = 112 + openProg * 140;
      if (openProg > 0.04) {
        g.beginPath();
        for (let i = 0; i < rightEdgePts.length; i++) {
          const pt = rightEdgePts[i];
          if (i === 0) g.moveTo(pt.x, pt.y);
          else g.lineTo(pt.x, pt.y);
        }
        for (let i = leftEdgePts.length - 1; i >= 0; i--) {
          g.lineTo(leftEdgePts[i].x, leftEdgePts[i].y);
        }
        g.closePath();
        g.fillStyle = 'rgba(0,0,0,1)';
        g.fill();
      }
      for (let i = 0; i < leftEdgePts.length; i++) {
        const lp = leftEdgePts[i];
        const rp = rightEdgePts[i];
        const szL = stampSize * (0.88 + 0.24 * Math.sin(i * 1.7 + tSlash * 2));
        const szR = stampSize * (0.85 + 0.22 * Math.cos(i * 1.5 - tSlash * 2));
        g.drawImage(eraserSprite, lp.x - szL * 0.5, lp.y - szL * 0.5, szL, szL);
        g.drawImage(eraserSprite, rp.x - szR * 0.5, rp.y - szR * 0.5, szR, szR);
      }
      g.restore();

      if (openProg > 0.03 && openProg < 0.94) {
        const edgeAlpha = Math.sin(openProg * Math.PI) * 0.62;
        g.save();
        g.globalCompositeOperation = 'source-atop';
        for (let i = 0; i < leftEdgePts.length; i += 2) {
          const lp = leftEdgePts[i];
          const rp = rightEdgePts[i];
          g.globalAlpha = edgeAlpha;
          g.drawImage(cloudSprites[i % 2 === 0 ? 2 : 0], lp.x - 105, lp.y - 78, 175, 145);
          if (rp.x < W + 60) {
            g.globalAlpha = edgeAlpha * 0.72;
            g.drawImage(cloudSprites[2], rp.x - 60, rp.y - 72, 160, 135);
          }
        }
        g.restore();
      }
    }

    function drawInkWindSlashWake(targetCtx, tSlash, plungeProgress) {
      if (tSlash < 0.46 || tSlash > 1.02) return;
      const fade = tSlash < 0.72
        ? clamp01((tSlash - 0.46) / 0.14)
        : clamp01(1 - (tSlash - 0.72) / 0.30);
      if (fade <= 0.01) return;

      const tipY = Math.min(H + 30, plungeProgress * (H + 60));
      const tailY = Math.max(-20, tipY - H * 0.78);

      targetCtx.save();
      targetCtx.beginPath();
      for (let y = tailY; y <= tipY; y += 12) {
        const frac = (y - tailY) / Math.max(1, tipY - tailY);
        const halfW = Math.sin(frac * Math.PI) * 13 * fade;
        const x = cutXAtY(y) + halfW;
        if (y === tailY) targetCtx.moveTo(x, y);
        else targetCtx.lineTo(x, y);
      }
      for (let y = tipY; y >= tailY; y -= 12) {
        const frac = (y - tailY) / Math.max(1, tipY - tailY);
        const halfW = Math.sin(frac * Math.PI) * 13 * fade;
        targetCtx.lineTo(cutXAtY(y) - halfW, y);
      }
      targetCtx.closePath();
      const windGrad = targetCtx.createLinearGradient(0, tailY, 0, tipY);
      windGrad.addColorStop(0, 'rgba(180, 214, 208, 0)');
      windGrad.addColorStop(0.55, `rgba(216, 238, 232, ${0.34 * fade})`);
      windGrad.addColorStop(0.88, `rgba(244, 252, 249, ${0.56 * fade})`);
      windGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      targetCtx.fillStyle = windGrad;
      targetCtx.fill();

      targetCtx.beginPath();
      for (let y = tailY; y <= tipY; y += 12) {
        const frac = (y - tailY) / Math.max(1, tipY - tailY);
        const halfW = Math.sin(frac * Math.PI) * 2.6 * fade;
        const x = cutXAtY(y) + halfW;
        if (y === tailY) targetCtx.moveTo(x, y);
        else targetCtx.lineTo(x, y);
      }
      for (let y = tipY; y >= tailY; y -= 12) {
        const frac = (y - tailY) / Math.max(1, tipY - tailY);
        const halfW = Math.sin(frac * Math.PI) * 2.6 * fade;
        targetCtx.lineTo(cutXAtY(y) - halfW, y);
      }
      targetCtx.closePath();
      targetCtx.fillStyle = `rgba(14, 34, 36, ${0.65 * fade})`;
      targetCtx.fill();

      targetCtx.beginPath();
      for (let y = tailY + 24; y <= tipY; y += 12) {
        const x = cutXAtY(y) + 1.5;
        if (y === tailY + 24) targetCtx.moveTo(x, y);
        else targetCtx.lineTo(x, y);
      }
      targetCtx.strokeStyle = `rgba(245, 255, 252, ${0.82 * fade})`;
      targetCtx.lineWidth = 1.25;
      targetCtx.stroke();
      targetCtx.restore();
    }

    let slashStartTs = 0;

    function triggerSlash() {
      if (phase !== 'idle') return;
      phase = 'leaving';
      slashT = 0;
      slashStartTs = performance.now();
      overlay.style.pointerEvents = 'none';
      overlay.classList.add('is-xa-leaving');
      introTimers.forEach((id) => clearTimeout(id));
      introTimers = [];
      // Hard wall-clock safety net so even throttled/background tabs finish cleanly
      introTimers.push(setTimeout(() => {
        if (overlay.parentNode) {
          phase = 'done';
          cleanupIntroAnimation();
          viewContainer.classList.remove('is-intro-underlay');
          viewContainer.classList.remove('is-intro-settled');
        }
      }, 1780));
    }

    let lastTs = performance.now();
    const idleStartTs = lastTs;
    const autoDelaySec = autoDelayMs / 1000;

    function tick(now) {
      if (!overlay.parentNode) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      animTime += dt;

      smoothPX += (pointerX - smoothPX) * Math.min(1, dt * 5.5);
      smoothPY += (pointerY - smoothPY) * Math.min(1, dt * 5.5);

      if (phase === 'idle') {
        elapsedIdle = (now - idleStartTs) / 1000;
        if (exitMode !== 'hold') {
          const prog = clamp01(elapsedIdle / autoDelaySec);
          if (autoBarFill) autoBarFill.style.width = `${prog * 100}%`;
          if (elapsedIdle >= autoDelaySec) triggerSlash();
        }
      } else if (phase === 'leaving') {
        slashT = Math.max(0, (now - slashStartTs) / 1000);
        if (!impactTriggered && slashT >= 0.52) {
          impactTriggered = true;
          if (appShell) {
            appShell.classList.add('is-sword-impact');
            setTimeout(() => appShell.classList.remove('is-sword-impact'), 240);
          }
        }
        if (!homeRevealed && slashT >= 0.62) {
          homeRevealed = true;
          viewContainer.classList.remove('is-intro-underlay');
          viewContainer.classList.add('is-intro-settled');
        }
        if (slashT >= 1.54) {
          phase = 'done';
          cleanupIntroAnimation();
          viewContainer.classList.remove('is-intro-settled');
          return;
        }
      }

      const pose = getSwordPose(animTime, slashT);

      let shakeX = 0, shakeY = 0;
      if (phase === 'leaving' && slashT > 0.50 && slashT < 0.78) {
        const sp = (slashT - 0.50) / 0.28;
        const amp = (1 - sp) * 2.8;
        shakeX = Math.sin(slashT * 92) * amp;
        shakeY = Math.cos(slashT * 78) * amp * 0.7;
      }

      veilCtx.clearRect(0, 0, W, H);
      const mistAlpha = phase === 'leaving' && slashT > 1.18
        ? clamp01(1 - (slashT - 1.18) / 0.34)
        : 1;

      veilCtx.save();
      veilCtx.globalAlpha = mistAlpha;
      drawInkWorld(veilCtx, animTime, smoothPX, smoothPY);
      drawCloudLayer(veilCtx, 0, dt, smoothPX, smoothPY, phase === 'leaving' ? 1.8 : 0);
      drawCloudLayer(veilCtx, 1, dt, smoothPX, smoothPY, phase === 'leaving' ? 2.4 : 0);

      for (const m of dustMotes) {
        m.x += (m.vx + Math.sin(animTime + m.ph) * 4) * dt;
        m.y += m.vy * dt;
        if (m.y < -10) { m.y = H + 10; m.x = Math.random() * W; }
        if (m.x < -10) m.x = W + 10;
        if (m.x > W + 10) m.x = -10;
        const tw = 0.55 + 0.45 * Math.sin(animTime * 2.4 + m.ph);
        veilCtx.fillStyle = m.warm
          ? `rgba(232, 214, 168, ${m.a * tw})`
          : `rgba(186, 232, 222, ${m.a * tw})`;
        veilCtx.beginPath();
        veilCtx.arc(m.x + smoothPX * 10, m.y + smoothPY * 8, m.r, 0, Math.PI * 2);
        veilCtx.fill();
      }
      drawCloudLayer(veilCtx, 2, dt, smoothPX, smoothPY, phase === 'leaving' ? 3.0 : 0);
      veilCtx.restore();

      if (phase === 'leaving') {
        carveMistOpening(veilCtx, slashT, pose.plungeProgress);
      }

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(shakeX, shakeY);
      ctx.drawImage(veilCanvas, 0, 0, W, H);

      if (phase === 'leaving' && slashT < 0.28) {
        const rp = easeOutExpo(slashT / 0.28);
        const rx = W * (W > 560 ? 0.68 : 0.74) + smoothPX * 14;
        const ry = H * 0.49 + 44;
        ctx.save();
        ctx.strokeStyle = `rgba(188, 238, 224, ${(1 - rp) * 0.55})`;
        ctx.lineWidth = 1.4 * (1 - rp) + 0.5;
        ctx.beginPath();
        ctx.arc(rx, ry, 10 + rp * 72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (phase === 'leaving' && pose.visible && ((slashT >= 0.13 && slashT <= 0.37) || (slashT >= 0.46 && slashT <= 0.80))) {
        swordTrail.push({ x: pose.x, y: pose.y, h: pose.h, rot: pose.rot, scaleX: pose.scaleX, life: 0 });
        if (swordTrail.length > 7) swordTrail.shift();
        if (slashT >= 0.46 && slashT <= 0.78 && Math.abs(pose.y - prevPlungeY) > 10) {
          spawnSlashSpray(pose.x, pose.y + pose.h * 0.22, -40, 320, 4);
          prevPlungeY = pose.y;
        }
      } else {
        prevPlungeY = -999;
      }

      if (phase === 'leaving') {
        drawInkWindSlashWake(ctx, slashT, pose.plungeProgress);
      }

      for (let i = swordTrail.length - 1; i >= 0; i--) {
        const tr = swordTrail[i];
        tr.life += dt;
        if (tr.life > 0.15) { swordTrail.splice(i, 1); continue; }
        drawAnimeSword(ctx, tr.x, tr.y, tr.h, tr.rot, tr.scaleX, (1 - tr.life / 0.15) * 0.24, -1, 0, 0);
      }

      if (pose.visible) {
        const glintCycle = (animTime % 3.4) / 0.85;
        const glintP = phase === 'idle'
          ? (glintCycle <= 1 ? glintCycle : -1)
          : (slashT < 0.2 ? slashT / 0.2 : -1);
        drawAnimeSword(ctx, pose.x, pose.y, pose.h, pose.rot, pose.scaleX, pose.alpha, glintP, pose.aura, 0.45);
      }

      if (phase === 'idle') {
        ctx.save();
        ctx.globalAlpha = 0.26;
        const wx = ((animTime * 19) % (W + 260)) - 130;
        ctx.drawImage(cloudSprites[2], wx - 110, H * 0.61, 250, 125);
        ctx.restore();
      }

      for (let i = mistRipParticles.length - 1; i >= 0; i--) {
        const pt = mistRipParticles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) { mistRipParticles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(0.22, dt);
        pt.vy *= Math.pow(0.35, dt);
        const k = 1 - pt.life / pt.maxLife;
        if (pt.isInk) {
          const ang = Math.atan2(pt.vy, pt.vx);
          const len = 8 + pt.r * 1.1;
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(ang);
          const wg = ctx.createLinearGradient(-len, 0, len, 0);
          wg.addColorStop(0, 'rgba(30, 68, 66, 0)');
          wg.addColorStop(0.5, `rgba(42, 88, 84, ${0.26 * k})`);
          wg.addColorStop(1, 'rgba(218, 240, 234, 0)');
          ctx.strokeStyle = wg;
          ctx.lineWidth = 1.6 * k + 0.4;
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
          ctx.restore();
        } else if (pt.isGold) {
          ctx.fillStyle = `rgba(226, 202, 146, ${0.62 * k})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(0.9, pt.r * 0.14), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rad = pt.r * (1.4 + (1 - k) * 1.1);
          const g = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, rad);
          g.addColorStop(0, `rgba(226, 240, 236, ${0.32 * k})`);
          g.addColorStop(1, 'rgba(226, 240, 236, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      introRafId = requestAnimationFrame(tick);
    }

    overlay.addEventListener('click', triggerSlash);
    introRafId = requestAnimationFrame(tick);
  }

  function getSmartIntroSubtitle() {
    const custom = String((state.prefs && state.prefs.introSubtitle) || '').trim();
    if (custom) return custom;
    const hr = new Date().getHours();
    if (state.stylePack === 'xianxia') {
      if (hr >= 5 && hr < 12) return '青莲剑意已聚，晨钟初鸣破境可期';
      if (hr >= 12 && hr < 18) return '静心凝神，今日欲悟哪一卷心法？';
      return '夜灯如豆，且把今日修行圆满收官。';
    }
    if (state.stylePack === 'kitty') {
      if (hr >= 5 && hr < 12) return '樱花与星光都在为你加油 ✨';
      if (hr >= 12 && hr < 18) return '元气满满，今天想先点亮哪一颗星？';
      return '温柔夜色里，一起把今日进度收个尾吧 ♡';
    }
    if (hr >= 5 && hr < 12) return '早上好，今天想先攻克哪一科？';
    if (hr >= 12 && hr < 18) return '今天想学点什么？';
    if (hr >= 18 && hr < 23) return '夜色安静，今天想学点什么？';
    return '夜深了，专注一小会儿记得早点休息。';
  }

  function playAppleIntroAnimation({ force = false } = {}) {
    if (!state.data || !state.data.user) return;
    if (!force) {
      if (!state.prefs.introEnabled) return;
      try {
        if (sessionStorage.getItem('shixu_intro_played') === '1') return;
        sessionStorage.setItem('shixu_intro_played', '1');
      } catch {}
    }

    cleanupIntroAnimation();

    const user = state.data.user;
    const today = todayKey();
    const st = getDayStats(state.data.tasks || [], today);
    const kpSt = getKnowledgePointsOnDate(state.data.tasks || [], today);
    const pending = Math.max(0, st.total - st.done);
    const pinnedExam = (state.data.exams || [])[0] || null;
    const styleId = state.stylePack || 'apple';
    const introStyle = state.prefs.introStyle === 'classic' ? 'classic' : 'themed';
    const exitMode = ['default', 'timed', 'hold'].includes(state.prefs.introExitMode) ? state.prefs.introExitMode : 'default';
    const customDurationMs = [1500, 3000, 5000, 8000].includes(Number(state.prefs.introDurationMs)) ? Number(state.prefs.introDurationMs) : 3000;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const autoDelayMs = exitMode === 'timed' ? customDurationMs : (reduced ? 1000 : (introStyle === 'themed' ? 2400 : 1900));

    const pillParts = [];
    if (st.total > 0) {
      pillParts.push(pending > 0 ? `今日 ${pending} 项任务` : `今日 ${st.total} 项已完成`);
    } else {
      pillParts.push('今日任务已就绪');
    }
    if (kpSt.pending > 0) {
      pillParts.push(`${kpSt.pending} 条知识点待复`);
    }
    if (pinnedExam) {
      pillParts.push(`距${pinnedExam.name} ${pinnedExam.daysLeft} 天`);
    }
    const pillText = pillParts.join(' · ');
    const subText = getSmartIntroSubtitle();
    const secStr = (customDurationMs / 1000).toFixed(1).replace('.0', '');

    // ---------------------------------------------------------------------
    // Mode 1: Original Classic Scheme A — Apple Intelligence Aurora (100% Preserved)
    // ---------------------------------------------------------------------
    if (introStyle === 'classic') {
      const kicker = styleId === 'xianxia'
        ? 'SHIXU · 问鼎修行录'
        : (styleId === 'kitty' ? 'SHIXU · SWEET STUDYOS' : 'SHIXU STUDYOS');
      const skipHint = exitMode === 'hold'
        ? '轻触屏幕进入主页'
        : (exitMode === 'timed' ? `${secStr} 秒后自动进入 · 轻触提前跳过` : '轻触跳过');

      const overlay = document.createElement('div');
      overlay.id = 'apple-intro-overlay';
      overlay.className = 'apple-intro-overlay';
      overlay.dataset.introStyle = 'classic';
      overlay.dataset.exitMode = exitMode;
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-label', `欢迎回来，${user.name}`);
      overlay.innerHTML = `
        <div class="apple-intro-orb apple-intro-orb-1" aria-hidden="true"></div>
        <div class="apple-intro-orb apple-intro-orb-2" aria-hidden="true"></div>
        <div class="apple-intro-orb apple-intro-orb-3" aria-hidden="true"></div>
        <div class="apple-intro-stage">
          <div class="apple-intro-line apple-intro-kicker">${esc(kicker)}</div>
          <div class="apple-intro-line apple-intro-d1 apple-intro-greeting">
            Hi, <span class="apple-intro-name">${esc(user.name)}</span>
          </div>
          <div class="apple-intro-line apple-intro-d2 apple-intro-sub">${esc(subText)}</div>
          <div class="apple-intro-line apple-intro-d3 apple-intro-pill tabular">${esc(pillText)}</div>
        </div>
        <div class="apple-intro-skip">${esc(skipHint)}</div>
      `;

      viewContainer.classList.remove('is-intro-settled');
      viewContainer.classList.add('is-intro-underlay');
      document.body.appendChild(overlay);

      let finished = false;
      const finishClassic = () => {
        if (finished) return;
        finished = true;
        introTimers.forEach((id) => clearTimeout(id));
        introTimers = [];
        overlay.classList.add('is-leaving');
        viewContainer.classList.remove('is-intro-underlay');
        viewContainer.classList.add('is-intro-settled');
        introTimers.push(setTimeout(() => {
          if (overlay.parentNode) overlay.remove();
          viewContainer.classList.remove('is-intro-settled');
        }, 620));
      };

      overlay.addEventListener('click', finishClassic);
      if (exitMode !== 'hold') {
        introTimers.push(setTimeout(finishClassic, autoDelayMs));
      }
      return;
    }

    // ---------------------------------------------------------------------
    // Mode 2: Theme-Matched High-FPS Offline Entrance (Xianxia / Kitty / Apple)
    // ---------------------------------------------------------------------
    const isDark = state.theme === 'dark';
    const promptText = exitMode === 'hold'
      ? (styleId === 'xianxia' ? '轻触屏幕 · 御剑破雾' : (styleId === 'kitty' ? '🎀 轻触屏幕 · 解开丝带进入 ♡' : '✦ 轻触屏幕 · 进入今日学习'))
      : (exitMode === 'timed'
        ? (styleId === 'xianxia' ? `${secStr} 秒后自动御剑破雾 · 轻触提前进入` : `${secStr} 秒后自动破幕 · 轻触提前进入`)
        : (styleId === 'xianxia' ? '轻触屏幕 · 提前御剑破雾' : (styleId === 'kitty' ? '🎀 轻触可提前解开丝带' : '✦ 轻触跳过')));

    if (styleId === 'xianxia') {
      playXianxiaAnimeSwordIntro({ user, subText, pillText, promptText, exitMode, autoDelayMs, reduced });
      return;
    }

    let innerHtml = '';
    if (styleId === 'xianxia') {
      const realm = getXianxiaRealm(user.streak || 0);
      innerHtml = `
        <div class="themed-intro-inner ti-xianxia-bg">
          <div class="ti-xianxia-moon" aria-hidden="true"></div>
          <div class="ti-xianxia-clouds" aria-hidden="true"></div>
          <!-- Realistic 3-Layer Chinese Ink-Wash Mountain Peaks -->
          <svg class="ti-xianxia-mountains" viewBox="0 0 420 260" preserveAspectRatio="none" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="tiMtnFar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#22443F" stop-opacity="0.62"/>
                <stop offset="100%" stop-color="#0B1817" stop-opacity="0.1"/>
              </linearGradient>
              <linearGradient id="tiMtnMid" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#132927" stop-opacity="0.88"/>
                <stop offset="100%" stop-color="#060D0D" stop-opacity="0.95"/>
              </linearGradient>
              <linearGradient id="tiMtnNear" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#091312" stop-opacity="0.98"/>
                <stop offset="100%" stop-color="#030707" stop-opacity="1"/>
              </linearGradient>
            </defs>
            <!-- Distant misty ridge -->
            <path d="M-10 260 L-10 156 Q48 82 106 124 Q158 162 214 96 Q272 34 328 112 Q374 166 430 118 L430 260 Z" fill="url(#tiMtnFar)"/>
            <!-- Mid-ground sheer cliff peaks -->
            <path d="M-10 260 L-10 198 L44 128 L88 158 L142 114 L194 176 L262 122 L318 168 L378 96 L430 152 L430 260 Z" fill="url(#tiMtnMid)"/>
            <!-- Foreground dark ink crag & pine silhouette -->
            <path d="M-10 260 L-10 214 Q42 178 98 208 Q162 238 232 204 Q306 168 372 198 L430 182 L430 260 Z" fill="url(#tiMtnNear)"/>
          </svg>

          <div class="themed-intro-badge ti-rise-1" style="background:rgba(226,184,107,0.11);border:1px solid rgba(226,184,107,0.32);color:#E5C687;">
            <span>✦</span><span>时序仙途 · ${esc(realm)}</span><span>✦</span>
          </div>
          <div class="themed-intro-center">
            <div class="ti-formation-wrap" aria-hidden="true">
              <svg class="ti-spin-slow" viewBox="0 0 220 220" fill="none">
                <circle cx="110" cy="110" r="102" stroke="#D8B672" stroke-width="0.8" stroke-dasharray="3 7"/>
                <circle cx="110" cy="110" r="88" stroke="#5BC4AA" stroke-width="0.9" stroke-opacity="0.62"/>
                <polygon points="110,16 191,157 29,157" stroke="#D8B672" stroke-width="0.65" stroke-opacity="0.38"/>
                <polygon points="110,204 29,63 191,63" stroke="#5BC4AA" stroke-width="0.65" stroke-opacity="0.38"/>
              </svg>
              <svg class="ti-spin-rev" viewBox="0 0 160 160" fill="none">
                <circle cx="80" cy="80" r="66" stroke="#5BC4AA" stroke-width="0.9" stroke-dasharray="12 10"/>
                <circle cx="80" cy="80" r="48" stroke="#D8B672" stroke-width="0.8" stroke-opacity="0.58"/>
              </svg>
              <!-- Realistic Forged Celadon-Steel Immortal Longsword with Dual Bevels & Swaying Tassel -->
              <svg class="ti-sword-float" viewBox="0 0 200 200" fill="none">
                <defs>
                  <linearGradient id="tiSteelTop" x1="56" y1="144" x2="176" y2="24" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#3E7C74"/>
                    <stop offset="38%" stop-color="#B8E4DC"/>
                    <stop offset="72%" stop-color="#F6FFFD"/>
                    <stop offset="100%" stop-color="#FFF5D6"/>
                  </linearGradient>
                  <linearGradient id="tiSteelBot" x1="56" y1="144" x2="176" y2="24" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#1E4540"/>
                    <stop offset="48%" stop-color="#69B7A7"/>
                    <stop offset="86%" stop-color="#D7F5EE"/>
                    <stop offset="100%" stop-color="#E8D29A"/>
                  </linearGradient>
                  <linearGradient id="tiBronzeGold" x1="34" y1="122" x2="78" y2="166" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#F1D494"/>
                    <stop offset="50%" stop-color="#B98D43"/>
                    <stop offset="100%" stop-color="#6E4E1F"/>
                  </linearGradient>
                </defs>
                <!-- Subtle Spirit Aura Behind Blade -->
                <path d="M58 134 L178 18 L166 36 L66 142 Z" fill="#64E6C6" fill-opacity="0.16"/>
                <!-- Upper Metallic Bevel Facet -->
                <path d="M62 130 L176 20 L166 24 L58 126 Z" fill="url(#tiSteelTop)"/>
                <!-- Lower Shaded Metallic Bevel Facet -->
                <path d="M62 130 L176 20 L172 32 L68 136 Z" fill="url(#tiSteelBot)"/>
                <!-- Razor Center Spine & Fuller Groove -->
                <line x1="64" y1="131" x2="174" y2="22" stroke="#FFFFFF" stroke-width="1.2" stroke-opacity="0.92"/>
                <line x1="72" y1="123" x2="132" y2="63" stroke="#1E4A44" stroke-width="1" stroke-opacity="0.55"/>
                <!-- Carved Lotus Bronze-Gold Crossguard -->
                <path d="M42 114 C50 124 54 128 62 134 C68 140 72 146 82 154 L76 159 C66 152 60 146 54 140 C48 134 42 128 36 120 Z" fill="url(#tiBronzeGold)"/>
                <path d="M52 124 L68 140 L61 144 L48 131 Z" fill="#FFF2CC" fill-opacity="0.55"/>
                <circle cx="60" cy="136" r="4.2" fill="#4FD1B2" stroke="#F6E0AA" stroke-width="1.3"/>
                <!-- Silk-Wrapped Grip -->
                <line x1="55" y1="141" x2="35" y2="161" stroke="#2D231C" stroke-width="5.6" stroke-linecap="round"/>
                <line x1="53" y1="143" x2="37" y2="159" stroke="#9C7A49" stroke-width="2.4" stroke-dasharray="2.5 3.5" stroke-linecap="round"/>
                <!-- Gold Pommel Ring -->
                <circle cx="32" cy="164" r="4.4" fill="url(#tiBronzeGold)" stroke="#FFF0C8" stroke-width="0.9"/>
                <!-- Flowing Crimson-Gold Sword Tassel -->
                <g class="ti-tassel-sway">
                  <path d="M31 167 Q22 178 26 192" stroke="#C8534B" stroke-width="2.2" stroke-linecap="round" fill="none"/>
                  <path d="M32 167 Q28 180 33 193" stroke="#E5B769" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.85"/>
                </g>
              </svg>
            </div>
            <h2 class="themed-intro-title ti-rise-1" style="color:#F8F1DE;letter-spacing:0.06em;text-shadow:0 4px 24px rgba(83,210,178,0.34);">道友 ${esc(user.name)}</h2>
            <div class="themed-intro-sub ti-rise-2" style="color:#9FD3C5;letter-spacing:0.08em;">${esc(subText)}</div>
            <div class="themed-intro-pill ti-rise-3 tabular" style="background:rgba(255,255,255,0.07);border:1px solid rgba(226,184,107,0.28);color:#ECE0C0;">${esc(pillText)}</div>
          </div>
          <div class="themed-intro-prompt" style="color:#E5C687;">${esc(promptText)}</div>
        </div>
      `;
    } else if (styleId === 'kitty') {
      innerHtml = `
        <div class="themed-intro-inner ti-kitty-bg">
          <div class="ti-kitty-seam" aria-hidden="true"></div>
          <div class="themed-intro-badge ti-rise-1" style="background:rgba(200,109,133,0.13);border:1px solid rgba(200,109,133,0.28);color:${isDark ? '#DFA0B2' : '#A65169'};">
            ✿ 时序 · 莫兰迪柔粉手账 ✿
          </div>
          <div class="themed-intro-center">
            <div class="ti-bow-float" aria-hidden="true">
              <svg width="112" height="76" viewBox="0 0 112 76" fill="none">
                <defs>
                  <linearGradient id="tiBowPink" x1="0" y1="0" x2="112" y2="76" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#C86D85"/>
                    <stop offset="55%" stop-color="#DA8FA2"/>
                    <stop offset="100%" stop-color="#EAC0CB"/>
                  </linearGradient>
                </defs>
                <path d="M52 38 C32 10, 6 14, 8 38 C10 62, 34 64, 52 42 Z" fill="url(#tiBowPink)"/>
                <path d="M60 38 C80 10, 106 14, 104 38 C102 62, 78 64, 60 42 Z" fill="url(#tiBowPink)"/>
                <path d="M46 44 L30 72 L44 66 L54 46 Z" fill="#CF7D93" opacity="0.9"/>
                <path d="M66 44 L82 72 L68 66 L58 46 Z" fill="#CF7D93" opacity="0.9"/>
                <rect x="46" y="28" width="20" height="22" rx="9" fill="#B85C75" stroke="#FAF5F4" stroke-width="2"/>
                <circle cx="28" cy="36" r="4" fill="#FAF5F4" fill-opacity="0.4"/>
                <circle cx="84" cy="36" r="4" fill="#FAF5F4" fill-opacity="0.4"/>
              </svg>
            </div>
            <h2 class="themed-intro-title ti-rise-1">Hi，${esc(user.name)} ♡</h2>
            <div class="themed-intro-sub ti-rise-2" style="color:${isDark ? '#C8B0B8' : '#735862'};">${esc(subText)}</div>
            <div class="themed-intro-pill ti-rise-3 tabular" style="background:${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,252,251,0.84)'};border:1px solid rgba(200,109,133,0.24);">${esc(pillText)}</div>
          </div>
          <div class="themed-intro-prompt" style="color:${isDark ? '#DFA0B2' : '#A65169'};">${esc(promptText)}</div>
        </div>
      `;
    } else {
      innerHtml = `
        <div class="themed-intro-inner ti-apple-bg">
          <div class="ti-apple-edge-wrap" aria-hidden="true">
            <div class="ti-apple-edge-glow"></div>
            <div class="ti-apple-edge-mask"></div>
          </div>
          <div class="themed-intro-badge ti-rise-1" style="background:${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,113,227,0.08)'};color:${isDark ? '#70B5FF' : '#0071E3'};">
            SHIXU STUDYOS · SPATIAL
          </div>
          <div class="themed-intro-center">
            <svg width="174" height="70" viewBox="0 0 210 84" fill="none" style="margin-bottom:10px;" aria-hidden="true">
              <defs>
                <linearGradient id="tiHelloStroke" x1="0" y1="42" x2="210" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#0A84FF"/>
                  <stop offset="50%" stop-color="#9E6BFF"/>
                  <stop offset="100%" stop-color="#FF5C9E"/>
                </linearGradient>
              </defs>
              <path class="ti-apple-hello-path"
                d="M20 58 C24 38, 30 16, 36 16 C38 16, 32 48, 28 60 M28 40 C38 36, 48 34, 52 40 C55 44, 48 59, 55 59 C63 59, 76 48, 82 39 C86 33, 76 31, 72 40 C68 49, 74 60, 86 58 C97 56, 108 38, 114 20 C118 10, 110 10, 106 24 C101 40, 100 58, 110 58 C120 58, 130 38, 136 20 C140 10, 132 10, 128 24 C123 40, 122 58, 132 58 C142 58, 152 48, 158 40 C166 30, 180 34, 178 46 C176 58, 160 60, 156 48 C153 39, 166 34, 186 42"
                stroke="url(#tiHelloStroke)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <h2 class="themed-intro-title ti-rise-1">Hi, ${esc(user.name)}</h2>
            <div class="themed-intro-sub ti-rise-2" style="color:${isDark ? '#A1A1AA' : '#686870'};">${esc(subText)}</div>
            <div class="themed-intro-pill ti-rise-3 tabular" style="background:${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.84)'};border:1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)'};">${esc(pillText)}</div>
          </div>
          <div class="themed-intro-prompt" style="color:${isDark ? '#70B5FF' : '#0071E3'};">${esc(promptText)}</div>
        </div>
      `;
    }

    const overlay = document.createElement('div');
    overlay.id = 'apple-intro-overlay';
    overlay.className = 'apple-intro-overlay is-themed-intro';
    overlay.dataset.introStyle = 'themed';
    overlay.dataset.introTheme = styleId;
    overlay.dataset.exitMode = exitMode;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `欢迎回来，${user.name}`);

    let curtainHtml = '';
    if (styleId === 'xianxia') {
      curtainHtml = `
        <div class="themed-intro-half themed-split-diag-tl">${innerHtml}</div>
        <div class="themed-intro-half themed-split-diag-br">${innerHtml}</div>
      `;
    } else if (styleId === 'kitty') {
      curtainHtml = `
        <div class="themed-intro-half themed-split-vert-l">${innerHtml}</div>
        <div class="themed-intro-half themed-split-vert-r">${innerHtml}</div>
      `;
    } else {
      curtainHtml = `<div class="themed-intro-single">${innerHtml}</div>`;
    }

    overlay.innerHTML = `
      ${curtainHtml}
      <canvas class="themed-intro-canvas" id="themed-intro-canvas" aria-hidden="true"></canvas>
      <div class="themed-intro-sword-layer" id="themed-intro-sword-layer" aria-hidden="true"></div>
    `;

    viewContainer.classList.remove('is-intro-settled');
    viewContainer.classList.add('is-intro-underlay');
    document.body.appendChild(overlay);

    // 60fps Offline Canvas Particle, Drifting Mist & Energy Engine
    const cv = overlay.querySelector('#themed-intro-canvas');
    const cctx = cv ? cv.getContext('2d') : null;
    const swordLayer = overlay.querySelector('#themed-intro-sword-layer');
    let cw = window.innerWidth || 375;
    let ch = window.innerHeight || 667;
    if (cv && cctx) {
      const dpr = Math.min(window.devicePixelRatio || 2, 2);
      cv.width = cw * dpr;
      cv.height = ch * dpr;
      cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const particles = [];
    const mistBands = [];
    const slashBeams = [];
    const flares = [];
    const ripples = [];
    const startTs = performance.now();
    let phase = 'playing';

    if (!reduced) {
      if (styleId === 'xianxia') {
        // Drifting ink-wash mountain mist clouds
        for (let i = 0; i < 6; i++) {
          mistBands.push({
            x: (i / 6) * (cw + 240) - 120,
            y: ch * (0.58 + (i % 3) * 0.12),
            rx: 120 + (i % 3) * 55,
            ry: 28 + (i % 2) * 14,
            vx: 0.22 + (i % 3) * 0.14,
            alpha: 0.08 + (i % 2) * 0.05
          });
        }
        // Floating jade-gold spiritual qi embers
        for (let i = 0; i < 34; i++) {
          particles.push({
            kind: 'qi',
            x: Math.random() * cw,
            y: Math.random() * ch,
            vx: (Math.random() - 0.5) * 0.32,
            vy: -(0.32 + Math.random() * 0.78),
            r: 1.1 + Math.random() * 2.3,
            alpha: 0.24 + Math.random() * 0.60,
            color: Math.random() > 0.36 ? '#67D9BE' : '#E7C57A',
            phase: Math.random() * Math.PI * 2
          });
        }
      } else if (styleId === 'kitty') {
        // Soft eye-care Morandi Rose & champagne petals
        for (let i = 0; i < 30; i++) {
          particles.push({
            kind: 'petal',
            x: Math.random() * cw,
            y: Math.random() * ch,
            vx: -0.4 + Math.random() * 0.8,
            vy: 0.5 + Math.random() * 1.05,
            size: 5 + Math.random() * 5.5,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.045,
            flip: Math.random() * Math.PI * 2,
            vflip: 0.028 + Math.random() * 0.036,
            color: Math.random() > 0.35 ? '#DA95A7' : '#EAC5CE',
            alpha: 0.44 + Math.random() * 0.36
          });
        }
      } else {
        for (let i = 0; i < 16; i++) {
          particles.push({
            kind: 'bokeh',
            x: Math.random() * cw,
            y: Math.random() * ch,
            vx: (Math.random() - 0.5) * 0.28,
            vy: (Math.random() - 0.5) * 0.28,
            r: 1.5 + Math.random() * 2.4,
            alpha: 0.16 + Math.random() * 0.26,
            color: ['#0A84FF', '#9E6BFF', '#FF5C9E'][i % 3],
            phase: Math.random() * Math.PI * 2
          });
        }
      }
    }

    function renderFrame(now) {
      if (!overlay.parentNode) return;
      introRafId = requestAnimationFrame(renderFrame);
      if (!cctx) return;
      cctx.clearRect(0, 0, cw, ch);

      // Subtle countdown progress ring at top-right when in timed mode
      if (phase === 'playing' && exitMode === 'timed') {
        const pct = Math.min(1, (now - startTs) / autoDelayMs);
        const rx = cw - 28;
        const ry = 32;
        cctx.save();
        cctx.beginPath();
        cctx.arc(rx, ry, 11, 0, Math.PI * 2);
        cctx.strokeStyle = 'rgba(255,255,255,0.22)';
        cctx.lineWidth = 2.2;
        cctx.stroke();
        cctx.beginPath();
        cctx.arc(rx, ry, 11, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        cctx.strokeStyle = styleId === 'xianxia' ? '#67D9BE' : (styleId === 'kitty' ? '#C86D85' : '#0A84FF');
        cctx.lineWidth = 2.4;
        cctx.lineCap = 'round';
        cctx.stroke();
        cctx.restore();
      }

      // Draw drifting Xianxia mountain mist
      if (mistBands.length && phase !== 'done') {
        const mistMul = phase === 'exiting' ? 0.35 : 1;
        for (const m of mistBands) {
          m.x += m.vx;
          if (m.x - m.rx > cw + 60) m.x = -m.rx - 40;
          const grad = cctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.rx);
          grad.addColorStop(0, `rgba(176, 224, 212, ${(m.alpha * mistMul).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(176, 224, 212, 0)');
          cctx.save();
          cctx.fillStyle = grad;
          cctx.beginPath();
          cctx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2);
          cctx.fill();
          cctx.restore();
        }
      }

      // Anamorphic blade-draw star flare (Phase 1 anticipation)
      for (let i = flares.length - 1; i >= 0; i--) {
        const fl = flares[i];
        fl.life += 0.08;
        fl.alpha = Math.sin(Math.min(1, fl.life) * Math.PI);
        if (fl.life >= 1) { flares.splice(i, 1); continue; }
        const len = 68 * fl.alpha;
        cctx.save();
        cctx.translate(fl.x, fl.y);
        cctx.globalAlpha = fl.alpha * 0.92;
        cctx.strokeStyle = '#FFFFFF';
        cctx.shadowColor = '#7CF8D8';
        cctx.shadowBlur = 18;
        cctx.lineWidth = 2.4;
        cctx.beginPath();
        cctx.moveTo(-len, 0); cctx.lineTo(len, 0);
        cctx.moveTo(0, -len * 0.55); cctx.lineTo(0, len * 0.55);
        cctx.stroke();
        cctx.fillStyle = '#FFFFFF';
        cctx.beginPath();
        cctx.arc(0, 0, 5.5 * fl.alpha, 0, Math.PI * 2);
        cctx.fill();
        cctx.restore();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        if (pt.kind === 'qi' || pt.kind === 'bokeh') {
          pt.x += pt.vx + Math.sin(now * 0.0014 + pt.phase) * 0.25;
          pt.y += pt.vy;
          if (pt.y < -10) { pt.y = ch + 10; pt.x = Math.random() * cw; }
          if (pt.x < -10) pt.x = cw + 10;
          if (pt.x > cw + 10) pt.x = -10;
          const a = pt.alpha * (0.65 + 0.35 * Math.sin(now * 0.003 + pt.phase));
          cctx.save();
          cctx.globalAlpha = phase === 'exiting' ? a * 0.4 : a;
          cctx.fillStyle = pt.color;
          cctx.shadowColor = pt.color;
          cctx.shadowBlur = 8;
          cctx.beginPath();
          cctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          cctx.fill();
          cctx.restore();
        } else if (pt.kind === 'petal') {
          pt.x += pt.vx + Math.sin(now * 0.0018 + pt.flip) * 0.42;
          pt.y += pt.vy;
          pt.rot += pt.vrot;
          pt.flip += pt.vflip;
          if (pt.y > ch + 14) { pt.y = -14; pt.x = Math.random() * cw; }
          if (pt.x < -14) pt.x = cw + 14;
          if (pt.x > cw + 14) pt.x = -14;
          cctx.save();
          cctx.translate(pt.x, pt.y);
          cctx.rotate(pt.rot);
          cctx.scale(1, Math.cos(pt.flip) * 0.7 + 0.35);
          cctx.globalAlpha = phase === 'exiting' ? pt.alpha * 0.45 : pt.alpha;
          cctx.fillStyle = pt.color;
          cctx.beginPath();
          cctx.moveTo(0, -pt.size);
          cctx.bezierCurveTo(pt.size * 0.85, -pt.size * 0.4, pt.size * 0.7, pt.size * 0.7, 0, pt.size);
          cctx.bezierCurveTo(-pt.size * 0.7, pt.size * 0.7, -pt.size * 0.85, -pt.size * 0.4, 0, -pt.size);
          cctx.fill();
          cctx.restore();
        } else if (pt.kind === 'spark' || pt.kind === 'inkDrop') {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vx *= 0.96;
          pt.vy = pt.vy * 0.96 + (pt.gravity || 0);
          pt.alpha -= pt.decay;
          if (pt.alpha <= 0) { particles.splice(i, 1); continue; }
          cctx.save();
          cctx.globalAlpha = pt.alpha;
          cctx.fillStyle = pt.color;
          if (pt.kind === 'spark') {
            cctx.shadowColor = pt.color;
            cctx.shadowBlur = 10;
          }
          cctx.beginPath();
          cctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          cctx.fill();
          cctx.restore();
        } else if (pt.kind === 'petalBurst') {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vy += 0.055;
          pt.vx *= 0.98;
          pt.rot += pt.vrot;
          pt.alpha -= pt.decay;
          if (pt.alpha <= 0) { particles.splice(i, 1); continue; }
          cctx.save();
          cctx.translate(pt.x, pt.y);
          cctx.rotate(pt.rot);
          cctx.globalAlpha = pt.alpha;
          cctx.fillStyle = pt.color;
          cctx.beginPath();
          cctx.ellipse(0, 0, pt.size * 0.65, pt.size * 0.38, 0, 0, Math.PI * 2);
          cctx.fill();
          cctx.restore();
        }
      }

      // Layered Realistic Ink-Brush Crescent Slash Seam
      for (let i = slashBeams.length - 1; i >= 0; i--) {
        const sb = slashBeams[i];
        sb.progress = Math.min(1, sb.progress + 0.14);
        if (sb.progress >= 1) sb.alpha -= 0.036;
        if (sb.alpha <= 0) { slashBeams.splice(i, 1); continue; }
        const x2 = cw * sb.progress;
        const y2 = ch * (1 - sb.progress);
        const mx = cw * 0.48 * sb.progress;
        const my = ch - ch * 0.54 * sb.progress;
        cctx.save();
        cctx.globalAlpha = sb.alpha;
        cctx.lineCap = 'round';
        // Layer 1: Dark ink dry-brush shadow aura
        cctx.strokeStyle = 'rgba(7, 24, 22, 0.72)';
        cctx.lineWidth = 22 * sb.alpha;
        cctx.beginPath();
        cctx.moveTo(0, ch);
        cctx.quadraticCurveTo(mx, my, x2, y2);
        cctx.stroke();
        // Layer 2: Celadon-gold sword-qi luminous blade trail
        cctx.strokeStyle = '#62E2C3';
        cctx.shadowColor = '#62E2C3';
        cctx.shadowBlur = 26;
        cctx.lineWidth = 9.5 * sb.alpha;
        cctx.beginPath();
        cctx.moveTo(0, ch);
        cctx.quadraticCurveTo(mx, my, x2, y2);
        cctx.stroke();
        // Layer 3: Blazing pure-white dimension-cut core seam
        cctx.strokeStyle = '#FFFFFF';
        cctx.shadowColor = '#FFFFFF';
        cctx.shadowBlur = 14;
        cctx.lineWidth = 3.2 * sb.alpha;
        cctx.beginPath();
        cctx.moveTo(0, ch);
        cctx.lineTo(x2, y2);
        cctx.stroke();
        cctx.restore();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.13 + 8;
        rp.alpha -= 0.034;
        if (rp.alpha <= 0) { ripples.splice(i, 1); continue; }
        cctx.save();
        cctx.globalAlpha = rp.alpha;
        cctx.strokeStyle = '#0A84FF';
        cctx.shadowColor = '#9E6BFF';
        cctx.shadowBlur = 18;
        cctx.lineWidth = 3;
        cctx.beginPath();
        cctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        cctx.stroke();
        cctx.restore();
      }
    }

    if (cctx) {
      introRafId = requestAnimationFrame(renderFrame);
    }

    const finishThemed = () => {
      if (phase !== 'playing') return;
      phase = 'exiting';
      introTimers.forEach((id) => clearTimeout(id));
      introTimers = [];
      overlay.style.pointerEvents = 'none';

      if (styleId === 'xianxia') {
        // Phase 1 (0-115ms): Sword Draw Anticipation + Anamorphic Star Glint
        overlay.classList.add('is-sword-draw');
        if (!reduced) {
          flares.push({ x: cw * 0.5, y: ch * 0.36, life: 0, alpha: 0 });
        }

        // Phase 2 (115ms): High-speed Forged Longsword Slash + Ink & Ember Burst
        introTimers.push(setTimeout(() => {
          if (swordLayer && !reduced) {
            swordLayer.innerHTML = `
              <svg id="ti-flying-sword" width="260" height="260" viewBox="0 0 200 200" fill="none"
                style="position:absolute;left:-190px;bottom:-190px;filter:drop-shadow(0 0 24px #7CF8D8);">
                <path d="M58 134 L184 12 L170 36 L68 140 Z" fill="#FFFFFF"/>
                <path d="M58 134 L184 12 L156 24 L52 126 Z" fill="#64E6C6"/>
                <path d="M36 118 L78 158 L70 164 L30 124 Z" fill="#E5C687"/>
                <line x1="48" y1="146" x2="22" y2="172" stroke="#6E4E1F" stroke-width="5.5" stroke-linecap="round"/>
              </svg>
            `;
            const fs = swordLayer.querySelector('#ti-flying-sword');
            if (fs && typeof fs.animate === 'function') {
              try {
                fs.animate(
                  [
                    { transform: 'translate3d(0, 0, 0) scale(0.88)', opacity: 0.95 },
                    { transform: `translate3d(${cw + 240}px, ${-(ch + 240)}px, 0) scale(1.28)`, opacity: 1 }
                  ],
                  { duration: 250, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
                );
              } catch {}
            }
          }
          slashBeams.push({ progress: 0, alpha: 1 });
          if (!reduced) {
            for (let i = 0; i < 46; i++) {
              const t = Math.random();
              const ang = Math.random() * Math.PI * 2;
              const spd = 2.2 + Math.random() * 6.8;
              particles.push({
                kind: 'spark',
                x: t * cw,
                y: (1 - t) * ch,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                gravity: 0.06,
                r: 1.3 + Math.random() * 3.0,
                alpha: 1,
                decay: 0.021 + Math.random() * 0.02,
                color: Math.random() > 0.38 ? '#FFFFFF' : (Math.random() > 0.42 ? '#62E2C3' : '#E7C57A')
              });
            }
            for (let i = 0; i < 16; i++) {
              const t = Math.random();
              const ang = Math.random() * Math.PI * 2;
              const spd = 1.6 + Math.random() * 4.2;
              particles.push({
                kind: 'inkDrop',
                x: t * cw,
                y: (1 - t) * ch,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                gravity: 0.09,
                r: 2.2 + Math.random() * 3.8,
                alpha: 0.78,
                decay: 0.022,
                color: '#0A1A18'
              });
            }
          }
        }, reduced ? 10 : 115));

        // Phase 3 (240ms): Iconic 115ms Anime Dimension-Rift Shear Offset + Micro Impact Shake
        introTimers.push(setTimeout(() => {
          if (appShell && !reduced) {
            appShell.classList.add('is-sword-impact');
            setTimeout(() => appShell.classList.remove('is-sword-impact'), 250);
          }
          overlay.classList.add('is-rift-shift');
        }, reduced ? 20 : 235));

        // Phase 4 (355ms): Gravity-Weighted Split Apart Unveiling Home Screen
        introTimers.push(setTimeout(() => {
          overlay.classList.remove('is-rift-shift');
          overlay.classList.add('is-slashing');
          viewContainer.classList.remove('is-intro-underlay');
          viewContainer.classList.add('is-intro-settled');
        }, reduced ? 30 : 350));

        introTimers.push(setTimeout(() => {
          cleanupIntroAnimation();
          viewContainer.classList.remove('is-intro-settled');
        }, 1080));
        return;
      }

      if (styleId === 'kitty') {
        if (!reduced) {
          for (let i = 0; i < 36; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 2.0 + Math.random() * 4.8;
            particles.push({
              kind: 'petalBurst',
              x: cw * 0.5,
              y: ch * 0.46,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 1.1,
              size: 6 + Math.random() * 6.5,
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 0.14,
              alpha: 0.92,
              decay: 0.017 + Math.random() * 0.014,
              color: ['#C86D85', '#DA95A7', '#EAC5CE', '#DFC3AE'][i % 4]
            });
          }
        }
        overlay.classList.add('is-parting');
        viewContainer.classList.remove('is-intro-underlay');
        viewContainer.classList.add('is-intro-settled');
        introTimers.push(setTimeout(() => {
          cleanupIntroAnimation();
          viewContainer.classList.remove('is-intro-settled');
        }, 820));
        return;
      }

      // Apple WWDC Spatial Ripple Depth Zoom-Out
      ripples.push({ x: cw * 0.5, y: ch * 0.46, r: 12, maxR: Math.max(cw, ch) * 0.9, alpha: 0.85 });
      overlay.classList.add('is-spatial-exit');
      viewContainer.classList.remove('is-intro-underlay');
      viewContainer.classList.add('is-intro-settled');
      introTimers.push(setTimeout(() => {
        cleanupIntroAnimation();
        viewContainer.classList.remove('is-intro-settled');
      }, 650));
    };

    overlay.addEventListener('click', finishThemed);
    if (exitMode !== 'hold') {
      introTimers.push(setTimeout(finishThemed, autoDelayMs));
    }
  }

  function openStylePackSheet() {
    const packs = Object.values(STYLE_PACKS);
    openSheet(`
      <div class="sheet-header">
        <h2 class="sheet-title">主题风格与话术切换</h2>
        ${sheetCloseBtn()}
      </div>
      <p style="font-size:12px;color:var(--text-secondary);margin:0 0 14px;line-height:1.5;">
        自由选择你喜欢的界面视觉与专属陪伴话术，随时无损切换，所有学习数据完整保留。
      </p>

      <div class="theme-pack-list">
        ${packs.map((p) => `
          <button type="button" class="theme-pack-card ${state.stylePack === p.id ? 'is-selected' : ''}" data-pick-style="${p.id}">
            <div class="theme-pack-swatch" style="background:${p.swatchBg}">${p.swatchIcon}</div>
            <div class="theme-pack-info">
              <div class="theme-pack-name">
                <span>${esc(p.name)}</span>
                <span class="meta-tag">${esc(p.badge)}</span>
              </div>
              <div class="theme-pack-desc">${esc(p.desc)}</div>
            </div>
            ${state.stylePack === p.id ? '<span class="account-check">使用中</span>' : ''}
          </button>
        `).join('')}
      </div>

      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-separator);display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:13px;font-weight:600;">明暗外观模式</span>
        <div class="segmented-control">
          <button type="button" class="seg-btn ${state.theme === 'light' ? 'is-active' : ''}" data-pick-mode="light">浅色模式</button>
          <button type="button" class="seg-btn ${state.theme === 'dark' ? 'is-active' : ''}" data-pick-mode="dark">深色暗夜</button>
        </div>
      </div>
    `);

    sheetContent.querySelectorAll('[data-pick-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPack = btn.dataset.pickStyle;
        applyStylePack(nextPack);
        syncHeader();
        renderView(false);
        openStylePackSheet();
        showHud(`已切换为「${STYLE_PACKS[nextPack].name}」主题`);
      });
    });

    sheetContent.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyTheme(btn.dataset.pickMode);
        if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
        openStylePackSheet();
      });
    });
  }

  // =========================================================================
  // Native iOS Safari Document-Flow Form Modal + Keyboard Stability
  // Works WITH iOS Safari's native keyboard engine (never fights visualViewport!)
  // =========================================================================

  let savedPageScrollY = 0;
  let sheetSettleTimer = null;
  let kbBlurTimers = [];

  function isFormField(el) {
    return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT'));
  }

  function blurActiveInput() {
    if (isFormField(document.activeElement)) {
      document.activeElement.blur();
    }
    document.documentElement.classList.remove('ios-input-focused');
  }

  function settleNativeScrollAfterKeyboard() {
    kbBlurTimers.forEach((id) => clearTimeout(id));
    kbBlurTimers = [];
    document.documentElement.classList.remove('ios-input-focused');
    // Gentle non-invasive nudge ONLY if iOS left visualViewport.offsetTop > 0
    [100, 280, 480].forEach((ms) => {
      kbBlurTimers.push(setTimeout(() => {
        if (isFormField(document.activeElement)) return;
        document.documentElement.classList.remove('ios-input-focused');
        if (window.visualViewport && window.visualViewport.offsetTop > 1) {
          const y = Math.max(0, window.scrollY);
          window.scrollTo(0, y + 1);
          window.scrollTo(0, y);
        }
      }, ms));
    });
  }

  (function initIOSKeyboardHelper() {
    document.addEventListener('focusin', (e) => {
      if (!isFormField(e.target)) return;
      kbBlurTimers.forEach((id) => clearTimeout(id));
      kbBlurTimers = [];
      document.documentElement.classList.add('ios-input-focused');
    });

    document.addEventListener('focusout', (e) => {
      if (!isFormField(e.target)) return;
      setTimeout(() => {
        if (!isFormField(document.activeElement)) {
          settleNativeScrollAfterKeyboard();
        }
      }, 60);
    });
  })();

  // Full-Page Native Document-Flow iOS Form Modal (Zero position:fixed keyboard glitches!)
  function openFormModal({ title, bodyHtml, primaryLabel = '', formId = '' }) {
    blurActiveInput();
    // Instantly dismiss any open bottom sheet without leaving backdrop active
    clearTimeout(sheetSettleTimer);
    sheetBackdrop.classList.remove('is-open', 'is-settled');
    sheetBackdrop.classList.add('hidden');
    sheetBackdrop.setAttribute('aria-hidden', 'true');

    if (modalPage.classList.contains('hidden')) {
      savedPageScrollY = window.scrollY || 0;
    }

    const rightBtn = primaryLabel && formId
      ? `<button type="submit" form="${esc(formId)}" class="modal-nav-btn is-primary">${esc(primaryLabel)}</button>`
      : (primaryLabel
        ? `<button type="button" class="modal-nav-btn is-primary" data-action="close-sheet">${esc(primaryLabel)}</button>`
        : '<span></span>');

    modalPage.innerHTML = `
      <header class="modal-nav">
        <div class="modal-nav-inner">
          <button type="button" class="modal-nav-btn" data-action="close-sheet">取消</button>
          <h2 class="modal-nav-title">${esc(title)}</h2>
          ${rightBtn}
        </div>
      </header>
      <div class="modal-body">${bodyHtml}</div>
    `;

    appShell.classList.add('is-modal-hidden');
    modalPage.classList.remove('hidden');
    modalPage.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
  }

  function stopAutoReviewEngine() {
    const ar = state.autoReview;
    ar.active = false;
    if (ar.rafId) {
      cancelAnimationFrame(ar.rafId);
      ar.rafId = null;
    }
    ar.lastTickTs = 0;
    ar.scrollCarry = 0;
  }

  function closeFormModal() {
    stopAutoReviewEngine();
    blurActiveInput();
    document.documentElement.classList.remove('ios-input-focused');
    if (modalPage.classList.contains('hidden')) return;
    modalPage.classList.add('hidden');
    modalPage.setAttribute('aria-hidden', 'true');
    modalPage.innerHTML = '';
    appShell.classList.remove('is-modal-hidden');
    window.scrollTo(0, savedPageScrollY);
    settleNativeScrollAfterKeyboard();
  }

  // Tapping blank space inside form modal cleanly dismisses iOS keyboard
  modalPage.addEventListener('click', (e) => {
    if (isFormField(document.activeElement) && !e.target.closest('input, textarea, select, button, label, a')) {
      blurActiveInput();
    }
  });

  // =========================================================================
  // Native iOS Bottom Sheet (Non-input menus: Theme, Focus, Analytics, Account, Notebook)
  // =========================================================================

  function openSheet(html) {
    blurActiveInput();
    if (!modalPage.classList.contains('hidden')) closeFormModal();
    clearTimeout(sheetSettleTimer);
    sheetPanel.style.transform = '';
    sheetPanel.classList.remove('is-dragging');
    sheetBackdrop.classList.remove('is-settled');
    sheetContent.scrollTop = 0;
    sheetContent.innerHTML = html;
    sheetBackdrop.classList.remove('hidden');
    sheetBackdrop.setAttribute('aria-hidden', 'false');
    void sheetBackdrop.offsetHeight;
    sheetBackdrop.classList.add('is-open');
    sheetSettleTimer = setTimeout(() => {
      if (sheetBackdrop.classList.contains('is-open')) sheetBackdrop.classList.add('is-settled');
    }, 300);
  }

  function closeSheet() {
    stopAutoReviewEngine();
    if (!modalPage.classList.contains('hidden')) {
      closeFormModal();
      return;
    }
    blurActiveInput();
    clearTimeout(sheetSettleTimer);
    sheetPanel.style.transform = '';
    sheetPanel.classList.remove('is-dragging');
    sheetBackdrop.classList.remove('is-settled');
    sheetBackdrop.classList.remove('is-open');
    sheetBackdrop.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      if (!sheetBackdrop.classList.contains('is-open')) {
        sheetBackdrop.classList.add('hidden');
      }
    }, 300);
  }

  sheetBackdrop.addEventListener('click', (e) => {
    if (e.target === sheetBackdrop) closeSheet();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modalPage.classList.contains('hidden') || sheetBackdrop.classList.contains('is-open')) {
        closeSheet();
      }
    }
  });

  // Real iOS Sheet Touch Swipe-Down Gesture on grabber bar
  (function initSheetDragGesture() {
    const grabber = sheetPanel.querySelector('.sheet-grabber-wrap');
    if (!grabber) return;
    let startY = 0;
    let currentY = 0;
    let dragging = false;

    grabber.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches[0]) return;
      if (e.target && e.target.closest('button, input, textarea, a')) return;
      startY = e.touches[0].clientY;
      currentY = 0;
      dragging = true;
    }, { passive: true });

    grabber.addEventListener('touchmove', (e) => {
      if (!dragging || !e.touches || !e.touches[0]) return;
      const dy = Math.max(0, e.touches[0].clientY - startY);
      if (dy < 8) return;
      sheetBackdrop.classList.remove('is-settled');
      sheetPanel.classList.add('is-dragging');
      currentY = dy;
      sheetPanel.style.transform = `translateY(${dy}px)`;
    }, { passive: true });

    grabber.addEventListener('touchend', () => {
      if (!dragging) return;
      dragging = false;
      sheetPanel.classList.remove('is-dragging');
      if (currentY > 84) closeSheet();
      else {
        sheetPanel.style.transform = '';
        setTimeout(() => {
          if (sheetBackdrop.classList.contains('is-open')) sheetBackdrop.classList.add('is-settled');
        }, 280);
      }
    });
  })();

  // =========================================================================
  // Offline Cache Readiness & Instant Local-First Bootstrap
  // =========================================================================

  async function checkOfflineCacheStatus() {
    try {
      if (typeof caches === 'undefined') return false;
      const keys = await caches.keys();
      const shixuKey = keys.find((k) => k.startsWith('shixu-shell-'));
      if (!shixuKey) return false;
      const cache = await caches.open(shixuKey);
      const hasIndex = Boolean(await cache.match('./index.html', { ignoreSearch: true }) || await cache.match('./', { ignoreSearch: true }));
      const hasApp = Boolean(await cache.match('./app.js', { ignoreSearch: true }));
      state.offlineReady = hasIndex && hasApp;
      return state.offlineReady;
    } catch {
      return false;
    }
  }

  async function refreshOfflineCache() {
    if (!('serviceWorker' in navigator)) {
      showHud('当前浏览器不支持离线缓存', 'var(--orange)');
      return;
    }
    if (!navigator.onLine) {
      showHud('当前处于离线状态，已直接使用本机离线缓存', 'var(--orange)');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sw = reg.active || navigator.serviceWorker.controller;
      if (sw) {
        await new Promise((resolve) => {
          const ch = new MessageChannel();
          const timer = setTimeout(resolve, 2500);
          ch.port1.onmessage = () => { clearTimeout(timer); resolve(); };
          sw.postMessage({ type: 'REFRESH_OFFLINE_CACHE' }, [ch.port2]);
        });
      }
      await checkOfflineCacheStatus();
      if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
      showHud(state.offlineReady ? '离线资源已全部校验就绪（断网可秒开）' : '离线缓存已刷新', 'var(--green)');
    } catch {
      showHud('离线缓存刷新失败，请稍后重试', 'var(--red)');
    }
  }

  async function loadBootstrap(silent = false) {
    state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    const isStaticHost = /\.github\.io$/i.test(window.location.hostname) || window.location.protocol === 'file:';

    if (state.mode === 'auto') {
      if (!isStaticHost && state.isOnline) {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 1200) : null;
        try {
          const res = await fetch(`./api/bootstrap?userId=${encodeURIComponent(state.userId)}`, ctrl ? { signal: ctrl.signal } : {});
          if (timer) clearTimeout(timer);
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.includes('application/json')) {
            const data = await res.json();
            if (data && 'user' in data) {
              state.mode = 'server';
              applyBootstrapData(data, !silent);
              return;
            }
          }
        } catch {
          if (timer) clearTimeout(timer);
        }
      }
      state.mode = getSupabaseConfig() ? 'supabase' : 'local';
    }

    if (state.mode === 'server') {
      if (!state.isOnline) {
        applyBootstrapData(buildLocalBootstrap(state.userId), !silent);
        return;
      }
      try {
        const data = await api(`/api/bootstrap?userId=${encodeURIComponent(state.userId)}`);
        applyBootstrapData(data, !silent);
      } catch (err) {
        applyBootstrapData(buildLocalBootstrap(state.userId), !silent);
        if (!silent) showHud('当前无法连接服务器，已自动切换本地离线数据', 'var(--orange)');
      }
    } else {
      // Instant Local-First Render (Zero network blocking in Airplane Mode!)
      applyBootstrapData(buildLocalBootstrap(state.userId), !silent);

      // Ultra-low-bandwidth 35-byte version check ONLY when online
      if (state.mode === 'supabase' && state.isOnline && state.userId && !silent) {
        syncWithCloudSmart({ force: false, silent: true }).catch(() => {});
      }
    }
  }

  function applyBootstrapData(data, animate) {
    state.data = data;
    if (data.user) saveSession(data.user.id, data.user.account);
    if (!state.activeGroupId || !data.groups.some((g) => g.id === state.activeGroupId)) {
      state.activeGroupId = data.groups[0] ? data.groups[0].id : null;
    }
    syncHeader();
    renderView(animate);
  }

  function buildLocalScriptableCode() {
    const today = todayKey();
    const pinned = (state.data && state.data.exams[0]) || { name: '尚未设定目标', targetDate: today };
    const todayStats = getDayStats(state.data ? state.data.tasks : [], today);
    const appUrl = window.location.origin + window.location.pathname;
    const tasksJson = JSON.stringify(todayStats.list.slice(0, 3).map((t) => ({ title: `${t.category} · ${t.title}`, done: isTaskDoneOnDate(t, today) })));
    return `// 时序 StudyOS · iOS 桌面实时倒计时小组件 (Scriptable)
const APP_URL = ${JSON.stringify(appUrl)};
const EXAM_NAME = ${JSON.stringify(pinned.name)};
const TARGET_DATE = ${JSON.stringify(pinned.targetDate)};
const TASKS = ${tasksJson};

const now = new Date(); now.setHours(0,0,0,0);
const target = new Date(TARGET_DATE + "T00:00:00");
const daysLeft = Math.max(0, Math.ceil((target - now) / 86400000));

const w = new ListWidget();
w.url = APP_URL;
w.setPadding(16, 18, 16, 18);
w.backgroundColor = Color.dynamic(new Color("#FFFFFF"), new Color("#1C1C1E"));
const fg = Color.dynamic(new Color("#1D1D1F"), new Color("#F5F5F7"));
const muted = Color.dynamic(new Color("#6E6E73"), new Color("#98989D"));
const accent = Color.dynamic(new Color("#0071E3"), new Color("#0A84FF"));

const row = w.addStack();
row.layoutHorizontally();
row.centerAlignContent();

const left = row.addStack();
left.layoutVertically();
left.size = new Size(122, 0);
const t1 = left.addText(EXAM_NAME); t1.font = Font.semiboldSystemFont(12); t1.textColor = muted; t1.lineLimit = 1;
left.addSpacer(4);
const nr = left.addStack(); nr.bottomAlignContent();
const dn = nr.addText(String(daysLeft)); dn.font = Font.boldRoundedSystemFont(40); dn.textColor = fg;
nr.addSpacer(3);
const du = nr.addText("天"); du.font = Font.mediumSystemFont(13); du.textColor = muted;
left.addSpacer(4);
const dt = left.addText(TARGET_DATE); dt.font = Font.semiboldSystemFont(11); dt.textColor = accent;

row.addSpacer(14);
const right = row.addStack();
right.layoutVertically();
const hd = right.addText("今日学习任务"); hd.font = Font.semiboldSystemFont(12); hd.textColor = fg;
right.addSpacer(6);
if (!TASKS.length) {
  const em = right.addText("点击打开网页添加任务"); em.font = Font.mediumSystemFont(12); em.textColor = muted;
} else {
  for (const item of TASKS) {
    const tr = right.addStack(); tr.centerAlignContent();
    const mk = tr.addText(item.done ? "● " : "○ "); mk.font = Font.systemFont(11); mk.textColor = item.done ? accent : muted;
    const tx = tr.addText(item.title); tx.font = Font.mediumSystemFont(12); tx.textColor = item.done ? muted : fg; tx.lineLimit = 1;
    right.addSpacer(4);
  }
}
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();`;
  }

  async function loadScriptableSnippet() {
    if (state.mode === 'server') {
      try {
        const res = await fetch(`./api/widget/scriptable?userId=${encodeURIComponent(state.userId)}`);
        if (res.ok) { state.scriptableCode = await res.text(); return; }
      } catch {}
    }
    state.scriptableCode = buildLocalScriptableCode();
  }

  function syncFocusNavChrome() {
    const f = state.focus;
    const running = Boolean(f && f.running && state.data && state.data.user);
    const remStr = formatTimer(getFocusRemainingSec());
    if (navFocusBtn) {
      navFocusBtn.classList.toggle('is-running', running);
      navFocusBtn.classList.toggle('hidden', !(state.data && state.data.user));
    }
    if (navFocusLabel) {
      navFocusLabel.textContent = running ? remStr : '专注';
    }
    if (liveFocusIsland) {
      liveFocusIsland.classList.toggle('hidden', !running);
      if (liveFocusIslandLabel) liveFocusIslandLabel.textContent = f.label || '专注学习';
      if (liveFocusIslandClock) liveFocusIslandClock.textContent = remStr;
    }
    if (topNav) {
      topNav.classList.toggle('has-live-island', running);
    }
  }

  function closeQuickCreateMenu() {
    state.quickCreateOpen = false;
    if (fabAdd) {
      fabAdd.classList.remove('is-open');
      fabAdd.setAttribute('aria-expanded', 'false');
    }
    if (quickCreatePopover) {
      quickCreatePopover.classList.remove('is-open');
      quickCreatePopover.setAttribute('aria-hidden', 'true');
    }
    if (quickCreateBackdrop) quickCreateBackdrop.classList.add('hidden');
  }

  function openQuickCreateMenu() {
    if (!state.data || !state.data.user) return;
    state.quickCreateOpen = true;
    if (fabAdd) {
      fabAdd.classList.add('is-open');
      fabAdd.setAttribute('aria-expanded', 'true');
    }
    if (quickCreatePopover) {
      quickCreatePopover.classList.add('is-open');
      quickCreatePopover.setAttribute('aria-hidden', 'false');
    }
    if (quickCreateBackdrop) quickCreateBackdrop.classList.remove('hidden');
  }

  function toggleQuickCreateMenu() {
    if (state.quickCreateOpen) closeQuickCreateMenu();
    else openQuickCreateMenu();
  }

  function syncHeader() {
    const u = state.data && state.data.user;
    if (u) {
      navAvatar.textContent = u.avatar;
      navAvatar.style.background = u.color || 'var(--accent)';
      navUsername.textContent = u.name;
    } else {
      navAvatar.textContent = '我';
      navAvatar.style.background = 'var(--accent)';
      navUsername.textContent = '统一账户';
    }
    const p = getPack();
    const compactMap = { mistakes: p.reviewNotebook, groups: p.groupTitle, exams: p.examTitle, desktop: p.tabs.desktop };
    compactTitle.textContent = u
      ? (state.activeTab === 'today' ? getRelativeDayTitle(state.selectedDate) : (compactMap[state.activeTab] || TAB_TITLES[state.activeTab] || '时序'))
      : '时序';
    if (liquidDockWrap) liquidDockWrap.classList.toggle('hidden', !u);
    if (fabAdd) fabAdd.classList.toggle('is-hidden', !u);
    if (!u) closeQuickCreateMenu();
    syncFocusNavChrome();
  }

  // =========================================================================
  // Timeline & Monthly Progress Calendar
  // =========================================================================

  function buildTimelineSection(tasks) {
    const today = todayKey();
    const yesterday = shiftDateISO(today, -1);
    const tomorrow = shiftDateISO(today, 1);
    const sel = state.selectedDate;

    const railDates = [];
    for (let i = -3; i <= 3; i++) railDates.push(shiftDateISO(sel, i));

    let monthHtml = '';
    if (state.showMonthCalendar) {
      const [y, m] = state.viewMonth.split('-').map(Number);
      const firstDay = new Date(y, m - 1, 1);
      const daysInMonth = new Date(y, m, 0).getDate();
      const startOffset = (firstDay.getDay() + 6) % 7;

      let monthDoneCount = 0;
      let monthPerfectDays = 0;
      let monthScheduledDays = 0;
      let monthPctSum = 0;

      const cells = [];
      for (let pad = 0; pad < startOffset; pad++) cells.push('<div></div>');
      for (let day = 1; day <= daysInMonth; day++) {
        const ds = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const st = getDayStats(tasks, ds);
        if (st.total > 0) {
          monthScheduledDays++;
          monthDoneCount += st.done;
          monthPctSum += st.pct;
          if (st.done === st.total) monthPerfectDays++;
        }
        const ringColor = st.total === 0
          ? 'transparent'
          : (st.done === st.total ? 'var(--green)' : (st.done > 0 ? 'var(--accent)' : 'var(--text-tertiary)'));
        const ringPct = st.total === 0 ? 0 : (st.done > 0 ? st.pct : 100);
        const ringOpacity = st.total > 0 && st.done === 0 ? '0.28' : '1';
        const r = 14;
        const c = 2 * Math.PI * r;
        const off = c * (1 - ringPct / 100);

        cells.push(`
          <button class="cal-cell ${ds === sel ? 'is-selected' : ''} ${ds === today ? 'is-today' : ''}" data-action="pick-date" data-date="${ds}">
            <span class="cal-day-ring">
              <svg width="34" height="34" viewBox="0 0 34 34">
                <circle class="ring-track" cx="17" cy="17" r="${r}" stroke-width="2.6" />
                ${st.total > 0 ? `<circle class="ring-fill" cx="17" cy="17" r="${r}" stroke="${ringColor}" stroke-opacity="${ringOpacity}" stroke-width="2.6" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" />` : ''}
              </svg>
              <span class="cal-day-num">${day}</span>
            </span>
          </button>
        `);
      }

      const avgPct = monthScheduledDays ? Math.round(monthPctSum / monthScheduledDays) : 0;

      monthHtml = `
        <div class="month-panel">
          <div class="month-nav">
            <span class="month-label tabular">${y} 年 ${m} 月任务进程</span>
            <div class="month-nav-btns">
              <button class="month-arrow-btn" data-action="shift-month" data-delta="-1" aria-label="上个月">‹</button>
              <button class="btn-secondary btn-sm" style="padding:4px 10px;font-size:11px;" data-action="pick-date" data-date="${today}">回今日</button>
              <button class="month-arrow-btn" data-action="shift-month" data-delta="1" aria-label="下个月">›</button>
            </div>
          </div>

          <div class="month-kpi-strip">
            <div class="month-kpi">
              <div class="month-kpi-val">${monthDoneCount}</div>
              <div class="month-kpi-lbl">本月已完成</div>
            </div>
            <div class="month-kpi">
              <div class="month-kpi-val" style="color:var(--green);">${monthPerfectDays} 天</div>
              <div class="month-kpi-lbl">全勤达标</div>
            </div>
            <div class="month-kpi">
              <div class="month-kpi-val" style="color:var(--accent);">${avgPct}%</div>
              <div class="month-kpi-lbl">月均达成率</div>
            </div>
          </div>

          <div class="cal-weekdays">
            <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
          </div>
          <div class="cal-grid">${cells.join('')}</div>
          <div class="cal-legend">
            <span class="cal-legend-item"><span class="legend-dot" style="background:var(--green);"></span>全部完成</span>
            <span class="cal-legend-item"><span class="legend-dot" style="background:var(--accent);"></span>进行中</span>
            <span class="cal-legend-item"><span class="legend-dot" style="background:var(--text-tertiary);opacity:0.45;"></span>待开始</span>
          </div>
        </div>
      `;
    }

    return `
      <section class="card timeline-card">
        <div class="timeline-top">
          <div class="segmented-control" role="tablist" aria-label="快速切换昨日今日明日">
            <button class="seg-btn ${sel === yesterday ? 'is-active' : ''}" data-action="pick-date" data-date="${yesterday}">昨日</button>
            <button class="seg-btn ${sel === today ? 'is-active' : ''}" data-action="pick-date" data-date="${today}">今日</button>
            <button class="seg-btn ${sel === tomorrow ? 'is-active' : ''}" data-action="pick-date" data-date="${tomorrow}">明日</button>
          </div>
          <button class="month-toggle-btn ${state.showMonthCalendar ? 'is-open' : ''}" data-action="toggle-month-cal">
            <span>${state.showMonthCalendar ? '收起月历' : '月进程'}</span>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 9l6 6 6-6"/>
            </svg>
          </button>
        </div>

        <div class="date-rail">
          ${railDates.map((ds) => {
            const d = parseDateISO(ds);
            const st = getDayStats(tasks, ds);
            const dotCls = st.total === 0 ? '' : (st.done === st.total ? 'has-all' : (st.done > 0 ? 'has-partial' : 'has-todo'));
            return `
              <button class="date-chip ${ds === sel ? 'is-selected' : ''} ${ds === today ? 'is-today' : ''}" data-action="pick-date" data-date="${ds}">
                <span class="date-chip-wk">${WEEKDAYS_SHORT[d.getDay()]}</span>
                <span class="date-chip-num">${d.getDate()}</span>
                <span class="date-chip-dot ${dotCls}"></span>
              </button>
            `;
          }).join('')}
        </div>

        ${monthHtml}
      </section>
    `;
  }

  // =========================================================================
  // View Rendering (Scroll-Preserving, Zero-Flicker)
  // =========================================================================

  function renderView(animate = true) {
    if (!state.data) return;
    if (!isFormField(document.activeElement)) {
      document.documentElement.classList.remove('ios-input-focused');
    }
    syncHeader();

    const modalOpen = !modalPage.classList.contains('hidden');
    const savedScroll = modalOpen ? savedPageScrollY : (window.scrollY || 0);
    if (animate && !modalOpen && typeof viewContainer.animate === 'function') {
      try {
        const useSpring = state.prefs && state.prefs.springMotion !== false;
        const dx = useSpring ? (state.navDirection === 'left' ? '-16px' : '16px') : '0px';
        viewContainer.animate(
          [
            { opacity: 0.25, transform: `translate3d(${dx}, 4px, 0) scale(0.992)` },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
          ],
          { duration: useSpring ? 290 : 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      } catch {}
    }

    if (!state.data.user) {
      if (!state.authModeExplicit && state.data.users.length === 0 && state.authMode === 'login' && !state.pendingRestore) {
        state.authMode = 'register';
      }
      viewContainer.innerHTML = buildUnifiedAuthView();
      bindUnifiedAuthEvents();
      return;
    }

    const p = getPack();
    const offlineBanner = !state.isOnline ? `
      <div class="offline-banner" role="status">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span class="offline-banner-dot"></span>
          <span>离线模式运行中 · 所有学习任务、错题本与复习进度自动保存在本机</span>
        </div>
      </div>
    ` : '';

    const focusCapsule = state.focus.running ? `
      <div class="focus-live-bar" data-action="open-focus" role="button" aria-label="展开正在运行的专注计时">
        <div class="focus-live-left">
          <span class="focus-live-dot"></span>
          <span class="focus-live-label">${esc(p.focusLivePrefix)} · ${esc(state.focus.label)}</span>
        </div>
        <span id="live-focus-bar-clock" class="focus-live-time">${formatTimer(getFocusRemainingSec())}</span>
      </div>
    ` : '';

    if (state.activeTab === 'today') {
      viewContainer.innerHTML = offlineBanner + focusCapsule + buildTodayView();
    } else if (state.activeTab === 'mistakes') {
      viewContainer.innerHTML = offlineBanner + focusCapsule + buildMistakesView();
      bindMistakesViewEvents();
    } else if (state.activeTab === 'groups') {
      viewContainer.innerHTML = offlineBanner + focusCapsule + buildGroupsView();
      bindGroupFeedComposer();
    } else if (state.activeTab === 'exams') {
      viewContainer.innerHTML = offlineBanner + focusCapsule + buildExamsView();
    } else if (state.activeTab === 'desktop') {
      viewContainer.innerHTML = offlineBanner + focusCapsule + buildDesktopView();
      requestAnimationFrame(() => {
        const previewImg = document.getElementById('wallpaper-preview-img');
        if (previewImg) previewImg.src = renderLockscreenCanvasDataUrl(true);
      });
      loadScriptableSnippet().then(() => {
        const codeEl = document.getElementById('scriptable-code-preview');
        if (codeEl) codeEl.textContent = state.scriptableCode;
      });
    }

    if (!animate && !modalOpen) window.scrollTo(0, savedScroll);
    manageGroupRealtime();
  }

  function buildUnifiedAuthView() {
    const p = getPack();
    const isReg = state.authMode === 'register';
    const invite = state.pendingInvite;
    const restore = state.pendingRestore;
    const cloudReady = state.mode === 'server' || state.mode === 'supabase';
    const existingUsers = (state.data && state.data.users) || [];

    return `
      <div style="padding:18px 4px 12px;text-align:center;">
        <img src="./icons/apple-touch-icon.png" alt="时序图标" style="width:72px;height:72px;border-radius:18px;box-shadow:0 12px 28px rgba(0,113,227,0.22);margin-bottom:14px;" />
        <h1 class="page-title" style="font-size:28px;">${esc(p.authTitle)}</h1>
        <p style="font-size:13px;line-height:1.55;color:var(--text-secondary);margin:8px auto 14px;max-width:310px;">
          ${cloudReady
            ? '云端永久记忆已开启：无论网站升级或更换任意设备，登录同一账户即可自动恢复全部学习记录。'
            : '账户数据采用本地双层永久存储，网站升级绝不丢失；更换设备时可通过换机迁移码或备份文件完整恢复。'}
        </p>

        <div style="margin-bottom:16px;">
          <button type="button" class="btn-secondary btn-sm" data-action="open-style-packs">
            当前主题：${esc(p.name)} · 切换风格 ›
          </button>
        </div>

        ${restore ? `
          <div class="card card-padded" style="text-align:left;margin-bottom:14px;">
            <div style="font-size:12px;font-weight:700;color:var(--green);">已识别换机迁移数据包</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px;">账户：${esc(restore.user.name)} (@${esc(restore.user.account)})</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;">包含 ${(restore.categories || []).length} 个大标题 · ${(restore.tasks || []).length} 项任务 · ${(restore.exams || []).length} 个倒计时</div>
            <form id="form-unlock-restore" style="margin-top:12px;">
              <div class="field" style="margin-bottom:10px;">
                <input id="input-restore-pwd" class="input" type="password" required placeholder="输入原账户密码以解锁恢复全部数据" />
              </div>
              <button type="submit" class="btn-primary btn-block">验证密码并恢复全部数据</button>
            </form>
          </div>
        ` : ''}

        ${invite && invite.sharedGroup ? `
          <div class="card card-padded" style="text-align:left;margin-bottom:14px;">
            <div style="font-size:12px;font-weight:600;color:var(--accent);">收到学习小组邀请</div>
            <div style="font-size:15px;font-weight:700;margin-top:3px;">${esc(invite.sharedGroup.name)}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">共同目标：${esc(invite.sharedGroup.examName)} · ${esc(invite.sharedGroup.targetDate)}</div>
          </div>
        ` : ''}

        <div class="card card-padded" style="text-align:left;">
          <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;margin-bottom:16px;">
            <button type="button" class="seg-btn ${!isReg ? 'is-active' : ''}" id="auth-tab-login">登录已有账户</button>
            <button type="button" class="seg-btn ${isReg ? 'is-active' : ''}" id="auth-tab-register">注册统一账户</button>
          </div>

          <form id="form-unified-auth">
            <div class="field">
              <label class="field-label" for="input-auth-account">统一账号（手机号 / 英文账号）</label>
              <input id="input-auth-account" class="input" type="text" required maxlength="40" autocomplete="username" placeholder="例如：13800138000 或 alex" />
            </div>
            ${isReg ? `
              <div class="field">
                <label class="field-label" for="input-auth-name">显示昵称</label>
                <input id="input-auth-name" class="input" type="text" required maxlength="16" placeholder="例如：小陈" />
              </div>
            ` : ''}
            <div class="field">
              <label class="field-label" for="input-auth-pwd">${isReg ? '设置登录密码（至少 4 位）' : '输入登录密码'}</label>
              <input id="input-auth-pwd" class="input" type="password" required minlength="4" autocomplete="${isReg ? 'new-password' : 'current-password'}" placeholder="••••••" />
            </div>
            <button type="submit" class="btn-primary btn-block">${isReg ? '注册并记住账户' : '登录并恢复数据'}</button>
          </form>

          <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-separator);display:flex;justify-content:space-between;align-items:center;font-size:12px;">
            <span style="color:var(--text-secondary);">从旧手机迁移数据？</span>
            <button type="button" style="color:var(--accent);font-weight:600;" data-action="trigger-import-backup">导入账户备份文件</button>
          </div>
        </div>

        ${existingUsers.length ? `
          <div style="margin-top:14px;text-align:left;">
            <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin:0 4px 8px;">本机已记忆的统一账户</div>
            ${existingUsers.map((u) => `
              <button class="account-row" data-quick-fill-account="${esc(u.account)}">
                <div class="account-left">
                  <span class="avatar-dot" style="width:30px;height:30px;font-size:12px;background:${u.color}">${esc(u.avatar)}</span>
                  <div style="text-align:left;">
                    <div style="font-size:14px;font-weight:600;">${esc(u.name)}</div>
                    <div style="font-size:11px;color:var(--text-secondary);">@${esc(u.account)}</div>
                  </div>
                </div>
                <span style="font-size:12px;color:var(--accent);font-weight:600;">快速登录</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function bindUnifiedAuthEvents() {
    const loginTab = document.getElementById('auth-tab-login');
    const regTab = document.getElementById('auth-tab-register');
    if (loginTab) loginTab.addEventListener('click', () => { state.authMode = 'login'; state.authModeExplicit = true; renderView(false); });
    if (regTab) regTab.addEventListener('click', () => { state.authMode = 'register'; state.authModeExplicit = true; renderView(false); });

    const unlockForm = document.getElementById('form-unlock-restore');
    if (unlockForm && state.pendingRestore) {
      unlockForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pwd = document.getElementById('input-restore-pwd').value;
        try {
          const res = await api('/api/account/import', {
            method: 'POST',
            body: JSON.stringify({ snapshot: state.pendingRestore, password: pwd })
          });
          state.pendingRestore = null;
          saveSession(res.user.id, res.user.account);
          await loadBootstrap(false);
          showHud(`欢迎回来，${res.user.name}！数据已完整恢复`);
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    }

    const authForm = document.getElementById('form-unified-auth');
    if (authForm) {
      authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        blurActiveInput();
        const account = document.getElementById('input-auth-account').value.trim();
        const password = document.getElementById('input-auth-pwd').value;
        try {
          if (state.authMode === 'register') {
            const name = document.getElementById('input-auth-name').value.trim();
            const payload = { account, name, password };
            if (state.pendingInvite) {
              payload.joinCode = state.pendingInvite.code;
              payload.sharedGroup = state.pendingInvite.sharedGroup;
            }
            const res = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
            saveSession(res.user.id, res.user.account);
            const joined = Boolean(state.pendingInvite);
            state.pendingInvite = null;
            if (joined) { state.activeTab = 'groups'; syncTabButtons(); }
            await loadBootstrap(false);
            if (state.prefs.introEnabled) {
              try { sessionStorage.setItem('shixu_intro_played', '1'); } catch {}
              playAppleIntroAnimation({ force: true });
            } else {
              showHud(`统一账户 @${res.user.account} 已创建并记住`);
            }
          } else {
            const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ account, password }) });
            saveSession(res.user.id, res.user.account);
            await loadBootstrap(false);
            if (state.prefs.introEnabled) {
              try { sessionStorage.setItem('shixu_intro_played', '1'); } catch {}
              playAppleIntroAnimation({ force: true });
            } else {
              showHud(`欢迎回来，${res.user.name}`);
            }
          }
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    }

    viewContainer.querySelectorAll('[data-quick-fill-account]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.authMode = 'login';
        renderView(false);
        const accInput = document.getElementById('input-auth-account');
        const pwdInput = document.getElementById('input-auth-pwd');
        if (accInput) accInput.value = btn.dataset.quickFillAccount;
        if (pwdInput) pwdInput.focus();
      });
    });
  }

  function buildTodayView() {
    const p = getPack();
    const { user, tasks, categories, exams, groups } = state.data;
    const sel = state.selectedDate;
    const pinned = exams[0];
    const dayStats = getDayStats(tasks, sel); // normal + wrong_question ONLY
    const kpStats = getKnowledgePointsOnDate(tasks, sel); // independent knowledge_point review queue
    const primaryGroup = groups[0];
    const realmLabel = state.stylePack === 'xianxia' ? getXianxiaRealm(user.streak) : '';

    const allReviewTasks = tasks.filter((t) => isReviewTask(t));
    const dayWrongQCount = dayStats.list.filter((t) => isWrongQuestionTask(t)).length;
    const dayTodoCount = dayStats.list.filter((t) => !isTaskDoneOnDate(t, sel)).length;

    const visibleList = dayStats.list.filter((t) => {
      if (state.taskFilter === 'review') return isWrongQuestionTask(t);
      if (state.taskFilter === 'todo') return !isTaskDoneOnDate(t, sel);
      return true;
    });

    const colorMap = new Map();
    for (const c of categories) colorMap.set(c.name, c.color);

    const groupMap = new Map();
    for (const c of categories) {
      const catTasks = visibleList.filter((t) => t.category === c.name);
      if (catTasks.length) groupMap.set(c.name, catTasks);
    }
    for (const t of visibleList) {
      const key = t.category || '未分组';
      if (!groupMap.has(key)) groupMap.set(key, []);
      if (!groupMap.get(key).includes(t)) groupMap.get(key).push(t);
    }

    const groupedEntries = Array.from(groupMap.entries()).map(([catName, items]) => {
      const sorted = [...items].sort((a, b) => Number(isTaskDoneOnDate(a, sel)) - Number(isTaskDoneOnDate(b, sel)));
      return {
        name: catName,
        color: colorMap.get(catName) || 'var(--accent)',
        items: sorted,
        done: sorted.filter((t) => isTaskDoneOnDate(t, sel)).length
      };
    });

    const kpDockHtml = kpStats.total > 0 ? `
      <section class="kp-daily-dock" id="kp-daily-dock">
        <div class="kp-daily-dock-head" data-action="toggle-kp-dock" role="button" aria-expanded="${Boolean(state.kpDockExpanded)}">
          <div class="kp-daily-dock-left">
            <span class="kp-daily-dock-icon">知</span>
            <div style="min-width:0;">
              <div style="font-size:14px;font-weight:700;letter-spacing:-0.015em;color:var(--text-primary);">
                错误知识点 · 独立复习队列
              </div>
              <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;" class="tabular">
                ${kpStats.pending > 0
                  ? `${sel === todayKey() ? '今日' : formatShortMD(sel)}待复 ${kpStats.pending} 条${kpStats.overdueCount > 0 ? `（含 ${kpStats.overdueCount} 条逾期）` : ''} · 不混入每日任务`
                  : `${sel === todayKey() ? '今日' : formatShortMD(sel)} ${kpStats.total} 条知识点已全部复习 ✓`}
              </div>
            </div>
          </div>
          <div class="kp-daily-dock-actions">
            <button type="button" class="btn-primary btn-sm" style="padding:5px 10px;font-size:11.5px;" data-action="open-auto-review">▶ 滚动复习</button>
            <span style="font-size:12px;font-weight:600;color:var(--accent);padding:4px 2px;">${state.kpDockExpanded ? '收起 ▴' : '展开 ▾'}</span>
          </div>
        </div>
        ${state.kpDockExpanded ? `
          <div class="kp-daily-dock-body">
            ${kpStats.list.map((t) => {
              const doneKP = isTaskDoneOnDate(t, sel);
              const rInfo = getReviewRoundInfo(t, sel);
              const mObj = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
              const cColor = colorMap.get(t.category) || '#0071E3';
              return `
                <div class="kp-daily-dock-row" data-kp-dock-row="${t.id}">
                  <button type="button" style="flex:1;min-width:0;text-align:left;" data-action="edit-task" data-id="${t.id}">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span class="category-color-dot" style="width:7px;height:7px;background:${cColor};flex-shrink:0;"></span>
                      <span style="font-size:13.5px;font-weight:600;color:var(--text-primary);${doneKP ? 'text-decoration:line-through;opacity:0.55;' : ''}">${esc(t.title)}</span>
                    </div>
                    <div style="font-size:11px;color:var(--text-secondary);margin-top:3px;">
                      ${esc(t.category || '未分组')} · ${rInfo ? `第 ${rInfo.round}/${rInfo.total} 轮` : '遗忘曲线'}
                    </div>
                  </button>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    <button type="button" class="mastery-pill ${mObj.cls}" data-action="cycle-mastery" data-id="${t.id}">${mObj.label}</button>
                    ${doneKP
                      ? `<span style="font-size:11.5px;font-weight:600;color:var(--green);padding:4px 6px;">已复 ✓</span>`
                      : `<button type="button" class="btn-secondary btn-sm" style="color:var(--accent);padding:4px 9px;font-size:11.5px;" data-action="kp-dock-checkin" data-id="${t.id}">打卡</button>`}
                  </div>
                </div>
              `;
            }).join('')}
            <div style="display:flex;justify-content:flex-end;padding-top:6px;">
              <button type="button" style="font-size:12px;font-weight:600;color:var(--accent);" data-action="open-kp-notebook">前往错题本管理全部知识点 ›</button>
            </div>
          </div>
        ` : ''}
      </section>
    ` : '';

    return `
      <div class="page-header">
        <div>
          <div class="page-date">${formatDateCN(sel)}</div>
          <h1 class="page-title">${getRelativeDayTitle(sel)}</h1>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${realmLabel ? `<span class="realm-badge">${realmLabel}</span>` : ''}
          ${primaryGroup ? `
            <button type="button" class="btn-secondary btn-sm" data-action="goto-groups">${esc(p.tabs.groups)} ${primaryGroup.teamPct}%</button>
          ` : ''}
        </div>
      </div>

      ${pinned ? (state.prefs.heroCompact ? `
        <section class="hero-countdown is-compact" data-action="goto-exams" style="cursor:pointer;">
          <div class="hero-compact-row">
            <div class="hero-compact-left">
              <span class="hero-compact-tag">${esc(pinned.tag)}</span>
              <span class="hero-compact-name">${esc(pinned.name)}</span>
            </div>
            <div class="hero-compact-right">
              <span class="hero-compact-days tabular">${pinned.daysLeft}<span style="font-size:11px;font-weight:600;margin-left:2px;opacity:0.9;">天</span></span>
              <button type="button" class="hero-collapse-btn" data-action="toggle-hero-compact" aria-label="展开倒计时卡片">展开 ▾</button>
            </div>
          </div>
        </section>
      ` : `
        <section class="hero-countdown" data-action="goto-exams" style="cursor:pointer;">
          ${getHeroThemeMotifSVG()}
          <div class="hero-top">
            <span>${esc(pinned.tag)}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="hero-target-date">${esc(pinned.targetDate)}</span>
              <button type="button" class="hero-collapse-btn" data-action="toggle-hero-compact" aria-label="收折为精简条">收折 ▴</button>
            </div>
          </div>
          <h2 class="hero-exam-name">${esc(pinned.name)}</h2>
          <div class="hero-metrics">
            <div class="hero-days-wrap">
              <span class="hero-days-num">${pinned.daysLeft}</span>
              <span class="hero-days-unit">天</span>
            </div>
            <div class="hero-progress-meta">
              <div>约 ${Math.max(1, Math.ceil(pinned.daysLeft / 7))} 周 · ${esc(p.progressMeta)}</div>
              <div class="hero-progress-val tabular">${pinned.progress}%</div>
            </div>
          </div>
          <div class="hero-bar">
            <div class="hero-bar-fill" style="width:${pinned.progress}%"></div>
          </div>
        </section>
      `) : `
        <section class="card card-padded" style="text-align:center;padding:20px 18px;">
          <div style="font-size:15px;font-weight:700;">${esc(p.countdownEmptyTitle)}</div>
          <p style="font-size:12px;color:var(--text-secondary);margin:5px 0 12px;">${esc(p.countdownEmptyDesc)}</p>
          <button type="button" class="btn-primary btn-sm" data-action="open-add-exam">${esc(p.countdownEmptyBtn)}</button>
        </section>
      `}

      ${buildTimelineSection(tasks)}

      <section class="summary-strip">
        <button type="button" class="card summary-tile" data-action="open-analytics" style="text-align:left;">
          <div>
            <div class="summary-label">${sel === todayKey() ? esc(p.tileProgressToday) : esc(p.tileProgressOther)}</div>
            <div class="summary-value tabular">${dayStats.done} / ${dayStats.total}</div>
            <div class="summary-sub" style="color:var(--accent);font-weight:500;">${state.stylePack === 'xianxia' ? `${realmLabel} · 复盘 ›` : `连续 ${user.streak} 天 · 复盘 ›`}</div>
          </div>
          <div class="ring-box">
            ${ringSVG(dayStats.pct, 48, 5, dayStats.pct === 100 && dayStats.total > 0 ? 'var(--green)' : 'var(--accent)')}
            <span class="ring-center">${dayStats.pct}%</span>
          </div>
        </button>

        <button type="button" class="card summary-tile" data-action="open-focus" style="text-align:left;">
          <div>
            <div class="summary-label">${esc(p.tileFocus)}</div>
            <div class="summary-value tabular">${user.focusMinutesToday || 0}<span style="font-size:13px;font-weight:500;margin-left:2px;">分</span></div>
            <div class="summary-sub" style="color:var(--accent);font-weight:500;">${state.focus.running ? esc(p.tileFocusRunning) : esc(p.tileFocusCta)}</div>
          </div>
          <div class="ring-box">
            ${ringSVG(Math.min(100, Math.round(((user.focusMinutesToday || 0) / 180) * 100)), 48, 5, 'var(--green)')}
            <span class="ring-center" style="font-size:10px;">${esc(p.focusRingLabel)}</span>
          </div>
        </button>
      </section>

      <div class="section-header">
        <h2 class="section-title">${formatDateCN(sel)} · ${esc(p.taskSeqLabel)}</h2>
        <button type="button" class="section-action" style="color:var(--text-secondary);" data-action="open-manage-categories">${esc(p.manageCatsBtn)}</button>
      </div>

      ${(() => {
        const filterIdx = state.taskFilter === 'review' ? 1 : (state.taskFilter === 'todo' ? 2 : 0);
        return `
          <div class="task-filter-bar">
            <div class="spring-seg" style="--seg-count:3;--seg-idx:${filterIdx};flex:1;">
              <div class="spring-seg-thumb" aria-hidden="true"></div>
              <button type="button" class="seg-btn ${state.taskFilter === 'all' ? 'is-active' : ''}" data-action="set-task-filter" data-filter="all">全部 (${dayStats.total})</button>
              <button type="button" class="seg-btn ${state.taskFilter === 'review' ? 'is-active' : ''}" data-action="set-task-filter" data-filter="review">错题订正 (${dayWrongQCount})</button>
              <button type="button" class="seg-btn ${state.taskFilter === 'todo' ? 'is-active' : ''}" data-action="set-task-filter" data-filter="todo">待完成 (${dayTodoCount})</button>
            </div>
            <button type="button" class="review-notebook-btn" data-action="open-review-notebook">
              <span>${esc(p.reviewNotebook)}</span>
              <span class="tabular">${allReviewTasks.length}</span>
            </button>
          </div>
        `;
      })()}

      ${groupedEntries.length >= 2 ? (() => {
        const allCollapsed = groupedEntries.every((g) => state.collapsedCategories.has(g.name));
        return `
          <div class="collapse-all-row">
            <span style="font-size:12px;color:var(--text-tertiary);">共 ${groupedEntries.length} 个大标题 · 点击标题栏可收起</span>
            <button type="button" class="collapse-all-btn" id="btn-toggle-all-cats" data-action="toggle-all-categories">
              ${allCollapsed ? '全部展开' : '全部收起'}
            </button>
          </div>
        `;
      })() : ''}

      ${groupedEntries.length ? `
        <div class="category-groups-stack">
          ${groupedEntries.map((grp) => {
            const isCollapsed = state.collapsedCategories.has(grp.name);
            const catPct = grp.items.length ? Math.round((grp.done / grp.items.length) * 100) : 0;
            const catWrongQCount = grp.items.filter((x) => isWrongQuestionTask(x)).length;
            const statusText = catPct === 100 && grp.items.length > 0
              ? '全部完成'
              : (catWrongQCount > 0 ? `含 ${catWrongQCount} 错题订正` : `${catPct}% 进度`);
            return `
              <section class="card category-block ${isCollapsed ? 'is-collapsed' : ''}" data-cat-block="${esc(grp.name)}">
                <div class="category-block-head" data-action="toggle-category-collapse" data-category="${esc(grp.name)}" role="button" aria-expanded="${!isCollapsed}">
                  <div class="category-head-toggle">
                    ${CHEVRON_DOWN_SVG}
                    <div class="category-head-text">
                      <div class="category-title-line">
                        <span class="category-color-dot" style="background:${grp.color}"></span>
                        <h3 class="category-big-title">${esc(grp.name)}</h3>
                      </div>
                      <div class="category-mini-progress">
                        <div class="category-mini-track">
                          <div class="category-mini-fill" style="width:${catPct}%;background:${catPct === 100 ? 'var(--green)' : grp.color};"></div>
                        </div>
                        <span class="category-mini-meta tabular">${statusText}</span>
                      </div>
                    </div>
                  </div>
                  <div class="category-head-right">
                    <span class="category-count">${grp.done} / ${grp.items.length}</span>
                    <button type="button" class="category-quick-add" data-action="open-add-task-in-cat" data-category="${esc(grp.name)}" title="在「${esc(grp.name)}」下添加任务">+</button>
                  </div>
                </div>

                <div class="category-body-collapse">
                  <div class="category-body-inner">
                    <div class="ios-list">
                      ${grp.items.map((t) => {
                        const done = isTaskDoneOnDate(t, sel);
                        const isWrongQ = isWrongQuestionTask(t);
                        const roll = isWrongQ ? (Number(t.rolloverCount) || 0) : 0;
                        return `
                          <div class="task-row ${done ? 'is-done' : ''} ${isWrongQ ? 'is-review-task' : ''}" data-task-row="${t.id}">
                            <button type="button" class="task-check-btn" data-action="toggle-task" data-id="${t.id}" aria-label="${isWrongQ ? '完成订正并自动删除' : (done ? '取消完成' : '标记完成')}">
                              <svg class="task-check-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M4.5 10.5l3.6 3.6 7.4-7.8"/>
                              </svg>
                            </button>
                            <button type="button" class="task-main" data-action="edit-task" data-id="${t.id}">
                              <div class="task-title">${esc(t.title)}</div>
                              ${isWrongQ && t.mistakeNote ? `<div class="task-mistake-note">${esc(t.mistakeNote)}</div>` : ''}
                              <div class="task-meta">
                                ${isWrongQ
                                  ? `<span class="mistake-kind-pill is-wq">错题订正 · 完成后自动移除</span>${roll > 0 ? `<span class="wq-rollover-tag">顺延第 ${roll} 天</span>` : ''}`
                                  : ''}
                                <span class="tabular">${t.durationMin} 分钟</span>
                                ${t.repeatDaily ? '<span>· 每日重复</span>' : ''}
                              </div>
                            </button>
                            <button type="button" class="task-delete-btn" data-action="delete-task" data-id="${t.id}" aria-label="删除任务" title="删除">
                              ${CLOSE_ICON_SVG}
                            </button>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                </div>
              </section>
            `;
          }).join('')}
        </div>
      ` : `
        <section class="card empty-box">
          <div style="font-size:15px;font-weight:600;color:var(--text-primary);">
            ${state.taskFilter === 'review'
              ? `${getRelativeDayTitle(sel)}暂无错题订正任务`
              : (state.taskFilter === 'todo' && dayStats.total > 0
                ? `${getRelativeDayTitle(sel)}全部任务已完成`
                : `${getRelativeDayTitle(sel)}${esc(p.taskEmptyTitleSuffix)}`)}
          </div>
          <p style="font-size:12px;margin:6px 0 14px;">
            ${state.taskFilter === 'review'
              ? '错题订正作为当日/明日任务提醒：勾选完成后自动删除，未完成次日顺延；错误知识点已独立归入复习队列，不再挤占每日任务。'
              : esc(p.taskEmptyDesc)}
          </p>
          <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px;">
            ${state.taskFilter !== 'all' ? `<button type="button" class="btn-secondary btn-sm" data-action="set-task-filter" data-filter="all">查看全部任务</button>` : ''}
            <button type="button" class="btn-secondary btn-sm" style="color:var(--orange);" data-action="open-add-review">${esc(p.addReviewBtn)}</button>
            <button type="button" class="btn-primary btn-sm" data-action="open-add-task">${esc(p.addTaskBtn)}</button>
          </div>
        </section>
      `}

      ${kpDockHtml}
    `;
  }

  function getFilteredMistakeEntries() {
    const today = todayKey();
    const allReviews = ((state.data && state.data.tasks) || []).filter((t) => isReviewTask(t));
    const enriched = allReviews.map((t) => ({ task: t, metrics: computeEbbinghausMetrics(t, today) }));

    // Sort by urgency desc so most urgent corrections & knowledge points always surface first
    enriched.sort((a, b) => {
      if (b.metrics.urgencyScore !== a.metrics.urgencyScore) return b.metrics.urgencyScore - a.metrics.urgencyScore;
      return (b.task.createdAt || 0) - (a.task.createdAt || 0);
    });

    const q = (state.mistakeSearch || '').trim().toLowerCase();
    return enriched.filter(({ task: t, metrics: m }) => {
      if (state.mistakeKindFilter === 'wrong_question' && !isWrongQuestionTask(t)) return false;
      if (state.mistakeKindFilter === 'knowledge_point' && !isKnowledgePointTask(t)) return false;
      if (state.mistakeFilter === 'due' && !m.isDueNow) return false;
      if (state.mistakeFilter === 'weak' && (isWrongQuestionTask(t) || (t.mastery || 'weak') !== 'weak')) return false;
      if (state.mistakeFilter === 'reviewing' && (isWrongQuestionTask(t) || t.mastery !== 'reviewing')) return false;
      if (state.mistakeFilter === 'mastered' && (isWrongQuestionTask(t) || t.mastery !== 'mastered')) return false;
      if (state.mistakeSubject !== 'all' && (t.category || '未分组') !== state.mistakeSubject) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.mistakeNote || ''} ${t.mistakeReason || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMistakeCardsHTML(entries) {
    const p = getPack();
    const today = todayKey();
    const cats = (state.data && state.data.categories) || [];
    const catColorMap = new Map(cats.map((c) => [c.name, c.color]));

    if (!entries.length) {
      const totalMistakes = ((state.data && state.data.tasks) || []).filter((t) => isReviewTask(t)).length;
      const emptyLabel = state.mistakeKindFilter === 'wrong_question'
        ? '暂无待订正错题'
        : (state.mistakeKindFilter === 'knowledge_point' ? '暂无错误知识点' : `还没有录入任何${esc(p.reviewLabel)}`);
      return `
        <section class="card empty-box">
          <div style="font-size:15px;font-weight:600;color:var(--text-primary);">
            ${totalMistakes && state.mistakeKindFilter === 'all' ? '当前筛选条件下暂无匹配记录' : emptyLabel}
          </div>
          <p style="font-size:12px;margin:6px 0 14px;line-height:1.55;">
            ${state.mistakeKindFilter === 'wrong_question'
              ? '记录错题后将自动排入明日提醒订正：勾选完成即自动删除，若未完成则次日自动顺延提醒。'
              : (state.mistakeKindFilter === 'knowledge_point'
                ? '记录错误知识点后，系统将从明日起按艾宾浩斯遗忘曲线自动排期并支持滚动复习。'
                : '支持区分「错题订正」（明日提醒、完成后自动删除、未完成次日顺延）与「错误知识点」（明日起进入遗忘曲线复习计划）。')}
          </p>
          <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px;">
            ${totalMistakes ? `<button type="button" class="btn-secondary btn-sm" data-action="reset-mistake-filters">显示全部</button>` : ''}
            <button type="button" class="btn-primary btn-sm" data-action="open-quick-mistake">+ 一键记录错题 / 知识点</button>
          </div>
        </section>
      `;
    }

    const renderSingleMistakeCard = ({ task: t, metrics: m }) => {
      const isWrongQ = isWrongQuestionTask(t);
      const masteryObj = !isWrongQ ? (MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak) : null;
      const catColor = catColorMap.get(t.category) || '#0071E3';
      const dates = Array.isArray(t.reviewDates) && t.reviewDates.length ? t.reviewDates : [t.date];
      const doneSet = new Set(Array.isArray(t.completedDates) ? t.completedDates : []);
      const doneToday = doneSet.has(today);
      return `
        <article class="card mistake-card ${m.isDueNow ? 'is-due' : ''}" data-mistake-card="${t.id}" data-mistake-kind="${isWrongQ ? 'wrong_question' : 'knowledge_point'}">
          <div class="mistake-card-head">
            <div style="min-width:0;flex:1;">
              <div class="mistake-card-badges">
                <span class="mistake-kind-pill ${isWrongQ ? 'is-wq' : 'is-kp'}">${isWrongQ ? '错题订正' : '错误知识点'}</span>
                <span class="mistake-cat-pill">
                  <span class="category-color-dot" style="width:7px;height:7px;background:${catColor};"></span>
                  ${esc(t.category || '未分组')}
                </span>
                <span class="mistake-retention-badge ${m.badgeCls} tabular">${esc(m.dueLabel)}</span>
                ${t.mistakeReason ? `<span class="mistake-reason-tag">${esc(t.mistakeReason)}</span>` : ''}
              </div>
              <div class="mistake-card-title">${esc(t.title)}</div>
            </div>
            ${masteryObj ? `
              <button type="button" class="mastery-pill ${masteryObj.cls}" data-action="cycle-mastery" data-id="${t.id}" title="点击切换掌握状态">${masteryObj.label}</button>
            ` : ''}
          </div>

          ${t.mistakeNote ? `<div class="mistake-solution-box">${esc(t.mistakeNote)}</div>` : ''}

          ${isWrongQ ? `
            <div class="review-schedule-preview" style="margin-top:10px;">
              <span class="review-date-chip">提醒日期 ${formatShortMD(t.date)}</span>
              <span class="review-date-chip">完成后自动删除</span>
              <span class="review-date-chip">未完成次日顺延</span>
            </div>
          ` : `
            <div class="review-schedule-preview" style="margin-top:10px;">
              ${dates.map((d, idx) => `
                <span class="review-date-chip ${doneSet.has(d) ? 'is-done' : ''}">R${idx + 1} ${formatShortMD(d)}${doneSet.has(d) ? ' ✓' : ''}</span>
              `).join('')}
            </div>
          `}

          <div class="mistake-card-foot">
            <span style="font-size:11px;color:var(--text-secondary);" class="tabular">
              ${isWrongQ
                ? (Number(t.rolloverCount) > 0 ? `原定 ${formatShortMD(t.originDate || t.date)} · 已自动顺延 ${t.rolloverCount} 天` : '订正完成后勾选即自动移除')
                : `已完成 ${m.doneRounds}/${m.totalRounds} 轮${t.reviewCount ? ` · 累计温习 ${t.reviewCount} 次` : ''}`}
            </span>
            <div class="mistake-card-actions">
              ${isWrongQ ? `
                <button type="button" class="btn-secondary btn-sm" style="color:var(--green);padding:5px 10px;" data-action="mistake-checkin-today" data-id="${t.id}">完成订正</button>
              ` : `
                ${doneToday
                  ? `<span style="font-size:12px;font-weight:600;color:var(--green);padding:4px 8px;">今日已复 ✓</span>`
                  : `<button type="button" class="btn-secondary btn-sm" style="color:var(--accent);padding:5px 10px;" data-action="mistake-checkin-today" data-id="${t.id}">打卡复习</button>`}
                <button type="button" class="btn-secondary btn-sm" style="padding:5px 10px;" data-action="open-auto-review-from" data-id="${t.id}">滚动复盘</button>
              `}
              <button type="button" class="btn-secondary btn-sm" style="padding:5px 10px;" data-action="edit-task" data-id="${t.id}">编辑</button>
              <button type="button" class="task-delete-btn" data-action="delete-task" data-id="${t.id}" aria-label="删除记录" title="删除">${CLOSE_ICON_SVG}</button>
            </div>
          </div>
        </article>
      `;
    };

    const shouldSplitSections = state.mistakeKindFilter === 'all' && !['weak', 'reviewing', 'mastered'].includes(state.mistakeFilter);
    if (shouldSplitSections) {
      const wqEntries = entries.filter(({ task: t }) => isWrongQuestionTask(t));
      const kpEntries = entries.filter(({ task: t }) => isKnowledgePointTask(t));
      return `
        <div class="mistake-split-section" data-mistake-section="wrong_question">
          <div class="mistake-split-head">
            <div class="mistake-split-title">
              <span class="mistake-kind-pill is-wq">错题订正</span>
              <span>当日/明日待办</span>
              <span style="font-size:12px;font-weight:600;color:var(--text-secondary);" class="tabular">${wqEntries.length}</span>
            </div>
            <span class="mistake-split-sub">计入每日任务 · 勾选即删</span>
          </div>
          ${wqEntries.length ? `
            <div class="mistake-list">${wqEntries.map(renderSingleMistakeCard).join('')}</div>
          ` : `
            <div class="card" style="padding:14px 16px;font-size:12.5px;color:var(--text-secondary);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span>当前筛选下暂无待订正错题 ✓</span>
              <button type="button" class="btn-secondary btn-sm" style="color:var(--orange);padding:4px 10px;" data-action="open-quick-mistake" data-kind="wrong_question">+ 录错题</button>
            </div>
          `}
        </div>

        <div class="mistake-split-section" data-mistake-section="knowledge_point">
          <div class="mistake-split-head">
            <div class="mistake-split-title">
              <span class="mistake-kind-pill is-kp">错误知识点</span>
              <span>遗忘曲线独立复习</span>
              <span style="font-size:12px;font-weight:600;color:var(--text-secondary);" class="tabular">${kpEntries.length}</span>
            </div>
            <span class="mistake-split-sub">不混入每日任务 · 周期巩固</span>
          </div>
          ${kpEntries.length ? `
            <div class="mistake-list">${kpEntries.map(renderSingleMistakeCard).join('')}</div>
          ` : `
            <div class="card" style="padding:14px 16px;font-size:12.5px;color:var(--text-secondary);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span>当前筛选下暂无错误知识点</span>
              <button type="button" class="btn-secondary btn-sm" style="color:var(--accent);padding:4px 10px;" data-action="open-quick-mistake" data-kind="knowledge_point">+ 录知识点</button>
            </div>
          `}
        </div>
      `;
    }

    return `
      <div class="mistake-list">
        ${entries.map(renderSingleMistakeCard).join('')}
      </div>
    `;
  }

  function buildMistakesView() {
    const p = getPack();
    const today = todayKey();
    const allReviews = ((state.data && state.data.tasks) || []).filter((t) => isReviewTask(t));
    const allEnriched = allReviews.map((t) => ({ task: t, metrics: computeEbbinghausMetrics(t, today) }));

    const wqEnriched = allEnriched.filter((x) => isWrongQuestionTask(x.task));
    const kpEnriched = allEnriched.filter((x) => isKnowledgePointTask(x.task));
    const wqDueCount = wqEnriched.filter((x) => x.metrics.isDueNow).length;
    const kpDueCount = kpEnriched.filter((x) => x.metrics.isDueNow).length;

    const activePool = state.mistakeKindFilter === 'wrong_question'
      ? wqEnriched
      : (state.mistakeKindFilter === 'knowledge_point' ? kpEnriched : allEnriched);
    const dueCount = activePool.filter((x) => x.metrics.isDueNow).length;
    const weakCount = kpEnriched.filter((x) => (x.task.mastery || 'weak') === 'weak').length;
    const revCount = kpEnriched.filter((x) => x.task.mastery === 'reviewing').length;
    const masCount = kpEnriched.filter((x) => x.task.mastery === 'mastered').length;
    const avgRetention = kpEnriched.length
      ? Math.round(kpEnriched.reduce((acc, x) => acc + x.metrics.retentionPct, 0) / kpEnriched.length)
      : 100;

    // 6-stage Ebbinghaus distribution buckets (for knowledge points)
    const stageLabels = ['刚录入', '第1轮', '第2轮', '第3轮', '第4+轮', '已牢记'];
    const stageCounts = [0, 0, 0, 0, 0, 0];
    kpEnriched.forEach(({ task: t, metrics: m }) => {
      if (t.mastery === 'mastered') stageCounts[5]++;
      else if (m.doneRounds <= 0) stageCounts[0]++;
      else if (m.doneRounds === 1) stageCounts[1]++;
      else if (m.doneRounds === 2) stageCounts[2]++;
      else if (m.doneRounds === 3) stageCounts[3]++;
      else stageCounts[4]++;
    });

    const subjects = Array.from(new Set(activePool.map((x) => x.task.category || '未分组')));
    if (state.mistakeSubject !== 'all' && !subjects.includes(state.mistakeSubject)) {
      state.mistakeSubject = 'all';
    }
    const filtered = getFilteredMistakeEntries();

    return `
      <div class="page-header">
        <div>
          <div class="page-date">错题订正 + 知识点遗忘曲线 · 明日起自动排期</div>
          <h1 class="page-title">${esc(p.reviewNotebook)}</h1>
        </div>
        <button type="button" class="btn-primary btn-sm" data-action="open-quick-mistake">+ 一键记录</button>
      </div>

      <section class="card mistake-hero">
        <div class="mistake-hero-top">
          <div>
            <div class="mistake-hero-kicker">错题与知识点双轨管理</div>
            <div class="mistake-hero-big tabular">
              ${wqDueCount + kpDueCount}<span style="font-size:15px;font-weight:500;color:var(--text-secondary);margin-left:5px;">项今日待处理</span>
            </div>
            <div class="mistake-hero-sub">
              ${allReviews.length === 0
                ? '可分开记录「错题订正」（明日提醒、完成后自动删除）与「错误知识点」（明日起按遗忘曲线周期复习）。'
                : `待订正错题 ${wqEnriched.length} 道（今日 ${wqDueCount}）· 错误知识点 ${kpEnriched.length} 条（今日待复 ${kpDueCount}）`}
            </div>
          </div>
          <div class="ring-box">
            ${ringSVG(avgRetention, 56, 5.5, avgRetention >= 75 ? 'var(--green)' : (avgRetention >= 50 ? 'var(--orange)' : 'var(--red)'))}
            <span class="ring-center" style="font-size:11px;">${avgRetention}%</span>
          </div>
        </div>

        <div class="mistake-stat-strip">
          <div class="mistake-stat-pill">
            <div class="mistake-stat-num tabular" style="color:var(--orange);">${wqEnriched.length}</div>
            <div class="mistake-stat-lbl">待订正错题</div>
          </div>
          <div class="mistake-stat-pill">
            <div class="mistake-stat-num tabular" style="color:var(--red);">${weakCount}</div>
            <div class="mistake-stat-lbl">薄弱知识点</div>
          </div>
          <div class="mistake-stat-pill">
            <div class="mistake-stat-num tabular" style="color:var(--green);">${masCount}</div>
            <div class="mistake-stat-lbl">已掌握知识点</div>
          </div>
        </div>

        <div class="mistake-hero-actions">
          <button type="button" class="btn-primary" id="btn-launch-auto-review" data-action="open-auto-review">
            ▶ 知识点遗忘曲线复习
          </button>
          <button type="button" class="btn-secondary" data-action="open-quick-mistake">
            + 记错题 / 知识点
          </button>
        </div>
      </section>

      ${(() => {
        const mkIdx = state.mistakeKindFilter === 'wrong_question' ? 1 : (state.mistakeKindFilter === 'knowledge_point' ? 2 : 0);
        return `
          <div class="spring-seg" style="--seg-count:3;--seg-idx:${mkIdx};margin-bottom:12px;">
            <div class="spring-seg-thumb" aria-hidden="true"></div>
            <button type="button" class="seg-btn ${state.mistakeKindFilter === 'all' ? 'is-active' : ''}" data-action="set-mistake-kind" data-kind="all">全部 (${allReviews.length})</button>
            <button type="button" class="seg-btn ${state.mistakeKindFilter === 'wrong_question' ? 'is-active' : ''}" data-action="set-mistake-kind" data-kind="wrong_question">错题订正 (${wqEnriched.length})</button>
            <button type="button" class="seg-btn ${state.mistakeKindFilter === 'knowledge_point' ? 'is-active' : ''}" data-action="set-mistake-kind" data-kind="knowledge_point">错误知识点 (${kpEnriched.length})</button>
          </div>
        `;
      })()}

      ${state.mistakeKindFilter !== 'wrong_question' ? `
        <section class="card ebbinghaus-strip">
          <div class="ebbinghaus-strip-head">
            <span style="font-size:13px;font-weight:700;">错误知识点 · 遗忘曲线阶段分布</span>
            <span style="font-size:11px;color:var(--text-tertiary);">平均记忆留存 ${avgRetention}%</span>
          </div>
          <div class="ebbinghaus-nodes">
            ${stageLabels.map((lbl, i) => `
              <div class="curve-node ${stageCounts[i] > 0 ? 'has-items' : ''}">
                <span class="curve-node-count tabular">${stageCounts[i]}</span>
                <span class="curve-node-day">${lbl}</span>
              </div>
            `).join('')}
          </div>
        </section>
      ` : `
        <section class="wq-rule-card" style="margin-bottom:12px;">
          <div class="wq-rule-card-title">错题订正自动流转规则</div>
          新录入的错题默认排入<strong>明日</strong>提醒订正；在任务栏或此处勾选「完成订正」后将<strong>自动删除</strong>，若当日未完成则<strong>自动顺延至下一日</strong>继续提醒。
        </section>
      `}

      <div class="mistake-search-wrap">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-tertiary)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7"/>
          <path d="M20 20l-3.5-3.5"/>
        </svg>
        <input id="input-mistake-search" class="mistake-search-input" type="search" placeholder="搜索错题、知识点、解析或错因…" value="${esc(state.mistakeSearch)}" />
        ${state.mistakeSearch ? `<button type="button" class="btn-secondary btn-sm" style="padding:4px 9px;font-size:11px;" data-action="clear-mistake-search">清空</button>` : ''}
      </div>

      <div class="mistake-filter-scroll">
        <button type="button" class="choice-chip ${state.mistakeFilter === 'all' ? 'is-selected' : ''}" data-action="set-mistake-filter" data-filter="all">全部 (${activePool.length})</button>
        <button type="button" class="choice-chip ${state.mistakeFilter === 'due' ? 'is-selected' : ''}" data-action="set-mistake-filter" data-filter="due">今日待处理 (${dueCount})</button>
        ${state.mistakeKindFilter !== 'wrong_question' ? `
          <button type="button" class="choice-chip ${state.mistakeFilter === 'weak' ? 'is-selected' : ''}" data-action="set-mistake-filter" data-filter="weak">未掌握 (${weakCount})</button>
          <button type="button" class="choice-chip ${state.mistakeFilter === 'reviewing' ? 'is-selected' : ''}" data-action="set-mistake-filter" data-filter="reviewing">待巩固 (${revCount})</button>
          <button type="button" class="choice-chip ${state.mistakeFilter === 'mastered' ? 'is-selected' : ''}" data-action="set-mistake-filter" data-filter="mastered">已掌握 (${masCount})</button>
        ` : ''}
      </div>

      ${subjects.length >= 2 ? `
        <div class="mistake-filter-scroll" style="margin-top:-4px;">
          <button type="button" class="choice-chip ${state.mistakeSubject === 'all' ? 'is-selected' : ''}" data-action="set-mistake-subject" data-subject="all">全部科目</button>
          ${subjects.map((sub) => `
            <button type="button" class="choice-chip ${state.mistakeSubject === sub ? 'is-selected' : ''}" data-action="set-mistake-subject" data-subject="${esc(sub)}">${esc(sub)}</button>
          `).join('')}
        </div>
      ` : ''}

      <div id="mistake-list-container">
        ${renderMistakeCardsHTML(filtered)}
      </div>
    `;
  }

  function bindMistakesViewEvents() {
    const searchInput = document.getElementById('input-mistake-search');
    if (!searchInput) return;
    searchInput.addEventListener('input', () => {
      state.mistakeSearch = searchInput.value;
      const box = document.getElementById('mistake-list-container');
      if (box) box.innerHTML = renderMistakeCardsHTML(getFilteredMistakeEntries());
    });
  }

  function buildGroupsView() {
    const p = getPack();
    const { groups, user } = state.data;
    const activeGroup = groups.find((g) => g.id === state.activeGroupId) || groups[0];

    return `
      <div class="page-header">
        <div>
          <div class="page-date">${esc(p.groupSub)}</div>
          <h1 class="page-title">${esc(p.groupTitle)}</h1>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn-secondary btn-sm" data-action="open-join-group">${esc(p.groupJoinBtn)}</button>
          <button class="btn-primary btn-sm" data-action="open-create-group">${esc(p.groupCreateBtn)}</button>
        </div>
      </div>

      ${groups.length ? `
        <div class="group-pills">
          ${groups.map((g) => `
            <button class="group-pill ${activeGroup && g.id === activeGroup.id ? 'is-active' : ''}" data-action="select-group" data-id="${g.id}">
              ${esc(g.name)} (${g.members.length})
            </button>
          `).join('')}
        </div>
      ` : ''}

      ${activeGroup ? `
        <section class="card group-banner">
          <div class="group-banner-top">
            <div>
              <div style="font-size:12px;font-weight:600;color:var(--accent);">${esc(activeGroup.examName)} · ${esc(activeGroup.targetDate)}</div>
              <h2 class="group-name" style="margin-top:3px;">${esc(activeGroup.name)}</h2>
              <p class="group-notice">${esc(activeGroup.notice)}</p>
            </div>
            <div class="group-days-badge">
              <div class="group-days-num tabular">${activeGroup.daysLeft}</div>
              <div class="group-days-label">剩余天</div>
            </div>
          </div>

          <div class="group-progress-row">
            <div class="group-progress-head">
              <span style="color:var(--text-secondary);font-weight:500;">${esc(p.groupProgressLabel)}</span>
              <span class="tabular" style="font-weight:700;color:var(--accent);">${activeGroup.teamPct}% (${activeGroup.doneTasks}/${activeGroup.totalTasks})</span>
            </div>
            <div class="progress-track">
              <div class="progress-bar-fill" style="width:${activeGroup.teamPct}%"></div>
            </div>
          </div>

          <div class="group-invite-bar">
            <div class="invite-code-box">
              <span class="invite-code-label">${esc(p.groupCodeLabel)}</span>
              <span class="invite-code-val">${esc(activeGroup.inviteCode)}</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn-secondary btn-sm" data-action="leave-group" data-group-id="${esc(activeGroup.id)}">退出</button>
              <button class="btn-primary btn-sm" data-action="copy-invite" data-group-id="${esc(activeGroup.id)}">复制邀请链接</button>
            </div>
          </div>
        </section>

        <div class="section-header">
          <h2 class="section-title">${esc(p.groupMemberTitle)} (${activeGroup.members.length} 人)</h2>
          <button type="button" id="group-rt-badge" class="section-action" data-action="refresh-groups-now" style="font-size:12px;color:${groupRt.connected ? 'var(--green)' : 'var(--accent)'};">
            ${groupRt.connected ? '● 实时同步中' : '↻ 刷新动态'}
          </button>
        </div>

        <section class="card">
          <div class="member-grid">
            ${activeGroup.members.map((m) => `
              <button class="member-tile" data-action="tap-member" data-group="${activeGroup.id}" data-user="${m.id}" data-name="${esc(m.name)}" data-done="${m.done}" data-total="${m.total}">
                <div class="ring-box">
                  ${ringSVG(m.pct, 52, 4, m.color || 'var(--accent)')}
                  <span class="member-avatar-inner" style="background:${m.color || 'var(--accent)'}">${esc(m.avatar)}</span>
                </div>
                <div class="member-name">${m.id === user.id ? '我' : esc(m.name)}</div>
                <div class="member-ratio tabular">${m.total > 0 ? `${m.done}/${m.total}` : '暂无进度'}</div>
              </button>
            `).join('')}
          </div>
          <div class="member-hint">${esc(p.groupMemberHint)}</div>
        </section>

        <div class="section-header">
          <h2 class="section-title">${esc(p.groupFeedTitle)}</h2>
        </div>

        <form id="form-group-feed" class="card feed-composer" data-group-id="${esc(activeGroup.id)}">
          <input id="input-group-feed" class="feed-composer-input" type="text" maxlength="100" placeholder="${esc(p.groupFeedPlaceholder)}" />
          <button type="submit" class="btn-primary btn-sm">发布</button>
        </form>

        <section class="feed-list">
          ${activeGroup.feeds.length ? activeGroup.feeds.map((f) => {
            const liked = (f.likedBy || []).includes(user.id);
            return `
              <article class="card feed-item">
                <div class="feed-avatar" style="background:${f.userColor || 'var(--accent)'}">${esc(f.userAvatar)}</div>
                <div class="feed-body">
                  <div class="feed-head">
                    <span class="feed-user">${esc(f.userName)}</span>
                    <span class="feed-time">${timeAgo(f.createdAt)}</span>
                  </div>
                  <div class="feed-text">${esc(f.text)}</div>
                </div>
                <button class="like-btn ${liked ? 'is-liked' : ''}" data-action="like-feed" data-id="${f.id}">
                  <span>♥</span>
                  <span class="tabular">${(f.likedBy || []).length}</span>
                </button>
              </article>
            `;
          }).join('') : `
            <div class="card empty-box">还没有打卡记录，完成今日任务或发一条状态吧。</div>
          `}
        </section>
      ` : `
        <section class="card empty-box" style="padding:36px 20px;">
          <div style="font-size:16px;font-weight:700;color:var(--text-primary);">${esc(p.groupEmptyTitle)}</div>
          <p style="font-size:13px;line-height:1.55;margin:8px 0 18px;">${esc(p.groupEmptyDesc)}</p>
          <div style="display:flex;justify-content:center;gap:10px;">
            <button class="btn-secondary" data-action="open-join-group">${esc(p.groupJoinBtn)}</button>
            <button class="btn-primary" data-action="open-create-group">${esc(p.groupEmptyCreate)}</button>
          </div>
        </section>
      `}
    `;
  }

  function bindGroupFeedComposer() {
    const form = document.getElementById('form-group-feed');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const input = document.getElementById('input-group-feed');
      const text = input ? input.value.trim() : '';
      if (!text) return;
      input.value = '';
      try {
        await api(`/api/groups/${form.dataset.groupId}/feed`, {
          method: 'POST',
          body: JSON.stringify({ userId: state.userId, text })
        });
        await loadBootstrap(true);
        showHud('动态已发布');
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });
  }

  function buildExamsView() {
    const p = getPack();
    const { exams } = state.data;
    return `
      <div class="page-header">
        <div>
          <div class="page-date">${esc(p.examSub)}</div>
          <h1 class="page-title">${esc(p.examTitle)}</h1>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="btn-secondary btn-sm" data-action="goto-desktop">锁屏壁纸</button>
          <button type="button" class="btn-primary btn-sm" data-action="open-add-exam">${esc(p.examAddBtn)}</button>
        </div>
      </div>

      <section>
        ${exams.length ? exams.map((e) => `
          <article class="card exam-card" data-action="edit-exam" data-id="${e.id}" style="cursor:pointer;">
            <div class="exam-left">
              <div class="exam-tag-row">
                <span class="exam-dot" style="background:${e.color || 'var(--accent)'}"></span>
                <span>${esc(e.tag)}</span>
                ${e.pinned ? '<span class="exam-pin-label">· 首页与锁屏置顶</span>' : ''}
              </div>
              <div class="exam-name">${esc(e.name)}</div>
              <div class="exam-date-sub tabular">目标日 ${esc(e.targetDate)} · 约 ${Math.max(1, Math.ceil(e.daysLeft / 7))} 周 · 进度 ${e.progress}%</div>
              <div class="progress-track" style="margin-top:10px;height:5px;">
                <div class="progress-bar-fill" style="width:${e.progress}%;background:${e.color || 'var(--accent)'}"></div>
              </div>
            </div>
            <div class="exam-right">
              <div class="exam-days-big tabular" style="color:${e.color || 'var(--accent)'}">${e.daysLeft}</div>
              <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">剩余天</div>
              <div class="exam-actions-inline">
                ${!e.pinned ? `<button style="color:var(--accent);font-weight:600;" data-action="pin-exam" data-id="${e.id}">置顶</button>` : ''}
                <button style="color:var(--text-tertiary);" data-action="delete-exam" data-id="${e.id}">删除</button>
              </div>
            </div>
          </article>
        `).join('') : `
          <div class="card empty-box">
            <div style="font-size:15px;font-weight:600;color:var(--text-primary);">还没有设定目标倒计时</div>
            <p style="font-size:12px;margin:6px 0 14px;">点击上方「+ 新目标」自由填写考试与日期，或从下方快捷模板添加。</p>
            <button class="btn-primary btn-sm" data-action="open-add-exam">+ 自定义目标日期</button>
          </div>
        `}
      </section>

      <div class="section-header">
        <h2 class="section-title">快捷添加常见考试模板</h2>
      </div>
      <section class="card card-padded">
        <div class="chip-row">
          ${EXAM_PRESETS.map((p, idx) => `
            <button class="choice-chip" data-action="quick-preset-exam" data-idx="${idx}">+ ${esc(p.name)}</button>
          `).join('')}
        </div>
      </section>
    `;
  }

  function buildDesktopView() {
    const p = getPack();
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const baseUrl = window.location.origin + window.location.pathname;
    const shortcutUrl = state.mode === 'server'
      ? `${window.location.origin}/api/wallpaper.svg?userId=${encodeURIComponent(state.userId)}&theme=${state.theme}`
      : baseUrl;

    return `
      <div class="page-header">
        <div>
          <div class="page-date">iPhone 专属体验</div>
          <h1 class="page-title">${state.stylePack === 'xianxia' ? '玉简与桌面' : (state.stylePack === 'kitty' ? '桌面装扮与壁纸' : '桌面与倒计时')}</h1>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="btn-secondary btn-sm" data-action="goto-exams">‹ 倒计时</button>
          <button type="button" class="btn-secondary btn-sm" data-action="open-settings">设置</button>
        </div>
      </div>

      <button type="button" class="settings-entry-banner" data-action="open-settings">
        <div style="display:flex;align-items:center;gap:12px;min-width:0;">
          <span class="avatar-dot" style="width:42px;height:42px;font-size:16px;background:${state.data.user.color}">${esc(state.data.user.avatar)}</span>
          <div style="min-width:0;">
            <div style="font-size:15px;font-weight:700;color:var(--text-primary);">账户与个性化设置</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
              资料修改 · 主题外观 · 入场动画（${state.prefs.introEnabled ? '已开启' : '已关闭'}）· 同步调控
            </div>
          </div>
        </div>
        <span style="font-size:13px;font-weight:600;color:var(--accent);flex-shrink:0;">调节 ›</span>
      </button>

      <section class="card card-padded" style="margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:16px;font-weight:700;letter-spacing:-0.015em;">离线免网运行引擎</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;">
              ${state.isOnline ? '当前已联网' : '当前处于离线模式'} · 数据永久保存在本机加密库
            </div>
          </div>
          <span class="offline-ready-badge ${state.offlineReady ? '' : 'is-pending'}">
            ${state.offlineReady ? '● 离线已就绪（断网可秒开）' : '○ 正在缓存离线壳'}
          </span>
        </div>
        <p style="font-size:12px;color:var(--text-secondary);line-height:1.55;margin:10px 0 12px;">
          只要在有网时打开过一次本页，完整程序与账户/错题数据即已自动缓存至手机本地。<strong>开启飞行模式或完全无网时</strong>，直接从 iPhone 主屏幕图标（或 Safari 书签）打开即可秒开使用，所有打卡、错题记录与遗忘曲线滚动复习均 100% 离线可用。
        </p>
        <button type="button" class="btn-secondary btn-block" data-action="refresh-offline-cache">
          校验并更新离线缓存（确保断网秒开）
        </button>
      </section>

      <section class="card card-padded">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:16px;font-weight:700;letter-spacing:-0.015em;">① 添加至 iPhone 主屏幕</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
              ${isStandalone ? '已处于独立全屏 App 模式' : '免下载 App，3 秒生成原生质感全屏桌面图标'}
            </div>
          </div>
          <img src="./icons/apple-touch-icon.png" alt="时序图标" style="width:44px;height:44px;border-radius:11px;box-shadow:0 3px 10px rgba(0,113,227,0.22);" />
        </div>

        <div class="step-list">
          <div class="step-row">
            <span class="step-num">1</span>
            <div>
              <div class="step-title">使用 iPhone 自带 Safari 打开本页</div>
              <div class="step-desc">如果从微信点开，先点右上角 ··· 选择「在默认浏览器中打开」。</div>
            </div>
          </div>
          <div class="step-row">
            <span class="step-num">2</span>
            <div>
              <div class="step-title">点击底部「分享」→「添加到主屏幕」</div>
              <div class="step-desc">桌面立即生成「时序」图标，点击后隐藏地址栏全屏运行。</div>
            </div>
          </div>
        </div>
      </section>

      <div class="section-header">
        <h2 class="section-title">② iPhone 锁屏倒计时壁纸（实时同步你的数据）</h2>
      </div>
      <section class="card card-padded">
        <div style="font-size:14px;font-weight:600;">自动避开锁屏时钟，亮屏即见你的考试倒计时与今日任务</div>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;line-height:1.5;">
          添加目标与任务后，下方壁纸会自动更新；点击即可保存 1170×2532 高清 PNG 设为 iPhone 锁屏壁纸。
        </div>

        <div class="wallpaper-preview-frame">
          <img id="wallpaper-preview-img" alt="iPhone 锁屏倒计时壁纸实时预览" />
        </div>

        <div class="btn-row">
          <button class="btn-primary" data-action="download-wallpaper-png">保存高清锁屏 PNG</button>
          <button class="btn-secondary" data-action="copy-wallpaper-url" data-url="${esc(shortcutUrl)}">${state.mode === 'server' ? '复制快捷指令地址' : '复制本页访问链接'}</button>
        </div>
      </section>

      <div class="section-header">
        <h2 class="section-title">③ 桌面实时小组件（Scriptable 进阶版）</h2>
      </div>
      <section class="card card-padded">
        <div style="font-size:14px;font-weight:600;">在 iPhone 主屏幕展示 4×2 倒计时与任务卡片</div>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;line-height:1.5;">
          在 App Store 免费下载 <strong>Scriptable</strong>，新建脚本粘贴下方专属代码，长按桌面添加 Scriptable 中号小组件即可在主屏直接显示倒计时。
        </div>
        <pre id="scriptable-code-preview" class="code-preview">正在生成你的专属小组件代码…</pre>
        <button class="btn-primary btn-block" style="margin-top:12px;" data-action="copy-scriptable">一键复制我的小组件脚本</button>
      </section>
    `;
  }

  // =========================================================================
  // Modals / Bottom Sheets (Analytics, Account, Categories, Add/Edit Task, Add/Edit Exam, Groups, Focus)
  // =========================================================================

  function openAnalyticsSheet() {
    if (!state.data || !state.data.user) return;
    const { user, tasks, categories } = state.data;
    const today = todayKey();
    const last7 = [];
    let weekCompleted = 0;
    let weekTotal = 0;
    for (let i = -6; i <= 0; i++) {
      const ds = shiftDateISO(today, i);
      const st = getDayStats(tasks, ds);
      weekCompleted += st.done;
      weekTotal += st.total;
      const d = parseDateISO(ds);
      last7.push({ ds, wk: WEEKDAYS_SHORT[d.getDay()], isToday: ds === today, ...st });
    }
    const weekRate = weekTotal ? Math.round((weekCompleted / weekTotal) * 100) : 0;

    // Category distribution across all tasks
    const catTotals = new Map();
    for (const t of tasks) {
      const key = t.category || '未分组';
      const cur = catTotals.get(key) || { name: key, done: 0, total: 0 };
      cur.total++;
      cur.done += (t.completedDates || []).length;
      catTotals.set(key, cur);
    }
    const colorMap = new Map(categories.map((c) => [c.name, c.color]));
    const catList = Array.from(catTotals.values()).sort((a, b) => b.done - a.done || b.total - a.total);
    const maxDone = Math.max(1, ...catList.map((c) => c.done));

    const reviewTasks = tasks.filter((t) => isReviewTask(t));
    const masteredCount = reviewTasks.filter((t) => t.mastery === 'mastered').length;
    const reviewPct = reviewTasks.length ? Math.round((masteredCount / reviewTasks.length) * 100) : 0;
    const p = getPack();

    openSheet(`
      <div class="sheet-header">
        <h2 class="sheet-title">学习复盘与趋势</h2>
        ${sheetCloseBtn()}
      </div>

      <div class="month-kpi-strip" style="margin-bottom:14px;">
        <div class="month-kpi">
          <div class="month-kpi-val">${user.streak} 天</div>
          <div class="month-kpi-lbl">连续打卡</div>
        </div>
        <div class="month-kpi">
          <div class="month-kpi-val" style="color:var(--accent);">${weekCompleted}</div>
          <div class="month-kpi-lbl">近 7 日完成</div>
        </div>
        <div class="month-kpi">
          <div class="month-kpi-val" style="color:var(--green);">${weekRate}%</div>
          <div class="month-kpi-lbl">周平均达成</div>
        </div>
      </div>

      ${reviewTasks.length ? `
        <div class="card card-padded" style="margin-bottom:14px;background:var(--bg-surface);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span style="font-size:13px;font-weight:700;">${esc(p.reviewNotebook)}掌握度</span>
            <button type="button" class="section-action" style="font-size:12px;" data-action="open-review-notebook">查看全部 (${reviewTasks.length}) ›</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--text-secondary);margin-bottom:6px;">
            <span>已掌握 ${masteredCount} / ${reviewTasks.length} 题</span>
            <span class="tabular" style="font-weight:700;color:var(--green);">${reviewPct}%</span>
          </div>
          <div class="progress-track" style="height:6px;">
            <div class="progress-bar-fill" style="width:${reviewPct}%;background:var(--green);"></div>
          </div>
        </div>
      ` : ''}

      <div class="card card-padded" style="margin-bottom:14px;background:var(--bg-surface);">
        <div style="font-size:13px;font-weight:700;margin-bottom:6px;">近 7 日任务达成趋势</div>
        <div class="health-bars">
          ${last7.map((d) => `
            <div class="health-bar-col ${d.isToday ? 'is-today' : ''}">
              <div class="health-bar-track" title="${d.ds}: ${d.done}/${d.total}">
                <div class="health-bar-fill ${d.total > 0 && d.done === d.total ? 'is-perfect' : ''}" style="height:${d.total > 0 ? Math.max(12, d.pct) : 0}%"></div>
              </div>
              <span class="health-bar-day">${d.isToday ? '今' : d.wk}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card card-padded" style="margin-bottom:16px;background:var(--bg-surface);">
        <div style="font-size:13px;font-weight:700;margin-bottom:10px;">各自定义大标题累计打卡分布</div>
        ${catList.length ? catList.map((c) => `
          <div class="cat-stat-row">
            <div class="cat-stat-head">
              <span style="display:inline-flex;align-items:center;gap:6px;font-weight:600;">
                <span class="category-color-dot" style="background:${colorMap.get(c.name) || 'var(--accent)'}"></span>
                ${esc(c.name)}
              </span>
              <span class="tabular" style="color:var(--text-secondary);">累计完成 ${c.done} 次</span>
            </div>
            <div class="progress-track" style="height:6px;">
              <div class="progress-bar-fill" style="width:${Math.round((c.done / maxDone) * 100)}%;background:${colorMap.get(c.name) || 'var(--accent)'}"></div>
            </div>
          </div>
        `).join('') : `
          <div style="font-size:12px;color:var(--text-secondary);text-align:center;padding:8px 0;">完成任务后将自动统计各大标题投入分布</div>
        `}
      </div>

      <button type="button" class="btn-primary btn-block" data-action="download-wallpaper-png">生成并保存今日打卡海报 PNG</button>
    `);
  }

  function openSettingsSheet() {
    if (!state.data || !state.data.user) return;
    const { user } = state.data;
    const packs = Object.values(STYLE_PACKS);
    let pickedColor = user.color || SYSTEM_COLORS[0];
    let introEnabled = state.prefs.introEnabled !== false;
    let introStyle = state.prefs.introStyle === 'classic' ? 'classic' : 'themed';
    let introExitMode = ['default', 'timed', 'hold'].includes(state.prefs.introExitMode) ? state.prefs.introExitMode : 'default';
    let introDurationMs = [1500, 3000, 5000, 8000].includes(Number(state.prefs.introDurationMs)) ? Number(state.prefs.introDurationMs) : 3000;
    let springMotion = state.prefs.springMotion !== false;
    let heroCompact = Boolean(state.prefs.heroCompact);
    let themeMode = state.prefs.themeMode || 'auto';
    let defaultMistakeKind = state.prefs.defaultMistakeKind || 'knowledge_point';
    let defaultFocusMin = state.prefs.defaultFocusMin || 25;
    let cloudAuto = getCloudSyncPolicy() === 'auto';
    let saving = false;

    openFormModal({
      title: '设置与偏好中心',
      primaryLabel: '保存',
      formId: 'form-settings-center',
      bodyHtml: `
        <form id="form-settings-center">
          <div class="modal-group-title">当前账户信息（自动同步至云端与小组）</div>
          <div class="modal-group-card">
            <div class="settings-profile-hero">
              <span id="settings-avatar-preview" class="settings-avatar-preview" style="background:${esc(pickedColor)}">${esc(user.avatar)}</span>
              <div style="min-width:0;flex:1;">
                <div id="settings-name-preview" style="font-size:17px;font-weight:700;letter-spacing:-0.015em;">${esc(user.name)}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">统一账号：@${esc(user.account)}</div>
              </div>
              <button type="button" class="btn-secondary btn-sm" data-action="open-account-center">账户与备份 ›</button>
            </div>

            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" for="input-set-name">显示昵称</label>
                <input id="input-set-name" class="input" type="text" required maxlength="16" value="${esc(user.name)}" placeholder="例如：MING" />
              </div>
              <div class="field">
                <label class="field-label" for="input-set-avatar">头像字 / 表情</label>
                <input id="input-set-avatar" class="input" type="text" maxlength="2" value="${esc(user.avatar)}" placeholder="留空取首字" />
              </div>
            </div>

            <div class="field">
              <label class="field-label">头像主题色</label>
              <div class="settings-color-row" id="settings-color-row">
                ${SYSTEM_COLORS.map((c) => `
                  <button type="button" class="settings-color-dot ${c.toLowerCase() === String(pickedColor).toLowerCase() ? 'is-selected' : ''}" data-set-color="${c}" style="background:${c};" aria-label="选择颜色 ${c}"></button>
                `).join('')}
              </div>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label class="field-label" for="input-set-pwd">修改登录密码（选填，留空则不修改）</label>
              <input id="input-set-pwd" class="input" type="password" minlength="4" autocomplete="new-password" placeholder="输入 4 位以上新密码…" />
            </div>
          </div>

          <div class="modal-group-title">页面主题与外观</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label">明暗外观模式</label>
              <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr 1fr;">
                <button type="button" class="seg-btn ${themeMode === 'light' ? 'is-active' : ''}" data-set-theme="light">浅色</button>
                <button type="button" class="seg-btn ${themeMode === 'dark' ? 'is-active' : ''}" data-set-theme="dark">深色暗夜</button>
                <button type="button" class="seg-btn ${themeMode === 'auto' ? 'is-active' : ''}" data-set-theme="auto">跟随系统</button>
              </div>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label class="field-label">界面视觉风格包（随时无损切换）</label>
              <div class="theme-pack-list">
                ${packs.map((p) => `
                  <button type="button" class="theme-pack-card ${state.stylePack === p.id ? 'is-selected' : ''}" data-set-style="${p.id}">
                    <div class="theme-pack-swatch" style="background:${p.swatchBg}">${p.swatchIcon}</div>
                    <div class="theme-pack-info">
                      <div class="theme-pack-name">
                        <span>${esc(p.name)}</span>
                        <span class="meta-tag">${esc(p.badge)}</span>
                      </div>
                      <div class="theme-pack-desc">${esc(p.desc)}</div>
                    </div>
                    ${state.stylePack === p.id ? '<span class="account-check">使用中</span>' : ''}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="modal-group-title">入场动画与物理动效调控（100% 离线高帧率）</div>
          <div class="modal-group-card">
            <div class="settings-row-item">
              <div>
                <div style="font-size:14px;font-weight:600;">开启开屏入场动画</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">全新打开 App 或登录时播放，支持离线 60fps 运行</div>
              </div>
              <button type="button" id="switch-set-intro" class="ios-switch ${introEnabled ? 'is-on' : ''}" role="switch" aria-checked="${introEnabled}"></button>
            </div>

            <div class="field" style="margin-top:12px;">
              <label class="field-label">入场动画方案（可随时切回原版方案）</label>
              <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
                <button type="button" class="seg-btn ${introStyle === 'themed' ? 'is-active' : ''}" data-set-intro-style="themed">主题专属高燃</button>
                <button type="button" class="seg-btn ${introStyle === 'classic' ? 'is-active' : ''}" data-set-intro-style="classic">原版 Apple 极光</button>
              </div>
              <div style="font-size:11px;color:var(--text-tertiary);margin-top:5px;line-height:1.45;">
                「主题专属」随皮肤自动匹配：修仙（青莲剑意一剑斩屏）/ 凯蒂（樱落丝带对开）/ 苹果（光棱手写 Hello）；「原版极光」保留经典极简方案。
              </div>
            </div>

            <div class="field">
              <label class="field-label">驻留与进入方式</label>
              <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr 1fr;">
                <button type="button" class="seg-btn ${introExitMode === 'default' ? 'is-active' : ''}" data-set-intro-exit="default">原始默认</button>
                <button type="button" class="seg-btn ${introExitMode === 'timed' ? 'is-active' : ''}" data-set-intro-exit="timed">定时自动</button>
                <button type="button" class="seg-btn ${introExitMode === 'hold' ? 'is-active' : ''}" data-set-intro-exit="hold">常亮点击进入</button>
              </div>
            </div>

            <div class="field ${introExitMode === 'timed' ? '' : 'hidden'}" id="settings-intro-dur-wrap">
              <label class="field-label">定时自动进入间隔时长</label>
              <div class="chip-row">
                ${[1500, 3000, 5000, 8000].map((ms) => `
                  <button type="button" class="choice-chip ${introDurationMs === ms ? 'is-selected' : ''}" data-set-intro-dur="${ms}">${(ms / 1000).toFixed(1).replace('.0', '')} 秒</button>
                `).join('')}
              </div>
            </div>

            <div class="settings-row-item" style="margin-top:8px;">
              <div>
                <div style="font-size:14px;font-weight:600;">丝滑过渡与打卡粒子微动效</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">方向感知页面转场、弹性滑块与勾选光点反馈</div>
              </div>
              <button type="button" id="switch-set-spring" class="ios-switch ${springMotion ? 'is-on' : ''}" role="switch" aria-checked="${springMotion}"></button>
            </div>

            <div class="settings-row-item" style="margin-top:8px;">
              <div>
                <div style="font-size:14px;font-weight:600;">首页倒计时默认收折为精简条</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">让今日任务清单优先展示在首屏黄金视线区</div>
              </div>
              <button type="button" id="switch-set-hero-compact" class="ios-switch ${heroCompact ? 'is-on' : ''}" role="switch" aria-checked="${heroCompact}"></button>
            </div>

            <div class="field" style="margin-top:12px;margin-bottom:10px;">
              <label class="field-label" for="input-set-intro-sub">自定义入场问候语（选填，留空则按早/午/晚智能问候）</label>
              <input id="input-set-intro-sub" class="input" type="text" maxlength="32" value="${esc(state.prefs.introSubtitle || '')}" placeholder="例如：今天想学点什么？ / 保持节奏，稳步上岸" />
            </div>

            <button type="button" id="btn-preview-apple-intro" class="btn-secondary btn-block" style="color:var(--accent);">
              ▶ 立即预览当前入场动画效果
            </button>
          </div>

          <div class="modal-group-title">学习习惯、锁屏组件与同步调控</div>
          <div class="modal-group-card">
            <button type="button" class="settings-row-item" style="width:100%;text-align:left;padding-top:2px;margin-bottom:12px;" data-action="goto-desktop">
              <div>
                <div style="font-size:14px;font-weight:600;color:var(--text-primary);">iPhone 锁屏壁纸与桌面小组件</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">导出 1170×2532 倒计时锁屏壁纸与离线缓存校验</div>
              </div>
              <span style="font-size:13px;font-weight:600;color:var(--accent);">前往 ›</span>
            </button>

            <div class="field">
              <label class="field-label">一键记错题默认模式</label>
              <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
                <button type="button" class="seg-btn ${defaultMistakeKind === 'wrong_question' ? 'is-active' : ''}" data-set-mkind="wrong_question">错题订正</button>
                <button type="button" class="seg-btn ${defaultMistakeKind === 'knowledge_point' ? 'is-active' : ''}" data-set-mkind="knowledge_point">错误知识点</button>
              </div>
            </div>

            <div class="field">
              <label class="field-label">专注计时默认时长</label>
              <div class="chip-row">
                ${[15, 25, 45, 60].map((m) => `
                  <button type="button" class="choice-chip ${defaultFocusMin === m ? 'is-selected' : ''}" data-set-focus="${m}">${m} 分钟</button>
                `).join('')}
              </div>
            </div>

            ${state.mode === 'supabase' ? `
              <div class="settings-row-item" style="padding-bottom:0;border-bottom:none;">
                <div>
                  <div style="font-size:14px;font-weight:600;">智能省流自动云同步</div>
                  <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">关闭后仅在手动点「立即同步」时联网，后台零流量</div>
                </div>
                <button type="button" id="switch-set-cloud-auto" class="ios-switch ${cloudAuto ? 'is-on' : ''}" role="switch" aria-checked="${cloudAuto}"></button>
              </div>
            ` : ''}
          </div>

          <button type="submit" id="btn-save-settings" class="btn-primary btn-block" style="margin-top:6px;">保存全部设置</button>
        </form>
      `
    });

    const avatarPreview = document.getElementById('settings-avatar-preview');
    const namePreview = document.getElementById('settings-name-preview');
    const nameInput = document.getElementById('input-set-name');
    const avatarInput = document.getElementById('input-set-avatar');
    const pwdInput = document.getElementById('input-set-pwd');
    const introSubInput = document.getElementById('input-set-intro-sub');

    function updatePreviewBadge() {
      const n = nameInput.value.trim() || user.name;
      const av = Array.from(avatarInput.value.trim()).slice(0, 2).join('') || n.slice(0, 1).toUpperCase();
      namePreview.textContent = n;
      avatarPreview.textContent = av;
      avatarPreview.style.background = pickedColor;
    }

    nameInput.addEventListener('input', updatePreviewBadge);
    avatarInput.addEventListener('input', updatePreviewBadge);

    modalPage.querySelectorAll('[data-set-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedColor = btn.dataset.setColor;
        modalPage.querySelectorAll('[data-set-color]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        updatePreviewBadge();
      });
    });

    modalPage.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        themeMode = btn.dataset.setTheme;
        applyTheme(themeMode);
        modalPage.querySelectorAll('[data-set-theme]').forEach((b) => b.classList.toggle('is-active', b === btn));
        if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
        showHud(themeMode === 'auto' ? '外观已设为跟随系统' : (themeMode === 'dark' ? '已切换为深色暗夜' : '已切换为浅色模式'));
      });
    });

    modalPage.querySelectorAll('[data-set-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPack = btn.dataset.setStyle;
        applyStylePack(nextPack);
        syncHeader();
        renderView(false);
        modalPage.querySelectorAll('[data-set-style]').forEach((b) => {
          const sel = b.dataset.setStyle === nextPack;
          b.classList.toggle('is-selected', sel);
          const chk = b.querySelector('.account-check');
          if (sel && !chk) {
            const span = document.createElement('span');
            span.className = 'account-check';
            span.textContent = '使用中';
            b.appendChild(span);
          } else if (!sel && chk) {
            chk.remove();
          }
        });
        showHud(`已切换为「${STYLE_PACKS[nextPack].name}」主题`);
      });
    });

    const swIntro = document.getElementById('switch-set-intro');
    swIntro.addEventListener('click', () => {
      introEnabled = !introEnabled;
      saveUserPrefs({ introEnabled });
      swIntro.classList.toggle('is-on', introEnabled);
      swIntro.setAttribute('aria-checked', String(introEnabled));
      showHud(introEnabled ? '已开启开屏入场动画' : '已关闭入场动画，下次将直接进入首页');
    });

    modalPage.querySelectorAll('[data-set-intro-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        introStyle = btn.dataset.setIntroStyle === 'classic' ? 'classic' : 'themed';
        saveUserPrefs({ introStyle });
        modalPage.querySelectorAll('[data-set-intro-style]').forEach((b) => b.classList.toggle('is-active', b === btn));
        showHud(introStyle === 'classic' ? '已切换为原版 Apple 极光入场方案' : '已切换为主题专属高燃入场动画');
      });
    });

    const durWrap = document.getElementById('settings-intro-dur-wrap');
    modalPage.querySelectorAll('[data-set-intro-exit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        introExitMode = ['default', 'timed', 'hold'].includes(btn.dataset.setIntroExit) ? btn.dataset.setIntroExit : 'default';
        saveUserPrefs({ introExitMode });
        modalPage.querySelectorAll('[data-set-intro-exit]').forEach((b) => b.classList.toggle('is-active', b === btn));
        if (durWrap) durWrap.classList.toggle('hidden', introExitMode !== 'timed');
        const label = introExitMode === 'hold'
          ? '常亮驻留（轻触屏幕破幕进入）'
          : (introExitMode === 'timed' ? `定时自动进入（${(introDurationMs / 1000).toFixed(1).replace('.0', '')} 秒）` : '原始默认智能节奏');
        showHud(`入场退出方式已设为：${label}`);
      });
    });

    modalPage.querySelectorAll('[data-set-intro-dur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        introDurationMs = Number(btn.dataset.setIntroDur) || 3000;
        saveUserPrefs({ introDurationMs });
        modalPage.querySelectorAll('[data-set-intro-dur]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        showHud(`定时入场驻留已设为 ${(introDurationMs / 1000).toFixed(1).replace('.0', '')} 秒`);
      });
    });

    const swSpring = document.getElementById('switch-set-spring');
    if (swSpring) {
      swSpring.addEventListener('click', () => {
        springMotion = !springMotion;
        saveUserPrefs({ springMotion });
        swSpring.classList.toggle('is-on', springMotion);
        swSpring.setAttribute('aria-checked', String(springMotion));
        showHud(springMotion ? '已开启丝滑物理转场与微粒子反馈' : '已切换为极简静态动效');
      });
    }

    const swHeroCompact = document.getElementById('switch-set-hero-compact');
    if (swHeroCompact) {
      swHeroCompact.addEventListener('click', () => {
        heroCompact = !heroCompact;
        saveUserPrefs({ heroCompact });
        swHeroCompact.classList.toggle('is-on', heroCompact);
        swHeroCompact.setAttribute('aria-checked', String(heroCompact));
        showHud(heroCompact ? '首页倒计时已设为精简条模式' : '首页倒计时已恢复完整大卡模式');
      });
    }

    document.getElementById('btn-preview-apple-intro').addEventListener('click', () => {
      blurActiveInput();
      saveUserPrefs({
        introStyle,
        introExitMode,
        introDurationMs,
        introSubtitle: introSubInput.value.trim().slice(0, 32)
      });
      closeSheet();
      setTimeout(() => playAppleIntroAnimation({ force: true }), 80);
    });

    modalPage.querySelectorAll('[data-set-mkind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        defaultMistakeKind = btn.dataset.setMkind;
        saveUserPrefs({ defaultMistakeKind });
        modalPage.querySelectorAll('[data-set-mkind]').forEach((b) => b.classList.toggle('is-active', b === btn));
        showHud(`默认录入模式已设为「${defaultMistakeKind === 'wrong_question' ? '错题订正' : '错误知识点'}」`);
      });
    });

    modalPage.querySelectorAll('[data-set-focus]').forEach((btn) => {
      btn.addEventListener('click', () => {
        defaultFocusMin = Number(btn.dataset.setFocus) || 25;
        saveUserPrefs({ defaultFocusMin });
        if (!state.focus.running) {
          state.focus.presetMin = defaultFocusMin;
          state.focus.remainingSec = defaultFocusMin * 60;
        }
        modalPage.querySelectorAll('[data-set-focus]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        showHud(`专注默认时长已设为 ${defaultFocusMin} 分钟`);
      });
    });

    const swCloud = document.getElementById('switch-set-cloud-auto');
    if (swCloud) {
      swCloud.addEventListener('click', () => {
        cloudAuto = !cloudAuto;
        setCloudSyncPolicy(cloudAuto ? 'auto' : 'manual');
        swCloud.classList.toggle('is-on', cloudAuto);
        swCloud.setAttribute('aria-checked', String(cloudAuto));
        showHud(cloudAuto ? '已开启智能省流自动同步' : '已切换为仅手动同步（后台零流量）', 'var(--accent)');
      });
    }

    document.getElementById('form-settings-center').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (saving) return;
      blurActiveInput();
      const nextName = nameInput.value.trim();
      const nextAvatar = avatarInput.value.trim();
      const nextPwd = pwdInput.value;
      const nextSub = introSubInput.value.trim().slice(0, 32);
      if (!nextName) { showHud('请填写显示昵称', 'var(--orange)'); return; }
      if (nextPwd && nextPwd.length < 4) { showHud('新密码至少需要 4 位', 'var(--orange)'); return; }

      saving = true;
      saveUserPrefs({
        introEnabled,
        introStyle,
        introExitMode,
        introDurationMs,
        springMotion,
        heroCompact,
        introSubtitle: nextSub,
        themeMode,
        defaultMistakeKind,
        defaultFocusMin
      });

      try {
        await api(`/api/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: nextName,
            avatar: nextAvatar,
            color: pickedColor,
            newPassword: nextPwd || ''
          })
        });
        closeSheet();
        await loadBootstrap(true);
        showHud(nextPwd ? '账户资料、密码与偏好设置已保存' : '账户资料与个性化设置已保存', 'var(--green)');
      } catch (err) {
        showHud(err.message || '保存失败', 'var(--red)');
      } finally {
        saving = false;
      }
    });
  }

  function openAccountSheet() {
    if (!state.data || !state.data.user) return;
    const { user, users } = state.data;
    const cloudReady = state.mode === 'server' || state.mode === 'supabase';
    const syncLabel = state.mode === 'supabase'
      ? 'Supabase 云端实时同步已开启'
      : (state.mode === 'server' ? '自有服务端云同步已开启' : '永久防丢存储已开启 · 支持换机迁移');

    openSheet(`
      <div class="sheet-header">
        <h2 class="sheet-title">统一账户与数据记忆</h2>
        ${sheetCloseBtn()}
      </div>

      <div class="card card-padded" style="margin-bottom:14px;background:var(--bg-surface);">
        <div style="display:flex;align-items:center;gap:12px;">
          <span class="avatar-dot" style="width:44px;height:44px;font-size:17px;background:${user.color}">${esc(user.avatar)}</span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:16px;font-weight:700;">${esc(user.name)}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">统一账号：@${esc(user.account)}</div>
          </div>
          <button type="button" id="btn-logout-account" class="btn-secondary btn-sm">退出登录</button>
        </div>
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-separator);display:flex;align-items:center;justify-content:space-between;font-size:12px;">
          <span style="display:inline-flex;align-items:center;gap:6px;font-weight:600;color:${cloudReady ? 'var(--green)' : 'var(--accent)'};">
            <span style="width:7px;height:7px;border-radius:50%;background:${cloudReady ? 'var(--green)' : 'var(--accent)'};"></span>
            ${syncLabel}
          </span>
          <span style="color:var(--text-tertiary);">升级不丢数据</span>
        </div>
      </div>

      <div class="field-label" style="margin-bottom:8px;">账户资料、主题与入场动画设置</div>
      <button type="button" class="account-row" data-action="open-settings" style="margin-bottom:14px;">
        <div class="account-left">
          <span class="theme-pack-swatch" style="width:32px;height:32px;border-radius:9px;font-size:15px;background:${getPack().swatchBg}">⚙</span>
          <div style="text-align:left;">
            <div style="font-size:14px;font-weight:600;">个性化与账户设置中心</div>
            <div style="font-size:11px;color:var(--text-secondary);">修改昵称/头像/密码 · 页面主题 · 入场动画（${state.prefs.introEnabled ? '开' : '关'}）</div>
          </div>
        </div>
        <span style="font-size:12px;color:var(--accent);font-weight:600;">设置 ›</span>
      </button>

      <div class="field-label" style="margin-bottom:8px;">界面主题与专属话术</div>
      <button type="button" class="account-row" data-action="open-style-packs" style="margin-bottom:14px;">
        <div class="account-left">
          <span class="theme-pack-swatch" style="width:32px;height:32px;border-radius:9px;font-size:15px;background:${getPack().swatchBg}">${getPack().swatchIcon}</span>
          <div style="text-align:left;">
            <div style="font-size:14px;font-weight:600;">当前主题：${esc(getPack().name)}</div>
            <div style="font-size:11px;color:var(--text-secondary);">支持苹果原生 / 粉萌凯蒂 / 问鼎修仙随时无损切换</div>
          </div>
        </div>
        <span style="font-size:12px;color:var(--accent);font-weight:600;">切换 ›</span>
      </button>

      <div class="field-label" style="margin-bottom:8px;">跨设备省流云同步 / 换机数据迁移</div>
      <div class="card card-padded" style="margin-bottom:14px;background:var(--bg-surface);">
        ${state.mode === 'supabase' ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
            <div>
              <div style="font-size:14px;font-weight:700;color:var(--green);">Supabase 省流云同步已开启</div>
              <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">
                ${isCloudDirty() ? '有未上传的本地修改，联网后自动合并上传' : (state.lastSyncedAt ? `最近同步：${formatRelativeTime(state.lastSyncedAt)}` : '35 字节版本校验 · 仅在数据变化时传输')}
              </div>
            </div>
            <button type="button" id="btn-sync-now" class="btn-primary btn-sm">立即同步</button>
          </div>
          <div class="switch-row" style="margin-bottom:12px;background:var(--bg-surface-secondary);border-color:transparent;">
            <div>
              <div style="font-size:13px;font-weight:600;">智能省流自动同步</div>
              <div style="font-size:11px;color:var(--text-secondary);">关闭后仅在点「立即同步」时联网，后台零流量</div>
            </div>
            <button type="button" id="switch-cloud-auto" class="ios-switch ${getCloudSyncPolicy() === 'auto' ? 'is-on' : ''}" role="switch" aria-checked="${getCloudSyncPolicy() === 'auto'}"></button>
          </div>
        ` : `
          <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;line-height:1.55;">
            ${cloudReady
              ? '您的统一账户已连接云端服务，在新手机直接登录账号 @' + esc(user.account) + ' 即可自动恢复全部数据。'
              : '绑定免费 Supabase 数据库后，iPhone / iPad / 电脑有网时将自动按 35 字节省流校验实时同步；也可直接用下方免配置迁移链接。'}
          </p>
          ${!cloudReady ? `<button type="button" class="btn-secondary btn-block" id="btn-open-cloud-config" style="margin-bottom:10px;color:var(--accent);">配置免费 Supabase 云端多端同步</button>` : ''}
        `}
        <button type="button" class="btn-primary btn-block" id="btn-copy-restore-link">复制加密换机迁移链接</button>
        <div class="btn-row" style="margin-top:10px;">
          <button type="button" class="btn-secondary" id="btn-export-backup">导出备份文件</button>
          <button type="button" class="btn-secondary" data-action="trigger-import-backup">导入恢复备份</button>
        </div>
        ${state.mode === 'supabase' ? `<button type="button" id="btn-open-cloud-config" style="width:100%;margin-top:10px;font-size:12px;color:var(--text-tertiary);padding:4px;">管理云端同步配置</button>` : ''}
      </div>

      ${users.length > 1 ? `
        <div class="field-label" style="margin-bottom:8px;">快速切换本机已记忆账户</div>
        <div style="margin-bottom:14px;">
          ${users.filter((u) => u.id !== user.id).map((u) => `
            <button type="button" class="account-row" data-switch-user="${u.id}" data-switch-acc="${esc(u.account)}">
              <div class="account-left">
                <span class="avatar-dot" style="width:30px;height:30px;font-size:12px;background:${u.color}">${esc(u.avatar)}</span>
                <div style="text-align:left;">
                  <div style="font-size:14px;font-weight:600;">${esc(u.name)}</div>
                  <div style="font-size:11px;color:var(--text-secondary);">@${esc(u.account)}</div>
                </div>
              </div>
              <span style="font-size:12px;color:var(--accent);font-weight:600;">切换</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div style="padding-top:10px;border-top:1px solid var(--border-separator);text-align:center;">
        <button type="button" id="btn-reset-step1" style="font-size:12px;color:var(--text-tertiary);padding:6px 12px;">
          清空本机全部账户数据（慎用）
        </button>
        <div id="reset-confirm-box" class="hidden" style="margin-top:8px;">
          <button type="button" id="btn-reset-confirm" class="btn-secondary btn-block" style="color:var(--red);">
            确认彻底清空并恢复空白初始状态
          </button>
        </div>
      </div>
    `);

    const syncNowBtn = document.getElementById('btn-sync-now');
    if (syncNowBtn) {
      syncNowBtn.addEventListener('click', async () => {
        syncNowBtn.disabled = true;
        syncNowBtn.textContent = '同步中…';
        await syncWithCloudSmart({ force: true, silent: false });
        openAccountSheet();
      });
    }

    const swAuto = document.getElementById('switch-cloud-auto');
    if (swAuto) {
      swAuto.addEventListener('click', () => {
        const nextAuto = getCloudSyncPolicy() !== 'auto';
        setCloudSyncPolicy(nextAuto ? 'auto' : 'manual');
        swAuto.classList.toggle('is-on', nextAuto);
        swAuto.setAttribute('aria-checked', String(nextAuto));
        showHud(nextAuto ? '已开启智能省流自动同步' : '已切换为仅手动同步（后台零流量）', 'var(--accent)');
      });
    }

    const cloudCfgBtn = document.getElementById('btn-open-cloud-config');
    if (cloudCfgBtn) {
      cloudCfgBtn.addEventListener('click', () => openCloudConfigModal());
    }

    document.getElementById('btn-logout-account').addEventListener('click', async () => {
      closeSheet();
      saveSession('');
      state.activeGroupId = null;
      state.authMode = 'login';
      await loadBootstrap(false);
      showHud('已退出登录，账户数据已永久保留');
    });

    document.getElementById('btn-copy-restore-link').addEventListener('click', async () => {
      const snap = buildAccountSnapshot(state.userId);
      if (!snap) return;
      const encoded = encodeB64Json(snap);
      if (encoded.length > 3600) {
        showHud('数据量较大，已自动为您导出备份文件更安全', 'var(--accent)');
        document.getElementById('btn-export-backup').click();
        return;
      }
      const base = window.location.origin + window.location.pathname;
      await copyText(`${base}?restore=${encodeURIComponent(encoded)}`, '已复制换机迁移链接，在新设备打开输密码即可恢复');
    });

    document.getElementById('btn-export-backup').addEventListener('click', () => {
      const snap = buildAccountSnapshot(state.userId);
      if (!snap) return;
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `时序账户备份-${user.account}-${todayKey()}.shixu.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showHud('账户完整备份文件已保存');
    });

    sheetContent.querySelectorAll('[data-switch-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        saveSession(btn.dataset.switchUser, btn.dataset.switchAcc);
        state.scriptableCode = '';
        closeSheet();
        await loadBootstrap(false);
        showHud(`已切换至 ${state.data.user.name}`);
      });
    });

    document.getElementById('btn-reset-step1').addEventListener('click', () => {
      document.getElementById('reset-confirm-box').classList.remove('hidden');
    });

    document.getElementById('btn-reset-confirm').addEventListener('click', async () => {
      closeSheet();
      await api('/api/reset', { method: 'POST', body: JSON.stringify({}) });
      saveSession('');
      state.activeGroupId = null;
      state.activeTab = 'today';
      state.selectedDate = todayKey();
      state.viewMonth = currentMonthKey();
      state.showMonthCalendar = false;
      syncTabButtons();
      await loadBootstrap(false);
      showHud('已恢复全新空白状态');
    });
  }

  function openCloudConfigModal() {
    const cur = getSupabaseConfig() || { url: '', key: '' };
    const isBuiltIn = Boolean(window.SHIXU_CLOUD_CONFIG && window.SHIXU_CLOUD_CONFIG.supabaseUrl && window.SHIXU_CLOUD_CONFIG.supabaseAnonKey);

    openFormModal({
      title: '跨设备省流云同步配置',
      primaryLabel: '保存',
      formId: 'form-cloud-config',
      bodyHtml: `
        <form id="form-cloud-config">
          <div class="modal-group-title">省流同步机制说明</div>
          <div class="modal-group-card">
            <div style="font-size:13px;line-height:1.65;color:var(--text-secondary);">
              • <strong>静态界面零流量</strong>：网页与图标由本地离线缓存秒开，不重复下载。<br/>
              • <strong>35 字节轻探测</strong>：打开或切回 App 时仅校验时间戳，无变更消耗 0 KB。<br/>
              • <strong>变更合并上传</strong>：连续勾选多条任务自动合并为 1 次静默上传（返回 0 字节响应体），单日流量通常 &lt; 20 KB。
            </div>
          </div>

          <div class="modal-group-title">Supabase 免费云端连接信息</div>
          <div class="modal-group-card">
            ${isBuiltIn ? `<div style="font-size:12px;color:var(--green);font-weight:600;margin-bottom:10px;">● 已通过仓库 cloud-config.js 内置全局云同步，所有设备免填即用</div>` : ''}
            <div class="field">
              <label class="field-label" for="input-sb-url">Project URL</label>
              <input id="input-sb-url" class="input" type="url" required placeholder="https://xxxxxxxx.supabase.co" value="${esc(cur.url)}" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label class="field-label" for="input-sb-key">Publishable Key / anon Key</label>
              <textarea id="input-sb-key" class="input" required rows="3" placeholder="sb_publishable_... 或 eyJhbGciOi...">${esc(cur.key)}</textarea>
            </div>
          </div>

          <button type="submit" id="btn-save-cloud-cfg" class="btn-primary btn-block">验证连接并开启省流云同步</button>
          ${cur.url && !isBuiltIn ? `<button type="button" id="btn-clear-cloud-cfg" class="btn-secondary btn-block" style="margin-top:10px;color:var(--red);">断开本机云端配置</button>` : ''}
        </form>
      `
    });

    const clearBtn = document.getElementById('btn-clear-cloud-cfg');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        safeStorageSet(CLOUD_OVERRIDE_KEY, '');
        state.mode = 'local';
        closeSheet();
        showHud('已断开云端配置，本地数据完整保留');
      });
    }

    document.getElementById('form-cloud-config').addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const url = normalizeSupabaseUrl(document.getElementById('input-sb-url').value);
      const key = document.getElementById('input-sb-key').value.trim();
      if (!url || !key) return;
      const saveBtn = document.getElementById('btn-save-cloud-cfg');
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '正在验证云端连接…'; }
      try {
        const testRes = await fetch(`${url}/rest/v1/shixu_accounts?select=account&limit=1`, {
          headers: buildSupabaseHeaders(key)
        });
        if (!testRes.ok) throw new Error(`连接校验失败 (${testRes.status})，请确认已执行 supabase-schema.sql`);
        safeStorageSet(CLOUD_OVERRIDE_KEY, JSON.stringify({ supabaseUrl: url, supabaseAnonKey: key }));
        state.mode = 'supabase';
        closeSheet();
        await syncWithCloudSmart({ force: true, silent: false });
        showHud('云端省流同步已启用，其他设备登录同账号即可自动同步', 'var(--green)');
      } catch (err) {
        showHud(err.message || '连接失败，请检查 URL 与 Key', 'var(--red)');
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '验证连接并开启省流云同步'; }
      }
    });
  }

  function openManageCategoriesSheet() {
    if (!state.data || !state.data.user) return;
    const p = getPack();
    const cats = state.data.categories || [];
    let pickedColor = SYSTEM_COLORS[cats.length % SYSTEM_COLORS.length];

    openFormModal({
      title: p.catSheetTitle,
      primaryLabel: '完成',
      bodyHtml: `
        <div class="modal-group-title">新建任务大标题</div>
        <div class="modal-group-card">
          <p style="font-size:12px;color:var(--text-secondary);margin:0 0 12px;line-height:1.5;">
            ${esc(p.catSheetDesc)}
          </p>
          <form id="form-new-category">
            <div class="field">
              <label class="field-label" for="input-new-cat-name">大标题名称</label>
              <input id="input-new-cat-name" class="input" type="text" required maxlength="18" placeholder="${esc(p.catPlaceholder)}" />
            </div>
            <div class="field">
              <label class="field-label">标记颜色</label>
              <div class="color-swatch-row" id="cat-color-swatches">
                ${SYSTEM_COLORS.map((c) => `
                  <button type="button" class="color-swatch ${c === pickedColor ? 'is-selected' : ''}" data-swatch="${c}" style="background:${c}" aria-label="选择颜色"></button>
                `).join('')}
              </div>
            </div>
            <button type="submit" class="btn-primary btn-block">+ 添加自定义大标题</button>
          </form>
        </div>

        <div class="modal-group-title">已有大标题（可改名或移除）</div>
        <div class="modal-group-card">
          ${cats.length ? cats.map((c) => `
            <div class="cat-manage-row" data-cat-row="${c.id}">
              <span class="category-color-dot" style="background:${c.color}"></span>
              <input class="cat-manage-input" type="text" maxlength="18" value="${esc(c.name)}" data-cat-input="${c.id}" />
              <button type="button" class="btn-secondary btn-sm" data-save-cat="${c.id}">保存</button>
              <button type="button" class="task-delete-btn" data-del-cat="${c.id}" aria-label="删除大标题">${CLOSE_ICON_SVG}</button>
            </div>
          `).join('') : `
            <div class="empty-box" style="padding:14px 8px;font-size:12px;">还没有自定义大标题，在上方输入名称即可创建。</div>
          `}
        </div>
      `
    });

    modalPage.querySelectorAll('[data-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedColor = btn.dataset.swatch;
        modalPage.querySelectorAll('[data-swatch]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    document.getElementById('form-new-category').addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const name = document.getElementById('input-new-cat-name').value.trim();
      if (!name) return;
      try {
        await api('/api/categories', { method: 'POST', body: JSON.stringify({ userId: state.userId, name, color: pickedColor }) });
        await loadBootstrap(true);
        openManageCategoriesSheet();
        showHud(`已创建大标题「${name}」`);
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });

    modalPage.querySelectorAll('[data-save-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        blurActiveInput();
        const id = btn.dataset.saveCat;
        const input = modalPage.querySelector(`[data-cat-input="${id}"]`);
        const nextName = input ? input.value.trim() : '';
        if (!nextName) return;
        try {
          await api(`/api/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ name: nextName }) });
          await loadBootstrap(true);
          openManageCategoriesSheet();
          showHud(`已重命名为「${nextName}」`);
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    });

    modalPage.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/categories/${btn.dataset.delCat}`, { method: 'DELETE' });
          await loadBootstrap(true);
          openManageCategoriesSheet();
          showHud('已移除大标题');
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    });
  }

  function openTaskEditorSheet(existingTask = null, prefillCategory = '', defaultType = 'normal') {
    const p = getPack();
    const isEdit = Boolean(existingTask);
    const cats = (state.data && state.data.categories) || [];
    const initialCat = isEdit ? (existingTask.category || '') : (prefillCategory || (cats[0] ? cats[0].name : ''));
    const initialTitle = isEdit ? existingTask.title : '';
    let taskType = isEdit ? (isReviewTask(existingTask) ? 'review' : 'normal') : (defaultType === 'review' ? 'review' : 'normal');
    let mistakeKind = isEdit && isReviewTask(existingTask)
      ? getMistakeKind(existingTask)
      : (state.mistakeKindFilter === 'wrong_question'
        ? 'wrong_question'
        : (state.mistakeKindFilter === 'knowledge_point' ? 'knowledge_point' : state.prefs.defaultMistakeKind));
    const initialDate = isEdit
      ? existingTask.date
      : (taskType === 'review' ? tomorrowKey() : state.selectedDate);
    const initialDur = isEdit ? (existingTask.durationMin || 45) : (defaultType === 'review' ? 25 : 45);
    let reviewPreset = isEdit && existingTask.reviewPreset && REVIEW_PRESETS[existingTask.reviewPreset]
      ? existingTask.reviewPreset
      : 'ebbinghaus';
    let mastery = isEdit && MASTERY_LEVELS[existingTask.mastery] ? existingTask.mastery : 'weak';
    let repeatDaily = isEdit ? Boolean(existingTask.repeatDaily) : false;
    const initialNote = isEdit ? (existingTask.mistakeNote || '') : '';
    const existingDoneDates = new Set(isEdit && Array.isArray(existingTask.completedDates) ? existingTask.completedDates : []);
    let scheduleDirty = false;
    let dateManuallyChanged = isEdit;
    let submitting = false;

    function computeCurrentReviewDates() {
      const dateInputEl = document.getElementById('input-task-date');
      const baseDate = (dateInputEl && dateInputEl.value) || initialDate;
      if (mistakeKind === 'wrong_question') return [baseDate];
      if (isEdit && isKnowledgePointTask(existingTask) && !scheduleDirty && Array.isArray(existingTask.reviewDates) && existingTask.reviewDates.length) {
        return existingTask.reviewDates;
      }
      return generateReviewDates(baseDate, reviewPreset);
    }

    function renderScheduleChipsHTML(dates) {
      return dates.map((d, idx) => `
        <span class="review-date-chip ${existingDoneDates.has(d) ? 'is-done' : ''}">
          第${idx + 1}轮 ${formatShortMD(d)}${existingDoneDates.has(d) ? ' ✓' : ''}
        </span>
      `).join('');
    }

    const initialDates = taskType === 'review'
      ? (mistakeKind === 'wrong_question'
        ? [initialDate]
        : (isEdit && isKnowledgePointTask(existingTask) && Array.isArray(existingTask.reviewDates) && existingTask.reviewDates.length
          ? existingTask.reviewDates
          : generateReviewDates(initialDate, reviewPreset)))
      : generateReviewDates(tomorrowKey(), reviewPreset);

    const isInitWrongQ = taskType === 'review' && mistakeKind === 'wrong_question';

    openFormModal({
      title: isEdit ? '编辑任务' : (taskType === 'review' ? `新建${p.reviewLabel}` : '新建学习任务'),
      primaryLabel: '保存',
      formId: 'form-task-editor',
      bodyHtml: `
        <form id="form-task-editor">
          <div style="margin-bottom:14px;">
            <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
              <button type="button" class="seg-btn ${taskType === 'normal' ? 'is-active' : ''}" data-pick-type="normal">普通学习任务</button>
              <button type="button" class="seg-btn ${taskType === 'review' ? 'is-active' : ''}" data-pick-type="review">${esc(p.reviewLabel)}计划</button>
            </div>
          </div>

          <div class="modal-group-title">基础信息</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" for="input-task-category">任务大标题（可自由命名或点选已有）</label>
              <input id="input-task-category" class="input" type="text" required maxlength="18" placeholder="例如：专业课、高数、英语精读" value="${esc(initialCat)}" />
              ${cats.length ? `
                <div class="chip-row" id="task-cat-chips" style="margin-top:8px;">
                  ${cats.map((c) => `
                    <button type="button" class="choice-chip ${c.name === initialCat ? 'is-selected' : ''}" data-pick-cat="${esc(c.name)}">${esc(c.name)}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>

            <div class="field">
              <label class="field-label" id="lbl-task-title" for="input-task-title">${taskType === 'review' ? (isInitWrongQ ? '错题内容 / 题号' : '错误知识点名称') : '具体任务内容'}</label>
              <input id="input-task-title" class="input" type="text" required maxlength="60" placeholder="${taskType === 'review' ? (isInitWrongQ ? '例如：高数第三章第 8 题定积分换元做错' : '例如：定积分换元漏改上下限 / 民法善意取得') : '例如：刷完第三章真题并整理笔记'}" value="${esc(initialTitle)}" />
            </div>
          </div>

          <div class="modal-group-title">时间与计划</div>
          <div class="modal-group-card">
            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" id="lbl-task-date" for="input-task-date">${taskType === 'review' ? (isInitWrongQ ? '提醒订正日期（默认明日）' : '首次复习日期（默认明日）') : '安排日期'}</label>
                <input id="input-task-date" class="input tabular" type="date" required value="${esc(initialDate)}" />
              </div>
              <div class="field">
                <label class="field-label" for="input-task-duration">预计时长（分）</label>
                <input id="input-task-duration" class="input tabular" type="number" min="5" max="360" value="${initialDur}" />
              </div>
            </div>

            <div id="normal-repeat-section" class="field ${taskType === 'review' ? 'hidden' : ''}" style="margin-bottom:0;">
              <div class="switch-row">
                <div>
                  <div style="font-size:14px;font-weight:600;">每日自动重复</div>
                  <div style="font-size:12px;color:var(--text-secondary);">从该日期起每天自动出现在时间轴中</div>
                </div>
                <button type="button" id="switch-repeat" class="ios-switch ${repeatDaily ? 'is-on' : ''}" role="switch" aria-checked="${repeatDaily}"></button>
              </div>
            </div>

            <div id="review-plan-section" class="${taskType === 'review' ? '' : 'hidden'}">
              <div class="field">
                <label class="field-label">区分类型：错题订正 / 错误知识点</label>
                <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
                  <button type="button" class="seg-btn ${mistakeKind === 'wrong_question' ? 'is-active' : ''}" data-pick-mkind="wrong_question">错题订正</button>
                  <button type="button" class="seg-btn ${mistakeKind === 'knowledge_point' ? 'is-active' : ''}" data-pick-mkind="knowledge_point">错误知识点</button>
                </div>
              </div>

              <div id="wq-mode-info" class="field ${mistakeKind === 'wrong_question' ? '' : 'hidden'}">
                <div class="wq-rule-card">
                  <div class="wq-rule-card-title" id="wq-mode-title">提醒订正日期：${formatShortMD(initialDate)}</div>
                  <div>在任务列表中勾选完成后将<strong>自动删除该任务</strong>；若当日未完成，次日将<strong>自动移至下一日</strong>再次提醒。</div>
                </div>
              </div>

              <div id="kp-curve-fields" class="${mistakeKind === 'knowledge_point' ? '' : 'hidden'}">
                <div class="field">
                  <label class="field-label">遗忘曲线复习周期（默认从明日起自动排期）</label>
                  <div class="chip-row" id="review-preset-chips">
                    ${Object.values(REVIEW_PRESETS).map((pr) => `
                      <button type="button" class="choice-chip ${pr.id === reviewPreset ? 'is-selected' : ''}" data-pick-preset="${pr.id}">${esc(pr.short)}</button>
                    `).join('')}
                  </div>
                  <div id="review-preset-desc" style="font-size:12px;color:var(--text-secondary);margin-top:6px;">
                    ${esc((REVIEW_PRESETS[reviewPreset] || REVIEW_PRESETS.ebbinghaus).desc)}
                  </div>
                  <div class="review-schedule-preview" id="review-schedule-preview">
                    ${renderScheduleChipsHTML(initialDates)}
                  </div>
                </div>

                <div class="field">
                  <label class="field-label">当前掌握程度</label>
                  <div class="chip-row" id="review-mastery-chips">
                    ${Object.values(MASTERY_LEVELS).map((m) => `
                      <button type="button" class="choice-chip ${m.id === mastery ? 'is-selected' : ''}" data-pick-mastery="${m.id}">${m.label}</button>
                    `).join('')}
                  </div>
                </div>
              </div>

              <div class="field" style="margin-bottom:0;">
                <label class="field-label" for="input-mistake-note">错因 / 关键解题思路（选填）</label>
                <textarea id="input-mistake-note" class="input" maxlength="400" rows="3" placeholder="记录当时为什么做错、关键公式或易混陷阱，订正或复习时一眼回想…">${esc(initialNote)}</textarea>
              </div>
            </div>
          </div>

          <div style="margin-top:6px;">
            <button type="submit" id="btn-save-task" class="btn-primary btn-block">${isEdit ? '保存修改' : (taskType === 'review' ? (isInitWrongQ ? '排入明日订正提醒' : '明日起生成复习计划') : '添加到任务序列')}</button>
            ${isEdit ? `
              <div class="btn-row" style="margin-top:10px;">
                <button type="button" id="btn-move-tomorrow" class="btn-secondary">${taskType === 'review' && !isInitWrongQ ? '明日加练一轮' : '移至明日'}</button>
                <button type="button" id="btn-focus-this-task" class="btn-secondary" style="color:var(--accent);">专注此任务</button>
              </div>
              <button type="button" id="btn-convert-review" class="btn-secondary btn-block ${taskType === 'review' ? 'hidden' : ''}" style="margin-top:10px;color:var(--orange);">转为${esc(p.reviewLabel)}计划（默认明日起记）</button>
            ` : ''}
          </div>
        </form>
      `
    });

    const catInput = document.getElementById('input-task-category');
    const titleLabel = document.getElementById('lbl-task-title');
    const titleInput = document.getElementById('input-task-title');
    const dateLabel = document.getElementById('lbl-task-date');
    const dateInput = document.getElementById('input-task-date');
    const normalSec = document.getElementById('normal-repeat-section');
    const reviewSec = document.getElementById('review-plan-section');
    const wqModeInfo = document.getElementById('wq-mode-info');
    const wqModeTitle = document.getElementById('wq-mode-title');
    const kpCurveFields = document.getElementById('kp-curve-fields');
    const presetDescEl = document.getElementById('review-preset-desc');
    const previewEl = document.getElementById('review-schedule-preview');
    const saveBtn = document.getElementById('btn-save-task');
    const convertBtn = document.getElementById('btn-convert-review');

    function refreshReviewPreview() {
      const dVal = dateInput.value || tomorrowKey();
      if (wqModeTitle) wqModeTitle.textContent = `提醒订正日期：${formatShortMD(dVal)}${dVal === tomorrowKey() ? '（明日）' : ''}`;
      const dates = computeCurrentReviewDates();
      previewEl.innerHTML = renderScheduleChipsHTML(dates);
      presetDescEl.textContent = (REVIEW_PRESETS[reviewPreset] || REVIEW_PRESETS.ebbinghaus).desc;
    }

    function syncMistakeKindUI() {
      const isRev = taskType === 'review';
      const isWQ = isRev && mistakeKind === 'wrong_question';
      modalPage.querySelectorAll('[data-pick-mkind]').forEach((b) => b.classList.toggle('is-active', b.dataset.pickMkind === mistakeKind));
      if (wqModeInfo) wqModeInfo.classList.toggle('hidden', !isWQ);
      if (kpCurveFields) kpCurveFields.classList.toggle('hidden', isWQ);
      if (isRev) {
        titleLabel.textContent = isWQ ? '错题内容 / 题号' : '错误知识点名称';
        titleInput.placeholder = isWQ ? '例如：高数第三章第 8 题定积分换元做错' : '例如：定积分换元漏改上下限 / 民法善意取得';
        dateLabel.textContent = isWQ ? '提醒订正日期（默认明日）' : '首次复习日期（默认明日）';
        if (!isEdit) saveBtn.textContent = isWQ ? '排入明日订正提醒' : '明日起生成复习计划';
        refreshReviewPreview();
      }
    }

    function setTaskTypeMode(nextType) {
      taskType = nextType;
      modalPage.querySelectorAll('[data-pick-type]').forEach((b) => b.classList.toggle('is-active', b.dataset.pickType === nextType));
      const isRev = taskType === 'review';
      normalSec.classList.toggle('hidden', isRev);
      reviewSec.classList.toggle('hidden', !isRev);
      if (convertBtn) convertBtn.classList.toggle('hidden', isRev);
      if (isRev) {
        if (!dateManuallyChanged) dateInput.value = tomorrowKey();
        scheduleDirty = true;
        syncMistakeKindUI();
      } else {
        if (!dateManuallyChanged) dateInput.value = state.selectedDate;
        titleLabel.textContent = '具体任务内容';
        titleInput.placeholder = '例如：刷完第三章真题并整理笔记';
        dateLabel.textContent = '安排日期';
        if (!isEdit) saveBtn.textContent = '添加到任务序列';
      }
    }

    modalPage.querySelectorAll('[data-pick-type]').forEach((btn) => {
      btn.addEventListener('click', () => setTaskTypeMode(btn.dataset.pickType));
    });

    modalPage.querySelectorAll('[data-pick-mkind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mistakeKind = btn.dataset.pickMkind;
        scheduleDirty = true;
        syncMistakeKindUI();
      });
    });

    if (convertBtn) {
      convertBtn.addEventListener('click', () => {
        setTaskTypeMode('review');
        reviewSec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        showHud('已切换为错题 / 知识点计划，点「保存」生效', 'var(--orange)');
      });
    }

    modalPage.querySelectorAll('[data-pick-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reviewPreset = btn.dataset.pickPreset;
        scheduleDirty = true;
        modalPage.querySelectorAll('[data-pick-preset]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        refreshReviewPreview();
      });
    });

    modalPage.querySelectorAll('[data-pick-mastery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mastery = btn.dataset.pickMastery;
        modalPage.querySelectorAll('[data-pick-mastery]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    dateInput.addEventListener('change', () => {
      dateManuallyChanged = true;
      if (taskType === 'review') {
        scheduleDirty = true;
        refreshReviewPreview();
      }
    });

    modalPage.querySelectorAll('[data-pick-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        catInput.value = btn.dataset.pickCat;
        modalPage.querySelectorAll('[data-pick-cat]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    catInput.addEventListener('input', () => {
      const val = catInput.value.trim();
      modalPage.querySelectorAll('[data-pick-cat]').forEach((b) => b.classList.toggle('is-selected', b.dataset.pickCat === val));
    });

    const sw = document.getElementById('switch-repeat');
    sw.addEventListener('click', () => {
      repeatDaily = !repeatDaily;
      sw.classList.toggle('is-on', repeatDaily);
      sw.setAttribute('aria-checked', String(repeatDaily));
    });

    if (isEdit) {
      document.getElementById('btn-move-tomorrow').addEventListener('click', async () => {
        blurActiveInput();
        const tom = tomorrowKey();
        closeSheet();
        try {
          if (isKnowledgePointTask(existingTask)) {
            const nextDates = Array.from(new Set([...(existingTask.reviewDates || [existingTask.date]), tom])).sort();
            await api(`/api/tasks/${existingTask.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ reviewDates: nextDates })
            });
            await loadBootstrap(true);
            showHud('已将明日加入复习计划');
          } else {
            await api(`/api/tasks/${existingTask.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ scheduledDate: tom, repeatDaily: false, reviewDates: isWrongQuestionTask(existingTask) ? [tom] : undefined })
            });
            await loadBootstrap(true);
            showHud('已移至明日计划');
          }
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });

      document.getElementById('btn-focus-this-task').addEventListener('click', () => {
        blurActiveInput();
        state.focus.label = `${existingTask.category} · ${existingTask.title}`;
        if (!state.focus.running) {
          state.focus.presetMin = Math.min(60, Math.max(15, existingTask.durationMin || 25));
          state.focus.remainingSec = state.focus.presetMin * 60;
        }
        openFocusSheet();
      });
    }

    document.getElementById('form-task-editor').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return;
      blurActiveInput();
      const category = catInput.value.trim() || '未分组';
      const title = titleInput.value.trim();
      const date = dateInput.value || (taskType === 'review' ? tomorrowKey() : state.selectedDate);
      const durationMin = Number(document.getElementById('input-task-duration').value) || 30;
      const mistakeNote = (document.getElementById('input-mistake-note').value || '').trim();
      if (!title) return;
      submitting = true;
      const isWQ = taskType === 'review' && mistakeKind === 'wrong_question';
      const reviewDates = taskType === 'review' ? (isWQ ? [date] : computeCurrentReviewDates()) : [];

      closeSheet();
      try {
        if (isEdit) {
          await api(`/api/tasks/${existingTask.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              category,
              title,
              scheduledDate: date,
              durationMin,
              repeatDaily: taskType === 'review' ? false : repeatDaily,
              taskType,
              mistakeKind: taskType === 'review' ? mistakeKind : '',
              reviewPreset: taskType === 'review' ? (isWQ ? 'correct_once' : reviewPreset) : '',
              reviewDates,
              mistakeNote: taskType === 'review' ? mistakeNote : '',
              mastery: taskType === 'review' && !isWQ ? mastery : ''
            })
          });
          await loadBootstrap(true);
          showHud(isWQ ? `错题订正已排入 ${formatShortMD(date)}` : (taskType === 'review' ? `复习计划已更新（共 ${reviewDates.length} 轮）` : '任务已更新'));
        } else {
          await api('/api/tasks', {
            method: 'POST',
            body: JSON.stringify({
              userId: state.userId,
              category,
              title,
              date,
              durationMin,
              repeatDaily: taskType === 'review' ? false : repeatDaily,
              taskType,
              mistakeKind: taskType === 'review' ? mistakeKind : '',
              reviewPreset: taskType === 'review' ? (isWQ ? 'correct_once' : reviewPreset) : '',
              reviewDates,
              mistakeNote: taskType === 'review' ? mistakeNote : '',
              mastery: taskType === 'review' && !isWQ ? mastery : ''
            })
          });
          if (state.activeTab === 'today') {
            state.selectedDate = date;
            state.viewMonth = currentMonthKey(date);
          }
          if (state.collapsedCategories.has(category)) {
            state.collapsedCategories.delete(category);
            saveCollapsedCategories();
          }
          await loadBootstrap(true);
          showHud(isWQ
            ? `已设为错题订正，将于 ${formatShortMD(date)} 提醒完成`
            : (taskType === 'review'
              ? `已从 ${formatShortMD(date)} 起生成 ${reviewDates.length} 轮复习计划`
              : `已添加到「${category}」`));
        }
      } catch (err) {
        showHud(err.message, 'var(--red)');
      } finally {
        submitting = false;
      }
    });
  }

  // =========================================================================
  // 1-Tap Quick Mistake / Knowledge Point Recorder (一键记录错误知识点)
  // =========================================================================

  function openQuickMistakeModal(prefillCategory = '', defaultKind = '') {
    if (!state.data || !state.data.user) return;
    const p = getPack();
    const cats = (state.data && state.data.categories) || [];
    const defaultCat = prefillCategory
      || state.lastMistakeCategory
      || (cats[0] ? cats[0].name : '错题精练');
    let selectedKind = (defaultKind === 'wrong_question' || defaultKind === 'knowledge_point')
      ? defaultKind
      : (state.mistakeKindFilter === 'wrong_question'
        ? 'wrong_question'
        : (state.mistakeKindFilter === 'knowledge_point' ? 'knowledge_point' : state.prefs.defaultMistakeKind));
    let selectedReason = '';
    let selectedPreset = 'ebbinghaus';
    let submitting = false;

    const tomorrow = tomorrowKey();
    function previewDatesHtml() {
      const dates = generateReviewDates(tomorrow, selectedPreset);
      return dates.map((d, i) => `<span class="review-date-chip">第${i + 1}轮 ${i === 0 ? '明日 ' : ''}${formatShortMD(d)}</span>`).join('');
    }

    const isInitWQ = selectedKind === 'wrong_question';

    openFormModal({
      title: `一键记录${p.reviewLabel}`,
      primaryLabel: '入库',
      formId: 'form-quick-mistake',
      bodyHtml: `
        <form id="form-quick-mistake">
          <div style="margin-bottom:14px;">
            <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
              <button type="button" class="seg-btn ${isInitWQ ? 'is-active' : ''}" data-qm-kind="wrong_question">错题订正</button>
              <button type="button" class="seg-btn ${!isInitWQ ? 'is-active' : ''}" data-qm-kind="knowledge_point">错误知识点</button>
            </div>
          </div>

          <div class="modal-group-title" id="qm-section-title">${isInitWQ ? '错题速记（明日提醒订正）' : '错误知识点（明日起进入复习计划）'}</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" id="lbl-qm-title" for="input-qm-title">${isInitWQ ? '错题内容 / 题号' : '错误知识点标题'}</label>
              <input id="input-qm-title" class="input" type="text" required maxlength="60" placeholder="${isInitWQ ? '例如：高数第三章第 8 题定积分换元做错' : '例如：定积分换元漏改上下限 / 善意取得构成要件'}" />
            </div>

            <div class="field">
              <label class="field-label" id="lbl-qm-note" for="input-qm-note">${isInitWQ ? '订正思路 / 错因备注（选填）' : '正确解析 / 避坑要点（复习时可遮盖自测，选填）'}</label>
              <textarea id="input-qm-note" class="input" maxlength="400" rows="3" placeholder="${isInitWQ ? '写下这道题卡壳的步骤或正确思路，明日订正时一眼看懂…' : '写下关键公式、正确结论或易混陷阱，遗忘曲线滚动复习时会自动呈现帮助你强化记忆…'}"></textarea>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label class="field-label">错因快速标记（可选）</label>
              <div class="chip-row" id="qm-reason-chips">
                ${MISTAKE_REASONS.map((r) => `
                  <button type="button" class="choice-chip" data-qm-reason="${esc(r)}">${esc(r)}</button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="modal-group-title" id="qm-plan-title">${isInitWQ ? '归属科目与订正提醒规则' : '归属科目与遗忘曲线排期（明日起）'}</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" for="input-qm-cat">所属科目大标题</label>
              <input id="input-qm-cat" class="input" type="text" required maxlength="18" placeholder="例如：高数、专业课、英语" value="${esc(defaultCat)}" />
              ${cats.length ? `
                <div class="chip-row" style="margin-top:8px;">
                  ${cats.map((c) => `
                    <button type="button" class="choice-chip ${c.name === defaultCat ? 'is-selected' : ''}" data-qm-cat="${esc(c.name)}">${esc(c.name)}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>

            <div id="qm-wq-rule-box" class="wq-rule-card ${isInitWQ ? '' : 'hidden'}">
              <div class="wq-rule-card-title">明日提醒订正（${formatShortMD(tomorrow)}）</div>
              <div>自动加入<strong>明日</strong>学习任务提醒订正；勾选完成后<strong>自动删除该项任务</strong>，若当日未完成则<strong>自动移至下一日</strong>继续提醒。</div>
            </div>

            <div id="qm-kp-curve-box" class="field ${!isInitWQ ? '' : 'hidden'}" style="margin-bottom:0;">
              <label class="field-label">遗忘曲线复习周期（自明日 ${formatShortMD(tomorrow)} 起自动排期）</label>
              <div class="chip-row" id="qm-preset-chips">
                ${['ebbinghaus', 'ebbinghaus_long', 'sprint'].map((pid) => {
                  const pr = REVIEW_PRESETS[pid];
                  return `<button type="button" class="choice-chip ${pid === selectedPreset ? 'is-selected' : ''}" data-qm-preset="${pid}">${esc(pr.short)}</button>`;
                }).join('')}
              </div>
              <div id="qm-preset-desc" style="font-size:12px;color:var(--text-secondary);margin-top:6px;">
                ${esc(REVIEW_PRESETS.ebbinghaus.desc)}
              </div>
              <div class="review-schedule-preview" id="qm-schedule-preview">
                ${previewDatesHtml()}
              </div>
            </div>
          </div>

          <div style="margin-top:6px;display:flex;flex-direction:column;gap:10px;">
            <button type="submit" id="btn-qm-save" class="btn-primary btn-block">${isInitWQ ? `明日（${formatShortMD(tomorrow)}）提醒订正错题` : '明日起进入遗忘曲线复习计划'}</button>
            <button type="button" id="btn-qm-save-next" class="btn-secondary btn-block" style="color:var(--accent);">保存并继续记录下一条</button>
          </div>
        </form>
      `
    });

    const titleEl = document.getElementById('input-qm-title');
    const noteEl = document.getElementById('input-qm-note');
    const catEl = document.getElementById('input-qm-cat');
    const descEl = document.getElementById('qm-preset-desc');
    const previewEl = document.getElementById('qm-schedule-preview');
    const secTitleEl = document.getElementById('qm-section-title');
    const planTitleEl = document.getElementById('qm-plan-title');
    const lblTitleEl = document.getElementById('lbl-qm-title');
    const lblNoteEl = document.getElementById('lbl-qm-note');
    const wqRuleBox = document.getElementById('qm-wq-rule-box');
    const kpCurveBox = document.getElementById('qm-kp-curve-box');
    const saveBtnEl = document.getElementById('btn-qm-save');

    function syncQuickKindUI() {
      const isWQ = selectedKind === 'wrong_question';
      modalPage.querySelectorAll('[data-qm-kind]').forEach((b) => b.classList.toggle('is-active', b.dataset.qmKind === selectedKind));
      if (secTitleEl) secTitleEl.textContent = isWQ ? '错题速记（明日提醒订正）' : '错误知识点（明日起进入复习计划）';
      if (planTitleEl) planTitleEl.textContent = isWQ ? '归属科目与订正提醒规则' : '归属科目与遗忘曲线排期（明日起）';
      if (lblTitleEl) lblTitleEl.textContent = isWQ ? '错题内容 / 题号' : '错误知识点标题';
      if (titleEl) titleEl.placeholder = isWQ ? '例如：高数第三章第 8 题定积分换元做错' : '例如：定积分换元漏改上下限 / 善意取得构成要件';
      if (lblNoteEl) lblNoteEl.textContent = isWQ ? '订正思路 / 错因备注（选填）' : '正确解析 / 避坑要点（复习时可遮盖自测，选填）';
      if (noteEl) noteEl.placeholder = isWQ ? '写下这道题卡壳的步骤或正确思路，明日订正时一眼看懂…' : '写下关键公式、正确结论或易混陷阱，遗忘曲线滚动复习时会自动呈现帮助你强化记忆…';
      if (wqRuleBox) wqRuleBox.classList.toggle('hidden', !isWQ);
      if (kpCurveBox) kpCurveBox.classList.toggle('hidden', isWQ);
      if (saveBtnEl) saveBtnEl.textContent = isWQ ? `明日（${formatShortMD(tomorrow)}）提醒订正错题` : '明日起进入遗忘曲线复习计划';
    }

    modalPage.querySelectorAll('[data-qm-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedKind = btn.dataset.qmKind;
        syncQuickKindUI();
      });
    });

    modalPage.querySelectorAll('[data-qm-reason]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.qmReason;
        selectedReason = selectedReason === val ? '' : val;
        modalPage.querySelectorAll('[data-qm-reason]').forEach((b) => b.classList.toggle('is-selected', b.dataset.qmReason === selectedReason));
      });
    });

    modalPage.querySelectorAll('[data-qm-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        catEl.value = btn.dataset.qmCat;
        modalPage.querySelectorAll('[data-qm-cat]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    catEl.addEventListener('input', () => {
      const val = catEl.value.trim();
      modalPage.querySelectorAll('[data-qm-cat]').forEach((b) => b.classList.toggle('is-selected', b.dataset.qmCat === val));
    });

    modalPage.querySelectorAll('[data-qm-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPreset = btn.dataset.qmPreset;
        modalPage.querySelectorAll('[data-qm-preset]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        descEl.textContent = (REVIEW_PRESETS[selectedPreset] || REVIEW_PRESETS.ebbinghaus).desc;
        previewEl.innerHTML = previewDatesHtml();
      });
    });

    async function saveMistake(keepAdding = false) {
      if (submitting) return;
      blurActiveInput();
      const title = titleEl.value.trim();
      const category = catEl.value.trim() || '错题精练';
      const mistakeNote = noteEl.value.trim();
      const isWQ = selectedKind === 'wrong_question';
      if (!title) {
        showHud(isWQ ? '请先填写错题内容' : '请先填写错误知识点标题', 'var(--orange)');
        return;
      }
      submitting = true;
      const startDay = tomorrowKey();
      const reviewDates = isWQ ? [startDay] : generateReviewDates(startDay, selectedPreset);
      state.lastMistakeCategory = category;
      safeStorageSet('shixu_last_mistake_cat', category);

      try {
        await api('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            userId: state.userId,
            category,
            title,
            date: startDay,
            durationMin: 20,
            repeatDaily: false,
            taskType: 'review',
            mistakeKind: selectedKind,
            reviewPreset: isWQ ? 'correct_once' : selectedPreset,
            reviewDates,
            mistakeNote,
            mistakeReason: selectedReason,
            mastery: isWQ ? '' : 'weak'
          })
        });
        if (state.collapsedCategories.has(category)) {
          state.collapsedCategories.delete(category);
          saveCollapsedCategories();
        }
        await loadBootstrap(true);
        if (keepAdding) {
          titleEl.value = '';
          noteEl.value = '';
          selectedReason = '';
          modalPage.querySelectorAll('[data-qm-reason]').forEach((b) => b.classList.remove('is-selected'));
          showHud(`已入库「${title.slice(0, 12)}」，可继续记录下一条`, 'var(--green)');
        } else {
          closeSheet();
          showHud(
            isWQ
              ? `已记录错题，将于明日（${formatShortMD(startDay)}）提醒订正`
              : `已记录错误知识点，自明日（${formatShortMD(startDay)}）起排入 ${reviewDates.length} 轮复习`,
            'var(--green)'
          );
        }
      } catch (err) {
        showHud(err.message || '保存失败', 'var(--red)');
      } finally {
        submitting = false;
      }
    }

    document.getElementById('form-quick-mistake').addEventListener('submit', (e) => {
      e.preventDefault();
      saveMistake(false);
    });

    document.getElementById('btn-qm-save-next').addEventListener('click', () => {
      saveMistake(true);
    });
  }

  // =========================================================================
  // Dedicated Ebbinghaus Auto-Scrolling Review Studio (遗忘曲线滚动自动复习舱)
  // =========================================================================

  function openEbbinghausAutoReview({ startTaskId = '', scope = null, mode = null } = {}) {
    if (!state.data || !state.data.user) return;
    stopAutoReviewEngine();

    const ar = state.autoReview;
    if (scope) ar.scope = scope;
    if (mode) ar.mode = mode;

    const SPEED_MAP = {
      slow: { label: '慢速', ms: 8000, pxPerSec: 24 },
      normal: { label: '标准', ms: 5000, pxPerSec: 42 },
      fast: { label: '速览', ms: 3000, pxPerSec: 68 }
    };
    const SCOPE_LABELS = {
      ebbinghaus: '遗忘曲线优先',
      due: '今日待复',
      weak: '薄弱专项',
      all: '全部错题'
    };

    function getQueue() {
      return buildEbbinghausReviewQueue(state.data.tasks || [], { scope: ar.scope });
    }

    let queue = getQueue();
    if (startTaskId) {
      let foundIdx = queue.findIndex((x) => x.task.id === startTaskId);
      if (foundIdx === -1 && ar.scope !== 'all') {
        ar.scope = 'all';
        queue = getQueue();
        foundIdx = queue.findIndex((x) => x.task.id === startTaskId);
      }
      ar.index = foundIdx >= 0 ? foundIdx : 0;
    } else {
      ar.index = Math.min(ar.index, Math.max(0, queue.length - 1));
    }
    ar.elapsedMs = 0;
    ar.revealed = false;
    ar.playing = queue.length > 0;
    ar.active = true;

    const totalMistakesCount = ((state.data && state.data.tasks) || []).filter((t) => isKnowledgePointTask(t)).length;

    openFormModal({
      title: '遗忘曲线滚动复习',
      primaryLabel: queue.length ? `${ar.index + 1}/${queue.length}` : '',
      bodyHtml: `
        <div class="ar-studio" id="ar-studio-root">
          <div class="ar-control-strip">
            <div class="segmented-control" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
              <button type="button" class="seg-btn ${ar.mode === 'card' ? 'is-active' : ''}" data-ar-mode="card">记忆卡自动轮播</button>
              <button type="button" class="seg-btn ${ar.mode === 'stream' ? 'is-active' : ''}" data-ar-mode="stream">连续自动滚动流</button>
            </div>
            <div class="mistake-filter-scroll" style="margin-bottom:0;">
              ${Object.entries(SCOPE_LABELS).map(([k, lbl]) => `
                <button type="button" class="choice-chip ${ar.scope === k ? 'is-selected' : ''}" data-ar-scope="${k}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          <div id="ar-stage-host"></div>

          <div class="ar-playback-card ${queue.length ? '' : 'hidden'}" id="ar-playback-card">
            <div class="ar-transport-row">
              <button type="button" class="btn-secondary btn-sm" id="ar-btn-prev" style="justify-content:center;">上一题</button>
              <button type="button" class="btn-primary" id="ar-btn-play">${ar.playing ? '⏸ 暂停自动滚动' : '▶ 开始自动滚动'}</button>
              <button type="button" class="btn-secondary btn-sm" id="ar-btn-next" style="justify-content:center;">下一题</button>
            </div>

            <div class="ar-toggles-row">
              <div class="chip-row" style="gap:6px;">
                ${Object.entries(SPEED_MAP).map(([sk, sv]) => `
                  <button type="button" class="choice-chip ${ar.speed === sk ? 'is-selected' : ''}" style="padding:5px 11px;font-size:12px;" data-ar-speed="${sk}">${sv.label}</button>
                `).join('')}
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="choice-chip ${ar.autoReveal ? 'is-selected' : ''}" style="padding:5px 10px;font-size:12px;" id="ar-btn-reveal-mode">自动显解析</button>
                <button type="button" class="choice-chip ${ar.loop ? 'is-selected' : ''}" style="padding:5px 10px;font-size:12px;" id="ar-btn-loop">循环</button>
              </div>
            </div>
          </div>
        </div>
      `
    });

    // Make right nav counter non-closing informative pill
    const navPrimary = modalPage.querySelector('.modal-nav-btn.is-primary');
    if (navPrimary) {
      navPrimary.removeAttribute('data-action');
      navPrimary.style.cursor = 'default';
      navPrimary.style.fontWeight = '600';
      navPrimary.style.fontSize = '14px';
    }

    const stageHost = document.getElementById('ar-stage-host');
    const playbackCard = document.getElementById('ar-playback-card');
    const btnPlay = document.getElementById('ar-btn-play');
    const btnPrev = document.getElementById('ar-btn-prev');
    const btnNext = document.getElementById('ar-btn-next');
    const btnRevealMode = document.getElementById('ar-btn-reveal-mode');
    const btnLoop = document.getElementById('ar-btn-loop');

    function updateNavCounter(curIdx, total) {
      if (!navPrimary) return;
      navPrimary.textContent = total > 0 ? `${Math.min(curIdx + 1, total)}/${total}` : '';
    }

    function syncPlayButton() {
      if (!btnPlay) return;
      btnPlay.textContent = ar.playing
        ? (ar.mode === 'stream' ? '⏸ 暂停自动滚动' : '⏸ 暂停自动轮播')
        : (ar.mode === 'stream' ? '▶ 开始自动滚动' : '▶ 开始自动轮播');
    }

    async function applyRating(taskId, grade) {
      const today = todayKey();
      const t = (state.data.tasks || []).find((x) => x.id === taskId);
      if (!t) return;

      const patch = { mastery: grade, bumpReview: true };
      if (grade === 'weak') {
        const tom = shiftDateISO(today, 1);
        const curDates = Array.isArray(t.reviewDates) && t.reviewDates.length ? t.reviewDates : [t.date || today];
        patch.reviewDates = Array.from(new Set([...curDates, tom])).sort();
        t.reviewDates = patch.reviewDates;
      } else {
        patch.done = true;
        patch.date = today;
        if (!Array.isArray(t.completedDates)) t.completedDates = [];
        if (!t.completedDates.includes(today)) t.completedDates.push(today);
      }
      t.mastery = grade;
      t.reviewCount = (Number(t.reviewCount) || 0) + 1;
      t.lastReviewedAt = Date.now();

      const hudMap = {
        weak: ['已标记「仍模糊」，已自动加入明日复习计划', 'var(--red)'],
        reviewing: ['已标记「待巩固」，今日复习轮次已打卡', 'var(--orange)'],
        mastered: ['已标记「已牢记 ✓」，遗忘曲线稳固度大幅提升', 'var(--green)']
      };
      showHud(hudMap[grade][0], hudMap[grade][1]);

      try {
        await api(`/api/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(patch) });
        scheduleQuietSync(320);
      } catch (err) {
        showHud(err.message || '同步失败', 'var(--red)');
      }

      if (ar.mode === 'card') {
        stepCard(1);
      } else {
        // Update badge in stream card in place without jumping scroll position
        const cardEl = stageHost.querySelector(`[data-stream-card="${taskId}"]`);
        if (cardEl) {
          const m = computeEbbinghausMetrics(t, today);
          const mObj = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
          const badge = cardEl.querySelector('.mistake-retention-badge');
          if (badge) {
            badge.className = `mistake-retention-badge ${m.badgeCls} tabular`;
            badge.textContent = m.dueLabel;
          }
          const mpill = cardEl.querySelector('.mastery-pill');
          if (mpill) {
            mpill.className = `mastery-pill ${mObj.cls}`;
            mpill.textContent = mObj.label;
          }
        }
      }
    }

    function renderEmptyStage() {
      updateNavCounter(0, 0);
      if (playbackCard) playbackCard.classList.add('hidden');
      stageHost.innerHTML = `
        <div class="card empty-box" style="padding:36px 20px;">
          <div style="font-size:16px;font-weight:700;color:var(--text-primary);">
            ${totalMistakesCount ? `「${SCOPE_LABELS[ar.scope]}」下暂无待复习错题` : '错题本目前还是空的'}
          </div>
          <p style="font-size:13px;margin:8px 0 18px;line-height:1.55;">
            ${totalMistakesCount
              ? '当前范围已全部完成，可以切换到「全部错题」继续滚动巩固，或录入新错题。'
              : '先一键记录几道容易忘的知识点，即可立即启动艾宾浩斯遗忘曲线自动滚动复习。'}
          </p>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            ${totalMistakesCount ? `<button type="button" class="btn-primary btn-sm" id="ar-btn-switch-all">切换到「全部错题」复习</button>` : ''}
            <button type="button" class="${totalMistakesCount ? 'btn-secondary' : 'btn-primary'} btn-sm" id="ar-btn-quick-add">+ 一键记录错题</button>
          </div>
        </div>
      `;
      const swAll = document.getElementById('ar-btn-switch-all');
      if (swAll) {
        swAll.addEventListener('click', () => {
          ar.scope = 'all';
          rebuildStage();
        });
      }
      const qAdd = document.getElementById('ar-btn-quick-add');
      if (qAdd) qAdd.addEventListener('click', () => openQuickMistakeModal());
    }

    function renderCardStage() {
      if (!queue.length) return renderEmptyStage();
      if (playbackCard) playbackCard.classList.remove('hidden');
      if (ar.index >= queue.length) ar.index = 0;
      if (ar.index < 0) ar.index = queue.length - 1;

      const entry = queue[ar.index];
      const t = entry.task;
      const m = computeEbbinghausMetrics(t, todayKey());
      const mObj = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
      const cats = (state.data && state.data.categories) || [];
      const catColor = (cats.find((c) => c.name === t.category) || {}).color || '#0071E3';
      const hasNote = Boolean(t.mistakeNote && t.mistakeNote.trim());
      const showAnswer = ar.revealed;

      updateNavCounter(ar.index, queue.length);
      stageHost.innerHTML = `
        <div class="ar-stage-card" id="ar-stage-card">
          <div class="ar-progress-bar"><div class="ar-progress-fill" id="ar-progress-fill" style="width:0%;"></div></div>
          <div>
            <div class="ar-card-meta-row">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="mistake-cat-pill">
                  <span class="category-color-dot" style="width:7px;height:7px;background:${catColor};"></span>
                  ${esc(t.category || '未分组')}
                </span>
                <span class="mistake-retention-badge ${m.badgeCls} tabular">${esc(m.dueLabel)}</span>
                ${t.mistakeReason ? `<span class="mistake-reason-tag">${esc(t.mistakeReason)}</span>` : ''}
              </div>
              <span class="mastery-pill ${mObj.cls}">${mObj.label}</span>
            </div>

            <div class="ar-card-question">${esc(t.title)}</div>

            <div class="ar-answer-panel ${showAnswer ? '' : 'is-masked'}" id="ar-answer-panel" role="button" tabindex="0">
              ${showAnswer ? `
                <div class="ar-answer-label">正确解析 / 核心避坑点</div>
                <div class="ar-answer-text">${hasNote ? esc(t.mistakeNote) : '未填写解析笔记，回想解题关键步骤后在下方点击掌握度评分。'}</div>
              ` : `
                <div style="font-size:14px;font-weight:600;color:var(--accent);">先在脑中回想答案 · 点击立即查看解析</div>
                <div style="font-size:11px;color:var(--text-secondary);margin-top:4px;">${ar.autoReveal && ar.playing ? '自动轮播模式下将自动为你揭晓解析' : '点击卡片任意处即可展开'}</div>
              `}
            </div>
          </div>

          <div class="ar-grade-grid">
            <button type="button" class="ar-grade-btn is-weak" data-ar-grade="weak">
              仍模糊<span>明日加练</span>
            </button>
            <button type="button" class="ar-grade-btn is-reviewing" data-ar-grade="reviewing">
              有印象<span>待巩固</span>
            </button>
            <button type="button" class="ar-grade-btn is-mastered" data-ar-grade="mastered">
              已牢记 ✓<span>提高留存</span>
            </button>
          </div>
        </div>
      `;

      const ansPanel = document.getElementById('ar-answer-panel');
      if (ansPanel) {
        ansPanel.addEventListener('click', () => {
          ar.revealed = !ar.revealed;
          renderCardStage();
          const fill = document.getElementById('ar-progress-fill');
          const dur = (SPEED_MAP[ar.speed] || SPEED_MAP.normal).ms;
          if (fill) fill.style.width = `${Math.min(100, (ar.elapsedMs / dur) * 100).toFixed(1)}%`;
        });
      }

      stageHost.querySelectorAll('[data-ar-grade]').forEach((btn) => {
        btn.addEventListener('click', () => applyRating(t.id, btn.dataset.arGrade));
      });
    }

    function renderStreamStage() {
      if (!queue.length) return renderEmptyStage();
      if (playbackCard) playbackCard.classList.remove('hidden');
      const cats = (state.data && state.data.categories) || [];
      const catColorMap = new Map(cats.map((c) => [c.name, c.color]));

      updateNavCounter(ar.index, queue.length);
      stageHost.innerHTML = `
        <div class="ar-stream-hint">按遗忘曲线风险从高到低排布 · 手指滑动时自动暂停，绝不抢手</div>
        <div class="ar-stream-viewport" id="ar-stream-viewport">
          ${queue.map(({ task: t, metrics: m }, idx) => {
            const mObj = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
            const catColor = catColorMap.get(t.category) || '#0071E3';
            const hasNote = Boolean(t.mistakeNote && t.mistakeNote.trim());
            const masked = !ar.autoReveal;
            return `
              <article class="ar-stream-card ${idx === ar.index ? 'is-focus-card' : ''}" data-stream-card="${t.id}" data-stream-idx="${idx}">
                <div class="ar-card-meta-row" style="margin-top:0;margin-bottom:8px;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="mistake-cat-pill">
                      <span class="category-color-dot" style="width:7px;height:7px;background:${catColor};"></span>
                      ${esc(t.category || '未分组')}
                    </span>
                    <span class="mistake-retention-badge ${m.badgeCls} tabular">${esc(m.dueLabel)}</span>
                    ${t.mistakeReason ? `<span class="mistake-reason-tag">${esc(t.mistakeReason)}</span>` : ''}
                  </div>
                  <span class="mastery-pill ${mObj.cls}">${mObj.label}</span>
                </div>

                <div style="font-size:17px;font-weight:700;line-height:1.42;color:var(--text-primary);margin-bottom:10px;">
                  ${idx + 1}. ${esc(t.title)}
                </div>

                <div class="ar-answer-panel ${masked ? 'is-masked' : ''}" data-stream-answer="${t.id}">
                  ${masked ? `
                    <div style="font-size:13px;font-weight:600;color:var(--accent);">点击展开解析 / 避坑思路</div>
                  ` : `
                    <div class="ar-answer-label">解析与要点</div>
                    <div class="ar-answer-text">${hasNote ? esc(t.mistakeNote) : '暂无补充解析，重点回忆核心思路与公式。'}</div>
                  `}
                </div>

                <div class="ar-grade-grid" style="margin-top:10px;">
                  <button type="button" class="ar-grade-btn is-weak" style="padding:8px 4px;font-size:12px;" data-stream-grade="${t.id}" data-grade="weak">仍模糊</button>
                  <button type="button" class="ar-grade-btn is-reviewing" style="padding:8px 4px;font-size:12px;" data-stream-grade="${t.id}" data-grade="reviewing">有印象</button>
                  <button type="button" class="ar-grade-btn is-mastered" style="padding:8px 4px;font-size:12px;" data-stream-grade="${t.id}" data-grade="mastered">已牢记 ✓</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;

      const vp = document.getElementById('ar-stream-viewport');
      if (vp) {
        const pauseOnUserGesture = () => {
          if (ar.playing) {
            ar.playing = false;
            syncPlayButton();
          }
        };
        vp.addEventListener('touchstart', pauseOnUserGesture, { passive: true });
        vp.addEventListener('wheel', pauseOnUserGesture, { passive: true });

        vp.addEventListener('scroll', () => {
          const cards = Array.from(vp.querySelectorAll('.ar-stream-card'));
          if (!cards.length) return;
          const vpRect = vp.getBoundingClientRect();
          const midY = vpRect.top + vpRect.height * 0.36;
          let bestIdx = 0;
          let bestDist = Infinity;
          cards.forEach((c, i) => {
            const r = c.getBoundingClientRect();
            const d = Math.abs((r.top + r.height / 2) - midY);
            if (d < bestDist) { bestDist = d; bestIdx = i; }
          });
          if (bestIdx !== ar.index) {
            ar.index = bestIdx;
            updateNavCounter(bestIdx, cards.length);
            cards.forEach((c, i) => c.classList.toggle('is-focus-card', i === bestIdx));
          }
        }, { passive: true });

        if (ar.index > 0) {
          const targetCard = vp.querySelector(`[data-stream-idx="${ar.index}"]`);
          if (targetCard) vp.scrollTop = Math.max(0, targetCard.offsetTop - 12);
        }
      }

      stageHost.querySelectorAll('[data-stream-answer]').forEach((el) => {
        el.addEventListener('click', () => {
          const id = el.dataset.streamAnswer;
          const t = (state.data.tasks || []).find((x) => x.id === id);
          if (!t) return;
          const hasNote = Boolean(t.mistakeNote && t.mistakeNote.trim());
          el.classList.remove('is-masked');
          el.innerHTML = `
            <div class="ar-answer-label">解析与要点</div>
            <div class="ar-answer-text">${hasNote ? esc(t.mistakeNote) : '暂无补充解析，重点回忆核心思路与公式。'}</div>
          `;
        });
      });

      stageHost.querySelectorAll('[data-stream-grade]').forEach((btn) => {
        btn.addEventListener('click', () => applyRating(btn.dataset.streamGrade, btn.dataset.grade));
      });
    }

    function stepCard(delta) {
      if (!queue.length) return;
      if (ar.mode === 'stream') {
        const vp = document.getElementById('ar-stream-viewport');
        const nextIdx = (ar.index + delta + queue.length) % queue.length;
        ar.index = nextIdx;
        const target = vp && vp.querySelector(`[data-stream-idx="${nextIdx}"]`);
        if (vp && target) {
          vp.scrollTo({ top: Math.max(0, target.offsetTop - 10), behavior: 'smooth' });
        }
        updateNavCounter(nextIdx, queue.length);
        return;
      }
      ar.elapsedMs = 0;
      ar.revealed = false;
      const next = ar.index + delta;
      if (next >= queue.length) {
        if (ar.loop) {
          ar.index = 0;
        } else {
          ar.playing = false;
          syncPlayButton();
          showHud('本轮遗忘曲线复习已全部完成！', 'var(--green)');
          return;
        }
      } else if (next < 0) {
        ar.index = queue.length - 1;
      } else {
        ar.index = next;
      }
      renderCardStage();
    }

    function tickAutoReview(ts) {
      if (!ar.active) return;
      if (!ar.lastTickTs) ar.lastTickTs = ts;
      const dt = Math.min(120, Math.max(0, ts - ar.lastTickTs));
      ar.lastTickTs = ts;

      if (ar.playing && queue.length > 0) {
        const spd = SPEED_MAP[ar.speed] || SPEED_MAP.normal;
        if (ar.mode === 'card') {
          ar.elapsedMs += dt;
          const fill = document.getElementById('ar-progress-fill');
          if (fill) fill.style.width = `${Math.min(100, (ar.elapsedMs / spd.ms) * 100).toFixed(1)}%`;

          if (ar.autoReveal && !ar.revealed && ar.elapsedMs >= spd.ms * 0.45) {
            ar.revealed = true;
            renderCardStage();
            const fill2 = document.getElementById('ar-progress-fill');
            if (fill2) fill2.style.width = `${Math.min(100, (ar.elapsedMs / spd.ms) * 100).toFixed(1)}%`;
          }

          if (ar.elapsedMs >= spd.ms) {
            stepCard(1);
          }
        } else {
          const vp = document.getElementById('ar-stream-viewport');
          if (vp) {
            const maxScroll = Math.max(0, vp.scrollHeight - vp.clientHeight);
            if (maxScroll > 2) {
              ar.scrollCarry += (spd.pxPerSec * dt) / 1000;
              const stepPx = Math.floor(ar.scrollCarry);
              if (stepPx >= 1) {
                ar.scrollCarry -= stepPx;
                if (vp.scrollTop + stepPx >= maxScroll - 1) {
                  if (ar.loop) {
                    vp.scrollTop = 0;
                  } else {
                    vp.scrollTop = maxScroll;
                    ar.playing = false;
                    syncPlayButton();
                    showHud('已滚动复习完本轮全部错题！', 'var(--green)');
                  }
                } else {
                  vp.scrollTop += stepPx;
                }
              }
            }
          }
        }
      }

      ar.rafId = requestAnimationFrame(tickAutoReview);
    }

    function rebuildStage() {
      queue = getQueue();
      ar.index = Math.min(ar.index, Math.max(0, queue.length - 1));
      ar.elapsedMs = 0;
      ar.revealed = false;
      ar.scrollCarry = 0;
      modalPage.querySelectorAll('[data-ar-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.arMode === ar.mode));
      modalPage.querySelectorAll('[data-ar-scope]').forEach((b) => b.classList.toggle('is-selected', b.dataset.arScope === ar.scope));
      if (ar.mode === 'stream') renderStreamStage();
      else renderCardStage();
      syncPlayButton();
    }

    modalPage.querySelectorAll('[data-ar-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (ar.mode === btn.dataset.arMode) return;
        ar.mode = btn.dataset.arMode;
        rebuildStage();
      });
    });

    modalPage.querySelectorAll('[data-ar-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ar.scope = btn.dataset.arScope;
        ar.index = 0;
        rebuildStage();
      });
    });

    modalPage.querySelectorAll('[data-ar-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ar.speed = btn.dataset.arSpeed;
        modalPage.querySelectorAll('[data-ar-speed]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    if (btnPlay) {
      btnPlay.addEventListener('click', () => {
        ar.playing = !ar.playing;
        ar.lastTickTs = 0;
        syncPlayButton();
      });
    }
    if (btnPrev) btnPrev.addEventListener('click', () => stepCard(-1));
    if (btnNext) btnNext.addEventListener('click', () => stepCard(1));

    if (btnRevealMode) {
      btnRevealMode.addEventListener('click', () => {
        ar.autoReveal = !ar.autoReveal;
        btnRevealMode.classList.toggle('is-selected', ar.autoReveal);
        if (ar.mode === 'stream') renderStreamStage();
        else renderCardStage();
      });
    }

    if (btnLoop) {
      btnLoop.addEventListener('click', () => {
        ar.loop = !ar.loop;
        btnLoop.classList.toggle('is-selected', ar.loop);
      });
    }

    rebuildStage();
    ar.rafId = requestAnimationFrame(tickAutoReview);
  }

  function openReviewNotebookSheet(filterMastery = 'all') {
    if (!state.data || !state.data.user) return;
    const p = getPack();
    const today = todayKey();
    const allReviews = (state.data.tasks || []).filter((t) => isReviewTask(t));
    const filtered = filterMastery === 'all'
      ? allReviews
      : allReviews.filter((t) => (t.mastery || 'weak') === filterMastery);
    const weakCount = allReviews.filter((t) => (t.mastery || 'weak') === 'weak').length;
    const revCount = allReviews.filter((t) => t.mastery === 'reviewing').length;
    const masCount = allReviews.filter((t) => t.mastery === 'mastered').length;

    openSheet(`
      <div class="sheet-header">
        <h2 class="sheet-title">${esc(p.reviewNotebook)}</h2>
        ${sheetCloseBtn()}
      </div>
      <p style="font-size:12px;color:var(--text-secondary);margin:0 0 12px;line-height:1.5;">
        集中管理所有错题与复习计划，系统按遗忘曲线自动排入时间轴，随时点击状态徽章更新掌握进度。
      </p>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
        <div class="segmented-control" style="overflow-x:auto;">
          <button type="button" class="seg-btn ${filterMastery === 'all' ? 'is-active' : ''}" data-nb-filter="all">全部 (${allReviews.length})</button>
          <button type="button" class="seg-btn ${filterMastery === 'weak' ? 'is-active' : ''}" data-nb-filter="weak">未掌握 (${weakCount})</button>
          <button type="button" class="seg-btn ${filterMastery === 'reviewing' ? 'is-active' : ''}" data-nb-filter="reviewing">待巩固 (${revCount})</button>
          <button type="button" class="seg-btn ${filterMastery === 'mastered' ? 'is-active' : ''}" data-nb-filter="mastered">已掌握 (${masCount})</button>
        </div>
      </div>

      ${filtered.length ? filtered.map((t) => {
        const m = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
        const dates = Array.isArray(t.reviewDates) && t.reviewDates.length ? t.reviewDates : [t.date];
        const doneSet = new Set(t.completedDates || []);
        const doneRounds = dates.filter((d) => doneSet.has(d)).length;
        const nextDate = dates.find((d) => d >= today && !doneSet.has(d)) || dates[dates.length - 1];
        const inToday = dates.includes(today);
        return `
          <div class="notebook-card">
            <div class="notebook-card-top">
              <div style="min-width:0;flex:1;">
                <div style="font-size:11px;font-weight:600;color:var(--accent);margin-bottom:2px;">${esc(t.category)}</div>
                <div style="font-size:15px;font-weight:600;line-height:1.35;">${esc(t.title)}</div>
                ${t.mistakeNote ? `<div class="task-mistake-note">${esc(t.mistakeNote)}</div>` : ''}
              </div>
              <button type="button" class="mastery-pill ${m.cls}" data-nb-cycle="${t.id}">${m.label}</button>
            </div>
            <div class="review-schedule-preview">
              ${dates.map((d, i) => `
                <span class="review-date-chip ${doneSet.has(d) ? 'is-done' : ''}">R${i + 1} ${formatShortMD(d)}${doneSet.has(d) ? '✓' : ''}</span>
              `).join('')}
            </div>
            <div class="notebook-card-actions">
              <span style="font-size:11px;color:var(--text-secondary);" class="tabular">已完成 ${doneRounds}/${dates.length} 轮 · 下次 ${formatShortMD(nextDate)}</span>
              <div style="display:flex;align-items:center;gap:8px;">
                ${!inToday ? `<button type="button" class="btn-secondary btn-sm" style="padding:5px 10px;font-size:12px;color:var(--orange);" data-nb-today="${t.id}">今日加练</button>` : ''}
                <button type="button" class="btn-secondary btn-sm" style="padding:5px 10px;font-size:12px;" data-nb-edit="${t.id}">编辑</button>
              </div>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="empty-box" style="padding:24px 12px;">
          <div style="font-size:14px;font-weight:600;color:var(--text-primary);">${allReviews.length ? '当前筛选下暂无错题' : `还没有录入${esc(p.reviewLabel)}`}</div>
          <p style="font-size:12px;margin:6px 0 14px;">录入一道错题或薄弱知识点，系统会自动按艾宾浩斯曲线排入未来时间轴。</p>
        </div>
      `}

      <button type="button" class="btn-primary btn-block" id="btn-nb-add-review" style="margin-top:8px;">${esc(p.addReviewBtn)}计划</button>
    `);

    sheetContent.querySelectorAll('[data-nb-filter]').forEach((btn) => {
      btn.addEventListener('click', () => openReviewNotebookSheet(btn.dataset.nbFilter));
    });

    sheetContent.querySelectorAll('[data-nb-cycle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const t = state.data.tasks.find((x) => x.id === btn.dataset.nbCycle);
        if (!t) return;
        const cur = MASTERY_LEVELS[t.mastery] || MASTERY_LEVELS.weak;
        const next = MASTERY_LEVELS[cur.next];
        try {
          await api(`/api/tasks/${t.id}`, { method: 'PATCH', body: JSON.stringify({ mastery: next.id }) });
          await loadBootstrap(true);
          openReviewNotebookSheet(filterMastery);
          showHud(`已标记为「${next.label}」`);
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    });

    sheetContent.querySelectorAll('[data-nb-today]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const t = state.data.tasks.find((x) => x.id === btn.dataset.nbToday);
        if (!t) return;
        const nextDates = Array.from(new Set([...(t.reviewDates || [t.date]), today])).sort();
        try {
          await api(`/api/tasks/${t.id}`, { method: 'PATCH', body: JSON.stringify({ reviewDates: nextDates }) });
          await loadBootstrap(true);
          openReviewNotebookSheet(filterMastery);
          showHud('已加入今日复习队列');
        } catch (err) { showHud(err.message, 'var(--red)'); }
      });
    });

    sheetContent.querySelectorAll('[data-nb-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.data.tasks.find((x) => x.id === btn.dataset.nbEdit);
        if (t) openTaskEditorSheet(t);
      });
    });

    document.getElementById('btn-nb-add-review').addEventListener('click', () => {
      openTaskEditorSheet(null, '', 'review');
    });
  }

  function openExamEditorSheet(existingExam = null) {
    const isEdit = Boolean(existingExam);
    let pickedColor = isEdit ? (existingExam.color || '#0071E3') : '#0071E3';
    openFormModal({
      title: isEdit ? '编辑目标倒计时' : '设定考试倒计时',
      primaryLabel: '保存',
      formId: 'form-exam-editor',
      bodyHtml: `
        <form id="form-exam-editor">
          <div class="modal-group-title">目标信息</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" for="input-exam-name">考试或目标名称</label>
              <input id="input-exam-name" class="input" type="text" required maxlength="30" placeholder="例如：2027 全国考研初试" value="${esc(isEdit ? existingExam.name : '')}" />
            </div>
            <div class="field">
              <label class="field-label" for="input-exam-date">目标日期</label>
              <input id="input-exam-date" class="input tabular" type="date" required value="${esc(isEdit ? existingExam.targetDate : addDaysStr(60))}" />
            </div>
            <div class="field">
              <label class="field-label" for="input-exam-tag">阶段标签</label>
              <input id="input-exam-tag" class="input" type="text" maxlength="12" value="${esc(isEdit ? existingExam.tag : '核心目标')}" />
            </div>
            <div class="field">
              <label class="field-label">主题标识色</label>
              <div class="color-swatch-row">
                ${SYSTEM_COLORS.map((c) => `
                  <button type="button" class="color-swatch ${c === pickedColor ? 'is-selected' : ''}" data-exam-swatch="${c}" style="background:${c}" aria-label="选择颜色"></button>
                `).join('')}
              </div>
            </div>
          </div>
          <button type="submit" class="btn-primary btn-block">${isEdit ? '保存更改' : '保存并置顶显示'}</button>
        </form>
      `
    });

    modalPage.querySelectorAll('[data-exam-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedColor = btn.dataset.examSwatch;
        modalPage.querySelectorAll('[data-exam-swatch]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    document.getElementById('form-exam-editor').addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const name = document.getElementById('input-exam-name').value.trim();
      const targetDate = document.getElementById('input-exam-date').value;
      const tag = document.getElementById('input-exam-tag').value.trim() || '核心目标';
      if (!name || !targetDate) return;
      closeSheet();
      try {
        if (isEdit) {
          await api(`/api/exams/${existingExam.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ name, targetDate, tag, color: pickedColor })
          });
          await loadBootstrap(true);
          showHud('目标倒计时已更新');
        } else {
          await api('/api/exams', {
            method: 'POST',
            body: JSON.stringify({ userId: state.userId, name, targetDate, tag, color: pickedColor, pinned: true })
          });
          await loadBootstrap(true);
          showHud('目标倒计时已置顶');
        }
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });
  }

  function openCreateGroupSheet() {
    openFormModal({
      title: '创建学习小组',
      primaryLabel: '创建',
      formId: 'form-create-group',
      bodyHtml: `
        <form id="form-create-group">
          <div class="modal-group-title">小组资料</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" for="input-group-name">小组名称</label>
              <input id="input-group-name" class="input" type="text" required maxlength="24" placeholder="例如：考研每日打卡小组" />
            </div>
            <div class="field">
              <label class="field-label" for="input-group-exam">共同备考目标</label>
              <input id="input-group-exam" class="input" type="text" required maxlength="24" placeholder="例如：2027 考研初试" />
            </div>
            <div class="field">
              <label class="field-label" for="input-group-date">共同目标日期</label>
              <input id="input-group-date" class="input tabular" type="date" required value="${addDaysStr(80)}" />
            </div>
            <div class="field">
              <label class="field-label" for="input-group-notice">小组公告</label>
              <input id="input-group-notice" class="input" type="text" maxlength="60" value="每天按计划完成打卡，互相监督。" />
            </div>
          </div>
          <button type="submit" class="btn-primary btn-block">立即创建并生成邀请码</button>
        </form>
      `
    });

    document.getElementById('form-create-group').addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const name = document.getElementById('input-group-name').value.trim();
      const examName = document.getElementById('input-group-exam').value.trim();
      const targetDate = document.getElementById('input-group-date').value;
      const notice = document.getElementById('input-group-notice').value.trim();
      if (!name) return;
      closeSheet();
      try {
        const res = await api('/api/groups', { method: 'POST', body: JSON.stringify({ userId: state.userId, name, examName, targetDate, notice }) });
        state.activeGroupId = res.group.id;
        await loadBootstrap(true);
        showHud(`小组已创建，邀请码 ${res.group.inviteCode}`);
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });
  }

  function openJoinGroupSheet(prefillCode = '', sharedGroup = null) {
    openFormModal({
      title: '加入学习小组',
      primaryLabel: '加入',
      formId: 'form-join-group',
      bodyHtml: `
        <form id="form-join-group">
          ${sharedGroup ? `
            <div class="modal-group-title">小组邀请</div>
            <div class="modal-group-card">
              <div style="font-size:12px;color:var(--accent);font-weight:600;">收到学习小组邀请</div>
              <div style="font-size:16px;font-weight:700;margin-top:4px;">${esc(sharedGroup.name)}</div>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;">共同目标：${esc(sharedGroup.examName)} · ${esc(sharedGroup.targetDate)}</div>
            </div>
          ` : ''}
          <div class="modal-group-title">邀请码验证</div>
          <div class="modal-group-card">
            <div class="field">
              <label class="field-label" for="input-join-code">输入 6 位小组邀请码</label>
              <input id="input-join-code" class="input tabular" style="text-transform:uppercase;letter-spacing:0.12em;font-weight:700;" type="text" required maxlength="8" placeholder="输入 6 位邀请码" value="${esc(prefillCode)}" />
            </div>
          </div>
          <button type="submit" class="btn-primary btn-block">立即加入小组</button>
        </form>
      `
    });

    document.getElementById('form-join-group').addEventListener('submit', async (e) => {
      e.preventDefault();
      blurActiveInput();
      const inviteCode = document.getElementById('input-join-code').value.trim().toUpperCase();
      if (!inviteCode) return;
      closeSheet();
      try {
        const res = await api('/api/groups/join', { method: 'POST', body: JSON.stringify({ userId: state.userId, inviteCode, sharedGroup }) });
        state.activeGroupId = res.group.id;
        state.activeTab = 'groups';
        syncTabButtons();
        await loadBootstrap(true);
        showHud(`已加入「${res.group.name}」`);
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });
  }

  // =========================================================================
  // Wall-Clock Accurate Focus Timer (Survives iOS Safari Background Sleep!)
  // =========================================================================

  function getFocusRemainingSec() {
    const f = state.focus;
    if (!f.running || !f.endAt) return f.remainingSec;
    return Math.max(0, Math.ceil((f.endAt - Date.now()) / 1000));
  }

  function updateFocusDomInPlace() {
    const f = state.focus;
    const rem = getFocusRemainingSec();
    const totalSec = Math.max(1, f.presetMin * 60);
    const pct = Math.min(100, Math.max(0, ((totalSec - rem) / totalSec) * 100));

    const clock = document.getElementById('focus-sheet-clock');
    if (clock) clock.textContent = formatTimer(rem);
    const liveBar = document.getElementById('live-focus-bar-clock');
    if (liveBar) liveBar.textContent = formatTimer(rem);
    const ringEl = document.getElementById('focus-ring-fill');
    if (ringEl) {
      const c = Number(ringEl.dataset.circumference || 0);
      if (c > 0) ringEl.setAttribute('stroke-dashoffset', (c * (1 - pct / 100)).toFixed(2));
    }
    const toggleBtn = document.getElementById('focus-toggle-btn');
    if (toggleBtn) toggleBtn.textContent = f.running ? '暂停专注' : '开始专注';
    syncFocusNavChrome();
  }

  function openFocusSheet() {
    if (!state.data || !state.data.user) return;
    const p = getPack();
    const f = state.focus;
    const rem = getFocusRemainingSec();
    const totalSec = Math.max(1, f.presetMin * 60);
    const pct = Math.round(((totalSec - rem) / totalSec) * 100);
    const todayTodos = getDayStats(state.data.tasks, todayKey()).list.filter((t) => !isTaskDoneOnDate(t, todayKey()));

    openSheet(`
      <div class="sheet-header">
        <h2 class="sheet-title">${esc(p.focusSheetTitle)}</h2>
        ${sheetCloseBtn()}
      </div>
      <div class="focus-dial-wrap">
        <div class="ring-box" style="margin:6px 0 14px;">
          ${ringSVG(pct, 196, 9, 'var(--accent)', 'focus-ring-fill')}
          <div class="ring-center" style="flex-direction:column;gap:4px;padding:0 18px;text-align:center;">
            <span id="focus-sheet-clock" class="focus-time-big">${formatTimer(rem)}</span>
            <span id="focus-sheet-label" style="font-size:12px;color:var(--text-secondary);font-weight:500;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(f.label)}</span>
          </div>
        </div>
        <div class="chip-row" style="justify-content:center;margin-bottom:14px;">
          ${[25, 45, 60].map((m) => `
            <button type="button" class="choice-chip ${f.presetMin === m ? 'is-selected' : ''}" data-focus-preset="${m}">${m} 分钟</button>
          `).join('')}
        </div>
        ${todayTodos.length ? `
          <div style="width:100%;margin-bottom:14px;">
            <div class="field-label" style="text-align:center;">关联今日待办任务（可选）</div>
            <div class="chip-row" style="justify-content:center;">
              ${todayTodos.slice(0, 3).map((t) => {
                const lbl = `${t.category} · ${t.title}`;
                return `<button type="button" class="choice-chip ${f.label === lbl ? 'is-selected' : ''}" data-focus-task="${esc(lbl)}" style="max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(t.title)}</button>`;
              }).join('')}
            </div>
          </div>
        ` : ''}
        <div class="btn-row" style="width:100%;">
          <button id="focus-toggle-btn" class="btn-primary">${f.running ? '暂停专注' : '开始专注'}</button>
          <button id="focus-finish-btn" class="btn-secondary">结算记录时长</button>
        </div>
      </div>
    `);

    sheetContent.querySelectorAll('[data-focus-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const min = Number(btn.dataset.focusPreset);
        stopFocusInterval();
        f.presetMin = min;
        f.remainingSec = min * 60;
        sheetContent.querySelectorAll('[data-focus-preset]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        updateFocusDomInPlace();
      });
    });

    sheetContent.querySelectorAll('[data-focus-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        f.label = btn.dataset.focusTask;
        const lblEl = document.getElementById('focus-sheet-label');
        if (lblEl) lblEl.textContent = f.label;
        sheetContent.querySelectorAll('[data-focus-task]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      });
    });

    document.getElementById('focus-toggle-btn').addEventListener('click', () => {
      if (f.running) stopFocusInterval();
      else startFocusInterval();
      updateFocusDomInPlace();
      renderView(false);
    });

    document.getElementById('focus-finish-btn').addEventListener('click', async () => {
      const remNow = getFocusRemainingSec();
      const elapsedMin = Math.max(1, Math.round((f.presetMin * 60 - remNow) / 60) || f.presetMin);
      stopFocusInterval();
      f.remainingSec = f.presetMin * 60;
      closeSheet();
      try {
        await api('/api/focus/complete', { method: 'POST', body: JSON.stringify({ userId: state.userId, minutes: elapsedMin, label: f.label }) });
        await loadBootstrap(true);
        showHud(`已记录 ${elapsedMin} 分钟专注时长`);
      } catch (err) { showHud(err.message, 'var(--red)'); }
    });
  }

  function startFocusInterval() {
    const f = state.focus;
    if (f.running) return;
    f.running = true;
    f.endAt = Date.now() + f.remainingSec * 1000;
    f.timerId = setInterval(async () => {
      const rem = getFocusRemainingSec();
      f.remainingSec = rem;
      updateFocusDomInPlace();
      if (rem <= 0) {
        stopFocusInterval();
        const mins = f.presetMin;
        f.remainingSec = mins * 60;
        await api('/api/focus/complete', { method: 'POST', body: JSON.stringify({ userId: state.userId, minutes: mins, label: f.label }) }).catch(() => {});
        await loadBootstrap(true);
        showHud(`专注 ${mins} 分钟完成，状态极佳`);
      }
    }, 500);
  }

  function stopFocusInterval() {
    const f = state.focus;
    if (f.running) f.remainingSec = getFocusRemainingSec();
    f.running = false;
    f.endAt = null;
    if (f.timerId) { clearInterval(f.timerId); f.timerId = null; }
  }

  // Re-sync focus timer immediately when returning from iOS background
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.focus.running) updateFocusDomInPlace();
  });

  // =========================================================================
  // Fast Preview + Crisp 1170x2532 HD PNG Lock Screen Wallpaper Generator
  // =========================================================================

  function renderLockscreenCanvasDataUrl(previewMode = false) {
    if (!state.data || !state.data.user) return '';
    const canvas = document.getElementById('wallpaper-canvas');
    const scale = previewMode ? 0.5 : 1;
    const W = Math.round(1170 * scale);
    const H = Math.round(2532 * scale);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(scale, scale);

    const p = getPack();
    const styleId = state.stylePack;
    const isDark = state.theme === 'dark';
    const today = todayKey();
    const pinned = state.data.exams[0] || { name: p.countdownEmptyTitle, tag: p.name, daysLeft: 0, progress: 0, targetDate: today };
    const todayStats = getDayStats(state.data.tasks, today);
    const tasks = todayStats.list.slice(0, 3);
    const grp = state.data.groups[0];

    const palettes = {
      apple: isDark
        ? { bg0: '#070C18', bg1: '#000000', glow: 'rgba(10,132,255,0.22)', card: 'rgba(28,28,30,0.88)', border: 'rgba(255,255,255,0.12)', accent: '#0A84FF', fg: '#F5F5F7', muted: '#98989D', sep: 'rgba(255,255,255,0.10)' }
        : { bg0: '#E8F0FC', bg1: '#F5F5F7', glow: 'rgba(0,113,227,0.14)', card: 'rgba(255,255,255,0.88)', border: 'rgba(0,0,0,0.06)', accent: '#0071E3', fg: '#1D1D1F', muted: '#6E6E73', sep: 'rgba(0,0,0,0.07)' },
      kitty: isDark
        ? { bg0: '#261D20', bg1: '#191416', glow: 'rgba(217,137,160,0.20)', card: 'rgba(36,29,32,0.92)', border: 'rgba(217,137,160,0.20)', accent: '#D989A0', fg: '#F0E6E9', muted: '#BEAAB1', sep: 'rgba(217,137,160,0.14)' }
        : { bg0: '#EFE3E5', bg1: '#FAF5F4', glow: 'rgba(200,109,133,0.14)', card: 'rgba(255,252,251,0.94)', border: 'rgba(184,100,124,0.16)', accent: '#C86D85', fg: '#3A2A30', muted: '#6F5861', sep: 'rgba(184,100,124,0.12)' },
      xianxia: isDark
        ? { bg0: '#16241F', bg1: '#0C100F', glow: 'rgba(217,172,96,0.20)', card: 'rgba(21,29,26,0.92)', border: 'rgba(217,172,96,0.34)', accent: '#D9AC60', fg: '#F3EEE1', muted: '#A3A89E', sep: 'rgba(217,172,96,0.18)' }
        : { bg0: '#EAE2CF', bg1: '#F6F2E9', glow: 'rgba(184,115,36,0.14)', card: 'rgba(253,251,247,0.94)', border: 'rgba(184,115,36,0.28)', accent: '#B87324', fg: '#1F2421', muted: '#646B64', sep: 'rgba(31,36,33,0.10)' }
    };
    const pal = palettes[styleId] || palettes.apple;

    const bgGrad = ctx.createLinearGradient(0, 0, 1170, 2532);
    bgGrad.addColorStop(0, pal.bg0);
    bgGrad.addColorStop(1, pal.bg1);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1170, 2532);

    const rad = ctx.createRadialGradient(320, 960, 40, 320, 960, 680);
    rad.addColorStop(0, pal.glow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 1170, 2532);

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    const cardRadius = styleId === 'xianxia' ? 40 : (styleId === 'kitty' ? 76 : 68);
    roundRect(96, 1030, 978, 900, cardRadius);
    ctx.fillStyle = pal.card;
    ctx.fill();
    ctx.lineWidth = styleId === 'xianxia' ? 3 : 2;
    ctx.strokeStyle = pal.border;
    ctx.stroke();

    if (styleId === 'xianxia') {
      roundRect(114, 1048, 942, 864, 28);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isDark ? 'rgba(217,172,96,0.22)' : 'rgba(184,115,36,0.20)';
      ctx.stroke();

      // Subtle antique lotus seal in top-right of card
      ctx.save();
      ctx.translate(950, 1148);
      ctx.strokeStyle = isDark ? 'rgba(217,172,96,0.42)' : 'rgba(184,115,36,0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 28px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillText('道', 0, 10);
      ctx.restore();
    } else if (styleId === 'kitty') {
      // Crisp vector ribbon bow motif in top-right of card
      ctx.save();
      ctx.translate(932, 1146);
      ctx.fillStyle = isDark ? 'rgba(255,111,165,0.28)' : 'rgba(232,62,125,0.16)';
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-18, -32, -62, -34, -64, 0);
      ctx.bezierCurveTo(-62, 34, -18, 32, 0, 0);
      ctx.bezierCurveTo(18, -32, 62, -34, 64, 0);
      ctx.bezierCurveTo(62, 34, 18, 32, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
      ctx.restore();
    }

    const accent = pal.accent;
    const fg = pal.fg;
    const muted = pal.muted;
    const sep = pal.sep;
    const fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif';
    const headingFamily = styleId === 'xianxia'
      ? '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
      : fontFamily;

    ctx.fillStyle = accent;
    ctx.font = `600 32px ${fontFamily}`;
    ctx.fillText(`${pinned.tag} · ${pinned.targetDate}`, 156, 1125);

    ctx.fillStyle = fg;
    ctx.font = `700 48px ${headingFamily}`;
    ctx.fillText(pinned.name.length > 16 ? `${pinned.name.slice(0, 16)}…` : pinned.name, 156, 1196);

    ctx.font = `700 144px ${fontFamily}`;
    const daysText = String(pinned.daysLeft);
    ctx.fillText(daysText, 156, 1352);
    const daysWidth = ctx.measureText(daysText).width;
    ctx.fillStyle = muted;
    ctx.font = `500 44px ${headingFamily}`;
    ctx.fillText(styleId === 'xianxia' ? '日' : '天', 156 + daysWidth + 14, 1348);

    roundRect(156, 1392, 858, 12, 6);
    ctx.fillStyle = sep;
    ctx.fill();
    if (pinned.progress > 0) {
      roundRect(156, 1392, Math.max(40, Math.round(858 * (pinned.progress / 100))), 12, 6);
      ctx.fillStyle = accent;
      ctx.fill();
    }

    if (tasks.length) {
      tasks.forEach((t, idx) => {
        const y = 1500 + idx * 104;
        const done = isTaskDoneOnDate(t, today);
        ctx.beginPath();
        ctx.arc(176, y - 12, 16, 0, Math.PI * 2);
        if (done) { ctx.fillStyle = accent; ctx.fill(); }
        else { ctx.strokeStyle = muted; ctx.lineWidth = 3.5; ctx.stroke(); }
        ctx.fillStyle = done ? muted : fg;
        ctx.font = `500 35px ${fontFamily}`;
        const fullLabel = `${t.category} · ${t.title}`;
        ctx.fillText(fullLabel.length > 18 ? `${fullLabel.slice(0, 18)}…` : fullLabel, 218, y);
      });
    } else {
      ctx.fillStyle = muted;
      ctx.font = `500 34px ${fontFamily}`;
      ctx.fillText(p.wallpaperFallback, 156, 1550);
    }

    ctx.fillStyle = sep;
    ctx.fillRect(156, 1812, 858, 2);

    ctx.fillStyle = muted;
    ctx.font = `500 31px ${fontFamily}`;
    const footerLeft = grp
      ? `${grp.name} · 今日 ${grp.teamPct}%`
      : (styleId === 'xianxia'
        ? `${state.data.user.name} · ${getXianxiaRealm(state.data.user.streak)} · 连续 ${state.data.user.streak} 日`
        : `${state.data.user.name} · 连续 ${state.data.user.streak} 天`);
    ctx.fillText(footerLeft, 156, 1878);

    ctx.fillStyle = accent;
    ctx.font = `600 31px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${p.tileProgressToday} ${todayStats.done}/${todayStats.total}`, 1014, 1878);
    ctx.textAlign = 'left';
    ctx.restore();

    return canvas.toDataURL('image/png');
  }

  function downloadLockscreenPNG() {
    const pinned = (state.data && state.data.exams[0]) || { daysLeft: 0 };
    const url = renderLockscreenCanvasDataUrl(false);
    if (!url) return;
    const link = document.createElement('a');
    link.download = `时序倒计时壁纸-${pinned.daysLeft}天.png`;
    link.href = url;
    link.click();
    showHud('1170×2532 高清壁纸已保存');
  }

  importBackupInput.addEventListener('change', async () => {
    const file = importBackupInput.files && importBackupInput.files[0];
    importBackupInput.value = '';
    if (!file) return;
    try {
      const txt = await file.text();
      const snap = JSON.parse(txt);
      if (!snap || !snap.user || !snap.user.account) throw new Error('备份文件格式不正确');
      const res = await api('/api/account/import', { method: 'POST', body: JSON.stringify({ snapshot: snap }) });
      closeSheet();
      saveSession(res.user.id, res.user.account);
      await loadBootstrap(false);
      showHud(`已成功恢复统一账户 @${res.user.account} 的全部数据`);
    } catch (err) {
      showHud(err.message || '导入失败，请检查备份文件', 'var(--red)');
    }
  });

  // =========================================================================
  // Navigation & Event Delegation
  // =========================================================================

  function getTabIndex(tab) {
    const mapped = tab === 'desktop' ? 'exams' : tab;
    const idx = TAB_ORDER.indexOf(mapped);
    return idx >= 0 ? idx : 0;
  }

  function syncTabButtons() {
    const visualTab = state.activeTab === 'desktop' ? 'exams' : state.activeTab;
    const idx = getTabIndex(state.activeTab);
    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === visualTab);
    });
    if (tabLiquidIndicator) {
      tabLiquidIndicator.style.transform = `translate3d(${idx * 100}%, 0, 0)`;
    }
  }

  function navigateToTab(next, opts = {}) {
    if (!state.data || !state.data.user) { showHud('请先登录或注册统一账户', 'var(--accent)'); return; }
    closeQuickCreateMenu();
    if (next === state.activeTab && !opts.force) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const prevIdx = getTabIndex(state.activeTab);
    const nextIdx = getTabIndex(next);
    state.navDirection = nextIdx >= prevIdx ? 'right' : 'left';
    state.lastTabIndex = nextIdx;
    state.activeTab = next;
    syncTabButtons();
    window.scrollTo(0, 0);
    topNav.classList.remove('is-scrolled');
    renderView(true);
    if (next === 'groups' && state.mode === 'supabase') {
      syncGroupsLightweight({ force: true, silent: true }).catch(() => {});
    }
  }

  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => navigateToTab(btn.dataset.tab));
  });

  window.addEventListener('scroll', () => {
    if (!modalPage.classList.contains('hidden')) return;
    topNav.classList.toggle('is-scrolled', window.scrollY > 28);
  }, { passive: true });

  document.getElementById('nav-user-btn').addEventListener('click', () => { closeQuickCreateMenu(); openAccountSheet(); });
  const navStyleBtn = document.getElementById('nav-style-btn');
  if (navStyleBtn) navStyleBtn.addEventListener('click', () => { closeQuickCreateMenu(); openStylePackSheet(); });
  if (navFocusBtn) navFocusBtn.addEventListener('click', () => { closeQuickCreateMenu(); openFocusSheet(); });
  const navThemeBtn = document.getElementById('nav-theme-btn');
  if (navThemeBtn) {
    navThemeBtn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
    });
  }
  const navSettingsBtn = document.getElementById('nav-settings-btn');
  if (navSettingsBtn) navSettingsBtn.addEventListener('click', () => {
    closeQuickCreateMenu();
    if (state.data && state.data.user) openSettingsSheet();
    else openStylePackSheet();
  });

  if (fabAdd) {
    fabAdd.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.data || !state.data.user) return;
      toggleQuickCreateMenu();
    });
  }
  if (quickCreateBackdrop) {
    quickCreateBackdrop.addEventListener('click', closeQuickCreateMenu);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.quickCreateOpen) closeQuickCreateMenu();
  });

  function spawnCheckSparks(btnEl, color = 'var(--accent)') {
    if (!btnEl || (state.prefs && state.prefs.springMotion === false)) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const angles = [0, 60, 120, 180, 240, 300];
    angles.forEach((deg) => {
      const rad = (deg * Math.PI) / 180;
      const dist = 16 + Math.random() * 8;
      const dot = document.createElement('span');
      dot.className = 'task-spark-dot';
      dot.style.background = color;
      dot.style.setProperty('--tx', `${(Math.cos(rad) * dist).toFixed(1)}px`);
      dot.style.setProperty('--ty', `${(Math.sin(rad) * dist).toFixed(1)}px`);
      btnEl.appendChild(dot);
      setTimeout(() => dot.remove(), 520);
    });
  }

  let syncDebounceTimer = null;
  function scheduleQuietSync(delayMs = 260) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => loadBootstrap(true), delayMs);
  }

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'close-sheet') { e.preventDefault(); e.stopPropagation(); return closeSheet(); }
    if (action === 'qc-add-task') { closeQuickCreateMenu(); return openTaskEditorSheet(null, '', 'normal'); }
    if (action === 'qc-add-wq') { closeQuickCreateMenu(); return openQuickMistakeModal('', 'wrong_question'); }
    if (action === 'qc-add-kp') { closeQuickCreateMenu(); return openQuickMistakeModal('', 'knowledge_point'); }
    if (action === 'qc-focus') { closeQuickCreateMenu(); return openFocusSheet(); }
    if (action === 'qc-add-exam') { closeQuickCreateMenu(); return openExamEditorSheet(null); }
    if (action === 'qc-manage-cats') { closeQuickCreateMenu(); return openManageCategoriesSheet(); }
    if (action === 'toggle-hero-compact') {
      e.preventDefault();
      e.stopPropagation();
      const nextCompact = !state.prefs.heroCompact;
      saveUserPrefs({ heroCompact: nextCompact });
      renderView(false);
      showHud(nextCompact ? '倒计时已收折为精简条，首屏任务更清晰' : '已展开完整倒计时大卡');
      return;
    }
    if (action === 'open-settings') { closeSheet(); closeQuickCreateMenu(); return openSettingsSheet(); }
    if (action === 'open-account-center') { closeSheet(); closeQuickCreateMenu(); return openAccountSheet(); }
    if (action === 'open-style-packs') { closeQuickCreateMenu(); return openStylePackSheet(); }
    if (action === 'open-add-task') { closeQuickCreateMenu(); return openTaskEditorSheet(null, '', 'normal'); }
    if (action === 'open-add-review') { closeQuickCreateMenu(); return openQuickMistakeModal('', state.taskFilter === 'review' ? 'wrong_question' : ''); }
    if (action === 'open-quick-mistake') { closeQuickCreateMenu(); return openQuickMistakeModal(btn.dataset.category || '', btn.dataset.kind || ''); }
    if (action === 'open-auto-review') { closeQuickCreateMenu(); return openEbbinghausAutoReview(); }
    if (action === 'open-auto-review-from') { closeQuickCreateMenu(); return openEbbinghausAutoReview({ startTaskId: btn.dataset.id || '' }); }
    if (action === 'toggle-kp-dock') {
      if (e.target.closest('[data-action="open-auto-review"]')) return;
      state.kpDockExpanded = !state.kpDockExpanded;
      renderView(false);
      return;
    }
    if (action === 'kp-dock-checkin') {
      e.stopPropagation();
      const id = btn.dataset.id;
      const task = state.data && state.data.tasks ? state.data.tasks.find((x) => x.id === id) : null;
      if (!task) return;
      const nextMastery = (task.mastery || 'weak') === 'weak' ? 'reviewing' : task.mastery;
      try {
        await api(`/api/tasks/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ done: true, date: state.selectedDate || todayKey(), mastery: nextMastery, bumpReview: true })
        });
        await loadBootstrap(true);
        showHud('知识点已打卡复习，遗忘曲线留存率提升', 'var(--green)');
      } catch (err) {
        showHud(err.message || '打卡失败', 'var(--red)');
      }
      return;
    }
    if (action === 'open-kp-notebook') {
      state.mistakeKindFilter = 'knowledge_point';
      navigateToTab('mistakes', { force: true });
      return;
    }
    if (action === 'open-review-notebook') {
      navigateToTab('mistakes', { force: true });
      return;
    }
    if (action === 'refresh-offline-cache') return refreshOfflineCache();
    if (action === 'set-mistake-kind') {
      const next = btn.dataset.kind || 'all';
      if (state.mistakeKindFilter !== next) {
        state.mistakeKindFilter = next;
        if (next === 'wrong_question' && ['weak', 'reviewing', 'mastered'].includes(state.mistakeFilter)) {
          state.mistakeFilter = 'all';
        }
        renderView(false);
      }
      return;
    }
    if (action === 'set-mistake-filter') {
      const next = btn.dataset.filter || 'all';
      if (state.mistakeFilter !== next) {
        state.mistakeFilter = next;
        renderView(false);
      }
      return;
    }
    if (action === 'set-mistake-subject') {
      const next = btn.dataset.subject || 'all';
      if (state.mistakeSubject !== next) {
        state.mistakeSubject = next;
        renderView(false);
      }
      return;
    }
    if (action === 'clear-mistake-search') {
      state.mistakeSearch = '';
      renderView(false);
      return;
    }
    if (action === 'reset-mistake-filters') {
      state.mistakeKindFilter = 'all';
      state.mistakeFilter = 'all';
      state.mistakeSubject = 'all';
      state.mistakeSearch = '';
      renderView(false);
      return;
    }
    if (action === 'mistake-checkin-today') {
      e.stopPropagation();
      const id = btn.dataset.id;
      const task = state.data.tasks.find((x) => x.id === id);
      if (!task) return;
      const today = todayKey();
      if (isWrongQuestionTask(task)) {
        const snapshotCopy = JSON.parse(JSON.stringify(task));
        try {
          await api(`/api/tasks/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ done: true, date: today })
          });
          await loadBootstrap(true);
          showHud('错题已完成订正，已自动删除', 'var(--green)', {
            label: '撤销',
            onClick: async () => {
              await api('/api/tasks/restore', { method: 'POST', body: JSON.stringify({ task: snapshotCopy }) });
              await loadBootstrap(true);
              showHud('已恢复该错题订正任务');
            }
          });
        } catch (err) {
          showHud(err.message || '操作失败', 'var(--red)');
        }
        return;
      }
      const nextMastery = (task.mastery || 'weak') === 'weak' ? 'reviewing' : task.mastery;
      try {
        await api(`/api/tasks/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ done: true, date: today, mastery: nextMastery, bumpReview: true })
        });
        await loadBootstrap(true);
        showHud('今日复习已打卡，遗忘曲线留存率提升', 'var(--green)');
      } catch (err) {
        showHud(err.message || '打卡失败', 'var(--red)');
      }
      return;
    }
    if (action === 'open-add-task-in-cat') {
      e.stopPropagation();
      return openTaskEditorSheet(null, btn.dataset.category || '', state.taskFilter === 'review' ? 'review' : 'normal');
    }
    if (action === 'open-manage-categories') return openManageCategoriesSheet();
    if (action === 'open-add-exam') return openExamEditorSheet(null);
    if (action === 'open-create-group') return openCreateGroupSheet();
    if (action === 'open-join-group') return openJoinGroupSheet();
    if (action === 'open-focus') return openFocusSheet();
    if (action === 'open-analytics') return openAnalyticsSheet();
    if (action === 'trigger-import-backup') { importBackupInput.click(); return; }

    if (action === 'toggle-category-collapse') {
      if (e.target.closest('.category-quick-add')) return;
      const catName = btn.dataset.category || '';
      if (!catName) return;
      const nextCollapsed = !state.collapsedCategories.has(catName);
      if (nextCollapsed) state.collapsedCategories.add(catName);
      else state.collapsedCategories.delete(catName);
      saveCollapsedCategories();
      const block = btn.closest('.category-block');
      if (block) block.classList.toggle('is-collapsed', nextCollapsed);
      btn.setAttribute('aria-expanded', String(!nextCollapsed));
      const allBtn = document.getElementById('btn-toggle-all-cats');
      if (allBtn) {
        const blocks = Array.from(viewContainer.querySelectorAll('.category-block'));
        const allFolded = blocks.length > 0 && blocks.every((b) => b.classList.contains('is-collapsed'));
        allBtn.textContent = allFolded ? '全部展开' : '全部收起';
      }
      return;
    }

    if (action === 'toggle-all-categories') {
      const blocks = Array.from(viewContainer.querySelectorAll('.category-block'));
      if (!blocks.length) return;
      const shouldExpand = blocks.every((b) => b.classList.contains('is-collapsed'));
      blocks.forEach((b) => {
        const name = b.dataset.catBlock || '';
        if (name) {
          if (shouldExpand) state.collapsedCategories.delete(name);
          else state.collapsedCategories.add(name);
        }
        b.classList.toggle('is-collapsed', !shouldExpand);
        const head = b.querySelector('.category-block-head');
        if (head) head.setAttribute('aria-expanded', String(shouldExpand));
      });
      saveCollapsedCategories();
      btn.textContent = shouldExpand ? '全部收起' : '全部展开';
      return;
    }

    if (action === 'set-task-filter') {
      const next = btn.dataset.filter || 'all';
      if (state.taskFilter !== next) {
        state.taskFilter = next;
        renderView(false);
      }
      return;
    }

    if (action === 'cycle-mastery') {
      e.stopPropagation();
      const id = btn.dataset.id;
      const task = state.data.tasks.find((x) => x.id === id);
      if (!task) return;
      const cur = MASTERY_LEVELS[task.mastery] || MASTERY_LEVELS.weak;
      const next = MASTERY_LEVELS[cur.next];
      task.mastery = next.id;
      btn.className = `mastery-pill ${next.cls}`;
      btn.textContent = next.label;
      showHud(`掌握度已更新为「${next.label}」`, next.id === 'mastered' ? 'var(--green)' : (next.id === 'reviewing' ? 'var(--orange)' : 'var(--red)'));
      try {
        await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ mastery: next.id }) });
        scheduleQuietSync(260);
      } catch (err) {
        showHud(err.message, 'var(--red)');
        await loadBootstrap(true);
      }
      return;
    }

    if (action === 'edit-task') {
      const t = state.data.tasks.find((x) => x.id === btn.dataset.id);
      if (t) openTaskEditorSheet(t);
      return;
    }

    if (action === 'edit-exam') {
      // Ignore clicks on inner inline action buttons (pin/delete)
      if (e.target.closest('[data-action="pin-exam"], [data-action="delete-exam"]')) return;
      const ex = state.data.exams.find((x) => x.id === btn.dataset.id);
      if (ex) openExamEditorSheet(ex);
      return;
    }

    if (action === 'pick-date') {
      const ds = btn.dataset.date;
      if (ds) { state.selectedDate = ds; state.viewMonth = currentMonthKey(ds); renderView(false); }
      return;
    }

    if (action === 'toggle-month-cal') {
      state.showMonthCalendar = !state.showMonthCalendar;
      if (state.showMonthCalendar) state.viewMonth = currentMonthKey(state.selectedDate);
      renderView(false);
      return;
    }

    if (action === 'shift-month') {
      state.viewMonth = shiftMonthKey(state.viewMonth, Number(btn.dataset.delta) || 0);
      renderView(false);
      return;
    }

    if (action === 'goto-groups') {
      closeSheet();
      navigateToTab('groups');
      return;
    }

    if (action === 'goto-exams') {
      closeSheet();
      navigateToTab('exams');
      return;
    }

    if (action === 'goto-desktop') {
      closeSheet();
      navigateToTab('desktop');
      return;
    }

    if (action === 'select-group') {
      state.activeGroupId = btn.dataset.id; renderView(false);
      if (state.mode === 'supabase') syncGroupsLightweight({ force: true, silent: true }).catch(() => {});
      return;
    }

    if (action === 'refresh-groups-now') {
      if (state.mode === 'supabase') {
        syncGroupsLightweight({ force: true, silent: false }).then(() => manageGroupRealtime());
      } else {
        loadBootstrap(true);
      }
      return;
    }

    if (action === 'toggle-task') {
      e.stopPropagation();
      const id = btn.dataset.id;
      const task = state.data.tasks.find((t) => t.id === id);
      if (!task) return;
      const dateStr = state.selectedDate;
      const nextDone = !isTaskDoneOnDate(task, dateStr);

      // Optimistically animate the exact row without tearing down DOM mid-spring!
      const rowEl = document.querySelector(`[data-task-row="${id}"]`);
      if (rowEl) rowEl.classList.toggle('is-done', nextDone);
      if (nextDone) {
        spawnCheckSparks(btn, isWrongQuestionTask(task) ? 'var(--green)' : 'var(--accent)');
      }

      // Wrong-question correction mode: checking it off completes correction & auto-deletes the task!
      if (nextDone && isWrongQuestionTask(task)) {
        const snapshotCopy = JSON.parse(JSON.stringify(task));
        try {
          await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ done: true, date: dateStr }) });
          scheduleQuietSync(220);
          showHud('错题已完成订正，已自动删除', 'var(--green)', {
            label: '撤销',
            onClick: async () => {
              await api('/api/tasks/restore', { method: 'POST', body: JSON.stringify({ task: snapshotCopy }) });
              await loadBootstrap(true);
              showHud('已恢复该错题订正任务');
            }
          });
        } catch (err) {
          showHud(err.message, 'var(--red)');
          await loadBootstrap(true);
        }
        return;
      }

      if (!Array.isArray(task.completedDates)) task.completedDates = [];
      if (nextDone && !task.completedDates.includes(dateStr)) task.completedDates.push(dateStr);
      if (!nextDone) task.completedDates = task.completedDates.filter((d) => d !== dateStr);

      const st = getDayStats(state.data.tasks, dateStr);
      const p = getPack();
      if (nextDone) {
        if (st.total > 0 && st.done === st.total) showHud(state.stylePack === 'apple' ? `${getRelativeDayTitle(dateStr)}${p.hudAllDone}` : p.hudAllDone, 'var(--green)');
        else showHud(dateStr === todayKey() ? p.hudCheckin : `已标记 ${formatDateCN(dateStr)} 完成`);
      }

      try {
        await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ done: nextDone, date: dateStr }) });
        scheduleQuietSync(280);
      } catch (err) {
        showHud(err.message, 'var(--red)');
        await loadBootstrap(true);
      }
      return;
    }

    if (action === 'delete-task') {
      e.preventDefault();
      e.stopPropagation();
      const targetTask = state.data.tasks.find((t) => t.id === btn.dataset.id);
      const snapshotCopy = targetTask ? JSON.parse(JSON.stringify(targetTask)) : null;
      try {
        await api(`/api/tasks/${btn.dataset.id}`, { method: 'DELETE' });
        await loadBootstrap(true);
        if (snapshotCopy) {
          showHud('已删除任务', 'var(--text-tertiary)', {
            label: '撤销',
            onClick: async () => {
              await api('/api/tasks/restore', { method: 'POST', body: JSON.stringify({ task: snapshotCopy }) });
              await loadBootstrap(true);
              showHud('已撤销删除');
            }
          });
        }
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'pin-exam') {
      e.stopPropagation();
      try {
        await api(`/api/exams/${btn.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ pinned: true }) });
        await loadBootstrap(true);
        showHud('已置顶至首页与锁屏倒计时');
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'delete-exam') {
      e.stopPropagation();
      try {
        await api(`/api/exams/${btn.dataset.id}`, { method: 'DELETE' });
        await loadBootstrap(true);
        showHud('已移除目标');
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'quick-preset-exam') {
      const preset = EXAM_PRESETS[Number(btn.dataset.idx)];
      if (!preset) return;
      try {
        await api('/api/exams', {
          method: 'POST',
          body: JSON.stringify({ userId: state.userId, name: preset.name, tag: preset.tag, targetDate: addDaysStr(preset.days), color: preset.color, pinned: true })
        });
        await loadBootstrap(true);
        showHud(`已添加并置顶「${preset.name}」`);
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'copy-invite') {
      const grp = state.data.groups.find((g) => g.id === btn.dataset.groupId);
      if (!grp) return;
      const base = window.location.origin + window.location.pathname;
      const encoded = encodeB64Json({ name: grp.name, inviteCode: grp.inviteCode, examName: grp.examName, targetDate: grp.targetDate, notice: grp.notice });
      const inviteUrl = `${base}?join=${encodeURIComponent(grp.inviteCode)}${encoded ? `&g=${encodeURIComponent(encoded)}` : ''}`;
      await copyText(`我在「时序」创建了学习小组【${grp.name}】，点击链接一起倒计时打卡（邀请码 ${grp.inviteCode}）：${inviteUrl}`, '已复制微信邀请链接');
      return;
    }

    if (action === 'leave-group') {
      try {
        await api(`/api/groups/${btn.dataset.groupId}/leave`, { method: 'POST', body: JSON.stringify({ userId: state.userId }) });
        state.activeGroupId = null;
        await loadBootstrap(true);
        showHud('已退出该学习小组');
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'tap-member') {
      const targetUserId = btn.dataset.user;
      if (targetUserId === state.userId) { showHud('这是你自己的今日学习进度'); return; }
      const done = Number(btn.dataset.done);
      const total = Number(btn.dataset.total);
      const kind = total > 0 && done >= total ? 'cheer' : 'nudge';
      try {
        await api(`/api/groups/${btn.dataset.group}/nudge`, {
          method: 'POST',
          body: JSON.stringify({ fromUserId: state.userId, toUserId: targetUserId, kind })
        });
        await loadBootstrap(true);
        const p = getPack();
        showHud(kind === 'cheer' ? p.cheerHud(btn.dataset.name) : p.nudgeHud(btn.dataset.name), 'var(--accent)');
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'like-feed') {
      try {
        await api(`/api/feeds/${btn.dataset.id}/like`, { method: 'POST', body: JSON.stringify({ userId: state.userId }) });
        await loadBootstrap(true);
      } catch (err) { showHud(err.message, 'var(--red)'); }
      return;
    }

    if (action === 'download-wallpaper-png') return downloadLockscreenPNG();
    if (action === 'copy-wallpaper-url') return copyText(btn.dataset.url, '已复制链接');
    if (action === 'copy-scriptable') {
      await loadScriptableSnippet();
      return copyText(state.scriptableCode, '已复制 Scriptable 小组件代码');
    }
  });

  function setupRealtime() {
    if (state.mode === 'server' && window.EventSource) {
      const es = new EventSource('./api/events');
      es.addEventListener('sync', () => loadBootstrap(true));
      es.addEventListener('toast', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.fromUserId !== state.userId && msg.text) showHud(msg.text, 'var(--accent)');
        } catch {}
      });
      es.onerror = () => { es.close(); setTimeout(setupRealtime, 5000); };
    } else if (bc) {
      bc.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'sync') {
          loadBootstrap(true);
          if (ev.data.toastMsg && ev.data.fromUserId !== state.userId) showHud(ev.data.toastMsg, 'var(--accent)');
        }
      };
    }
  }

  function checkWeChatBrowser() {
    if (/MicroMessenger/i.test(navigator.userAgent)) {
      const overlay = document.getElementById('wechat-guide');
      overlay.classList.remove('hidden');
      document.getElementById('wechat-dismiss').addEventListener('click', () => overlay.classList.add('hidden'));
    }
  }

  function parseUrlActions() {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('join');
    const sharedParam = params.get('g');
    const restoreParam = params.get('restore');
    if (restoreParam) {
      const snap = decodeB64Json(restoreParam);
      if (snap && snap.user && snap.user.account) {
        state.pendingRestore = snap;
        saveSession('');
      }
      window.history.replaceState({}, '', window.location.pathname);
    } else if (joinCode) {
      state.pendingInvite = { code: joinCode.toUpperCase(), sharedGroup: sharedParam ? decodeB64Json(sharedParam) : null };
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  // Global stability guards (prevent silent freezes or unhandled rejections)
  window.addEventListener('unhandledrejection', (ev) => {
    console.warn('[Recovered Rejection]', ev.reason);
  });

  // Live Online / Offline network status awareness
  window.addEventListener('online', () => {
    state.isOnline = true;
    showHud('网络已恢复，自动按省流模式校验同步', 'var(--green)');
    if (state.data && state.data.user) {
      renderView(false);
      if (state.mode === 'supabase') {
        syncWithCloudSmart({ force: true, silent: true }).catch(() => {});
        if (state.activeTab === 'groups') syncGroupsLightweight({ force: true, silent: true }).catch(() => {});
      }
    }
  });

  window.addEventListener('offline', () => {
    state.isOnline = false;
    disconnectGroupRealtime();
    showHud('已切换至离线模式，全部学习与错题功能可正常使用', 'var(--orange)');
    if (state.data && state.data.user) renderView(false);
  });

  // Strict Zero-Background-Waste lifecycle:
  // - Background / screen locked -> immediately close Group WebSocket (0 background traffic & battery!)
  // - Foreground resume -> 35-byte version check + reconnect Group Realtime ONLY if viewing Groups tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      disconnectGroupRealtime();
      return;
    }
    if (state.mode === 'supabase' && state.userId && navigator.onLine) {
      syncWithCloudSmart({ force: false, silent: true }).catch(() => {});
      if (state.activeTab === 'groups') {
        manageGroupRealtime();
        syncGroupsLightweight({ force: true, silent: true }).catch(() => {});
      }
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        checkOfflineCacheStatus().then((ready) => {
          if (ready && state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
        });
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'activated' || nw.state === 'installed') {
              checkOfflineCacheStatus().then(() => {
                if (state.activeTab === 'desktop' && state.data && state.data.user) renderView(false);
              });
            }
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showHud('新版本已就绪，数据安全保留', 'var(--accent)', {
                label: '立即刷新',
                onClick: () => window.location.reload()
              });
            }
          });
        });
      }).catch(() => {});
    });
  }

  applyStylePack(state.stylePack);
  applyTheme(state.prefs.themeMode);
  checkWeChatBrowser();
  parseUrlActions();
  checkOfflineCacheStatus();

  initPermanentStorage().then(() => loadBootstrap(false)).then(() => {
    setupRealtime();
    if (state.data && state.data.user && state.pendingInvite) {
      const inv = state.pendingInvite;
      state.pendingInvite = null;
      setTimeout(() => openJoinGroupSheet(inv.code, inv.sharedGroup), 350);
    } else if (state.data && state.data.user) {
      playAppleIntroAnimation({ force: false });
    }
  });
})();
