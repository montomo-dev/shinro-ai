import { STAGES, createGameState, getStage, startApplication, receiveApplication, finishAbsorption, finishEvolution, replyToOffer, finishReply } from './model.js';
import { GameAudio } from './audio.js';
import { GameScene } from './scene.js';

const $ = id => document.getElementById(id);
const elements = Object.fromEntries(['game','count','prayer-count','prayer-fill','next-evolution','stage-number','stage-name','scene-status','quote','mail','mail-company','mail-to','mail-time','mail-subject','mail-body','mail-prayer','prayer-prefix','prayer-word','prayer-suffix','mail-batch','mail-status','inbox-badge','apply','apply-label','apply-batch','action-hint','evolution','evolution-name','evolution-detail','absorb-number','ending','restart','announcer','particles','sound-toggle','sound-label'].map(id => [id, $(id)]));
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const scene = new GameScene($('scene'), { reducedMotion: motionQuery.matches });
const audio = new GameAudio();
let state = createGameState();
let session = 0;
let lastMail = null;
let previousStage = 1;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const stageDescriptions = [
  '小さな部屋でパソコンに向かう、黒いスーツの就活生',
  '後光を放ち、部屋の小物と一緒に浮遊する黒いスーツの就活生',
  '街のビルより大きくなった黒いスーツの就活生',
  '宇宙で地球を手のひらに乗せる黒いスーツの就活生',
  '宇宙的な光をまとい、神になった黒いスーツの就活生',
];

function announce(message) { elements.announcer.textContent = message; }

function renderEmail() {
  const email = state.email;
  const isReply = state.phase === 'reply' || state.phase === 'ending';
  if (email === lastMail && !isReply) return;
  lastMail = email;
  elements.mail.classList.toggle('is-empty', !email);
  elements.game.classList.toggle('is-offer', email?.kind === 'offer' && !isReply);
  elements.game.classList.toggle('is-reply', isReply);
  elements['mail-prayer'].hidden = false;
  elements['prayer-word'].hidden = false;
  if (!email) {
    elements['mail-company'].textContent = '採用担当からあなたへ';
    elements['mail-to'].textContent = 'to 自分';
    elements['mail-time'].textContent = '未受信';
    elements['mail-subject'].textContent = '就活、はじめます。';
    elements['mail-body'].innerHTML = '「応募する」を押すと、<br>あなた宛てのお祈りが届きます。';
    elements['prayer-prefix'].textContent = 'そのお祈りが、';
    elements['prayer-word'].textContent = '神の力';
    elements['prayer-suffix'].textContent = 'になるらしい。';
    elements['mail-batch'].textContent = 'まずは1社、応募してみよう。';
    return;
  }
  elements['mail-company'].textContent = isReply ? '自分' : email.company;
  elements['mail-to'].textContent = isReply ? `to ${email.company}` : 'to 自分';
  elements['mail-time'].textContent = isReply ? '送信済み' : 'たった今';
  elements['mail-subject'].textContent = isReply ? 'Re: 選考結果のご連絡【内定】' : email.subject;
  elements['mail-body'].textContent = isReply ? state.reply.body : email.body;
  if (email.kind === 'offer' && !isReply) {
    elements['mail-prayer'].hidden = true;
    elements['mail-batch'].textContent = '初めての内定が、届いた。';
  } else {
    elements['prayer-prefix'].textContent = '今後のご活躍を心より';
    elements['prayer-word'].textContent = 'お祈り';
    elements['prayer-suffix'].textContent = '申し上げます。';
    elements['mail-batch'].textContent = isReply ? '返信を送信しました。' : email.batch > 1 ? `${email.batch}社から、同じようなお祈りが届きました。` : '1社から、お祈りが届きました。';
  }
  elements.mail.classList.remove('arrived');
  void elements.mail.offsetWidth;
  elements.mail.classList.add('arrived');
}

function render() {
  const stage = getStage(state.count);
  elements.game.dataset.phase = state.phase;
  elements.game.dataset.stage = String(state.stage);
  elements.game.dataset.count = String(state.count);
  elements.count.textContent = String(state.count).padStart(2, '0');
  elements['prayer-count'].textContent = String(state.prayers);
  elements['prayer-fill'].style.width = `${state.prayers}%`;
  document.querySelector('.prayer-meter').setAttribute('aria-valuenow', String(state.prayers));
  elements['next-evolution'].textContent = state.count === 100 ? 'すべての祈りが、力になった。' : `${STAGES[state.stage].name === '宇宙規模の存在' ? '宇宙' : STAGES[state.stage].name}まで、あと${STAGES[state.stage].threshold - state.count}社`;
  elements['stage-number'].textContent = `STAGE ${String(stage.id).padStart(2, '0')}`;
  elements['stage-name'].textContent = stage.name;
  elements.quote.textContent = stage.quote;
  const status = state.phase === 'applying' ? '応募を送信中' : state.phase === 'absorbing' ? 'お祈り受信中' : state.phase === 'evolving' ? '進化中' : state.phase === 'offer' ? '内定受信' : state.phase === 'reply' ? '返信済み' : '就活中';
  elements['scene-status'].innerHTML = `<i></i>${status}`;
  elements['inbox-badge'].textContent = state.phase === 'offer' ? '1' : String(state.count);
  const canApply = state.phase === 'idle' || state.phase === 'offer';
  elements.apply.disabled = !canApply;
  const labels = { idle:'応募する', applying:'応募しています', absorbing:'お祈りを受信中', evolving:'進化しています', offer:'返信する', reply:'送信しました', ending:'送信しました' };
  elements['apply-label'].textContent = labels[state.phase];
  elements['apply-batch'].hidden = state.stage === 5;
  elements['apply-batch'].innerHTML = `+${stage.batch}<span>社</span>`;
  elements.apply.setAttribute('aria-label', state.phase === 'idle' ? `応募する、${stage.batch}社` : labels[state.phase]);
  elements.apply.classList.toggle('is-busy', !canApply);
  document.querySelectorAll('[data-step]').forEach(item => {
    const current = Number(item.dataset.step) === stage.id;
    item.classList.toggle('current', current);
    item.classList.toggle('complete', Number(item.dataset.step) < stage.id);
    if (current) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
  });
  renderEmail();
  scene.setProgress(state.count);
  if (previousStage !== stage.id) {
    previousStage = stage.id;
    $('scene').setAttribute('aria-label', stageDescriptions[stage.id - 1]);
  }
}

/** The highlighted word travels from the real letter to the character's chest. */
async function flyPrayer(amount, run) {
  const source = elements['prayer-word'].getBoundingClientRect();
  const canvasBounds = $('scene').getBoundingClientRect();
  const chest = scene.target();
  const start = { x:source.left + source.width / 2, y:source.top + source.height / 2 };
  const end = { x:canvasBounds.left + chest.x, y:canvasBounds.top + chest.y };
  const reduced = motionQuery.matches;
  const duration = reduced ? 420 : 790;
  const nodes = [];
  const word = document.createElement('span');
  word.className = 'prayer-flight'; word.textContent = 'お祈り';
  elements.particles.append(word);
  if (!reduced) {
    for (let i = 0; i < 12 + state.stage * 4; i++) {
      const node = document.createElement('span'); node.className = 'light-mote';
      elements.particles.append(node);
      nodes.push({ node, lag:i / (30 + state.stage * 4), bend:(Math.random() - .5) * 110, size:Math.random() * .6 + .5 });
    }
  }
  const started = performance.now();
  const point = (t, bend=0) => {
    const ease = t * t * (3 - 2*t);
    return { x:start.x + (end.x-start.x)*ease + Math.sin(Math.PI*t)*bend, y:start.y + (end.y-start.y)*ease - Math.sin(Math.PI*t)*(70 + Math.abs(end.x-start.x)*.12) };
  };
  await new Promise(resolve => {
    function frame(now) {
      if (run !== session) { resolve(); return; }
      const t = Math.min(1, (now-started)/duration);
      const p = reduced ? end : point(t);
      word.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${reduced ? 1 : 1-t*.4}) rotate(${reduced ? 0 : -t*12}deg)`;
      word.style.opacity = String(reduced ? Math.sin(Math.PI*t)*.9 : Math.min(1,(1-t)*5));
      nodes.forEach(({node,lag,bend,size}) => {
        const u = Math.max(0, Math.min(1, t*1.5-lag));
        const q = point(u,bend);
        node.style.transform = `translate(${q.x}px,${q.y}px) scale(${size})`;
        node.style.opacity = String(Math.sin(Math.PI*u));
      });
      if (t < 1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
  word.remove(); nodes.forEach(({node})=>node.remove());
  if (run !== session) return;
  scene.absorb(amount);
  audio.play('absorb', state.stage);
  elements['absorb-number'].textContent = `+${amount} 祈り`;
  elements['absorb-number'].classList.remove('show');
  void elements['absorb-number'].offsetWidth;
  elements['absorb-number'].classList.add('show');
}

async function evolve(run) {
  const stage = getStage(state.count);
  scene.evolve(stage.id);
  audio.play('evolve', stage.id);
  elements['evolution-name'].textContent = stage.id === 4 ? '宇宙規模の存在' : stage.name;
  elements['evolution-detail'].textContent = stage.id === 5 ? '100社の祈りを、その身に。' : `一度に${stage.batch}社へ、応募できるようになった。`;
  elements.evolution.classList.add('show');
  announce(`${stage.name}に進化しました。${stage.quote}`);
  await wait(motionQuery.matches ? 1700 : 2650);
  if (run !== session) return;
  elements.evolution.classList.remove('show');
  state = finishEvolution(state);
  render();
  if (state.phase === 'offer') {
    audio.play('offer',5);
    announce('初めての内定通知が届きました。返信するボタンで返信できます。');
  }
}

async function apply() {
  if (state.phase === 'offer') { void sendReply(); return; }
  const next = startApplication(state);
  if (next === state) return;
  const run = session;
  state = next;
  const amount = state.pending.batch;
  if (audio.enabled) void audio.unlock();
  audio.play('apply',state.stage);
  render();
  await wait(340);
  if (run !== session) return;
  state = receiveApplication(state);
  render();
  audio.play('notify',state.stage);
  elements['mail-prayer'].classList.add('is-glowing');
  await wait(1660);
  if (run !== session) return;
  await flyPrayer(amount,run);
  if (run !== session) return;
  elements['mail-prayer'].classList.remove('is-glowing');
  state = finishAbsorption(state);
  render();
  if (state.phase === 'evolving') await evolve(run);
  else announce(`${state.count}社からお祈り。${STAGES[state.stage].threshold-state.count}社で次の進化です。`);
}

async function sendReply() {
  const next = replyToOffer(state);
  if (next === state) return;
  const run = session;
  state = next;
  render();
  audio.play('reply',5);
  announce(`${state.reply.body} ${state.reply.prayer}`);
  await wait(5700);
  if (run !== session) return;
  state = finishReply(state);
  render();
  elements.ending.hidden = false;
  document.querySelector('.game-content').inert = true;
  document.querySelector('.header').inert = true;
  announce('無職の神、誕生。');
  await wait(2200);
  if (run === session) elements.restart.focus({preventScroll:true});
}

function restart() {
  session++;
  state = createGameState(); previousStage = 1; lastMail = undefined;
  elements.ending.hidden = true;
  document.querySelector('.game-content').inert = false;
  document.querySelector('.header').inert = false;
  elements.evolution.classList.remove('show');
  elements['absorb-number'].classList.remove('show');
  elements['mail-prayer'].classList.remove('is-glowing');
  elements.particles.replaceChildren();
  $('scene').setAttribute('aria-label', stageDescriptions[0]);
  scene.setStage(1); scene.setProgress(0);
  render();
  elements.apply.focus({preventScroll:true});
  announce('新しい就活を始めます。');
}

elements.apply.addEventListener('click', () => { void apply(); });
elements.restart.addEventListener('click',restart);
elements['sound-toggle'].addEventListener('click',async () => {
  const enabled = audio.toggle();
  const ready = enabled ? await audio.unlock() : true;
  if (!ready) audio.setEnabled(false);
  const active = audio.enabled;
  elements['sound-toggle'].setAttribute('aria-pressed',String(active));
  elements['sound-toggle'].setAttribute('aria-label',active ? '音をオフにする' : '音をオンにする');
  elements['sound-label'].textContent = active ? 'ON' : 'OFF';
  if (active) audio.play('notify',state.stage);
  if (!ready) announce('この環境では音を利用できません。音なしで遊べます。');
});
motionQuery.addEventListener?.('change', () => { scene.setReducedMotion(motionQuery.matches); });
window.addEventListener('pagehide',()=>{ if(audio.context?.state === 'running') void audio.context.suspend().catch(()=>{}); });
scene.setStage(1);
render();
