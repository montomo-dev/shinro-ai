/** The game rules are independent of the DOM, animation clock and audio. */
export const STAGES = Object.freeze([
  { id: 1, name: '普通の就活生', threshold: 0, upper: 9, batch: 1, color: '#dba875', quote: 'まずは、一社。' },
  { id: 2, name: '覚醒', threshold: 10, upper: 29, batch: 2, color: '#e8bf77', quote: 'これ、面接で話したら評価されるかな……' },
  { id: 3, name: '巨大化', threshold: 30, upper: 69, batch: 5, color: '#f2be70', quote: '御社の成長に、物理的に貢献できます。' },
  { id: 4, name: '宇宙規模の存在', threshold: 70, upper: 99, batch: 10, color: '#d9b4ff', quote: '勤務地は、地球で大丈夫です。' },
  { id: 5, name: '神', threshold: 100, upper: 100, batch: 0, color: '#ffe1a0', quote: '志望動機は、まだ書き途中です。' },
].map(Object.freeze));

export const OFFER = Object.freeze({
  company: '株式会社 アシタノ席',
  subject: '選考結果のご連絡【内定】',
  body: 'ぜひ弊社にご入社いただきたく存じます。',
  prayer: '',
  kind: 'offer',
});

export const REPLY = Object.freeze({
  body: '慎重に検討を重ねました結果、誠に残念ながら、今回はご期待に添いかねる結果となりました。',
  prayer: '今後のご活躍を心よりお祈り申し上げます。',
});

const COMPANY_ROOTS = [
  'アシタノ席', 'ヨハク工房', 'マルイ地平', 'シカクイ未来', '遠まわり',
  '未定の窓', '八分咲き', '一段うえ', 'おだやか宇宙', 'ひとまず',
  'まじめな雲', 'ふたつめの朝', 'ながい廊下', 'うすい壁', 'つぎの駅',
  'そっと前進', '机上の海', '半透明計画', 'すこし先', 'きょうの余白',
  '寝ぐせ研究所', '夕方企画', 'まっすぐな輪', '明後日設計', '新しい椅子',
];
const COMPANY_TYPES = ['', '開発', 'システムズ', 'ホールディングス'];

const MAILS = {
  1: [
    '慎重に選考を重ねました結果、今回はご期待に添いかねる結果となりました。',
    '多数のご応募をいただき、検討の結果、採用を見送らせていただくこととなりました。',
    '熱意は十分に伝わりましたが、総合的に判断し、今回は採用を見送らせていただきます。',
    'お忙しい中、ご応募いただきありがとうございました。残念ながら、今回はご縁がございませんでした。',
  ],
  2: [
    '面接中の浮遊につきましては、弊社の評価基準に含まれておりません。',
    '後光は大変印象的でしたが、オフィスの照明と競合するため、今回は見送らせていただきます。',
    '貴殿の潜在能力は感じられましたが、弊社では原則として着席での勤務をお願いしております。',
    '空中での自己紹介は斬新でしたが、協調性を慎重に検討いたしました結果……',
  ],
  3: [
    '規格外のご実績を評価しましたが、弊社との適性を慎重に検討した結果……',
    '大きな視野は魅力的ですが、弊社エレベーターの積載量を超えております。',
    '街をひとまたぎする行動力は評価いたしましたが、交通費は規定内の支給となります。',
    'スケールの大きなお話でしたが、弊社では等身大の目標を大切にしております。',
  ],
  4: [
    '宇宙創造のご経験は魅力的でしたが、Excelの実務経験が不足しており……',
    '銀河を統べる実績は拝見しましたが、弊社指定の履歴書で再提出をお願いいたします。',
    '時間を巻き戻せるとのことですが、応募締切後の受付はいたしかねます。',
    '地球をお持ちいただき恐縮ですが、面接会場への私物の持込みはご遠慮ください。',
  ],
};

export function getStage(count) {
  const value = Number.isFinite(count) ? count : 0;
  return [...STAGES].reverse().find(stage => value >= stage.threshold) || STAGES[0];
}

export function createGameState() {
  return {
    count: 0,
    prayers: 0,
    stage: 1,
    phase: 'idle',
    applications: 0,
    pending: null,
    email: null,
    evolution: null,
    reply: null,
    history: [],
  };
}

function companyAt(index) {
  return `株式会社 ${COMPANY_ROOTS[index % COMPANY_ROOTS.length]}${COMPANY_TYPES[Math.floor(index / COMPANY_ROOTS.length) % COMPANY_TYPES.length]}`;
}

/** Starts exactly one batch. Repeated taps during that batch are ignored. */
export function startApplication(state) {
  if (state.phase !== 'idle' || state.count >= 100) return state;
  const stage = getStage(state.count);
  const batch = Math.min(stage.batch, 100 - state.count);
  const companies = Array.from({ length: batch }, (_, offset) => companyAt(state.count + offset));
  const mailIndex = (state.applications + stage.id - 1) % MAILS[stage.id].length;
  const email = {
    company: companies[0],
    companies,
    batch,
    subject: '選考結果のご連絡',
    body: MAILS[stage.id][mailIndex],
    prayer: '今後のご活躍を心よりお祈り申し上げます。',
    kind: 'rejection',
    number: state.count + batch,
  };
  return {
    ...state,
    phase: 'applying',
    applications: state.applications + 1,
    pending: { batch, from: state.count, to: state.count + batch, email },
    evolution: null,
  };
}

/** Email arrival is separate from counting so the light can fly first. */
export function receiveApplication(state) {
  if (state.phase !== 'applying' || !state.pending) return state;
  return { ...state, phase: 'absorbing', email: state.pending.email };
}

/** The number increases when the prayer reaches the character. */
export function finishAbsorption(state) {
  if (state.phase !== 'absorbing' || !state.pending) return state;
  const count = Math.min(100, state.pending.to);
  const stage = getStage(count);
  const evolved = stage.id !== state.stage;
  return {
    ...state,
    count,
    prayers: state.prayers + count - state.count,
    stage: stage.id,
    phase: evolved ? 'evolving' : 'idle',
    pending: null,
    evolution: evolved ? { from: state.stage, to: stage.id, quote: stage.quote } : null,
    history: [...state.history, state.email],
  };
}

export function finishEvolution(state) {
  if (state.phase !== 'evolving') return state;
  if (state.count === 100) {
    return { ...state, phase: 'offer', email: OFFER, evolution: null };
  }
  return { ...state, phase: 'idle', evolution: null };
}

export function replyToOffer(state) {
  if (state.phase !== 'offer') return state;
  return { ...state, phase: 'reply', reply: REPLY };
}

export function finishReply(state) {
  if (state.phase !== 'reply') return state;
  return { ...state, phase: 'ending' };
}
