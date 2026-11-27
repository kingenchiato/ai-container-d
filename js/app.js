"use strict";

const state = {
  view: "home",
  leadId: "takahashi",
  planTab: "1",
  scenarioTab: "road",
  scenarioTone: "polite",
  estimateTab: "items",
  estimateStage: "initial",
  estimateMode: "setup",
  docId: "followup",
  knowTab: "docs",
  cellLabel: "セルを選ぶと、ここに内容が出ます",
  busy: null,
  busyStep: 0,
  q: "",
  leadFilter: "all",
  maskPii: true,
  payloadAgent: "floorplan",
  llm: "既存LLM（接続先は導入時に指定）",
  draftPlan: { style: "wa-modern", note: "", features: {} },
  draftEstimate: {
    stage: "initial",
    grade: "standard",
    series: "aoba",
    fields: {}
  },
  results: { plan: {}, scenario: {}, estimate: {} },
  activities: {},
  memos: {},
  localDocs: []
};

let job = 0;
let toastTimer = 0;
let lastRendered = "";

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function yen(n) {
  if (n == null || n === "" || Number.isNaN(Number(n))) return "—";
  return Math.round(Number(n)).toLocaleString("ja-JP") + "円";
}

function man(n) {
  const abs = Math.abs(Number(n) || 0) / 10000;
  const text = abs >= 100 ? Math.round(abs).toLocaleString("ja-JP") : (Math.round(abs * 10) / 10).toLocaleString("ja-JP");
  return text + "万円";
}

function jpDate(iso) {
  const parts = String(iso).split("-");
  return parts[0] + "年" + Number(parts[1]) + "月" + Number(parts[2]) + "日";
}

function plusDays(iso, days) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

function stamp() {
  const d = new Date();
  return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function leadById(id) {
  for (let i = 0; i < LEADS.length; i++) if (LEADS[i].id === id) return LEADS[i];
  return LEADS[0];
}

function currentLead() {
  return leadById(state.leadId);
}

function allFields() {
  const fields = {};
  FIELD_DEFS.forEach(function (f) { fields[f.key] = true; });
  return fields;
}

function currentFeatures() {
  const map = {};
  CLIENT.features.forEach(function (f) { map[f.id] = state.draftPlan.features[f.id] !== false; });
  return map;
}

function recommended(lead) {
  let stage = "initial";
  if (lead.stage === "reserved" || lead.stage === "planning") stage = "mid";
  if (lead.stage === "prequote") stage = "final";
  let series = "aoba";
  if (lead.archetype === "hiraya") series = "hiraya";
  if (lead.archetype === "duplex") series = "duplex";
  return { stage: stage, series: series };
}

function toast(message) {
  const el = document.getElementById("toast");
  el.hidden = false;
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
}

function copyText(text) {
  function done() { toast("コピーしました"); }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, done) {
  const area = document.createElement("textarea");
  area.value = text;
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
    done();
  } catch (err) {
    toast("コピーできませんでした");
  }
  area.remove();
}

function pushActivity(id, text) {
  if (!state.activities[id]) state.activities[id] = [];
  state.activities[id].unshift({ at: stamp(), text: text });
}

function parseHash() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const known = { home: 1, leads: 1, lead: 1, plan: 1, scenario: 1, estimate: 1, knowledge: 1, connect: 1 };
  return { view: known[parts[0]] ? parts[0] : "home", leadId: parts[1] || "" };
}

function applyLeadDefaults(id) {
  const lead = leadById(id);
  const rec = recommended(lead);
  state.draftEstimate.stage = rec.stage;
  state.draftEstimate.series = rec.series;
  state.estimateStage = rec.stage;
  state.planTab = "1";
  const savedPlan = state.results.plan[id];
  if (savedPlan) {
    state.draftPlan.style = savedPlan.style;
    state.draftPlan.note = savedPlan.note;
    state.draftPlan.features = Object.assign({}, savedPlan.features);
  } else {
    state.draftPlan.note = "";
    state.draftPlan.style = "wa-modern";
  }
  const packs = state.results.estimate[id] || {};
  state.estimateMode = packs[rec.stage] ? "sheet" : "setup";
  const scenario = state.results.scenario[id];
  state.scenarioTone = scenario && scenario.tone ? scenario.tone : "polite";
}

function syncFromHash() {
  const parsed = parseHash();
  state.view = parsed.view;
  if (parsed.leadId && leadById(parsed.leadId).id === parsed.leadId) {
    if (parsed.leadId !== state.leadId) applyLeadDefaults(parsed.leadId);
    state.leadId = parsed.leadId;
  }
  renderMain();
  updateNav();
}

function updateNav() {
  const nodes = document.querySelectorAll("[data-nav]");
  nodes.forEach(function (a) {
    const on = a.getAttribute("data-nav") === state.view || (state.view === "lead" && a.getAttribute("data-nav") === "leads");
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function renderMain() {
  const main = document.getElementById("main");
  const keepScroll = lastRendered === state.view;
  const top = keepScroll ? main.scrollTop : 0;
  const views = {
    home: viewHome,
    leads: viewLeads,
    lead: viewLead,
    plan: viewPlan,
    scenario: viewScenario,
    estimate: viewEstimate,
    knowledge: viewKnowledge,
    connect: viewConnect
  };
  try {
    main.innerHTML = (views[state.view] || viewHome)();
  } catch (err) {
    console.error(err);
    main.innerHTML = '<div class="page"><h1>表示できませんでした</h1><p class="lede">画面の描画で問題が起きました。ページを開き直してください。</p></div>';
  }
  main.scrollTop = top;
  lastRendered = state.view;
}

function runJob(kind, steps, finish) {
  const id = ++job;
  const view = state.view;
  state.busy = kind;
  (async function () {
    for (let i = 0; i < steps.length; i++) {
      if (id !== job) return;
      state.busyStep = i;
      if (state.view === view) renderMain();
      await wait(520);
    }
    if (id !== job) return;
    finish();
    state.busy = null;
    if (state.view === view) renderMain();
    toast("作成し、活動履歴に残しました");
  })();
}

function leadBar() {
  const lead = currentLead();
  const options = LEADS.map(function (item) {
    return '<option value="' + item.id + '"' + (item.id === lead.id ? " selected" : "") + ">" + esc(item.name) + " 様・" + esc(STAGES[item.stage]) + "</option>";
  }).join("");
  return '<div class="leadbar noprint"><label for="lead-switch">作業中の見込み客</label><select id="lead-switch" data-action="switch-lead">' + options + '</select><span class="pill now">' + esc(STAGES[lead.stage]) + '</span><span class="pill">' + esc(lead.address) + '</span><span class="pill">' + esc(lead.budgetLabel) + '</span><span class="spacer"></span><a href="#/lead/' + lead.id + '">顧客情報</a></div>';
}

function leadRow(lead) {
  return '<tr data-href="#/lead/' + lead.id + '"><td><a href="#/lead/' + lead.id + '">' + esc(lead.name) + '</a><div class="caption">' + esc(lead.kana) + '</div></td><td>' + esc(lead.family) + '</td><td>' + esc(lead.address) + '</td><td>' + esc(lead.siteStatus) + '</td><td>' + esc(lead.budgetLabel) + '</td><td><span class="pill now">' + esc(STAGES[lead.stage]) + '</span></td><td>' + esc(lead.wishes.join("、")) + "</td></tr>";
}

function leadTable(list, bodyId) {
  return '<div class="table-wrap"><table class="data"><thead><tr><th>氏名</th><th>世帯</th><th>建設地</th><th>土地</th><th>予算</th><th>進捗</th><th>要望</th></tr></thead><tbody' + (bodyId ? ' id="' + bodyId + '"' : "") + ">" + list.map(leadRow).join("") + "</tbody></table></div>";
}

function filteredLeads() {
  const q = state.q.trim();
  return LEADS.filter(function (lead) {
    if (state.leadFilter !== "all" && lead.stage !== state.leadFilter) return false;
    if (!q) return true;
    const blob = [lead.name, lead.kana, lead.address, lead.wishes.join(""), STAGES[lead.stage]].join("");
    return blob.indexOf(q) !== -1;
  });
}

function viewHome() {
  return '<div class="page"><p class="kicker">タウンライフ MA</p><h1>AIワークスペース</h1><p class="lede">見込み客の要望と、御社の商品・ノウハウを掛け合わせ、間取り、営業の文面、見積を作ります。新しい言語モデルは作らず、既存のLLMへプロンプトと参照データを送り、結果だけをMAへ戻します。</p><p class="notice">本画面は提案用のプロトタイプです。図面・金額・文面は、サンプルの住宅会社「' + esc(CLIENT.name) + '」とサンプルの見込み客によるものです。確認申請図や、契約に使う見積ではありません。</p><ul class="meta-row"><li>MA連携：デモ接続</li><li>LLM：既存モデル（再学習なし）</li><li>ナレッジ：' + DOCS.length + '文書</li><li>担当：' + esc(CLIENT.person) + '</li></ul><section class="section"><h2>三つの機能</h2><div class="cards-3">' +
    homeCard("01", "間取り提案", "見込み客の要望と、御社の商品特徴を掛け合わせ、戸建ての概念平面と南立面を出します。", "#/plan/takahashi") +
    homeCard("02", "成約シナリオ", "未接触から成約までの道筋、メール、LINE、電話と商談の要点を、いまの進捗に合わせて出します。", "#/scenario/takahashi") +
    homeCard("03", "見積・積算", "出す前に転記項目を指定し、御社の書式で初期・中期・最終をExcel形式に出します。出した後は手で直せます。", "#/estimate/takahashi") +
    '</div></section><section class="section"><h2>このプロトタイプの見方</h2><div class="cards-3"><article class="card"><h3>空の状態から作る</h3><p>高橋 健一 様は未作成です。上の三つのカードから、空の状態で作成できます。</p></article><article class="card"><h3>作成済みの例</h3><p><a href="#/plan/ito">間取り：伊藤 大輔 様</a><br><a href="#/scenario/nakamura">シナリオ：中村 裕子 様</a><br><a href="#/estimate/watanabe">見積：渡辺 誠 様（初期と最終）</a></p></article><article class="card"><h3>参照のデータ</h3><p>マニュアルはモデルの再学習ではなく、生成時に参照する文書です。<a href="#/knowledge">ナレッジ</a>にコンテナ定義があります。</p></article></div></section><section class="section"><h2>見込み客</h2>' + leadTable(LEADS) + "</section></div>";
}

function homeCard(num, title, text, href) {
  return '<article class="card"><p class="num">' + num + "</p><h3>" + title + "</h3><p>" + text + '</p><a class="go" href="' + href + '">開く</a></article>';
}

function viewLeads() {
  const filters = [["all", "すべて"]].concat(Object.keys(STAGES).map(function (key) { return [key, STAGES[key]]; }));
  const chips = filters.map(function (pair) {
    return '<button type="button" class="btn ghost small' + (state.leadFilter === pair[0] ? " on" : "") + '" data-action="filter" data-value="' + pair[0] + '">' + esc(pair[1]) + "</button>";
  }).join("");
  return '<div class="page"><p class="kicker">MAに登録された見込み客</p><h1>見込み客</h1><p class="lede">タウンライフの資料請求から入った見込み客です。ここを選んで、三つのAIへ渡します。</p><div class="filters noprint"><input id="q" type="search" data-bind="q" placeholder="氏名、地名、要望" value="' + esc(state.q) + '" style="max-width:280px">' + chips + "</div>" + leadTable(filteredLeads(), "lead-rows") + "</div>";
}

function viewLead() {
  const lead = currentLead();
  const acts = state.activities[lead.id] || [];
  const memos = state.memos[lead.id] || [];
  return '<div class="page"><p class="kicker">TL-' + esc(lead.code) + "</p><h1>" + esc(lead.name) + ' 様</h1><p class="lede">' + esc(lead.memo) + "</p>" + leadBar() +
    '<div class="actions noprint" style="margin-bottom:18px"><a class="btn" href="#/plan/' + lead.id + '">間取りを作る</a><a class="btn ghost" href="#/scenario/' + lead.id + '">シナリオを作る</a><a class="btn ghost" href="#/estimate/' + lead.id + '">見積を作る</a></div>' +
    '<div class="split"><div><h2>要望と条件</h2><dl class="dl">' +
    dl("フリガナ", lead.kana) + dl("世帯", lead.family) + dl("建設地", lead.address) + dl("土地", lead.siteStatus + "／" + lead.land) +
    dl("予算", lead.budgetLabel) + dl("建物予算", yen(lead.buildingBudget) + "（税込）") + dl("時期", lead.timing) +
    dl("情報源", lead.source) + dl("受付", jpDate(lead.requestedAt)) + dl("担当", lead.assignee) +
    dl("電話", lead.phone) + dl("メール", lead.email) + dl("LINE", lead.line ? "連携済" : "未連携") +
    (lead.visit ? dl("来場", lead.visit) : "") + (lead.nextMeeting ? dl("次の打合せ", jpDate(lead.nextMeeting)) : "") +
    '</dl><h2 style="margin-top:22px">要望</h2><ul class="wishes">' + lead.wishes.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" +
    (lead.budgetNote ? '<p class="warn" style="margin-top:12px">' + esc(lead.budgetNote) + "</p>" : "") +
    '</div><div><h2>活動履歴</h2><ul class="timeline">' + (acts.length ? acts.map(function (a) { return "<li><time>" + esc(a.at) + "</time><span>" + esc(a.text) + "</span></li>"; }).join("") : "<li><time></time><span>まだ記録がありません。</span></li>") +
    '</ul><h2 style="margin-top:22px">メモ</h2><ul class="timeline">' + (memos.length ? memos.map(function (a) { return "<li><time>" + esc(a.at) + "</time><span>" + esc(a.text) + "</span></li>"; }).join("") : "<li><time></time><span>見積の確認事項を残すと、ここに並びます。</span></li>") + "</ul></div></div></div>";
}

function dl(label, value) {
  return "<div><dt>" + esc(label) + "</dt><dd>" + esc(value) + "</dd></div>";
}

function progressHtml(steps) {
  return '<div class="progress"><ol>' + steps.map(function (step, index) {
    const cls = index < state.busyStep ? "done" : index === state.busyStep ? "on" : "";
    return '<li class="' + cls + '">' + esc(step) + "</li>";
  }).join("") + "</ol></div>";
}

function viewPlan() {
  const lead = currentLead();
  const plan = PLANS[lead.id];
  const saved = state.results.plan[lead.id];
  const features = currentFeatures();
  const steps = ["MAから要望と敷地条件を取得", "商品特徴との対応を整理", "商品の想いを参照", "平面と立面を構成"];
  let tab = state.planTab;
  if (tab !== "elev" && !plan.floors[tab]) tab = "1";
  const floorKeys = Object.keys(plan.floors);
  const tabButtons = floorKeys.map(function (key) {
    const label = lead.floors === 1 ? "平面図" : key + "階";
    return '<button type="button" data-action="plan-tab" data-value="' + key + '" class="' + (tab === key ? "on" : "") + '">' + label + "</button>";
  }).join("") + '<button type="button" data-action="plan-tab" data-value="elev" class="' + (tab === "elev" ? "on" : "") + '">外観</button>';
  let canvas = '<div class="empty-board"><div><strong>まだ図面はありません</strong><p>作成すると、概念平面図と南立面、要望と商品特徴の対応表をまとめて出します。</p></div></div>';
  if (state.busy === "plan") canvas = progressHtml(steps);
  else if (saved) {
    const note = state.draftPlan.note || "";
    const svg = tab === "elev" ? elevationSvg(lead, state.draftPlan.style, features, note) : planSvg(lead, tab, note);
    const floor = plan.floors[tab] || plan.floors["1"];
    const zones = floor.rooms.some(function (room) { return room.zone; });
    canvas = '<div id="drawing" class="board">' + svg + '</div><div class="legend"><span><i></i>室</span><span><i class="court"></i>中庭・吹抜</span>' + (zones ? '<span><i class="parent"></i>親世帯</span><span><i class="child"></i>子世帯</span>' : "") + "</div>" +
      '<p class="concept">' + esc(plan.concept) + "</p>" + matchTable(plan, features) +
      '<p class="caption">参照：商品の特徴・想い、MAの要望。帖数は要望に合わせた目安です。縮尺はフリーで、確認申請図ではありません。' + (saved.at ? " 作成 " + esc(saved.at) + "。" : "") + "</p>";
  }
  const featureChecks = CLIENT.features.map(function (f) {
    return '<label class="check" title="' + esc(f.detail) + '"><input type="checkbox" data-action="feature" data-id="' + f.id + '"' + (features[f.id] ? " checked" : "") + "><span>" + esc(f.name) + "</span></label>";
  }).join("");
  return '<div class="page"><p class="kicker">AI機能①</p><h1>間取り提案</h1><p class="lede">見込み客の要望と、御社の商品特徴を掛け合わせて、戸建ての概念平面と外観を出します。</p>' + leadBar() +
    '<div class="layout-2"><aside class="card sticky noprint"><div class="field"><span>外観の方向</span><div class="seg">' +
    styleButton("wa-modern", "和モダン") + styleButton("simple", "シンプル") + styleButton("natural", "ナチュラル") +
    '</div></div><div class="field"><span>商品特徴（外すと、対応表と外観の引出線から外れます）</span><div class="checks">' + featureChecks + '</div></div><div class="field"><span>修正指示</span><textarea data-bind="note" placeholder="例：小屋裏へは階段のすぐ脇から">' + esc(state.draftPlan.note) + '</textarea></div><p class="hint">修正指示は、作成後に図面の注記へ載ります。</p><button type="button" class="btn" data-action="gen-plan"' + (state.busy ? " disabled" : "") + ">" + (saved ? "再作成" : "間取りと外観を作成") + '</button><p class="hint" style="margin-top:10px"><a href="#/plan/ito">伊藤様の作成例を見る</a></p></aside><div>' +
    (saved && state.busy !== "plan" ? '<div class="tabs noprint">' + tabButtons + '</div><div class="actions noprint" style="margin-bottom:10px"><button type="button" class="btn ghost small" data-action="png">PNGを保存</button><button type="button" class="btn ghost small" data-action="svg">SVGを保存</button><button type="button" class="btn ghost small" data-action="record" data-text="間取り提案をMAの活動履歴に記録">MAへ記録</button></div>' : "") +
    canvas + "</div></div></div>";
}

function styleButton(id, label) {
  return '<button type="button" data-action="style" data-value="' + id + '" class="' + (state.draftPlan.style === id ? "on" : "") + '">' + label + "</button>";
}

function matchTable(plan, features) {
  const rows = plan.match.map(function (item) {
    const feature = CLIENT.features.filter(function (f) { return f.id === item.featureId; })[0];
    const on = features[item.featureId] !== false;
    return "<tr><td>" + esc(item.wish) + "</td><td>" + (on ? esc(item.how) : "今回の作成では外しています") + "</td><td>" + (on && feature ? esc(feature.name) : "—") + (on && feature ? '<div class="caption">' + esc(feature.detail) + "</div>" : "") + "</td></tr>";
  }).join("");
  return '<table class="match"><thead><tr><th>要望</th><th>図面での反映</th><th>掛け合わせる商品特徴</th></tr></thead><tbody>' + rows + "</tbody></table>";
}

function fill(template, lead) {
  return String(template).split("{siteStatus}").join(lead.siteStatus).split("{budgetLabel}").join(lead.budgetLabel);
}

function talkPoints(lead) {
  const source = POINT_TEMPLATES[lead.stage] || POINT_TEMPLATES.untouched;
  const list = source.map(function (item) { return { h: item.h, p: fill(item.p, lead) }; });
  if (lead.talkExtra) list.splice(2, 0, lead.talkExtra);
  return list;
}

function roadmap(lead) {
  const current = STAGE_ORDER.indexOf(lead.stage);
  return STEPS.map(function (step) {
    const index = STAGE_ORDER.indexOf(step.id);
    let mark = "next";
    if (index < current) mark = "done";
    else if (index === current) mark = "now";
    return { when: step.when, title: step.title, detail: (lead.road && lead.road[step.id]) || step.detail, state: mark };
  });
}

function viewScenario() {
  const lead = currentLead();
  const saved = state.results.scenario[lead.id];
  const tone = state.scenarioTone;
  const mail = EMAILS[lead.id][tone];
  const steps = ["進捗と不足している情報を確認", "追客ノウハウと営業マニュアルを検索", "商品の想いで言い回しを合わせる", "道筋と文面を作成"];
  const tabs = [["road", "道筋"], ["email", "メール"], ["line", "LINE"], ["points", "商談の要点"]];
  let body = '<div class="empty-board"><div><strong>まだシナリオはありません</strong><p>作成すると、成約までの道筋、メール、LINE、電話と商談の要点を、いまの進捗に合わせて出します。</p></div></div>';
  if (state.busy === "scenario") body = '<div class="board">' + progressHtml(steps) + "</div>";
  else if (saved) body = scenarioBody(lead, mail);
  const cites = (CITES[lead.stage] || []).concat([CITES.brand]);
  return '<div class="page"><p class="kicker">AI機能②</p><h1>成約シナリオ</h1><p class="lede">問い合わせから成約までの道筋と、状況に合わせた文面、商談の要点を出します。御社のマニュアルは再学習せず、参照して言い回しに使います。</p>' + leadBar() +
    '<div class="layout-2"><aside class="card sticky noprint"><div class="field"><span>口調</span><div class="seg">' +
    toneButton("polite", "丁寧") + toneButton("warm", "親身") + toneButton("brief", "簡潔") +
    '</div></div><p class="hint">口調を変えると、作成済みの文面にすぐ反映されます。</p><div class="field"><span>参照する文書</span><ul class="wishes"><li>追客ノウハウ</li><li>営業マニュアル</li><li>商品の特徴・想い</li></ul></div><button type="button" class="btn" data-action="gen-scenario"' + (state.busy ? " disabled" : "") + ">" + (saved ? "再作成" : "シナリオを作成") + '</button><p class="hint" style="margin-top:10px"><a href="#/scenario/nakamura">中村様の作成例を見る</a></p></aside><div>' +
    (saved && state.busy !== "scenario" ? '<div class="tabs noprint">' + tabs.map(function (tab) { return '<button type="button" data-action="scenario-tab" data-value="' + tab[0] + '" class="' + (state.scenarioTab === tab[0] ? "on" : "") + '">' + tab[1] + "</button>"; }).join("") + "</div>" : "") +
    body + (saved && state.busy !== "scenario" ? citeHtml(cites) : "") + "</div></div></div>";
}

function toneButton(id, label) {
  return '<button type="button" data-action="tone" data-value="' + id + '" class="' + (state.scenarioTone === id ? "on" : "") + '">' + label + "</button>";
}

function scenarioBody(lead, mail) {
  if (state.scenarioTab === "email") {
    return '<div class="paper"><div class="mail-meta"><div><dt>宛先</dt><dd>' + esc(lead.email) + "</dd></div><div><dt>件名</dt><dd>" + esc(mail.subject) + '</dd></div></div><div class="letter" style="padding-top:16px">' + mail.body.split("\n").map(function (line) { return line ? "<p>" + esc(line) + "</p>" : ""; }).join("") + '</div><div class="actions noprint"><button type="button" class="btn ghost small" data-action="copy-mail">件名と本文をコピー</button><button type="button" class="btn ghost small" data-action="record" data-text="成約シナリオのメールを活動履歴に記録">MAへ記録</button></div></div>';
  }
  if (state.scenarioTab === "line") {
    const warn = lead.line ? "" : '<p class="warn">この見込み客はLINE未連携です。文面は作れますが、送信はメールを使ってください。</p>';
    const bubbles = mail.line.split("\n").filter(Boolean).map(function (line) { return '<div><span class="bubble">' + esc(line) + "</span></div>"; }).join("");
    return warn + '<div class="line-sheet">' + bubbles + '</div><div class="actions noprint" style="margin-top:12px"><button type="button" class="btn ghost small" data-action="copy-line">文面をコピー</button></div>';
  }
  if (state.scenarioTab === "points") {
    const items = talkPoints(lead).map(function (item, index) {
      return "<li><h3>" + (index + 1) + ". " + esc(item.h) + "</h3><p>" + esc(item.p) + "</p></li>";
    }).join("");
    return '<ol class="points">' + items + '</ol><div class="actions noprint" style="margin-top:12px"><button type="button" class="btn ghost small" data-action="copy-points">要点をコピー</button></div>';
  }
  const steps = roadmap(lead).map(function (step) {
    return '<li class="' + step.state + '"><div class="when">' + esc(step.when) + '</div><div class="rail"><div class="dot"></div></div><div class="body"><h3>' + esc(step.title) + "</h3><p>" + esc(step.detail) + "</p></div></li>";
  }).join("");
  return '<ol class="road">' + steps + "</ol>";
}

function citeHtml(list) {
  return '<div class="cites"><h2>参照した箇所</h2>' + list.map(function (item) {
    return "<article><h3>" + esc(item.doc) + " ／ " + esc(item.section) + "</h3><p>" + esc(item.quote) + "</p></article>";
  }).join("") + "</div>";
}

function cloneRow(r) {
  return {
    id: r.id, category: r.category, name: r.name, spec: r.spec, qty: r.qty, unit: r.unit,
    unitPrice: r.unitPrice, basis: r.basis, keep: !!r.keep, accepted: true, altApplied: false
  };
}

function buildDetailRows(lead, stage, series, grade) {
  const kitchenName = grade === "premium" ? "造作キッチン（プレミアム）" : grade === "rich" ? "造作キッチン（充実）" : "造作キッチン";
  const kitchenPrice = grade === "premium" ? 3200000 : grade === "rich" ? 2700000 : 2200000;
  const wallSpec = series === "hiraya" ? "平屋。軒を深くし、そとん壁" : "そとん壁。開口まわりは役物で納める";
  const rows = [
    line("temp", "仮設工事", "仮設・養生", "足場、仮設電気、仮設トイレ", 1, "式", 520000, "master", false),
    line("found", "基礎工事", "ベタ基礎", "ベタ基礎、立上り", 1, "式", 1680000, "master", false),
    line("wood", "木工事", "構造・大工", "木造軸組、大工手間", lead.tsubo, "坪", 280000, "master", false),
    line("roof", "屋根工事", "屋根", "ガルバリウム横葺き", 1, "式", 980000, "master", false),
    line("wall", "外壁工事", "外壁", wallSpec, 1, "式", 2100000, "master", true),
    line("insu", "断熱工事", "外張断熱", "外張断熱を標準", 1, "式", 1400000, "master", false),
    line("sash", "サッシ工事", "樹脂サッシ", "樹脂サッシ、Low-E複層", 1, "式", 1680000, "master", true),
    line("fit", "内部造作", "内部造作", "天井、床、造作", 1, "式", 1900000, "master", false),
    line("finish", "内装工事", "内装", "クロス、塗装", 1, "式", 1500000, "master", false),
    line("kitchen", "住宅設備", kitchenName, "LDKの寸法に合わせた造作", 1, "式", kitchenPrice, "master", true),
    line("bath", "住宅設備", "浴室・洗面", "浴室、洗面化粧台", 1, "式", 1450000, "master", false),
    line("elec", "電気設備", "電気", "配線、照明、コンセント", 1, "式", 920000, "master", false),
    line("plumb", "給排水", "給排水衛生", "給排水、給湯", 1, "式", 860000, "master", false),
    line("landscape", "外構工事", "外構", "アプローチまで。カーポートは別判断", 1, "式", 1480000, "master", true),
    line("overhead", "諸経費", "諸経費", "現場管理、一般管理", 1, "式", 1680000, "master", false)
  ];
  if (series === "duplex") {
    rows.push(line("kitchen2", "住宅設備", "子世帯キッチン", "二世帯のためキッチンを分ける", 1, "式", 1800000, "master", true));
    rows.push(line("bath2", "住宅設備", "子世帯浴室", "2階に浴室", 1, "式", 1200000, "master", false));
  }
  if (series === "hiraya") rows.push(line("court", "外部建具", "中庭まわり", "中庭に面する建具と排水", 1, "式", 780000, "master", false));
  const wishes = lead.wishes.join(" ");
  if (wishes.indexOf("小屋裏") !== -1) rows.push(line("ai-loft", "木工事", "小屋裏収納下地", "階段近くにハッチ。固定階段かは未確定", 1, "式", 320000, "ai", true));
  if (wishes.indexOf("間仕切り") !== -1 || wishes.indexOf("将来") !== -1) rows.push(line("ai-part", "内部造作", "将来間仕切り下地", "あとから分けられる下地", 1, "式", 180000, "ai", true));
  if (wishes.indexOf("バリア") !== -1 || wishes.indexOf("段差") !== -1) rows.push(line("ai-barrier", "内部造作", "段差解消・手すり下地", "常用の車いすは未確認。下地のみ", 1, "式", 240000, "ai", true));
  if (wishes.indexOf("中庭") !== -1) rows.push(line("ai-court", "外部建具", "中庭の視線", "明るさと視線を壁と建具で調整", 1, "式", 260000, "ai", true));
  if (wishes.indexOf("ワーク") !== -1 || wishes.indexOf("在宅") !== -1) rows.push(line("ai-work", "内部造作", "ワークスペース造作", "個室として造作。吹抜はかけない", 1, "式", 280000, "ai", true));
  if (wishes.indexOf("吹き抜け") !== -1 || wishes.indexOf("吹抜") !== -1) rows.push(line("ai-void", "木工事", "吹抜の補強・手すり", "LDKの上だけ。寝室にはかけない", 1, "式", 360000, "ai", true));
  if (wishes.indexOf("太陽光") !== -1) rows.push(line("solar", "電気設備", "太陽光発電", "南屋根に載せる前提。時期は確認", 1, "式", 1480000, "ai", true));
  if (wishes.indexOf("収納") !== -1) rows.push(line("ai-storage", "内部造作", "収納の追加", "納戸とWICを標準より厚くする", 1, "式", 420000, "ai", true));
  if (wishes.indexOf("玄関") !== -1) rows.push(line("ai-entry", "内部造作", "玄関分離の建具", "世帯で玄関を分ける建具", 1, "式", 240000, "ai", true));
  if (lead.project === "rebuild") {
    rows.push(line("demolition", "解体工事", "解体", stage === "final" ? "仮置き。当日、契約に含めるか決める" : "含め方は未決", 1, "式", stage === "final" ? 1800000 : null, "confirm", true));
  }
  rows.push(line("soil", "地盤改良", "地盤改良", stage === "final" ? "調査前の仮置き。精算対象" : "調査前のため未確定", 1, "式", stage === "final" ? 700000 : null, "confirm", true));
  return rows;
}

function line(id, category, name, spec, qty, unit, price, basis, keep) {
  return { id: id, category: category, name: name, spec: spec, qty: qty, unit: unit, unitPrice: price, basis: basis, keep: keep, accepted: true, altApplied: false };
}

function aggregate(detail) {
  const out = [];
  detail.forEach(function (r) {
    if (r.basis === "ai" || r.basis === "confirm" || r.keep) {
      const copy = cloneRow(r);
      if (r.basis === "master") copy.spec = "概算";
      out.push(copy);
      return;
    }
    let group = null;
    for (let i = 0; i < out.length; i++) {
      if (out[i].category === r.category && out[i].basis === "master" && String(out[i].id).indexOf("grp-") === 0) group = out[i];
    }
    const add = (r.unitPrice || 0) * (r.qty || 1);
    if (!group) {
      group = cloneRow(r);
      group.id = "grp-" + r.category;
      group.spec = "概算";
      group.unit = "式";
      group.qty = 1;
      group.unitPrice = add;
      out.push(group);
    } else group.unitPrice += add;
  });
  return out;
}

function scaleRows(rows, targetNet) {
  let current = 0;
  rows.forEach(function (r) {
    if (r.unitPrice == null) return;
    current += Number(r.unitPrice) * Number(r.qty || 1);
  });
  if (!current) return;
  const ratio = targetNet / current;
  rows.forEach(function (r) {
    if (r.unitPrice == null) return;
    r.unitPrice = Math.max(1000, Math.round((r.unitPrice * ratio) / 1000) * 1000);
  });
}

function coverValue(lead, key, series, grade) {
  if (key === "name") return lead.name;
  if (key === "site") return lead.address;
  if (key === "family") return lead.family;
  if (key === "budget") return yen(lead.buildingBudget);
  if (key === "area") return lead.tsubo + "坪（仮）";
  if (key === "structure") return CLIENT.structure + "／耐震等級3";
  if (key === "series") return SERIES[series];
  if (key === "grade") return GRADES[grade];
  return "";
}

function makeEstimate(lead, opt) {
  const stageK = { initial: 0.94, mid: 1.01, final: 1.06 }[opt.stage] || 1;
  const gradeK = { standard: 1, rich: 1.08, premium: 1.16 }[opt.grade] || 1;
  const targetNet = (lead.buildingBudget * stageK * gradeK) / 1.1;
  const detail = buildDetailRows(lead, opt.stage, opt.series, opt.grade);
  const rows = opt.stage === "initial" ? aggregate(detail) : detail.map(cloneRow);
  scaleRows(rows, targetNet);
  const cover = {};
  FIELD_DEFS.forEach(function (f) {
    cover[f.key] = opt.fields[f.key] ? coverValue(lead, f.key, opt.series, opt.grade) : "";
  });
  const letter = { initial: "A", mid: "B", final: "C" }[opt.stage];
  return {
    stage: opt.stage,
    grade: opt.grade,
    series: opt.series,
    fields: Object.assign({}, opt.fields),
    rows: rows,
    cover: cover,
    buildingBudget: lead.buildingBudget,
    number: "TL-ES-" + lead.code + "-" + letter,
    issued: TODAY,
    valid: plusDays(TODAY, 30),
    finance: { own: Math.round((lead.buildingBudget * 0.2) / 10000) * 10000, rate: 0.8, years: 35 }
  };
}

function rowAmount(r) {
  if (!r.accepted || r.unitPrice == null || r.unitPrice === "") return 0;
  const qty = Number(r.qty);
  const price = Number(r.unitPrice);
  if (Number.isNaN(qty) || Number.isNaN(price)) return 0;
  return qty * price;
}

function pmt(principal, years, annualPercent) {
  const n = Number(years) * 12;
  if (n <= 0 || principal <= 0) return 0;
  const r = (Number(annualPercent) / 100) / 12;
  if (!r) return principal / n;
  return principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
}

function totals(pack) {
  const net = pack.rows.reduce(function (sum, r) { return sum + rowAmount(r); }, 0);
  const tax = Math.round(net * 0.1);
  const gross = net + tax;
  const own = Number(pack.finance.own) || 0;
  const principal = Math.max(0, gross - own);
  return {
    net: net,
    tax: tax,
    gross: gross,
    diff: gross - pack.buildingBudget,
    principal: principal,
    monthly: pmt(principal, pack.finance.years, pack.finance.rate),
    blanks: pack.rows.filter(function (r) { return r.accepted && (r.unitPrice == null || r.unitPrice === ""); }).length
  };
}

function currentPack() {
  const all = state.results.estimate[state.leadId];
  if (!all) return null;
  return all[state.estimateStage] || null;
}

function basisLabel(basis) {
  if (basis === "ai") return "AI提案";
  if (basis === "confirm") return "要確認";
  return "単価マスタ";
}

function numVal(n) {
  if (n == null || n === "") return "";
  return Number(n).toLocaleString("ja-JP");
}

function observation(pack, lead) {
  const t = totals(pack);
  const parts = [];
  if (lead.budgetNote) parts.push(lead.budgetNote);
  if (t.diff > 50000) parts.push("税込は希望上限より" + man(t.diff) + "高くなっています。代替案の順で調整できます。");
  else if (t.diff < -50000) parts.push("税込は希望上限より" + man(Math.abs(t.diff)) + "低く、外構か設備に振れます。");
  else parts.push("税込は希望上限の近くです。");
  if (t.blanks) parts.push("単価未入力が" + t.blanks + "行あり、合計に入っていません。");
  parts.push("金額の正は単価マスタです。AIは、要望から補った仕様と、この説明だけを足しています。");
  return parts.join("");
}

function adviceAlts(pack) {
  const alts = [];
  function add(id, title, detail, ratio) {
    const found = pack.rows.filter(function (r) { return r.id === id && r.accepted && r.unitPrice && !r.altApplied; })[0];
    if (!found) return;
    const cut = Math.round((found.unitPrice * ratio) / 10000) * 10000;
    if (cut >= 10000) alts.push({ rowId: id, title: title, detail: detail, cut: cut });
  }
  add("wall", "外壁を窯業系サイディングに変更", "そとん壁をやめ、周期と金額の違いを説明して選んでもらいます。", 0.22);
  add("kitchen", "造作キッチンをセミオーダーに変更", "寸法の対応は残し、面材を規格に寄せます。", 0.18);
  add("landscape", "外構を二期に分ける", "今回はアプローチまで。カーポートは入居後にします。", 0.5);
  return alts;
}

function questionsFor(lead) {
  const wishes = lead.wishes.join(" ");
  const list = [{ t: "地盤調査はお済みですか。未了なら、地盤改良は仮置きのままです。" }];
  if (wishes.indexOf("小屋裏") !== -1) list.push({ t: "小屋裏へは固定階段ですか。天井の点検口ですか。" });
  if (wishes.indexOf("太陽光") !== -1) list.push({ t: "太陽光は着工時に載せますか。後載せの配管だけにしますか。" });
  if (wishes.indexOf("バリア") !== -1) list.push({ t: "車いすでの使用を想定しますか。将来の下地だけでよいですか。" });
  if (lead.archetype === "duplex") list.push({ t: "水道とガスのメーターは、世帯で分けますか。" });
  if (wishes.indexOf("中庭") !== -1) list.push({ t: "中庭は、明るさと外からの視線のどちらを優先しますか。" });
  if (wishes.indexOf("ワーク") !== -1 || wishes.indexOf("在宅") !== -1) list.push({ t: "仕事部屋は個室ですか。LDKの一角ですか。" });
  if (lead.project === "rebuild") list.push({ t: "解体は、今回の契約に含めますか。" });
  return list;
}

function stageDiffText(leadId) {
  const all = state.results.estimate[leadId] || {};
  const keys = ["initial", "mid", "final"].filter(function (key) { return all[key]; });
  if (keys.length < 2) return "";
  return keys.map(function (key) { return EST_STAGES[key] + " " + yen(totals(all[key]).gross); }).join(" → ");
}

function viewEstimate() {
  const lead = currentLead();
  if (state.estimateMode === "sheet" && currentPack()) return viewEstimateSheet(lead);
  return viewEstimateSetup(lead);
}

function viewEstimateSetup(lead) {
  const rec = recommended(lead);
  const help = {
    initial: "ヒアリング前の概算です。大項目にまとめ、未確定を残します。",
    mid: "プランの仮説に合わせた内訳です。",
    final: "数量と単価まで落とした、契約前の内訳です。手修正が前提です。"
  }[state.draftEstimate.stage];
  const stages = ["initial", "mid", "final"].map(function (key) {
    return '<button type="button" data-action="draft-stage" data-value="' + key + '" class="' + (state.draftEstimate.stage === key ? "on" : "") + '">' + EST_STAGES[key].replace("見積", "") + "</button>";
  }).join("");
  const fields = FIELD_DEFS.map(function (f) {
    const on = state.draftEstimate.fields[f.key] !== false;
    const value = on ? coverValue(lead, f.key, state.draftEstimate.series, state.draftEstimate.grade) : "転記しない";
    return "<tr><td><label class=\"check\"><input type=\"checkbox\" data-action=\"field\" data-key=\"" + f.key + "\"" + (on ? " checked" : "") + "></label></td><td>" + esc(f.label) + "</td><td>" + esc(f.source) + "</td><td>" + esc(value) + "</td></tr>";
  }).join("");
  const seriesOpts = Object.keys(SERIES).map(function (key) {
    return '<option value="' + key + '"' + (state.draftEstimate.series === key ? " selected" : "") + ">" + esc(SERIES[key]) + "</option>";
  }).join("");
  const gradeOpts = Object.keys(GRADES).map(function (key) {
    return '<option value="' + key + '"' + (state.draftEstimate.grade === key ? " selected" : "") + ">" + esc(GRADES[key]) + "</option>";
  }).join("");
  const packs = state.results.estimate[lead.id] || {};
  const openers = ["initial", "mid", "final"].filter(function (key) { return packs[key]; }).map(function (key) {
    return '<button type="button" class="btn ghost small" data-action="open-stage" data-value="' + key + '">' + EST_STAGES[key] + "を開く</button>";
  }).join("");
  return '<div class="page"><p class="kicker">AI機能③</p><h1>見積・積算</h1><p class="lede">金額の確定は、御社の見積の型と単価マスタ、MAからの転記で行います。AIは、要望から仕様を読み替えること、予算との差を言葉にすること、代替案と確認質問を出すことに使います。</p>' + leadBar() +
    '<div class="layout-2"><aside class="card noprint"><div class="field"><span>見積段階</span><div class="seg">' + stages + "</div></div>" +
    (state.draftEstimate.stage === rec.stage ? '<p class="pill now" style="margin-bottom:12px">この進捗には、' + EST_STAGES[rec.stage] + "が向いています</p>" : "") +
    '<p class="hint">' + help + '</p><div class="field"><span>商品シリーズ</span><select data-action="series">' + seriesOpts + '</select></div><div class="field"><span>仕様グレード</span><select data-action="grade">' + gradeOpts + '</select></div><button type="button" class="btn" data-action="gen-estimate"' + (state.busy ? " disabled" : "") + ">この内容で見積を作成</button>" +
    (openers ? '<div class="actions" style="margin-top:12px">' + openers + "</div>" : "") +
    '<p class="hint" style="margin-top:10px"><a href="#/estimate/watanabe">渡辺様の作成例を見る</a></p></aside><div><h2>出す前の転記</h2><p class="hint">チェックを外した項目は空欄で出力します。営業がその場で埋められます。</p><div class="table-wrap"><table class="data"><thead><tr><th>転記</th><th>項目</th><th>転記元</th><th>値</th></tr></thead><tbody>' + fields + "</tbody></table></div>" +
    (state.busy === "estimate" ? '<div class="board" style="margin-top:14px">' + progressHtml(["転記項目を表紙へ写す", "単価マスタから数量と単価を配置", "要望から仕様の補完を追加", "予算との差と代替案を作成"]) + "</div>" : "") +
    "</div></div></div>";
}

function viewEstimateSheet(lead) {
  const pack = currentPack();
  const t = totals(pack);
  const keys = ["initial", "mid", "final"];
  const all = state.results.estimate[lead.id] || {};
  const switcher = '<div class="actions noprint" style="margin-bottom:10px">' + keys.map(function (key) {
    if (!all[key]) return '<button type="button" class="btn ghost small" data-action="make-stage" data-value="' + key + '">' + EST_STAGES[key] + "を作成</button>";
    const on = state.estimateStage === key;
    return '<button type="button" class="btn small' + (on ? "" : " ghost") + '" data-action="open-stage" data-value="' + key + '">' + EST_STAGES[key] + "</button>";
  }).join("") + '<button type="button" class="btn ghost small" data-action="to-setup">条件を見直す</button><button type="button" class="btn ghost small" data-action="print">印刷</button><button type="button" class="btn ghost small" data-action="csv">CSVを書き出す</button><label class="btn ghost small" style="display:inline-flex;align-items:center">Excelを読み込む<input id="csvfile" data-action="import" type="file" accept=".csv,text/csv" hidden></label></div>';
  const tabs = [["cover", "表紙"], ["items", "内訳"], ["finance", "資金計画"]].map(function (tab) {
    return '<button type="button" data-action="est-tab" data-value="' + tab[0] + '" class="' + (state.estimateTab === tab[0] ? "on" : "") + '">' + tab[1] + "</button>";
  }).join("");
  let main = "";
  if (state.estimateTab === "cover") main = coverHtml(pack);
  else if (state.estimateTab === "finance") main = financeHtml(pack, t);
  else main = itemsHtml(pack, t);
  return '<div class="page wide"><p class="kicker">AI機能③ ／ ' + esc(pack.number) + '</p><h1>' + esc(EST_STAGES[pack.stage]) + '</h1><p class="lede">' + esc(lead.name) + ' 様。出力後の数字は、セルを直接直せます。根拠が「AI提案」の行は、合計から外せます。</p>' + leadBar() +
    '<div class="layout-est"><div>' + switcher + '<div class="tabs noprint">' + tabs + "</div>" + main + "</div>" + aiPanel(pack, lead) + "</div></div>";
}

function coverHtml(pack) {
  const rows = [["顧客名", "name"], ["建設地", "site"], ["家族構成", "family"], ["建物予算", "budget"], ["延床の目安", "area"], ["構造", "structure"], ["商品シリーズ", "series"], ["仕様グレード", "grade"]];
  return '<div class="cover"><h2>御見積書</h2><p class="who">' + esc(CLIENT.name) + '</p><table class="cover-table"><tr><th>見積番号</th><td style="padding:0 10px">' + esc(pack.number) + "</td></tr><tr><th>見積段階</th><td style=\"padding:0 10px\">" + esc(EST_STAGES[pack.stage]) + "</td></tr><tr><th>発行日</th><td style=\"padding:0 10px\">" + jpDate(pack.issued) + "</td></tr><tr><th>有効期限</th><td style=\"padding:0 10px\">" + jpDate(pack.valid) + "</td></tr>" +
    rows.map(function (pair) { return "<tr><th>" + pair[0] + '</th><td><input data-cover="' + pair[1] + '" value="' + esc(pack.cover[pair[1]] || "") + '"></td></tr>'; }).join("") +
    '<tr><th>税込合計</th><td style="padding:0 10px"><strong data-total="gross">' + yen(totals(pack).gross) + '</strong></td></tr></table><p class="caption">転記した値は、この表でそのまま直せます。空欄は、作成前に転記しないと指定した項目です。本紙は提案用の試算で、契約見積ではありません。</p><div class="actions noprint" style="margin-top:12px"><button type="button" class="btn ghost small" data-action="retranscribe">チェック中の項目を転記し直す</button></div></div>';
}

function itemsHtml(pack, t) {
  const head = "<tr><th class=\"rn\"></th><th>工事区分</th><th>名称</th><th>仕様・摘要</th><th>数量</th><th>単位</th><th>単価</th><th>金額</th><th>根拠</th></tr>";
  const body = pack.rows.map(function (r, index) {
    const n = index + 1;
    const amount = r.unitPrice == null ? "" : Math.round(rowAmount(r));
    const check = r.basis === "ai" ? '<label class="check" style="margin:0"><input type="checkbox" data-action="accept" data-id="' + esc(r.id) + '"' + (r.accepted ? " checked" : "") + "></label> " : "";
    return '<tr style="' + (r.accepted ? "" : "opacity:.45") + '"><td class="rn">' + n + '<button type="button" data-action="del-row" data-id="' + esc(r.id) + '" title="この行を削除">×</button></td>' +
      cell(r, "category", "A" + n, false) + cell(r, "name", "B" + n, false) + cell(r, "spec", "C" + n, false) +
      cell(r, "qty", "D" + n, true) + cell(r, "unit", "E" + n, false) + cell(r, "unitPrice", "F" + n, true) +
      '<td><input class="num" data-row="' + esc(r.id) + '" data-field="amount" data-amount="' + esc(r.id) + '" data-addr="G' + n + '" data-raw="' + esc(amount) + '" value="' + esc(numVal(amount)) + '"></td>' +
      '<td class="basis' + (r.basis === "ai" ? " ai" : "") + '">' + check + basisLabel(r.basis) + "</td></tr>";
  }).join("");
  const diffClass = t.diff > 50000 ? "over" : t.diff < -50000 ? "under" : "";
  return '<div class="sheetbox"><div class="formula"><b>fx</b><span id="formula">' + esc(state.cellLabel) + '</span></div><div class="sheet-scroll"><table class="xl"><thead>' + head + "</thead><tbody>" + body + '</tbody></table></div></div><div class="actions noprint" style="margin-top:8px"><button type="button" class="btn ghost small" data-action="add-row">空行を追加</button></div><div class="totals"><div><span>税抜</span><strong data-total="net">' + yen(t.net) + '</strong></div><div><span>消費税</span><strong data-total="tax">' + yen(t.tax) + '</strong></div><div><span>税込</span><strong data-total="gross">' + yen(t.gross) + '</strong></div><div id="diff-box" class="' + diffClass + '"><span>希望上限との差</span><strong data-total="diff">' + diffText(t) + '</strong></div></div><p class="caption" data-total="blanks">' + (t.blanks ? "単価未入力 " + t.blanks + "行は合計に入っていません。" : "未入力の単価はありません。") + " 火災保険、登記、引越しは含みません。</p>";
}

function cell(r, field, addr, numeric) {
  const value = numeric ? numVal(r[field]) : r[field];
  const raw = numeric ? (r[field] == null ? "" : r[field]) : "";
  return '<td><input ' + (numeric ? 'class="num" data-raw="' + esc(raw) + '" ' : "") + 'data-row="' + esc(r.id) + '" data-field="' + field + '" data-addr="' + addr + '" value="' + esc(value == null ? "" : value) + '"></td>';
}

function diffText(t) {
  if (Math.abs(t.diff) < 5000) return "希望上限と同じくらい";
  return "希望より " + man(Math.abs(t.diff)) + (t.diff > 0 ? " 高い" : " 低い");
}

function financeHtml(pack, t) {
  return '<div class="cover"><h2 style="letter-spacing:.18em">資金計画</h2><p class="who">金融機関の審査ではありません。月額は元利均等の概算です。</p><table class="cover-table"><tr><th>工事費 税抜</th><td style="padding:0 10px" data-total="net">' + yen(t.net) + '</td></tr><tr><th>消費税</th><td style="padding:0 10px" data-total="tax">' + yen(t.tax) + '</td></tr><tr><th>税込</th><td style="padding:0 10px"><strong data-total="gross">' + yen(t.gross) + '</strong></td></tr><tr><th>希望上限（税込）</th><td style="padding:0 10px">' + yen(pack.buildingBudget) + '</td></tr><tr><th>自己資金</th><td><input class="num" data-finance="own" data-raw="' + pack.finance.own + '" value="' + Number(pack.finance.own).toLocaleString("ja-JP") + '"></td></tr><tr><th>借入元金</th><td style="padding:0 10px" data-total="principal">' + yen(Math.round(t.principal)) + '</td></tr><tr><th>金利（年・%）</th><td><input class="num" data-finance="rate" data-raw="' + pack.finance.rate + '" value="' + pack.finance.rate + '"></td></tr><tr><th>年数</th><td><input class="num" data-finance="years" data-raw="' + pack.finance.years + '" value="' + pack.finance.years + '"></td></tr><tr><th>月額概算</th><td style="padding:0 10px"><strong data-total="monthly">' + yen(Math.round(t.monthly)) + "</strong></td></tr></table></div>";
}

function aiPanel(pack, lead) {
  const alts = adviceAlts(pack);
  const questions = questionsFor(lead);
  const diff = stageDiffText(lead.id);
  return '<aside class="card sticky noprint"><p class="num">AIが担う範囲</p><h3 style="margin:4px 0 8px">仕様・説明・代替</h3><p class="obs">' + esc(observation(pack, lead)) + '</p><p class="hint">数量と単価の確定は単価マスタです。提案を金額に反映したあとも、セルは手で直せます。</p><p class="hint">' + (diff ? "段階の比較：" + esc(diff) : "別の段階を作ると、初期・中期・最終を並べられます。") + "</p><div class=\"ai-block\"><h3>代替案</h3>" +
    (alts.length ? alts.map(function (alt) {
      return '<div class="alt"><strong>' + esc(alt.title) + "</strong><p>" + esc(alt.detail) + "</p><p>目安 " + man(alt.cut) + ' 減</p><button type="button" class="btn ghost small" data-action="apply-alt" data-id="' + esc(alt.rowId) + '" data-cut="' + alt.cut + '">数字に反映</button></div>';
    }).join("") : "<p>反映できる代替案は、いまありません。</p>") +
    '</div><div class="ai-block"><h3>確認しておきたいこと</h3>' + questions.map(function (q) {
      return '<div class="q"><p>' + esc(q.t) + '</p><button type="button" class="btn ghost small" data-action="memo" data-text="' + esc(q.t) + '">メモに残す</button></div>';
    }).join("") + '</div><div class="ai-block"><h3>参照</h3><p>見積単価マスタ。説明の順は営業マニュアル。</p></div></aside>';
}

function paintTotals(pack) {
  const t = totals(pack);
  const map = { net: yen(t.net), tax: yen(t.tax), gross: yen(t.gross), principal: yen(Math.round(t.principal)), monthly: yen(Math.round(t.monthly)), diff: diffText(t) };
  Object.keys(map).forEach(function (key) {
    document.querySelectorAll('[data-total="' + key + '"]').forEach(function (el) { el.textContent = map[key]; });
  });
  const box = document.getElementById("diff-box");
  if (box) {
    box.classList.toggle("over", t.diff > 50000);
    box.classList.toggle("under", t.diff < -50000);
  }
  const blanks = document.querySelector('[data-total="blanks"]');
  if (blanks) blanks.textContent = (t.blanks ? "単価未入力 " + t.blanks + "行は合計に入っていません。" : "未入力の単価はありません。") + " 火災保険、登記、引越しは含みません。";
}

function viewKnowledge() {
  const doc = DOCS.filter(function (item) { return item.id === state.docId; })[0] || DOCS[0];
  const tabs = '<div class="tabs"><button type="button" data-action="know-tab" data-value="docs" class="' + (state.knowTab === "docs" ? "on" : "") + '">文書</button><button type="button" data-action="know-tab" data-value="yaml" class="' + (state.knowTab === "yaml" ? "on" : "") + '">コンテナ定義</button></div>';
  let body = "";
  if (state.knowTab === "yaml") {
    body = '<p class="lede">生成時に参照するデータを置く定義です。モデルの再学習はしません。文書を差し替えると、次の生成から参照先が変わります。</p><div class="actions noprint" style="margin:12px 0"><button type="button" class="btn ghost small" data-action="copy-yaml">定義をコピー</button></div><pre class="yaml">' + esc(YAML) + "</pre>";
  } else {
    const buttons = DOCS.map(function (item) {
      return '<button type="button" class="docbtn' + (item.id === doc.id ? " on" : "") + '" data-action="doc" data-id="' + item.id + '"><b>' + esc(item.title) + "</b><span>" + esc(item.owner) + " ／ " + esc(item.updated) + "</span></button>";
    }).join("") + state.localDocs.map(function (item) {
      return '<div class="docbtn"><b>' + esc(item.name) + "</b><span>このブラウザ内だけ／未送信／" + Math.ceil(item.size / 1024) + "KB</span></div>";
    }).join("");
    body = '<div class="docs"><div><div class="noprint">' + buttons + '</div><label class="drop" style="display:block;margin-top:8px">文書を追加（この画面の中だけ。サーバへは送りません）<input id="docfile" type="file" data-action="add-doc" hidden></label></div><div><p class="pill">' + esc(doc.file) + '</p><h2 style="margin-top:10px">' + esc(doc.title) + '</h2><p class="lede">' + esc(doc.summary) + '</p><p class="caption">使う機能：' + esc(doc.agents.join("、")) + "</p>" + doc.chunks.map(function (chunk) {
      return '<article class="chunk"><h3>' + esc(chunk.h) + "</h3><p>" + esc(chunk.p) + "</p></article>";
    }).join("") + '<p class="caption">顧客の電話番号や、氏名の入った見積書は、参照データに混ぜません。</p></div></div>';
  }
  return '<div class="page"><p class="kicker">付随</p><h1>ナレッジ</h1><p class="lede">追客のノウハウ、御社の営業マニュアル、商品の想い、単価マスタを、生成のときに参照します。</p>' + tabs + body + "</div>";
}

function viewConnect() {
  const lead = currentLead();
  const maskedPhone = state.maskPii ? "***" : lead.phone;
  const maskedMail = state.maskPii ? "***" : lead.email;
  const sample = {
    agent: state.payloadAgent,
    model: "existing-llm",
    train: false,
    clientId: "aoba-juken",
    lead: { id: "ld_" + lead.code, wishes: lead.wishes, buildingBudgetYen: lead.buildingBudget, city: lead.address, phone: maskedPhone, email: maskedMail },
    productFeatures: CLIENT.features.map(function (f) { return f.name; }),
    containers: ["platform-followup", "aoba-manual", "aoba-brand", "aoba-price"]
  };
  return '<div class="page"><p class="kicker">MAと既存LLM</p><h1>連携設定</h1><p class="lede">MAから要望・進捗・転記項目を受け取り、プロンプトと参照断片を既存のLLMへ送ります。戻ってきた文章と根拠を、図面・見積・活動履歴としてMAへ返します。</p><ul class="flow"><li><strong>1. MA</strong>見込み客、進捗、転記項目</li><li><strong>2. ワークスペース</strong>商品特徴と参照断片を足す</li><li><strong>3. 既存LLM</strong>学習はしない。生成だけ</li><li><strong>4. MA</strong>図面、文面、見積、活動履歴</li></ul><div class="kv" style="margin-top:18px"><dt>接続</dt><dd>デモ接続（APIキーはマスク）</dd><dt>エンドポイント</dt><dd>https://ma.example.townlife/api</dd><dt>LLM</dt><dd>' + esc(state.llm) + '</dd><dt>再学習</dt><dd>しない</dd><dt>個人情報</dt><dd><label class="check"><input type="checkbox" data-action="mask"' + (state.maskPii ? " checked" : "") + "><span>電話番号とメールをマスクして送る</span></label></dd></div>" +
    '<div class="field" style="margin-top:18px;max-width:360px"><span>サンプルの送信内容</span><select data-action="payload-agent"><option value="floorplan"' + (state.payloadAgent === "floorplan" ? " selected" : "") + '>間取り提案</option><option value="scenario"' + (state.payloadAgent === "scenario" ? " selected" : "") + '>成約シナリオ</option><option value="estimate"' + (state.payloadAgent === "estimate" ? " selected" : "") + ">見積・積算</option></select></div><pre class=\"payload\">" + esc(JSON.stringify(sample, null, 2)) + "</pre></div>";
}

function mmLabel(px, ppm) {
  return (Math.round((px / ppm) * 1000 / 10) * 10).toLocaleString("ja-JP");
}

function planSvg(lead, floorKey, note) {
  const plan = PLANS[lead.id];
  const floor = plan.floors[floorKey];
  const shell = floor.shell;
  let body = '<rect width="1040" height="700" fill="#ffffff"/>';
  if (floor.site) {
    body += '<rect x="' + floor.site.x + '" y="' + floor.site.y + '" width="' + floor.site.w + '" height="' + floor.site.h + '" fill="none" stroke="#b7b7b7" stroke-dasharray="5 4"/>';
    body += '<text x="' + (floor.site.x + 8) + '" y="' + (floor.site.y + 18) + '" font-size="13" fill="#667084">' + esc(floor.site.label) + "</text>";
  }
  const dimY = shell.y - 18;
  body += '<line x1="' + shell.x + '" y1="' + dimY + '" x2="' + (shell.x + shell.w) + '" y2="' + dimY + '" stroke="#1a1a1a"/>';
  body += '<text x="' + (shell.x + shell.w / 2) + '" y="' + (dimY - 6) + '" text-anchor="middle" font-size="13">' + mmLabel(shell.w, plan.ppm) + "</text>";
  floor.rooms.forEach(function (room) {
    const fill = room.kind === "ldk" ? "#f7f9fc" : room.kind === "wet" ? "#f3f6fb" : room.kind === "court" ? "#f2f6f4" : room.kind === "void" ? "#f5f7fa" : "#ffffff";
    body += '<rect x="' + room.x + '" y="' + room.y + '" width="' + room.w + '" height="' + room.h + '" fill="' + fill + '"/>';
  });
  body += '<rect x="' + shell.x + '" y="' + shell.y + '" width="' + shell.w + '" height="' + shell.h + '" fill="none" stroke="#1a1a1a" stroke-width="3.5"/>';
  floor.rooms.forEach(function (room) {
    const dash = room.kind === "court" || room.kind === "void" ? ' stroke-dasharray="4 3"' : "";
    body += '<rect x="' + room.x + '" y="' + room.y + '" width="' + room.w + '" height="' + room.h + '" fill="none" stroke="#1a1a1a" stroke-width="1.3"' + dash + "/>";
    if (room.zone === "parent") body += '<rect x="' + (room.x + 2) + '" y="' + (room.y + 2) + '" width="3" height="' + (room.h - 4) + '" fill="#1b4f72"/>';
    if (room.zone === "child") body += '<rect x="' + (room.x + 2) + '" y="' + (room.y + 2) + '" width="3" height="' + (room.h - 4) + '" fill="#8aa0b8"/>';
    body += roomMarks(room);
    (room.windows || []).forEach(function (w) { body += windowMark(room, w); });
    (room.doors || []).forEach(function (d) { body += doorMark(room, d); });
    body += roomLabel(room);
  });
  if (floor.south) body += '<text x="' + (shell.x + shell.w / 2) + '" y="' + (shell.y + shell.h + 28) + '" text-anchor="middle" font-size="14">' + esc(floor.south) + "</text>";
  body += northArrow(930, 78);
  if (note) body += noteCloud(790, 130, note);
  body += titleBlock(790, 470, [CLIENT.name, lead.name + " 様 邸", floor.title, jpDate(TODAY), "プレゼン用。申請図ではありません"]);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 700" font-family="Yu Gothic UI, Yu Gothic, Meiryo, sans-serif">' + body + "</svg>";
}

function roomLabel(room) {
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;
  const size = room.h < 78 ? 13 : 15;
  let text = '<text x="' + cx + '" y="' + (cy - (room.size ? 8 : 0)) + '" text-anchor="middle" font-size="' + size + '" fill="#14181f">' + esc(room.name) + "</text>";
  if (room.size && room.h >= 70) text += '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="13" fill="#5c6573">' + esc(room.size) + "</text>";
  if (room.note && room.h > 100) text += '<text x="' + cx + '" y="' + (cy + 32) + '" text-anchor="middle" font-size="12" fill="#1b4f72">' + esc(room.note) + "</text>";
  return text;
}

function roomMarks(room) {
  if (room.mark === "stair") {
    let s = "";
    const x = room.x + 12;
    const y = room.y + 14;
    const w = room.w - 24;
    const h = room.h - 28;
    s += '<line x1="' + x + '" y1="' + (y + h) + '" x2="' + (x + w) + '" y2="' + y + '" stroke="#b5b5b5"/>';
    for (let i = 1; i < 5; i++) {
      const yy = y + (h / 5) * i;
      s += '<line x1="' + x + '" y1="' + yy + '" x2="' + (x + w) + '" y2="' + yy + '" stroke="#d0d0d0"/>';
    }
    return s;
  }
  if (room.mark === "tatami") {
    const y1 = room.y + room.h * 0.38;
    const y2 = room.y + room.h * 0.62;
    return '<line x1="' + (room.x + 10) + '" y1="' + y1 + '" x2="' + (room.x + room.w - 10) + '" y2="' + y1 + '" stroke="#d5d5d5"/><line x1="' + (room.x + 10) + '" y1="' + y2 + '" x2="' + (room.x + room.w - 10) + '" y2="' + y2 + '" stroke="#d5d5d5"/>';
  }
  if (room.mark === "kitchen") {
    const w = Math.min(28, room.w * 0.18);
    const x = room.x + 8;
    const y = room.y + 8;
    const h = Math.max(40, room.h - 16);
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="#b0b0b0"/><circle cx="' + (x + w / 2) + '" cy="' + (y + 16) + '" r="3.5" fill="none" stroke="#b0b0b0"/><circle cx="' + (x + w / 2) + '" cy="' + (y + 32) + '" r="3.5" fill="none" stroke="#b0b0b0"/>';
  }
  if (room.mark === "bath") {
    return '<ellipse cx="' + (room.x + room.w * 0.62) + '" cy="' + (room.y + room.h * 0.58) + '" rx="' + Math.min(26, room.w * 0.22) + '" ry="' + Math.min(16, room.h * 0.22) + '" fill="none" stroke="#b0b0b0"/>';
  }
  if (room.mark === "bed") {
    const w = Math.min(64, room.w * 0.46);
    const h = Math.min(40, room.h * 0.28);
    const x = room.x + room.w - w - 8;
    const y = room.y + 8;
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="#c8c8c8"/><line x1="' + x + '" y1="' + (y + 10) + '" x2="' + (x + w) + '" y2="' + (y + 10) + '" stroke="#c8c8c8"/>';
  }
  if (room.mark === "hatch") {
    const x = room.x + room.w / 2 - 14;
    const y = room.y + 14;
    return '<rect x="' + x + '" y="' + y + '" width="28" height="28" fill="none" stroke="#1b4f72" stroke-dasharray="3 2"/>';
  }
  return "";
}

function sideSeg(room, side, at, len) {
  if (side === "n" || side === "s") {
    return { x: room.x + at * room.w - len / 2, y: side === "n" ? room.y : room.y + room.h, len: len, horiz: true, side: side };
  }
  return { x: side === "w" ? room.x : room.x + room.w, y: room.y + at * room.h - len / 2, len: len, horiz: false, side: side };
}

function windowMark(room, win) {
  const g = sideSeg(room, win.side, win.at, win.len || 64);
  let s = "";
  for (let i = 1; i <= 3; i++) {
    const off = i * 3;
    if (g.horiz) {
      const y = g.y + (g.side === "s" ? off : -off);
      s += '<line x1="' + g.x + '" y1="' + y + '" x2="' + (g.x + g.len) + '" y2="' + y + '" stroke="#1a1a1a" stroke-width="0.8"/>';
    } else {
      const x = g.x + (g.side === "e" ? off : -off);
      s += '<line x1="' + x + '" y1="' + g.y + '" x2="' + x + '" y2="' + (g.y + g.len) + '" stroke="#1a1a1a" stroke-width="0.8"/>';
    }
  }
  return s;
}

function doorMark(room, door) {
  const g = sideSeg(room, door.side, door.at, 34);
  if (g.horiz) {
    const inward = g.side === "s" ? -1 : 1;
    const y2 = g.y + inward * 34;
    return '<rect x="' + g.x + '" y="' + (g.y - 4) + '" width="34" height="8" fill="#ffffff"/><line x1="' + g.x + '" y1="' + g.y + '" x2="' + g.x + '" y2="' + y2 + '" stroke="#1a1a1a"/><path d="M ' + g.x + " " + y2 + " A 34 34 0 0 1 " + (g.x + 34) + " " + g.y + '" fill="none" stroke="#9a9a9a"/>';
  }
  const inward = g.side === "e" ? -1 : 1;
  const x2 = g.x + inward * 34;
  return '<rect x="' + (g.x - 4) + '" y="' + g.y + '" width="8" height="34" fill="#ffffff"/><line x1="' + g.x + '" y1="' + g.y + '" x2="' + x2 + '" y2="' + g.y + '" stroke="#1a1a1a"/><path d="M ' + x2 + " " + g.y + " A 34 34 0 0 1 " + g.x + " " + (g.y + 34) + '" fill="none" stroke="#9a9a9a"/>';
}

function northArrow(x, y) {
  return '<g><circle cx="' + x + '" cy="' + y + '" r="16" fill="#ffffff" stroke="#1a1a1a"/><polygon points="' + x + "," + (y - 11) + " " + (x + 4) + "," + (y + 3) + " " + x + "," + (y - 1) + " " + (x - 4) + "," + (y + 3) + '" fill="#1a1a1a"/><text x="' + x + '" y="' + (y - 22) + '" text-anchor="middle" font-size="12">北</text></g>';
}

function titleBlock(x, y, lines) {
  const h = lines.length * 20 + 16;
  let block = '<rect x="' + x + '" y="' + y + '" width="220" height="' + h + '" fill="#ffffff" stroke="#1a1a1a"/>';
  lines.forEach(function (lineText, index) {
    block += '<text x="' + (x + 10) + '" y="' + (y + 20 + index * 20) + '" font-size="13">' + esc(lineText) + "</text>";
  });
  return block;
}

function noteLines(note) {
  const clean = String(note).replace(/\s+/g, "");
  if (clean.length <= 22) return [clean, ""];
  const comma = clean.indexOf("、");
  if (comma >= 8 && comma <= 24) {
    const rest = clean.slice(comma + 1);
    return [clean.slice(0, comma + 1), rest.length > 22 ? rest.slice(0, 21) + "…" : rest];
  }
  const second = clean.slice(18, 36);
  return [clean.slice(0, 18), clean.length > 36 ? clean.slice(18, 35) + "…" : second];
}

function noteCloud(x, y, note) {
  const parts = noteLines(note);
  const a = parts[0];
  const b = parts[1];
  const h = b ? 76 : 56;
  return '<g><rect x="' + x + '" y="' + y + '" width="220" height="' + h + '" fill="#ffffff" stroke="#1b4f72"/><text x="' + (x + 10) + '" y="' + (y + 18) + '" font-size="12" fill="#1b4f72">修正の反映</text><text x="' + (x + 10) + '" y="' + (y + 38) + '" font-size="13">' + esc(a) + "</text>" + (b ? '<text x="' + (x + 10) + '" y="' + (y + 56) + '" font-size="13">' + esc(b) + "</text>" : "") + "</g>";
}

function elevationSvg(lead, styleId, features, note) {
  const style = STYLES[styleId] || STYLES["wa-modern"];
  const one = lead.floors === 1;
  const x = 210;
  const w = 460;
  const h = one ? 200 : 270;
  const y = one ? 250 : 190;
  const roofH = styleId === "simple" ? 46 : styleId === "natural" ? 92 : 74;
  const eaves = styleId === "simple" ? 8 : 24;
  const left = x - eaves;
  const right = x + w + eaves;
  const peakX = x + w / 2;
  const peakY = y - roofH;
  let body = '<rect width="1040" height="640" fill="#ffffff"/>';
  body += '<line x1="70" y1="' + (y + h) + '" x2="760" y2="' + (y + h) + '" stroke="#1a1a1a" stroke-width="1.3"/>';
  body += '<line x1="130" y1="' + (y + h) + '" x2="130" y2="' + (y + h - 64) + '" stroke="#1a1a1a"/><circle cx="130" cy="' + (y + h - 90) + '" r="26" fill="#ffffff" stroke="#1a1a1a"/>';
  body += '<polygon points="' + left + "," + y + " " + peakX + "," + peakY + " " + right + "," + y + '" fill="' + style.roofFill + '" stroke="#1a1a1a" stroke-width="1.5"/>';
  body += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + style.wallFill + '" stroke="#1a1a1a" stroke-width="1.8"/>';
  if (!one) body += '<line x1="' + x + '" y1="' + (y + h * 0.48) + '" x2="' + (x + w) + '" y2="' + (y + h * 0.48) + '" stroke="#1a1a1a"/>';
  if (lead.wishes.join("").indexOf("太陽光") !== -1) {
    body += '<g stroke="#1a1a1a" fill="#fbfbfb"><rect x="' + (peakX - 70) + '" y="' + (peakY + 28) + '" width="64" height="32"/><rect x="' + (peakX + 4) + '" y="' + (peakY + 36) + '" width="64" height="32"/></g>';
    body += '<text x="' + (peakX - 70) + '" y="' + (peakY + 20) + '" font-size="11">太陽光</text>';
  }
  const doors = lead.archetype === "duplex" ? [x + 36, x + w - 86] : [x + 48];
  doors.forEach(function (dx) {
    body += '<rect x="' + dx + '" y="' + (y + h - 92) + '" width="42" height="92" fill="#ffffff" stroke="#1a1a1a"/>';
  });
  const row1 = one ? [x + 160, x + 280] : [x + 150, x + 270];
  row1.forEach(function (wx) { body += winRect(wx, one ? y + 48 : y + h * 0.58, 72, 58); });
  if (!one) [x + 120, x + 230, x + 340].forEach(function (wx) { body += winRect(wx, y + 22, 64, 50); });
  if (styleId === "wa-modern") {
    const lx = x + w - 58;
    const ly = y + 18;
    const lh = one ? 70 : 100;
    body += '<rect x="' + lx + '" y="' + ly + '" width="36" height="' + lh + '" fill="none" stroke="#1a1a1a"/>';
    for (let i = 1; i < 4; i++) body += '<line x1="' + (lx + i * 9) + '" y1="' + ly + '" x2="' + (lx + i * 9) + '" y2="' + (ly + lh) + '" stroke="#1a1a1a" stroke-width="0.6"/>';
  }
  const calls = [];
  if (features.insulation) calls.push("外張断熱");
  if (features.sash) calls.push("樹脂サッシ");
  calls.push(style.wall);
  if (lead.archetype === "duplex") calls.push("玄関が二つ");
  calls.slice(0, 4).forEach(function (call, index) {
    const cy = 86 + index * 32;
    body += '<text x="790" y="' + cy + '" font-size="12">' + esc(call) + "</text>";
  });
  body += '<text x="' + (x + w / 2) + '" y="' + (y + h + 32) + '" text-anchor="middle" font-size="13">' + (one ? "南立面（平屋）" : "南立面") + "・" + esc(style.name) + "</text>";
  body += '<text x="' + x + '" y="' + (y + h + 54) + '" font-size="12" fill="#5c6370">外壁 ' + esc(style.wall) + " ／ 屋根 " + esc(style.roof) + " ／ " + esc(style.accent) + "</text>";
  if (note) body += noteCloud(790, 230, note);
  body += titleBlock(790, 470, [CLIENT.name, lead.name + " 様 邸", "南立面 概念図", jpDate(TODAY), "プレゼン用。申請図ではありません"]);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 640" font-family="Yu Gothic UI, Yu Gothic, Meiryo, sans-serif">' + body + "</svg>";
}

function winRect(x, y, w, h) {
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#ffffff" stroke="#1a1a1a"/><line x1="' + (x + w / 2) + '" y1="' + y + '" x2="' + (x + w / 2) + '" y2="' + (y + h) + '" stroke="#1a1a1a" stroke-width="0.7"/><line x1="' + x + '" y1="' + (y + h / 2) + '" x2="' + (x + w) + '" y2="' + (y + h / 2) + '" stroke="#1a1a1a" stroke-width="0.7"/>';
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function exportCsv(pack, lead) {
  const header = ["工事区分", "名称", "仕様・摘要", "数量", "単位", "単価", "金額", "根拠"];
  const lines = [header.join(",")];
  pack.rows.forEach(function (r) {
    if (!r.accepted) return;
    const amount = r.unitPrice == null ? "" : Math.round(rowAmount(r));
    lines.push([r.category, r.name, r.spec, r.qty, r.unit, r.unitPrice == null ? "" : r.unitPrice, amount, basisLabel(r.basis)].map(csvEscape).join(","));
  });
  const t = totals(pack);
  lines.push(["", "", "", "", "", "税抜", t.net, ""].map(csvEscape).join(","));
  lines.push(["", "", "", "", "", "消費税", t.tax, ""].map(csvEscape).join(","));
  lines.push(["", "", "", "", "", "税込", t.gross, ""].map(csvEscape).join(","));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "見積_" + lead.name.replace(/\s/g, "") + "_" + EST_STAGES[pack.stage] + ".csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast("CSVを書き出しました。Excelで開けます");
}

function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { cur += '"'; i++; }
        else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (ch !== "\r") cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

function importCsv(file, pack) {
  const reader = new FileReader();
  reader.onload = function () {
    const table = parseCsv(reader.result || "");
    if (!table.length) { toast("読み取れませんでした"); return; }
    const head = table[0].map(function (cell) { return cell.trim(); });
    const at = function (name) { return head.indexOf(name); };
    const rows = [];
    for (let i = 1; i < table.length; i++) {
      const cols = table[i];
      const price = cols[at("単価")] || "";
      if (price === "税抜" || price === "消費税" || price === "税込") continue;
      const name = cols[at("名称")] || "";
      const category = cols[at("工事区分")] || "";
      if (!name && !category) continue;
      const rawPrice = String(price).replace(/,/g, "");
      rows.push({
        id: "imp" + i,
        category: category,
        name: name,
        spec: cols[at("仕様・摘要")] || "",
        qty: Number(String(cols[at("数量")] || "1").replace(/,/g, "")) || 1,
        unit: cols[at("単位")] || "式",
        unitPrice: rawPrice === "" ? null : Number(rawPrice),
        basis: "master",
        keep: true,
        accepted: true,
        altApplied: false
      });
    }
    if (!rows.length) { toast("行が見つかりませんでした"); return; }
    pack.rows = rows;
    renderMain();
    toast("Excel（CSV）から内訳を読み込みました");
  };
  reader.readAsText(file, "utf-8");
}

function downloadSvg() {
  const svg = document.querySelector("#drawing svg");
  if (!svg) return;
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "図面_" + currentLead().name.replace(/\s/g, "") + ".svg";
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast("SVGを保存しました");
}

function downloadPng() {
  const svg = document.querySelector("#drawing svg");
  if (!svg) return;
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
  const img = new Image();
  img.onload = function () {
    const canvas = document.createElement("canvas");
    canvas.width = 2080;
    canvas.height = Math.round(2080 * (img.height / img.width));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(function (blob) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "図面_" + currentLead().name.replace(/\s/g, "") + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast("PNGを保存しました");
    });
  };
  img.onerror = function () { toast("PNGにできませんでした。SVGをご利用ください"); };
  img.src = url;
}

function onClick(event) {
  const row = event.target.closest("[data-href]");
  if (row && !event.target.closest("a,button,input,select,label")) {
    location.hash = row.getAttribute("data-href");
    return;
  }
  const el = event.target.closest("[data-action]");
  if (!el || el.tagName === "INPUT" || el.tagName === "SELECT") return;
  const act = el.getAttribute("data-action");
  if (act === "style") {
    state.draftPlan.style = el.getAttribute("data-value");
    if (state.results.plan[state.leadId]) state.results.plan[state.leadId].style = state.draftPlan.style;
    renderMain();
  } else if (act === "tone") {
    state.scenarioTone = el.getAttribute("data-value");
    if (state.results.scenario[state.leadId]) state.results.scenario[state.leadId].tone = state.scenarioTone;
    renderMain();
  } else if (act === "plan-tab") {
    state.planTab = el.getAttribute("data-value");
    renderMain();
  } else if (act === "scenario-tab") {
    state.scenarioTab = el.getAttribute("data-value");
    renderMain();
  } else if (act === "draft-stage") {
    state.draftEstimate.stage = el.getAttribute("data-value");
    renderMain();
  } else if (act === "est-tab") {
    state.estimateTab = el.getAttribute("data-value");
    renderMain();
  } else if (act === "know-tab") {
    state.knowTab = el.getAttribute("data-value");
    renderMain();
  } else if (act === "doc") {
    state.docId = el.getAttribute("data-id");
    renderMain();
  } else if (act === "filter") {
    state.leadFilter = el.getAttribute("data-value");
    renderMain();
  } else if (act === "gen-plan") {
    const lead = currentLead();
    runJob("plan", ["MAから要望と敷地条件を取得", "商品特徴との対応を整理", "商品の想いを参照", "平面と立面を構成"], function () {
      state.results.plan[lead.id] = { style: state.draftPlan.style, note: state.draftPlan.note, features: currentFeatures(), at: stamp() };
      pushActivity(lead.id, "間取りと外観を作成");
    });
  } else if (act === "gen-scenario") {
    const lead = currentLead();
    runJob("scenario", ["進捗と不足している情報を確認", "追客ノウハウと営業マニュアルを検索", "商品の想いで言い回しを合わせる", "道筋と文面を作成"], function () {
      state.results.scenario[lead.id] = { tone: state.scenarioTone, at: stamp() };
      pushActivity(lead.id, "成約シナリオを作成（" + { polite: "丁寧", warm: "親身", brief: "簡潔" }[state.scenarioTone] + "）");
    });
  } else if (act === "gen-estimate") {
    const lead = currentLead();
    const opt = {
      stage: state.draftEstimate.stage,
      grade: state.draftEstimate.grade,
      series: state.draftEstimate.series,
      fields: Object.assign({}, state.draftEstimate.fields)
    };
    runJob("estimate", ["転記項目を表紙へ写す", "単価マスタから数量と単価を配置", "要望から仕様の補完を追加", "予算との差と代替案を作成"], function () {
      if (!state.results.estimate[lead.id]) state.results.estimate[lead.id] = {};
      state.results.estimate[lead.id][opt.stage] = makeEstimate(lead, opt);
      state.estimateStage = opt.stage;
      state.estimateMode = "sheet";
      state.estimateTab = "items";
      pushActivity(lead.id, EST_STAGES[opt.stage] + "を作成");
    });
  } else if (act === "open-stage") {
    openStage(el.getAttribute("data-value"));
  } else if (act === "make-stage") {
    state.draftEstimate.stage = el.getAttribute("data-value");
    state.estimateMode = "setup";
    renderMain();
  } else if (act === "to-setup") {
    const pack = currentPack();
    if (pack) {
      state.draftEstimate.stage = pack.stage;
      state.draftEstimate.grade = pack.grade;
      state.draftEstimate.series = pack.series;
      state.draftEstimate.fields = Object.assign({}, pack.fields);
    }
    state.estimateMode = "setup";
    renderMain();
  } else if (act === "apply-alt") {
    const pack = currentPack();
    const found = pack && pack.rows.filter(function (r) { return r.id === el.getAttribute("data-id"); })[0];
    if (!found) return;
    found.unitPrice = Math.max(0, Number(found.unitPrice) - Number(el.getAttribute("data-cut")));
    found.altApplied = true;
    found.spec = found.spec + "／代替案を反映";
    renderMain();
    toast("代替案を金額に反映しました。セルはまだ直せます");
  } else if (act === "memo") {
    const text = el.getAttribute("data-text");
    state.memos[state.leadId].unshift({ at: stamp(), text: text });
    toast("顧客メモに残しました");
  } else if (act === "record") {
    pushActivity(state.leadId, el.getAttribute("data-text"));
    toast("MAの活動履歴に記録しました");
  } else if (act === "add-row") {
    const pack = currentPack();
    pack.rows.push({ id: "c" + Date.now(), category: "", name: "", spec: "", qty: 1, unit: "式", unitPrice: 0, basis: "confirm", keep: true, accepted: true, altApplied: false });
    renderMain();
  } else if (act === "del-row") {
    const pack = currentPack();
    pack.rows = pack.rows.filter(function (r) { return r.id !== el.getAttribute("data-id"); });
    renderMain();
  } else if (act === "retranscribe") {
    const pack = currentPack();
    const lead = currentLead();
    FIELD_DEFS.forEach(function (f) {
      if (state.draftEstimate.fields[f.key] !== false) pack.cover[f.key] = coverValue(lead, f.key, pack.series, pack.grade);
    });
    renderMain();
    toast("チェック中の項目を転記しました");
  } else if (act === "csv") exportCsv(currentPack(), currentLead());
  else if (act === "print") window.print();
  else if (act === "png") downloadPng();
  else if (act === "svg") downloadSvg();
  else if (act === "copy-mail") {
    const mail = EMAILS[state.leadId][state.scenarioTone];
    copyText("件名：" + mail.subject + "\n\n" + mail.body);
  } else if (act === "copy-line") copyText(EMAILS[state.leadId][state.scenarioTone].line);
  else if (act === "copy-points") {
    const text = talkPoints(currentLead()).map(function (item, index) { return (index + 1) + ". " + item.h + "\n" + item.p; }).join("\n\n");
    copyText(text);
  } else if (act === "copy-yaml") copyText(YAML);
}

function openStage(key) {
  const pack = (state.results.estimate[state.leadId] || {})[key];
  if (!pack) return;
  state.estimateStage = key;
  state.draftEstimate.stage = pack.stage;
  state.draftEstimate.grade = pack.grade;
  state.draftEstimate.series = pack.series;
  state.draftEstimate.fields = Object.assign({}, pack.fields);
  state.estimateMode = "sheet";
  renderMain();
}

function onChange(event) {
  const el = event.target;
  const act = el.getAttribute("data-action");
  if (act === "switch-lead") {
    const view = state.view === "home" || state.view === "leads" ? "lead" : state.view;
    location.hash = "#/" + view + "/" + el.value;
  } else if (act === "feature") {
    state.draftPlan.features[el.getAttribute("data-id")] = el.checked;
    if (state.results.plan[state.leadId]) state.results.plan[state.leadId].features = currentFeatures();
    renderMain();
  } else if (act === "field") {
    state.draftEstimate.fields[el.getAttribute("data-key")] = el.checked;
    renderMain();
  } else if (act === "series") {
    state.draftEstimate.series = el.value;
    renderMain();
  } else if (act === "grade") {
    state.draftEstimate.grade = el.value;
    renderMain();
  } else if (act === "accept") {
    const pack = currentPack();
    const found = pack && pack.rows.filter(function (r) { return r.id === el.getAttribute("data-id"); })[0];
    if (!found) return;
    found.accepted = el.checked;
    const tr = el.closest("tr");
    if (tr) tr.style.opacity = el.checked ? "1" : "0.45";
    paintTotals(pack);
  } else if (act === "mask") {
    state.maskPii = el.checked;
    renderMain();
  } else if (act === "payload-agent") {
    state.payloadAgent = el.value;
    renderMain();
  } else if (act === "import" && el.files && el.files[0]) {
    importCsv(el.files[0], currentPack());
  } else if (act === "add-doc" && el.files && el.files[0]) {
    state.localDocs.push({ name: el.files[0].name, size: el.files[0].size });
    renderMain();
    toast("このブラウザの中だけに追加しました。送信はしていません");
  }
}

function onInput(event) {
  const el = event.target;
  if (el.getAttribute("data-bind") === "note") {
    state.draftPlan.note = el.value;
    return;
  }
  if (el.getAttribute("data-bind") === "q") {
    state.q = el.value;
    const body = document.getElementById("lead-rows");
    if (body) body.innerHTML = filteredLeads().map(leadRow).join("");
    return;
  }
  if (el.getAttribute("data-cover")) {
    const pack = currentPack();
    if (pack) pack.cover[el.getAttribute("data-cover")] = el.value;
    return;
  }
  if (el.getAttribute("data-finance")) {
    const pack = currentPack();
    if (!pack) return;
    pack.finance[el.getAttribute("data-finance")] = Number(String(el.value).replace(/,/g, "")) || 0;
    paintTotals(pack);
    return;
  }
  if (!el.getAttribute("data-row")) return;
  const pack = currentPack();
  if (!pack) return;
  const found = pack.rows.filter(function (r) { return r.id === el.getAttribute("data-row"); })[0];
  if (!found) return;
  const field = el.getAttribute("data-field");
  if (field === "qty" || field === "unitPrice" || field === "amount") {
    const raw = String(el.value).replace(/,/g, "").trim();
    const num = raw === "" ? null : Number(raw);
    if (field === "amount") found.unitPrice = num == null ? null : Math.round(num / (Number(found.qty) || 1));
    else found[field] = num;
  } else found[field] = el.value;
  const amountInput = document.querySelector('[data-amount="' + found.id + '"]');
  if (amountInput && field !== "amount") {
    const amount = found.unitPrice == null ? "" : String(Math.round(rowAmount(found)));
    amountInput.setAttribute("data-raw", amount);
    if (document.activeElement !== amountInput) amountInput.value = amount === "" ? "" : Number(amount).toLocaleString("ja-JP");
  }
  if (el.getAttribute("data-addr")) {
    const bar = document.getElementById("formula");
    if (bar) bar.textContent = el.getAttribute("data-addr") + " : " + el.value;
  }
  paintTotals(pack);
}

function onFocusIn(event) {
  const el = event.target;
  if (el.getAttribute && el.getAttribute("data-addr")) {
    const bar = document.getElementById("formula");
    if (bar) bar.textContent = el.getAttribute("data-addr") + " : " + el.value;
  }
}

function onFocusOut(event) {
  const el = event.target;
  if (!el.classList || !el.classList.contains("num")) {
    if (el.getAttribute && el.getAttribute("data-bind") === "note") {
      state.draftPlan.note = el.value;
      const saved = state.results.plan[state.leadId];
      if (saved && saved.note !== el.value) {
        saved.note = el.value;
        renderMain();
      }
    }
    return;
  }
  const raw = String(el.value).replace(/,/g, "").trim();
  el.setAttribute("data-raw", raw);
  el.value = raw === "" || Number.isNaN(Number(raw)) ? raw : Number(raw).toLocaleString("ja-JP");
}

function seed() {
  state.draftEstimate.fields = allFields();
  LEADS.forEach(function (lead) {
    state.activities[lead.id] = (ACTIVITIES[lead.id] || []).map(function (item) { return { at: item.at, text: item.text }; });
    state.memos[lead.id] = [];
  });
  CLIENT.features.forEach(function (f) { state.draftPlan.features[f.id] = true; });
  state.results.plan.ito = {
    style: "wa-modern",
    note: "子世帯の玄関は南側のまま、親の水まわりは寝室に近づける。",
    features: currentFeatures(),
    at: "11月26日 16:40"
  };
  state.results.scenario.nakamura = { tone: "polite", at: "11月27日 09:10" };
  const watanabe = leadById("watanabe");
  const fields = allFields();
  state.results.estimate.watanabe = {
    initial: makeEstimate(watanabe, { stage: "initial", grade: "standard", series: "aoba", fields: fields }),
    final: makeEstimate(watanabe, { stage: "final", grade: "standard", series: "aoba", fields: fields })
  };
}

function init() {
  seed();
  document.body.addEventListener("click", onClick);
  document.body.addEventListener("change", onChange);
  document.body.addEventListener("input", onInput);
  document.body.addEventListener("focusin", onFocusIn);
  document.body.addEventListener("focusout", onFocusOut);
  window.addEventListener("hashchange", syncFromHash);
  if (!location.hash) history.replaceState(null, "", "#/home");
  syncFromHash();
}

init();
