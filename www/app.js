/* إدارة العماير والإيجارات — MVP (حسابات محلية، كل حساب بياناته المستقلة في LocalStorage) */
(() => {
'use strict';

const KEY = 'rent-mvp-v1';
const ACC_KEY = 'rent-mvp-accounts';
const SES_KEY = 'rent-mvp-session';
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const METHODS = ['نقد','حوالة','محفظة إلكترونية'];
const BILL_KINDS = ['كهرباء','ماء','صيانة','مصروف عام'];
const UNIT_TYPES = ['شقة','غرفة','مجلس','متجر','أخرى'];
const LAYOUT_PRESETS = ['غرفة ومجلس','غرفتين ومجلس','ثلاث غرف ومجلس','أربع غرف ومجلس','غرفتين وصالة','محل تجاري','مخزن'];
const STATUS = {
  paid:{label:'مدفوع', cls:'paid'},
  near:{label:'قريب الاستحقاق', cls:'near'},
  late:{label:'متأخر', cls:'late'},
  vacant:{label:'شاغر', cls:'vacant'}
};
const TITLES = {
  dashboard:'لوحة التحكم', buildings:'العماير والوحدات', contracts:'العقود',
  receipts:'الوصولات والمحاسبة', reminders:'التذكيرات والواتساب', settings:'الإعدادات والحساب', about:'عن التطبيق والشروط', admin:'لوحة المدير'
};
const DEFAULT_TERMS = [
  'يلتزم المستأجر بسداد الإيجار في بداية كل شهر.',
  'يلتزم المستأجر بالمحافظة على نظافة العين المؤجرة وصيانتها حتى انتهاء فترة العقد.',
  'يلتزم المستأجر بإصلاح كافة الأضرار الناتجة عن سوء الاستخدام، وتسليمها بالحالة التي استلمها بها عند توقيع العقد.',
  'يلتزم المستأجر بتسديد أي التزامات على العين المؤجرة له من فواتير (كهرباء - مياه - هاتف) خلال فترة العقد، مع تسليم إيصالات التسديد الرسمية للطرف الأول.',
  'يلتزم بإزالة ما أحدثه المستأجر من تحسينات في العين المؤجرة، وتسليمها كما كانت عند استلامه، ولا يحق للمستأجر إدخال أي تحسينات في العين المؤجرة.',
  'لا يحق للمستأجر إدخال أي تحسينات أو تعديلات في العين المؤجرة إلا بموافقة المؤجر كتابةً، وليس على المالك أي تحمّل لما يحدثه المستأجر من تحسينات عند خروجه في نهاية العقد.',
  'مدة هذا العقد إبتداء من تاريخ التوقيع حسب المدة المتفق عليها.',
  'حرر هذا العقد من نسختين: نسخة بيد الطرف الأول ونسخة بيد الطرف الثاني بعد توقيعهما.'
]
const DEFAULT_TEMPLATES = {
  before:'السلام عليكم {tenant}، تذكير ودي بموعد سداد إيجار {unit} في {building} والبالغ {amount} قبل تاريخ {date}. شكراً لتعاونكم.',
  late:'السلام عليكم {tenant}، نود تنبيهكم بوجود متأخرات على إيجار {unit} في {building} بمبلغ {amount}. يرجى السداد في أقرب وقت. شكراً.',
  receipt:'السلام عليكم {tenant}، تم استلام مبلغ {amount} عن إيجار {month} للوحدة {unit} في {building}. رقم الوصل: {serial}. المتبقي: {remainder}. شكراً لكم.'
};

/* ---------- أدوات مساعدة ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const B = v => has(v) ? esc(v) : '<span class="blank"></span>';
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const pad2 = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const parseD = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const todayStr = () => iso(new Date());
const curMonth = () => todayStr().slice(0,7);
const dayDiff = (a,b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const addMonths = (s,i) => {
  const [y,m,d] = s.split('-').map(Number);
  const t = new Date(y, m-1+i, 1);
  const last = new Date(t.getFullYear(), t.getMonth()+1, 0).getDate();
  t.setDate(Math.min(d,last));
  return iso(t);
};
const endDate = (s,n) => { const x = parseD(addMonths(s,n)); x.setDate(x.getDate()-1); return iso(x); };
const fmtDate = s => { if(!has(s)) return '—'; const [y,m,d] = s.split('-'); return `${d}/${m}/${y}`; };
const monthLabel = k => { const [y,m] = k.split('-'); return `${MONTHS[+m-1]} ${y}`; };
const splitLines = t => String(t||'').split('\n').map(s=>s.trim()).filter(Boolean);
const curOf = code => db.currencies.find(c => c.code === code);
const money = (n,cur) => {
  const c = curOf(cur);
  return `${Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2})} ${c ? c.symbol : (cur||'')}`;
};
const thousandsText = (n, cur) => {
  const v = Number(n) || 0;
  if(cur === 'YER' && v > 0) return `${(v >= 1000 ? v / 1000 : v).toLocaleString('en-US', {maximumFractionDigits:2})} ألف`;
  return (v >= 1000 && v % 1000 === 0) ? `${(v/1000).toLocaleString('en-US')} ألف` : v.toLocaleString('en-US');
};
const rentText = c => c.currency === 'YER'
  ? `${thousandsText(c.rent, 'YER')} ${curOf('YER')?.name || ''}`
  : money(c.rent, c.currency);
const remainderText = (x,cur) => x > 0 ? money(x,cur) : x < 0 ? `رصيد دائن ${money(-x,cur)}` : 'صفر (مسدد)';
const fillTpl = (tpl,ctx) => String(tpl).replace(/\{(\w+)\}/g,(m,k)=> ctx[k]!==undefined ? ctx[k] : m);
const waLink = (phone,msg) => { const d = String(phone||'').replace(/\D/g,''); return d ? `https://wa.me/${d}?text=${encodeURIComponent(msg)}` : null; };
const hashPw = s => { let h = 5381; for(const ch of String(s)){ h = ((h << 5) + h + ch.charCodeAt(0)) | 0; } return 'h' + (h >>> 0).toString(16); };

function toast(msg){
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 2600);
}
function download(name, content, type){
  const blob = new Blob([content], {type});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function copyText(t){
  if(!navigator.clipboard) return toast('المتصفح لا يدعم النسخ التلقائي');
  navigator.clipboard.writeText(t).then(()=>toast('تم نسخ الرسالة'), ()=>toast('تعذر النسخ'));
}
function printHtml(html){
  const pa = $('#print-area');
  pa.innerHTML = `<div class="doc">${html}</div>`;
  window.print();
}
window.addEventListener('afterprint', ()=>{ $('#print-area').innerHTML = ''; });

/* ---------- PDF للعقد: يُرسم بنفس تنسيق الطباعة ثم يُقسَّم على صفحات A4 ---------- */
async function contractPdf(c){
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#f4e9cf';
  host.innerHTML = `<div class="doc" style="width:794px">${contractHtml(c)}</div>`;
  document.body.appendChild(host);
  try{
    await document.fonts.ready;
    const paper = host.querySelector('.paper') || host;
    const canvas = await html2canvas(paper, {scale:2, backgroundColor:'#f4e9cf', useCORS:true});
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({unit:'mm', format:'a4', orientation:'portrait'});
    const pageW = 210, pageH = 297;
    const sliceH = Math.floor(canvas.width * pageH / pageW);
    let y = 0, first = true;
    while(y < canvas.height - 10){
      const h = Math.min(sliceH, canvas.height - y);
      const part = document.createElement('canvas');
      part.width = canvas.width; part.height = h;
      part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if(!first) pdf.addPage();
      pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, h * pageW / canvas.width);
      first = false; y += h;
    }
    return pdf.output('blob');
  } finally { host.remove(); }
}
async function shareContractPdf(id){
  const c = db.contracts.find(x => x.id === id);
  if(!c) return toast('لم يتم العثور على العقد');
  return deliverPdf(c, `contract-${String(id).slice(0,8)}.pdf`, 'عقد الإيجار');
}
async function deliverPdf(c, name, title){
  toast('جاري تجهيز ملف PDF…');
  let blob;
  try{ blob = await contractPdf(c); }
  catch(err){ return toast('تعذر إنشاء ملف PDF'); }
  const Cap = window.Capacitor;
  try{
    if(Cap && Cap.isNativePlatform && Cap.isNativePlatform()){
      const b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
      const written = await Cap.Plugins.Filesystem.writeFile({path:name, data:b64, directory:'CACHE', recursive:true});
      await Cap.Plugins.Share.share({title, text:title + ' للطباعة والتوقيع', files:[written.uri], dialogTitle:'إرسال'});
      return;
    }
    const file = new File([blob], name, {type:'application/pdf'});
    if(navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({files:[file], title});
      return;
    }
  } catch(err){ if(err && err.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('تم تنزيل ملف PDF');
}

/* ---------- الحسابات والتخزين (Supabase) ---------- */
const SUPA_URL = 'https://rhenbemtxldaamhpinzt.supabase.co';
const SUPA_KEY = 'sb_publishable_MEcoiVWanPd7DnxJXA9FoA_vCifJyPK';
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: true } });
const CURRENCY_CODES = ['USD','YER','SAR'];
/* بيانات النشر والتواصل: عدّل هذه القيم فقط */
const APP_INFO = {
  name: 'إدارة العماير والإيجارات',
  owner: 'أحمد علي محمد الاحرق',
  year: 2026,
  phone: '730591304',   // يظهر للعميل كرقم اتصال (أضف رمز الدولة للواتساب إن لزم)
  email: '',        // مثال: support@example.com
  version: '1.0.0'
};

let session = null;   // البريد الإلكتروني للمستخدم الحالي
let userId = null;
let me = null;        // ملف المستخدم: role / status / fee_paid_until
let db = null;
let route = 'dashboard';
let saveTimer = null;
let saving = Promise.resolve();
const ui = { contractEdit:null, preUnit:null, fq:'', fst:'', fcur:'', lastReceipt:null, recovery:false, auth:{mode:'choose', email:''}, admin:{rows:null, loading:false, pendingDelete:null} };

function emptyDb(){
  return {
    v:1,
    currencies:[
      {code:'YER', name:'ريال يمني', symbol:'ر.ي'},
      {code:'USD', name:'دولار أمريكي', symbol:'$'},
      {code:'SAR', name:'ريال سعودي', symbol:'ر.س'}
    ],
    buildings:[], units:[], contracts:[], receipts:[], bills:[], log:[],
    templates:{...DEFAULT_TEMPLATES},
    counters:{contract:0, receipt:0}
  };
}
function normalize(o){
  const base = emptyDb();
  return {...base, ...o,
    templates:{...DEFAULT_TEMPLATES, ...(o.templates||{})},
    counters:{...base.counters, ...(o.counters||{})},
    bills:o.bills||[], log:o.log||[]};
}

const isActive = () => !!me && me.status === 'active' && !!me.fee_paid_until && me.fee_paid_until >= todayStr();

let payInfo = { name: APP_INFO.owner, wallet: APP_INFO.phone };
async function loadProfile(){
  const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
  if(error) throw error;
  me = data;
  try{
    const { data: s } = await sb.from('app_settings').select('value').eq('key', 'payment').maybeSingle();
    if(s && s.value) payInfo = { name: s.value.name || APP_INFO.owner, wallet: s.value.wallet || APP_INFO.phone };
  }catch(e){}
}
const payBox = () => `<div class="pay-box">
  <div><span class="muted">الاسم</span><b>${esc(payInfo.name)}</b></div>
  <div><span class="muted">رقم المحفظة</span><b dir="ltr">${esc(payInfo.wallet)}</b></div>
</div>`;
/* تحديث الوصول عند العودة للتطبيق: الحساب المنتهي يُحجب دون إعادة تشغيل */
async function refreshAccess(){
  if(!session || !userId || ui.recovery) return;
  const was = isActive();
  try{ await loadProfile(); }catch(e){ return; }
  if(was !== isActive()) render();
}
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') refreshAccess(); });
setInterval(refreshAccess, 10 * 60 * 1000);
async function loadDb(){
  const { data, error } = await sb.from('user_data').select('data')
    .eq('owner_id', userId).eq('kind', 'db').eq('id', 'main').maybeSingle();
  if(error) throw error;
  return data ? normalize(data.data) : emptyDb();
}
/* حفظ مؤجل: يجمع التغييرات المتقاربة في طلب واحد */
function save(){
  if(!userId || !db || !isActive()) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
function flush(){
  clearTimeout(saveTimer);
  if(!userId || !db || !isActive()) return saving;
  const payload = {owner_id:userId, kind:'db', id:'main', data:db, updated_at:new Date().toISOString()};
  saving = saving.then(async () => {
    const { error } = await sb.from('user_data').upsert(payload, {onConflict:'owner_id,kind,id'});
    if(error) toast('تعذر الحفظ على السيرفر: ' + error.message);
  });
  return saving;
}
async function enterSession(user){
  session = user.email;
  userId = user.id;
  try{
    await loadProfile();
    db = isActive() ? await loadDb() : emptyDb();
  }catch(e){
    toast('تعذر تحميل الحساب: ' + e.message);
  }
  route = currentRoute();
  render();
}
function translateAuthErr(err){
  const m = String(err?.message || '');
  if(/Invalid login/i.test(m)) return 'البريد أو كلمة المرور غير صحيحة';
  if(/already registered|already been registered/i.test(m)) return 'هذا البريد مسجّل مسبقاً';
  if(/Email not confirmed/i.test(m)) return 'يجب تأكيد البريد أولاً، أو طلب من المطور تفعيل الحساب';
  if(/Password/i.test(m)) return 'كلمة المرور ضعيفة، استخدم 6 أحرف على الأقل';
  if(/Failed to fetch|NetworkError/i.test(m)) return 'تعذر الاتصال بالسيرفر، تحقق من الإنترنت';
  return m || 'حدث خطأ';
}

/* بيانات تجريبية (للتجربة فقط، تُضاف عند الطلب من الإعدادات) */
function seed(){
  db = emptyDb();
  const t = todayStr();
  const m1 = t.slice(0,8) + '01';
  const first = off => addMonths(m1, off);
  db.buildings = [
    {id:'b1', name:'عمارة النور', street:'شارع الزبيري', alley:'حارة السواد', ownerName:'أحمد علي', ownerCapacity:'مالك', ownerId:'', terms:[...DEFAULT_TERMS]},
    {id:'b2', name:'عمارة الأمل', street:'شارع حدة', alley:'حارة الجامع', ownerName:'عبدالله محمد', ownerCapacity:'وكيل', ownerId:'', terms:[...DEFAULT_TERMS]}
  ];
  db.units = [
    {id:'u1', buildingId:'b1', number:'1', type:'شقة', purpose:'سكن'},
    {id:'u2', buildingId:'b1', number:'2', type:'غرفة', purpose:'سكن'},
    {id:'u3', buildingId:'b2', number:'1', type:'متجر', purpose:'تجاري'},
    {id:'u4', buildingId:'b2', number:'2', type:'مجلس', purpose:'سكن'}
  ];
  db.contracts.push({id:'c1', serial:'C-0001', createdAt:first(-3), unitId:'u1', ownerName:'أحمد علي', ownerCapacity:'مالك', ownerId:'',
    tenantName:'محمد سالم', tenantPhone:'967770000001', tenantId:'', gName:'سالم ناصر', gPhone:'967770000002',
    w1:'علي حسن', w2:'خالد صالح', street:'شارع الزبيري', alley:'حارة السواد', purpose:'سكن',
    rent:150000, currency:'YER', startDate:first(-3), months:12, prepaidAmount:0, terms:[...DEFAULT_TERMS]});
  db.contracts.push({id:'c2', serial:'C-0002', createdAt:first(-2), unitId:'u3', ownerName:'عبدالله محمد', ownerCapacity:'وكيل', ownerId:'',
    tenantName:'متجر الصفوة', tenantPhone:'967770000003', tenantId:'', gName:'', gPhone:'',
    w1:'', w2:'', street:'شارع حدة', alley:'حارة الجامع', purpose:'تجاري',
    rent:300, currency:'USD', startDate:first(-2), months:12, prepaidAmount:0, terms:[...DEFAULT_TERMS]});
  const sd = addMonths(m1, -3).slice(0,8) + pad2(Math.min(new Date().getDate()+3, 28));
  db.contracts.push({id:'c3', serial:'C-0003', createdAt:sd, unitId:'u2', ownerName:'أحمد علي', ownerCapacity:'مالك', ownerId:'',
    tenantName:'فاطمة أحمد', tenantPhone:'967770000004', tenantId:'', gName:'', gPhone:'',
    w1:'', w2:'', street:'شارع الزبيري', alley:'حارة السواد', purpose:'سكن',
    rent:40000, currency:'YER', startDate:sd, months:12, prepaidAmount:0, terms:[...DEFAULT_TERMS]});
  db.counters.contract = 3;
  addReceipt({contractId:'c1', amount:150000, month:first(-3).slice(0,7), date:first(-3), method:'نقد'});
  addReceipt({contractId:'c1', amount:150000, month:first(-2).slice(0,7), date:first(-2), method:'حوالة'});
  [-2,-1,0].forEach(o => addReceipt({contractId:'c2', amount:300, month:first(o).slice(0,7), date:first(o), method:'محفظة إلكترونية'}));
  [-3,-2,-1].forEach(o => addReceipt({contractId:'c3', amount:40000, month:addMonths(m1,o).slice(0,7), date:addMonths(m1,o), method:'نقد'}));
  db.bills.push({id:uid('bl'), buildingId:'b1', unitId:'', kind:'صيانة', amount:50000, currency:'YER', date:t, reading:'', note:'إصلاح خزان الماء'});
  save();
  return db;
}

/* ---------- منطق العقود والحالات ---------- */
function addReceipt(o){
  const c = db.contracts.find(x => x.id === o.contractId);
  db.counters.receipt++;
  const r = {
    id:uid('r'), serial:'R-' + String(db.counters.receipt).padStart(4,'0'),
    contractId:c.id, unitId:c.unitId, amount:Number(o.amount), currency:c.currency,
    month:o.month || curMonth(), date:o.date || todayStr(), method:o.method || 'نقد', note:o.note || ''
  };
  db.receipts.push(r);
  r.remainder = contractInfo(c).owed;
  return r;
}

function contractInfo(c){
  const t = todayStr();
  const n = Number(c.months) || 12;
  const rent = Number(c.rent) || 0;
  const end = endDate(c.startDate, n);
  const active = t >= c.startDate && t <= end;
  const paid = db.receipts.filter(r => r.contractId === c.id).reduce((s,r) => s + Number(r.amount), 0);
  let due = 0;
  while(due < n && addMonths(c.startDate, due) <= t) due++;
  const owed = due * rent - paid;
  const nextDue = due < n ? addMonths(c.startDate, due) : null;
  const dueIn = nextDue ? dayDiff(t, nextDue) : null;
  let status = 'paid';
  if(t < c.startDate) status = 'upcoming';
  else if(!active) status = 'ended';
  else if(owed > 0) status = 'late';
  else if(nextDue && dueIn <= 5 && paid < (due+1) * rent) status = 'near';
  return {active, paid, due, owed, nextDue, dueIn, status, end, rent};
}
function unitState(u){
  const c = db.contracts.find(x => x.unitId === u.id && contractInfo(x).active);
  if(!c) return {c:null, s:'vacant', info:null};
  const info = contractInfo(c);
  return {c, s:info.status, info};
}
function summary(bid){
  const out = {};
  const add = (cur,k,v) => { out[cur] = out[cur] || {collected:0, owed:0, expenses:0}; out[cur][k] += v; };
  const uids = new Set(db.units.filter(u => !bid || u.buildingId === bid).map(u => u.id));
  db.contracts.filter(c => uids.has(c.unitId)).forEach(c => {
    const i = contractInfo(c);
    if(i.active && i.owed > 0) add(c.currency, 'owed', i.owed);
  });
  db.receipts.filter(r => uids.has(r.unitId) && r.date.startsWith(curMonth()))
    .forEach(r => add(r.currency, 'collected', Number(r.amount)));
  db.bills.filter(b => (!bid || b.buildingId === bid) && b.date.startsWith(curMonth()))
    .forEach(b => add(b.currency, 'expenses', Number(b.amount)));
  return out;
}
const tenantOf = c => c ? c.tenantName : '';

/* ---------- العرض ---------- */
function render(){
  const nav = document.querySelectorAll('#nav a, #bottomNav a');
  const bn = document.getElementById('bottomNav');
  if(bn) bn.hidden = !session || ui.recovery || !isActive();
  if(ui.recovery){
    nav.forEach(a => a.classList.remove('active'));
    $('#title').textContent = 'كلمة مرور جديدة';
    $('#view').innerHTML = newPasswordView() + copyrightLine();
    return;
  }
  if(!session){
    nav.forEach(a => a.classList.toggle('active', a.dataset.r === route));
    if(route === 'about'){ $('#title').textContent = TITLES.about; $('#view').innerHTML = vAbout(); return; }
    $('#title').textContent = 'تسجيل الدخول';
    $('#view').innerHTML = loginView() + copyrightLine();
    return;
  }
  if(!isActive()){
    nav.forEach(a => a.classList.remove('active'));
    $('#title').textContent = 'الاشتراك متوقف';
    $('#view').innerHTML = blockedView();
    return;
  }
  const isAdm = isAdmin();
  document.querySelectorAll('.admin-only').forEach(el => el.hidden = !isAdm);
  if(route === 'admin' && !isAdm) route = 'dashboard';
  if(route === 'admin' && !ui.admin.rows && !ui.admin.loading) loadAdminRows();
  nav.forEach(a => a.classList.toggle('active', a.dataset.r === route));
  $('#title').textContent = TITLES[route];
  $('#view').innerHTML = VIEWS[route]();
}

/* ----- لوحة المدير: تظهر فقط لحساب دوره مدير، والحماية الفعلية في قاعدة البيانات ----- */
const isAdmin = () => !!me && me.role === 'admin';

async function loadAdminRows(){
  ui.admin.loading = true;
  const { data, error } = await sb.from('profiles').select('*').order('created_at');
  ui.admin.loading = false;
  if(error){ toast(error.message); ui.admin.rows = []; }
  else ui.admin.rows = data || [];
  render();
}

async function adminRpc(name, args, okMsg){
  const { error } = await sb.rpc(name, args);
  if(error) return toast(error.message);
  toast(okMsg);
  ui.admin.rows = null;
  await loadAdminRows();
}

function adminPayForm(){
  return `<div class="card"><h3>بيانات دفع الاشتراك</h3>
    <p class="muted">هذه البيانات تظهر للعملاء عند انتهاء الاشتراك وفي الإعدادات.</p>
    <form data-form="payment">
      <div><label>الاسم الكامل</label><input name="name" required value="${esc(payInfo.name)}"></div>
      <div style="margin-top:10px"><label>رقم المحفظة</label><input name="wallet" required dir="ltr" inputmode="numeric" value="${esc(payInfo.wallet)}"></div>
      <div class="toolbar" style="margin-top:12px"><button class="btn">حفظ بيانات الدفع</button></div>
    </form></div>`;
}
function adminView(){
  if(ui.admin.loading && !ui.admin.rows) return '<div class="card muted">جاري التحميل…</div>';
  const rows = ui.admin.rows || [];
  const today = todayStr();
  const count = f => rows.filter(f).length;
  const body = rows.map(p => {
    const expired = !p.fee_paid_until || p.fee_paid_until < today;
    const state = p.status === 'suspended' ? ['موقوف','late'] : expired ? ['منتهٍ','late'] : ['فعّال','paid'];
    const next = p.status === 'suspended' ? 'active' : 'suspended';
    const pending = ui.admin.pendingDelete === p.id;
    return `<div class="card admin-acc">
      <div class="admin-head"><b>${esc(p.username || '—')}</b><span class="badge b-${state[1]}">${state[0]}</span></div>
      <div class="muted" dir="ltr" style="font-size:13px">${esc(p.email || '—')}</div>
      <div class="form-grid" style="margin-top:8px">
        <div><label>ينتهي الاشتراك</label><input type="date" name="paid" value="${esc(p.fee_paid_until || '')}"></div>
        <div><label>الرسوم الشهرية</label><input type="number" name="monthly" min="0" step="any" value="${Number(p.fee_monthly) || 0}"></div>
        <div><label>العملة</label><select name="cur">${CURRENCY_CODES.map(c => `<option ${p.fee_currency===c?'selected':''}>${c}</option>`).join('')}</select></div>
      </div>
      <div class="row-actions" style="margin-top:10px">
        <button class="btn sm" data-act="adminSaveFee" data-id="${p.id}">حفظ الرسوم</button>
        <button class="btn sm ghost" data-act="adminExtend" data-id="${p.id}">تمديد شهر</button>
        ${p.id === me.id ? '<span class="muted">حسابك</span>' : `<button class="btn sm ghost" data-act="adminStatus" data-id="${p.id}" data-next="${next}">${p.status === 'suspended' ? 'تفعيل' : 'تعليق'}</button>
        <button class="btn sm danger" data-act="adminDelete" data-id="${p.id}">${pending ? 'تأكيد الحذف' : 'حذف'}</button>`}
      </div></div>`;
  }).join('');
  return `
    ${adminPayForm()}
    <div class="tiles">
      <div class="card"><div class="muted">إجمالي الحسابات</div><div class="kpi-num">${rows.length}</div></div>
      <div class="card"><div class="muted">فعّالة</div><div class="kpi-num ok">${count(p => p.status==='active' && p.fee_paid_until && p.fee_paid_until >= today)}</div></div>
      <div class="card"><div class="muted">منتهية</div><div class="kpi-num txt-late">${count(p => !p.fee_paid_until || p.fee_paid_until < today)}</div></div>
      <div class="card"><div class="muted">موقوفة</div><div class="kpi-num txt-late">${count(p => p.status==='suspended')}</div></div>
    </div>
    <div class="toolbar" style="margin:12px 0"><button class="btn ghost" data-act="adminReload">تحديث القائمة</button></div>
    ${body || '<div class="card muted">لا توجد حسابات.</div>'}`;
}

const ADMIN_ACTIONS = {
  adminReload(){ ui.admin.rows = null; loadAdminRows(); },
  adminSaveFee(id, el){
    const card = el.closest('.admin-acc');
    const paid = card.querySelector('[name=paid]').value;
    if(!paid) return toast('حدد تاريخ انتهاء الاشتراك');
    adminRpc('admin_set_fee', {target:id, paid_until:paid, monthly:Number(card.querySelector('[name=monthly]').value)||0, currency:card.querySelector('[name=cur]').value}, 'تم حفظ الرسوم');
  },
  adminExtend(id){
    const p = (ui.admin.rows || []).find(x => x.id === id);
    if(!p) return;
    const base = p.fee_paid_until && p.fee_paid_until > todayStr() ? p.fee_paid_until : todayStr();
    adminRpc('admin_set_fee', {target:id, paid_until:addMonths(base, 1), monthly:p.fee_monthly, currency:p.fee_currency}, 'تم تمديد الاشتراك شهراً');
  },
  adminStatus(id, el){
    if(id === me.id) return toast('لا يمكن تعليق حسابك');
    adminRpc('admin_set_status', {target:id, new_status:el.dataset.next}, 'تم تحديث حالة الحساب');
  },
  adminDelete(id){
    if(id === me.id) return toast('لا يمكنك حذف حسابك');
    if(id === me.id) return toast('لا يمكن حذف حسابك');
    if(ui.admin.pendingDelete !== id){ ui.admin.pendingDelete = id; toast('اضغط تأكيد الحذف للمتابعة'); return; }
    ui.admin.pendingDelete = null;
    adminRpc('admin_delete_user', {target:id}, 'تم حذف الحساب');
  }
};

/* ----- الدخول وإنشاء الحساب ----- */
function loginView(){
  const m = ui.auth.mode;
  const back = `<button type="button" class="btn ghost big-btn" data-act="authMode" data-id="choose">رجوع</button>`;
  if(m === 'choose') return `<div class="auth">
    <div class="card welcome">
      <h2>مرحباً بك</h2>
      <p class="muted">أدر عماراتك ووحداتك وعقودك ووصولاتك من هاتفك.</p>
      <button class="btn big-btn" data-act="authMode" data-id="login">تسجيل الدخول</button>
      <button class="btn ghost big-btn" data-act="authMode" data-id="signup">إنشاء حساب جديد</button>
    </div></div>`;
  if(m === 'login') return `<div class="auth">
    <div class="card">
      <h3>تسجيل الدخول</h3>
      <form data-form="login">
        <div><label>البريد الإلكتروني</label><input type="email" name="email" required autocomplete="email"></div>
        <div style="margin-top:10px"><label>كلمة المرور</label><input type="password" name="password" required autocomplete="current-password"></div>
        <div class="toolbar" style="margin-top:12px"><button class="btn big-btn">دخول</button></div>
      </form>
      ${forgotBlock()}
    </div>
    ${back}</div>`;
  if(m === 'signup') return `<div class="auth">
    <div class="card">
      <h3>حساب جديد</h3>
      <p class="muted">سنرسل رمز تأكيد من 6 أرقام إلى بريدك. تحصل بعده على 3 أيام مجانية.</p>
      <form data-form="register">
        <div><label>اسمك</label><input name="username" required></div>
        <div style="margin-top:10px"><label>البريد الإلكتروني</label><input type="email" name="email" required autocomplete="email"></div>
        <div style="margin-top:10px"><label>كلمة المرور (6 أحرف على الأقل)</label><input type="password" name="password" required minlength="6" autocomplete="new-password"></div>
        <div class="toolbar" style="margin-top:12px"><button class="btn big-btn">إرسال رمز التأكيد</button></div>
      </form>
    </div>
    ${back}</div>`;
  return `<div class="auth">
    <div class="card">
      <h3>أدخل رمز التأكيد</h3>
      <p class="muted">أرسلنا رمزاً من 6 أرقام إلى <b dir="ltr">${esc(ui.auth.email)}</b>.</p>
      <form data-form="verify">
        <div><label>الرمز</label><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code" style="font-size:22px;letter-spacing:6px;text-align:center"></div>
        <div class="toolbar" style="margin-top:12px"><button class="btn big-btn">تأكيد الحساب</button></div>
      </form>
      <div class="toolbar" style="margin-top:8px"><button type="button" class="btn ghost" data-act="resendCode">إعادة إرسال الرمز</button></div>
    </div>
    ${back}</div>`;
}

function forgotBlock(){
  return `<details style="margin-top:12px"><summary>نسيت كلمة المرور؟</summary>
    <form data-form="forgot" style="margin-top:8px">
      <p class="muted" style="font-size:13px">أدخل بريدك وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.</p>
      <div><label>البريد الإلكتروني</label><input type="email" name="email" required></div>
      <div class="toolbar" style="margin-top:8px"><button class="btn ghost">إرسال رابط الاستعادة</button></div>
    </form></details>`;
}
function newPasswordView(){
  return `<div class="card auth">
    <h3>تعيين كلمة مرور جديدة</h3>
    <form data-form="newpass">
      <div><label>كلمة المرور الجديدة (6 أحرف على الأقل)</label><input type="password" name="password" required minlength="6" autocomplete="new-password"></div>
      <div class="toolbar" style="margin-top:12px"><button class="btn">حفظ كلمة المرور</button></div>
    </form></div>`;
}

function blockedView(){
  const why = me && me.status === 'suspended'
    ? 'تم إيقاف هذا الحساب من قِبل المطور.'
    : 'انتهت مدة الاشتراك ولم تُسجَّل الرسوم بعد.';
  return `<div class="card auth">
    <h3>لا يمكن استخدام التطبيق الآن</h3>
    <p>${why}</p>
    <p class="muted">للمتابعة حوّل قيمة الاشتراك إلى المحفظة التالية، ثم أرسل إشعار الدفع للمطور لتفعيل الحساب. بياناتك محفوظة ولن تُحذف.</p>
    ${payBox()}
    <div class="toolbar"><button class="btn" data-act="copyWallet">نسخ رقم المحفظة</button><button class="btn ghost" data-act="logout">تسجيل الخروج</button></div>
  </div>`;
}

function feeNotice(){
  if(!me || !me.fee_paid_until) return '';
  const left = dayDiff(todayStr(), me.fee_paid_until);
  if(left > 7) return '';
  return `<div class="notice no-print">⏳ ينتهي اشتراكك في ${fmtDate(me.fee_paid_until)} (بعد ${Math.max(left,0)} يوم). تواصل مع المطور لتجديد الاشتراك لتجنب إيقاف الحساب.</div>`;
}

const VIEWS = {
  admin: () => adminView(),
  dashboard: () => vDashboard(),
  buildings: () => vBuildings(),
  contracts: () => ui.contractEdit ? contractFormView(ui.contractEdit) : vContracts(),
  receipts: () => vReceipts(),
  reminders: () => vReminders(),
  settings: () => vSettings(),
  about: () => vAbout()
};

function summaryTable(bid){
  const s = summary(bid);
  const keys = Object.keys(s);
  if(!keys.length) return '<div class="muted">لا توجد أرقام مالية لهذا الشهر بعد.</div>';
  return `<div class="scroll"><table>
    <tr><th>العملة</th><th>المحصّل هذا الشهر</th><th>المتبقي / المتأخرات</th><th>المصروفات هذا الشهر</th></tr>
    ${keys.map(c => `<tr><td>${esc(curOf(c)?.name || c)}</td><td>${money(s[c].collected,c)}</td><td class="txt-late">${money(s[c].owed,c)}</td><td>${money(s[c].expenses,c)}</td></tr>`).join('')}
  </table></div>`;
}


function copyrightLine(){
  return `<p class="muted" style="text-align:center;font-size:13px;margin:18px 0">© ${APP_INFO.year} ${esc(APP_INFO.owner)}. جميع الحقوق محفوظة. الإصدار <span dir="ltr">${esc(APP_INFO.version)}</span></p>`;
}
function contactRow(label, value){
  return `<tr><th>${label}</th><td>${value ? esc(value) : '<span class="muted">لم يُضَف بعد</span>'}</td></tr>`;
}
function vAbout(){
  return `
  <div class="card">
    <h3>نبذة عن التطبيق</h3>
    <p>${esc(APP_INFO.name)} تطبيق لإدارة العماير والوحدات والعقود وتحصيل الإيجارات، مع وصولات وتذكيرات عبر واتساب وتقارير مالية لكل عملة.</p>
    <p class="muted">بياناتك محفوظة على السيرفر، ولا يطّلع عليها أحد غيرك.</p>
  </div>
  <div class="card">
    <h3>التواصل</h3>
    <div class="scroll"><table class="contact">
      ${contactRow('الجوال', APP_INFO.phone)}
      ${contactRow('البريد', APP_INFO.email)}
    </table></div>
  </div>
  <div class="card">
    <h3>شروط الاستخدام</h3>
    <ol class="terms-list">
      <li>التطبيق أداة لتنظيم بيانات الإيجار والتحصيل، ولا يغني عن العقود الورقية الموقعة من الأطراف.</li>
      <li>أنت مسؤول عن دقة البيانات التي تُدخلها، وعن صحة الأرقام والتواريخ والمبالغ في العقود والوصولات.</li>
      <li>أرسل رسائل واتساب بنفسك بعد مراجعتها، فالتطبيق يجهّز الرسالة فقط ولا يرسلها تلقائياً.</li>
      <li>لا تشارك بيانات دخولك مع أحد، وأنت مسؤول عن أي عملية تتم من حسابك.</li>
      <li>الاشتراك يحدد مدة الوصول إلى التطبيق. عند انتهاء الاشتراك تبقى بياناتك محفوظة، وتستعيد الوصول بعد التجديد.</li>
      <li>لا يتحمل المطور مسؤولية الخسائر المالية أو القانونية الناتجة عن الاعتماد على البيانات دون مراجعة، أو عن انقطاع الإنترنت، أو سوء الاستخدام.</li>
      <li>يُحتفظ بالحق في تعديل هذه الشروط، وسيُعلن عن أي تغيير جوهري داخل التطبيق.</li>
    </ol>
    <p class="muted" style="font-size:12px">هذه الصيغة مبدئية، ويُنصح بمراجعتها من محامٍ قبل الاعتماد عليها رسمياً.</p>
  </div>
  <div class="card">
    <h3>حقوق الطبع والنشر</h3>
    <p>التطبيق وتصميمه وكوده ومحتواه ملك ${esc(APP_INFO.owner)}. لا يجوز نسخه أو إعادة نشره أو بيعه أو تعديله لأغراض تجارية دون إذن كتابي.</p>
  </div>
  ${copyrightLine()}`;
}

function attentionCard(){
  const t = todayStr();
  const items = db.contracts.map(c => {
    const i = contractInfo(c);
    if(!i.active) return null;
    if(i.owed > 0) return {c, i, kind:'late'};
    if(i.nextDue && i.dueIn <= 5) return {c, i, kind:'near'};
    return null;
  }).filter(Boolean);
  if(!items.length) return `<div class="card"><h3>يحتاج متابعة</h3><p class="ok">لا توجد متأخرات ولا استحقاقات قريبة. ✓</p></div>`;
  const rows = items.map(({c, i, kind}) => {
    const u = db.units.find(x => x.id === c.unitId) || {};
    const b = db.buildings.find(x => x.id === u.buildingId) || {};
    const label = kind === 'late'
      ? `<span class="txt-late">متأخر ${money(i.owed, c.currency)}</span>`
      : `استحقاق بعد ${Math.max(i.dueIn, 0)} يوم`;
    return `<tr>
      <td>${esc(c.tenantName)}</td><td>${esc(b.name)} — ${esc(u.number)}</td>
      <td>${label}</td>
      <td class="row-actions">
        ${c.tenantPhone ? `<button class="btn sm wa" data-act="remind" data-id="${c.id}">واتساب</button>` : ''}
        <button class="btn sm ghost" data-act="go" data-id="#/reminders">التذكيرات</button></td></tr>`;
  }).join('');
  return `<div class="card"><h3>يحتاج متابعة (${items.length})</h3>
    <div class="scroll"><table>
      <tr><th>المستأجر</th><th>العين</th><th>الحالة</th><th></th></tr>${rows}</table></div></div>`;
}

function vDashboard(){
  const totals = summary(null);
  const keys = Object.keys(totals);
  const kpis = keys.length ? keys.map(c => {
    const t = totals[c];
    return `<div class="card">
      <div class="muted">${esc(curOf(c)?.name || c)}</div>
      <div class="kv">المحصّل هذا الشهر: <b>${money(t.collected,c)}</b></div>
      <div class="kv">المتبقي / المتأخرات: <b class="txt-late">${money(t.owed,c)}</b></div>
      <div class="kv">المصروفات هذا الشهر: <b>${money(t.expenses,c)}</b></div>
    </div>`;
  }).join('') : '<div class="card muted">لا توجد بيانات مالية بعد. ابدأ بإضافة عمارة من قسم العماير.</div>';

  const buildings = db.buildings.length ? db.buildings.map(b => {
    const us = db.units.filter(u => u.buildingId === b.id);
    const tiles = us.map(u => {
      const s = unitState(u); const st = STATUS[s.s];
      return `<div class="tile ${st.cls}">
        <div class="tn">${esc(u.type)}</div>
        <div class="tt">وحدة ${esc(u.number)}</div>
        <div class="ts">${s.c ? esc(tenantOf(s.c)) : 'لا يوجد مستأجر'}</div>
        <div class="ts">${st.label}</div></div>`;
    }).join('') || '<div class="muted">لا توجد وحدات</div>';
    return `<div class="card"><h3>${esc(b.name)}</h3><div class="tiles">${tiles}</div>${summaryTable(b.id)}</div>`;
  }).join('') : '';

  return `
    ${feeNotice()}
    <div class="kpis">${kpis}</div>
    ${attentionCard()}
    ${buildings}
    <div class="card">
      <h3>كل الوحدات</h3>
      <div id="unitFilters" class="toolbar">
        <input id="fq" placeholder="بحث بالعمارة، رقم الوحدة، أو اسم المستأجر" value="${esc(ui.fq)}" style="min-width:260px">
        <select id="fcur"><option value="">كل العملات</option>
          ${db.currencies.map(c => `<option value="${c.code}" ${ui.fcur===c.code?'selected':''}>${esc(c.name)}</option>`).join('')}</select>
        <select id="fst"><option value="">كل الحالات</option>
          ${Object.entries(STATUS).map(([k,v]) => `<option value="${k}" ${ui.fst===k?'selected':''}>${v.label}</option>`).join('')}</select>
      </div>
      <div id="unitsTable">${unitsTableHtml()}</div>
    </div>`;
}

function unitRows(){
  return db.units.map(u => {
    const b = db.buildings.find(x => x.id === u.buildingId) || {name:'—'};
    const s = unitState(u);
    const nxt = s.info && s.info.nextDue ? fmtDate(s.info.nextDue) : '—';
    const sentRem = db.log.some(l => l.unitId === u.id && l.month === curMonth() && l.kind === 'reminder');
    return {u, b, s, nxt, sentRem};
  });
}
function unitsTableHtml(){
  const q = (ui.fq || '').trim().toLowerCase();
  const rows = unitRows().filter(r => {
    if(q && !`${r.b.name} ${r.u.number} ${tenantOf(r.s.c)}`.toLowerCase().includes(q)) return false;
    if(ui.fcur && (!r.s.c || r.s.c.currency !== ui.fcur)) return false;
    if(ui.fst && r.s.s !== ui.fst) return false;
    return true;
  });
  if(!rows.length) return '<div class="muted">لا توجد نتائج مطابقة.</div>';
  return `<div class="scroll"><table>
    <tr><th>العمارة</th><th>الوحدة</th><th>النوع</th><th>المستأجر</th><th>الإيجار</th><th>الحالة</th><th>الاستحقاق القادم</th><th>تذكير هذا الشهر</th><th>إجراءات</th></tr>
    ${rows.map(r => {
      const c = r.s.c; const st = STATUS[r.s.s];
      const actions = c
        ? `<button class="btn sm ghost" data-act="printContract" data-id="${c.id}">عقد</button>
           <button class="btn sm ghost" data-act="go" data-id="#/receipts">وصل</button>
           ${c.tenantPhone ? `<button class="btn sm wa" data-act="remind" data-id="${c.id}">واتساب</button>` : ''}`
        : `<button class="btn sm" data-act="newContractFor" data-id="${r.u.id}">عقد جديد</button>`;
      return `<tr>
        <td>${esc(r.b.name)}</td><td>${esc(r.u.number)}</td><td>${esc(r.u.type)}</td>
        <td>${c ? esc(c.tenantName) : '—'}</td>
        <td>${c ? money(c.rent,c.currency) : '—'}</td>
        <td><span class="badge b-${st.cls}">${st.label}</span></td>
        <td>${r.nxt}</td>
        <td>${c ? (r.sentRem ? '<span class="ok">✓ تم</span>' : '<span class="muted">لم يُرسل</span>') : '—'}</td>
        <td class="row-actions">${actions}</td></tr>`;
    }).join('')}
  </table></div>`;
}
function updateUnits(){
  const el = $('#unitsTable');
  if(el) el.innerHTML = unitsTableHtml();
}

/* ----- العماير ----- */
function vBuildings(){
  const cards = db.buildings.map(b => {
    const us = db.units.filter(u => u.buildingId === b.id);
    return `<div class="card">
      <div class="toolbar">
        <h3 style="margin:0;flex:1">${esc(b.name)}</h3>
        <span class="muted">${esc(b.street)} · ${esc(b.alley)}</span>
        <button class="btn sm ghost" data-act="editBuilding" data-id="${b.id}">تعديل</button>
        <button class="btn sm" data-act="addUnit" data-id="${b.id}">+ وحدة</button>
        <button class="btn sm danger" data-act="delBuilding" data-id="${b.id}">حذف</button>
      </div>
      <div class="muted">المالك / الوكيل: ${esc(b.ownerName)} (${esc(b.ownerCapacity)})</div>
      <div class="scroll"><table>
        <tr><th>الوحدة</th><th>النوع</th><th>الغرض</th><th></th></tr>
        ${us.map(u => `<tr><td>${esc(u.number)}</td><td>${esc(u.type)}</td><td>${esc(u.purpose)}</td>
          <td><button class="btn sm danger" data-act="delUnit" data-id="${u.id}">حذف</button></td></tr>`).join('')
          || '<tr><td colspan="4" class="muted">لا توجد وحدات</td></tr>'}
      </table></div>
      <h4 style="margin:12px 0 6px">المستأجرون في هذه العمارة</h4>${tenantsTable(b.id)}</div>`;
  }).join('');
  return `<div class="toolbar"><button class="btn" data-act="addBuilding">+ عمارة جديدة</button></div>
    ${cards || '<div class="card muted">لا توجد عماير بعد. أضف عمارة باسمها ثم أضف وحداتها.</div>'}`;
}
function tenantsTable(bid){
  const unitIds = db.units.filter(u => u.buildingId === bid).map(u => u.id);
  const list = db.contracts.filter(c => unitIds.includes(c.unitId));
  if(!list.length) return '<p class="muted">لا يوجد مستأجرون في هذه العمارة بعد.</p>';
  const lbl = {paid:'مدفوع', near:'قريب الاستحقاق', late:'متأخر', upcoming:'عقد قادم', ended:'منتهي'};
  return `<div class="scroll"><table>
    <tr><th>المستأجر</th><th>الجوال</th><th>الوحدة</th><th>الإيجار</th><th>الحالة</th></tr>
    ${list.map(c => {
      const u = db.units.find(x => x.id === c.unitId) || {};
      const st = contractInfo(c).status;
      return `<tr><td>${esc(c.tenantName)}</td><td dir="ltr">${esc(c.tenantPhone)}</td><td>${esc(u.number)}</td>
        <td>${money(c.rent,c.currency)}</td><td>${lbl[st] || ''}</td></tr>`;
    }).join('')}</table></div>`;
}
function buildingFormHtml(b = {}){
  const terms = (b.terms || DEFAULT_TERMS).join('\n');
  return `<form data-form="building">
    <input type="hidden" name="id" value="${esc(b.id||'')}">
    <div class="form-grid">
      <div><label>اسم العمارة</label><input name="name" required value="${esc(b.name)}"></div>
      <div><label>الشارع</label><input name="street" value="${esc(b.street)}"></div>
      <div><label>الحارة</label><input name="alley" value="${esc(b.alley)}"></div>
      <div><label>اسم المالك أو الوكيل</label><input name="ownerName" required value="${esc(b.ownerName)}"></div>
      <div><label>الصفة</label><select name="ownerCapacity">${['مالك','وكيل'].map(x => `<option ${b.ownerCapacity===x?'selected':''}>${x}</option>`).join('')}</select></div>
      <div><label>رقم الهوية</label><input name="ownerId" value="${esc(b.ownerId)}"></div>
    </div>
    <label style="margin-top:10px">الشروط والبنود الافتراضية لعقود هذه العمارة (سطر لكل بند)</label>
    <textarea name="terms" rows="7">${esc(terms)}</textarea>
    <div class="toolbar" style="margin-top:12px"><button class="btn">حفظ</button><button type="button" class="btn ghost" data-act="closeModal">إلغاء</button></div>
  </form>`;
}
function unitFormHtml(bid){
  return `<form data-form="unit">
    <input type="hidden" name="buildingId" value="${esc(bid)}">
    <div class="form-grid">
      <div><label>رقم الوحدة</label><input name="number" required></div>
      <div><label>النوع (اختياري)</label><input name="type" list="typeList" placeholder="شقة، محل، منزل، أو اكتب ما تريد"><datalist id="typeList">${UNIT_TYPES.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div><label>الغرض</label><input name="purpose" value="سكن"></div>
      <div><label>عدد الغرف والمرافق</label><input name="layout" list="layoutList" placeholder="مثال: غرفتين ومجلس"><datalist id="layoutList">${LAYOUT_PRESETS.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
    </div>
    <div class="toolbar" style="margin-top:12px"><button class="btn">إضافة الوحدة</button><button type="button" class="btn ghost" data-act="closeModal">إلغاء</button></div>
  </form>`;
}

/* ----- العقود ----- */
function vContracts(){
  const top = `<div class="toolbar"><button class="btn" data-act="newContract">+ عقد جديد</button>
    <button class="btn ghost" data-act="printBlankContract">طباعة نموذج عقد فارغ</button>
    <button class="btn ghost" data-act="pdfBlank">عقد فارغ PDF</button></div>`;
  if(!db.contracts.length) return top + `<div class="card muted">لا توجد عقود بعد.</div>`;
  const labels = {paid:'مدفوع', near:'قريب الاستحقاق', late:'متأخر', upcoming:'عقد قادم', ended:'منتهي'};
  const cards = db.contracts.slice().reverse().map(c => {
    const u = db.units.find(x => x.id === c.unitId) || {};
    const b = db.buildings.find(x => x.id === u.buildingId) || {};
    const i = contractInfo(c);
    const cls = i.status === 'upcoming' || i.status === 'ended' ? 'vacant' : i.status;
    return `<div class="card contract-card">
      <div class="admin-head"><b>${esc(c.tenantName)}</b><span class="badge b-${cls}">${labels[i.status]}</span></div>
      <div class="muted">${esc(c.serial)} · ${esc(b.name)} — ${esc(u.number)}${u.type ? ' (' + esc(u.type) + ')' : ''}</div>
      <div class="contract-meta">
        <span>الإيجار: <b>${rentText(c)}</b></span>
        <span>المدة: ${fmtDate(c.startDate)} → ${fmtDate(i.end)}</span>
        <span dir="ltr">${esc(c.tenantPhone)}</span>
      </div>
      <div class="btn-row">
        <button class="btn sm ghost" data-act="printContract" data-id="${c.id}">طباعة</button>
        <button class="btn sm" data-act="pdfContract" data-id="${c.id}">إرسال PDF</button>
        <button class="btn sm ghost" data-act="editContract" data-id="${c.id}">تعديل</button>
        <button class="btn sm ghost" data-act="extendContract" data-id="${c.id}">تمديد</button>
        <button class="btn sm danger" data-act="delContract" data-id="${c.id}">حذف</button>
      </div>
    </div>`;
  }).join('');
  return top + cards;
}
function contractFormView(id){
  const isNew = id === 'new';
  const c = isNew ? {} : (db.contracts.find(x => x.id === id) || {});
  const preferred = c.unitId || ui.preUnit || (db.units[0] || {}).id;
  const u0 = db.units.find(x => x.id === preferred) || {};
  const b0 = db.buildings.find(x => x.id === u0.buildingId) || {};
  const unitOpts = db.units.map(u => {
    const b = db.buildings.find(x => x.id === u.buildingId) || {};
    return `<option value="${u.id}" ${preferred===u.id?'selected':''}>${esc(b.name)} — وحدة ${esc(u.number)} ${u.type ? '(' + esc(u.type) + ')' : ''}</option>`;
  }).join('');
  const curOpts = db.currencies.map(x => `<option value="${x.code}" ${(c.currency||db.currencies[0].code)===x.code?'selected':''}>${esc(x.name)} (${esc(x.code)})</option>`).join('');
  const inp = (label,name,val='',type='text',extra='') =>
    `<div><label>${label}</label><input type="${type}" name="${name}" value="${esc(val)}" ${extra}></div>`;
  const terms = (c.terms || b0.terms || DEFAULT_TERMS).join('\n');
  return `<div class="card"><h3>${isNew ? 'عقد جديد' : 'تعديل العقد ' + esc(c.serial)}</h3>
    <p class="muted">الحقول التي تتركها فارغة تظهر خطوطاً فارغة في الطباعة لتعبئتها بخط اليد. خانات توقيع الأطراف والشهود تبقى دائماً فارغة للتوقيع الورقي.</p>
    <form data-form="contract">
      <input type="hidden" name="id" value="${isNew ? '' : esc(c.id)}">
      <h4>العين المؤجرة</h4>
      <div class="form-grid">
        <div><label>العمارة / الوحدة</label><select name="unitId" required>${unitOpts}</select></div>
        ${inp('الشارع','street', c.street ?? b0.street ?? '')}
        ${inp('الحارة','alley', c.alley ?? b0.alley ?? '')}
        ${inp('الغرض من الإيجار','purpose', c.purpose ?? u0.purpose ?? 'سكن')}
      </div>
      <h4>الطرف الأول (المالك أو الوكيل)</h4>
      <div class="form-grid">
        ${inp('الاسم','ownerName', c.ownerName ?? b0.ownerName ?? '', 'text', 'required')}
        <div><label>الصفة</label><select name="ownerCapacity">${['مالك','وكيل'].map(x => `<option ${((c.ownerCapacity ?? b0.ownerCapacity)===x)?'selected':''}>${x}</option>`).join('')}</select></div>
        ${inp('رقم الهوية','ownerId', c.ownerId ?? b0.ownerId ?? '')}
      </div>
      <h4>تكوين العقار</h4>
      <div class="form-grid">
        <div><label>عدد الغرف والمرافق (اكتب ما تريد)</label><input name="composition" list="compList" value="${esc(c.composition ?? u0.layout ?? '')}" placeholder="مثال: غرفتين ومجلس"><datalist id="compList">${LAYOUT_PRESETS.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      </div>
      <h4>الطرف الثاني (المستأجر)</h4>
      <div class="form-grid">
        ${inp('الاسم','tenantName', c.tenantName ?? '', 'text', 'required')}
        ${inp('رقم الجوال لواتساب (بصيغة دولية مثل 967...)','tenantPhone', c.tenantPhone ?? '', 'tel')}
        ${inp('رقم الهوية','tenantId', c.tenantId ?? '')}
      </div>
      <h4>الضامن والشهود (اختياري، اتركه فارغاً للتعبئة اليدوية)</h4>
      <div class="form-grid">
        ${inp('اسم الضامن','gName', c.gName ?? '')}
        ${inp('جوال الضامن','gPhone', c.gPhone ?? '', 'tel')}
        ${inp('اسم الشاهد الأول','w1', c.w1 ?? '')}
        ${inp('اسم الشاهد الثاني','w2', c.w2 ?? '')}
      </div>
      <h4>المالية والمدة</h4>
      <div class="form-grid">
        ${inp('الإيجار الشهري','rent', c.rent ?? '', 'number', 'min="0" step="any" required')}
        <div><label>العملة</label><select name="currency">${curOpts}</select></div>
        ${inp('تاريخ البداية','startDate', c.startDate ?? todayStr(), 'date', 'required')}
        ${inp('المدة (بالأشهر)','months', c.months ?? 12, 'number', 'min="1"')}
        ${isNew ? `
          <div><label>المبلغ المدفوع مقدماً (القيمة)</label><input type="number" name="prepaidValue" min="0" value="0"></div>
          <div><label>وحدة المقدم</label><select name="prepaidUnit"><option>أشهر</option><option>أيام</option></select></div>
          <div><label>طريقة دفع المقدم</label><select name="prepaidMethod">${METHODS.map(m => `<option>${m}</option>`).join('')}</select></div>`
        : ''}
      </div>
      ${isNew ? '' : `<p class="muted">المبلغ المدفوع مقدماً عند الإنشاء: ${money(c.prepaidAmount || 0, c.currency)}. الدفعات اللاحقة تُدار من قسم الوصولات.</p>`}
      <h4>الشروط والبنود (قابلة للتخصيص لهذا العقد)</h4>
      <textarea name="terms" rows="7">${esc(terms)}</textarea>
      <div class="toolbar" style="margin-top:12px">
        <button class="btn">حفظ العقد</button>
        <button type="button" class="btn ghost" data-act="printContractDraft">معاينة وطباعة</button>
        <button type="button" class="btn ghost" data-act="cancelContract">إلغاء</button>
      </div>
    </form></div>`;
}

/*
  نموذج العقد الورقي: كل حقل له قيمة يُطبع كما هو، والحقل الفارغ يُطبع خطاً فارغاً للتعبئة اليدوية.
  خانات توقيع الأطراف والشهود والختم تُطبع دائماً فارغة.
*/
function contractHtml(c = {}){
  const u = db.units.find(x => x.id === c.unitId) || {};
  const b = db.buildings.find(x => x.id === u.buildingId) || {};
  const L = v => `<span class="ln">${has(v) ? esc(v) : ''}</span>`;
  const sig = `<span class="sig"></span>`;
  const parts = s => has(s) ? String(s).split('-') : [];
  const DT = p => [p[2], p[1], p[0]].map(L).join(' / ');
  const sd = has(c.startDate) ? c.startDate : '';
  const ed = sd && has(c.months) ? endDate(sd, Number(c.months)) : '';
  const cd = parts(c.createdAt), sdP = parts(sd), edP = parts(ed);
  const cur = has(c.currency) ? (curOf(c.currency)?.name || c.currency) : '';
  const rent = has(c.rent) ? thousandsText(c.rent, c.currency) : '';
  const prepaid = Number(c.prepaidAmount) > 0
    ? `${thousandsText(c.prepaidAmount, c.currency)} ${curOf(c.currency)?.name || ''}` : '';
  const termsList = (Array.isArray(c.terms) && c.terms.length) ? c.terms : (b.terms || DEFAULT_TERMS);
  const terms = termsList.map((t, i) => `<p class="term"><span class="num">${i+1}-</span> ${esc(t)}</p>`).join('');
  const compTxt = has(c.composition) ? String(c.composition).trim() : (has(u.layout) ? String(u.layout).trim() : (u.type || ''));
  const unitTxt = has(u.number) ? `وحدة ${u.number} ${compTxt}` : compTxt;
  return `<div class="paper">
    <div class="serial">${has(c.serial) ? esc(c.serial) : ''}</div>
    <div class="ttl"><span>عقد إتفاقية تأجير</span></div>
    <p class="row">إنه في يوم ${DT(cd)} م أجر المالك / وكيل المالك ${L(c.ownerName)} صاحب ومالك العمارة</p>
    <p class="row">الكائنة ${L(b.name)} والمكونة من ${L(unitTxt)} للمستأجر ${L(c.tenantName)}</p>
    <p class="row">الذي يحمل بطاقة رقم ${L(c.tenantId)} صادرة من ${L('')} بتاريخ ${L('')} م</p>
    <p class="row">وذلك ابتداء من تاريخ ${DT(sdP)} م بموجب هذه الشروط</p>
    <p class="row">يوافق الطرف الأول على تأجير الطرف الثاني العين المذكورة في مقدمة العقد، والواقعة في شارع ${L(c.street)} حارة ${L(c.alley)} جوار ${L('')} الغرض من الإيجار ${L(c.purpose)}</p>
    <p class="row">بإيجار شهري مبلغ وقدره ${L(rent)} ${L(cur)}</p>
    <p class="row">إبتداء من تاريخ ${DT(sdP)} وينتهي في ${DT(edP)}</p>
    <p class="row">دفع الطرف الثاني مبلغ وقدره ${L(prepaid)} وذلك مقدم عن ${L('')} شهر</p>
    <p class="row">قام الطرف الثاني بمعاينة العين المؤجرة وارتضى بها كما وافق على الشروط التالية والتزم بها:</p>
    ${terms}
    <p class="center end">هذا ما تم الإتفاق عليه. والله ولي التوفيق ،،،</p>
    <div class="sec-h">الضامن</div>
    <p class="row">أنا الواضع اسمي ${L(c.gName)} أضمن للأخ ${L(c.tenantName)} وألتزم بإحضاره وأكون مسؤولاً مسؤولية كاملة على البنود الواردة أعلاه.</p>
    <p class="row">اسم الضامن: ${L(c.gName)} &nbsp; التوقيع: ${sig}</p>
    <div class="sigs">
      <div>الطرف الثاني (المستأجر)<br>الاسم: ${L(c.tenantName)}<br>التوقيع: ${sig}</div>
      <div>الطرف الأول (المالك - القائم عليه)<br>الاسم: ${L(c.ownerName)}<br>التوقيع: ${sig}</div>
      <div>الشاهد الثاني<br>الاسم: ${L(c.w2)}<br>التوقيع: ${sig}</div>
      <div>الشاهد الأول<br>الاسم: ${L(c.w1)}<br>التوقيع: ${sig}</div>
    </div>
  </div>`;
}

/* ----- الوصولات والمحاسبة ----- */
function ctxFor(c, extra = {}){
  const i = contractInfo(c);
  const u = db.units.find(x => x.id === c.unitId) || {};
  const b = db.buildings.find(x => x.id === u.buildingId) || {};
  const amount = i.owed > 0 ? i.owed : Number(c.rent);
  return {
    tenant:c.tenantName, unit:`${u.number}${u.type ? ' (' + u.type + ')' : ''}`, building:b.name,
    amount:money(amount,c.currency), date:i.nextDue ? fmtDate(i.nextDue) : '—',
    month:monthLabel(curMonth()), serial:c.serial, remainder:remainderText(i.owed,c.currency),
    ...extra
  };
}
function receiptHtml(r){
  const c = db.contracts.find(x => x.id === r.contractId) || {};
  const u = db.units.find(x => x.id === c.unitId) || {};
  const b = db.buildings.find(x => x.id === u.buildingId) || {};
  return `<div class="rcpt">
    <h2 style="text-align:center;text-decoration:underline">وصل استلام إيجار</h2>
    <div style="display:flex;justify-content:space-between"><div>رقم الوصل: <b>${esc(r.serial)}</b></div><div>التاريخ: ${fmtDate(r.date)}</div></div>
    <p>استلمنا من السيد/ة <b>${esc(c.tenantName)}</b> مبلغاً وقدره <b>${money(r.amount,r.currency)}</b>.</p>
    <p>عن إيجار شهر <b>${monthLabel(r.month)}</b> للوحدة <b>${esc(u.number)} ${u.type ? '(' + esc(u.type) + ')' : ''}</b> في <b>${esc(b.name)}</b>.</p>
    <p>طريقة الدفع: ${esc(r.method)}${r.note ? ' — ' + esc(r.note) : ''}</p>
    <p>المتبقي بعد هذا الدفع: <b>${remainderText(r.remainder,r.currency)}</b></p>
    <div class="sign-row"><div>توقيع المستلم<br>..............</div><div>الختم</div></div>
  </div>`;
}
function vReceipts(){
  const opts = db.contracts.map(c => {
    const u = db.units.find(x => x.id === c.unitId) || {};
    const i = contractInfo(c);
    return `<option value="${c.id}">${esc(c.tenantName)} — وحدة ${esc(u.number)} ${i.active ? '' : '(غير نشط)'}</option>`;
  }).join('');
  const first = db.contracts[0];
  const firstInfo = first ? contractInfo(first) : null;
  const defAmt = first ? (firstInfo.owed > 0 ? firstInfo.owed : first.rent) : '';

  const rows = db.receipts.slice().reverse().map(r => {
    const c = db.contracts.find(x => x.id === r.contractId) || {};
    const u = db.units.find(x => x.id === c.unitId) || {};
    const i = contractInfo(c);
    return `<tr>
      <td>${esc(r.serial)}</td><td>${fmtDate(r.date)}</td><td>${monthLabel(r.month)}</td>
      <td>${esc(c.tenantName)}</td><td>${esc(u.number)}</td>
      <td>${money(r.amount,r.currency)}</td><td>${esc(r.method)}</td>
      <td>${remainderText(r.remainder,r.currency)} <span class="muted">(الآن: ${remainderText(i.owed,c.currency)})</span></td>
      <td class="row-actions">
        <button class="btn sm ghost" data-act="printReceipt" data-id="${r.id}">طباعة</button>
        ${c.tenantPhone ? `<button class="btn sm wa" data-act="waReceipt" data-id="${r.id}">واتساب</button>` : ''}
        <button class="btn sm ghost" data-act="copyReceipt" data-id="${r.id}">نسخ الرسالة</button></td></tr>`;
  }).join('');

  const billRows = db.bills.slice().reverse().map(b => {
    const bl = db.buildings.find(x => x.id === b.buildingId) || {};
    const u = db.units.find(x => x.id === b.unitId);
    return `<tr><td>${fmtDate(b.date)}</td><td>${esc(bl.name)}${u ? ' — وحدة ' + esc(u.number) : ''}</td><td>${esc(b.kind)}</td>
      <td>${money(b.amount,b.currency)}</td><td>${esc(b.reading)}</td><td>${esc(b.note)}</td>
      <td><button class="btn sm danger" data-act="delBill" data-id="${b.id}">حذف</button></td></tr>`;
  }).join('');

  return `
  <div class="card">
    <h3>إصدار وصل جديد</h3>
    ${first ? `<form data-form="receipt">
      <div class="form-grid">
        <div><label>العقد / المستأجر</label><select name="contractId" id="rcContract">${opts}</select></div>
        <div><label>المبلغ المستلم</label><input type="number" min="0" step="any" name="amount" id="rcAmount" value="${defAmt}" required></div>
        <div><label>الشهر المدفوع عنه</label><input type="month" name="month" value="${curMonth()}" required></div>
        <div><label>تاريخ الاستلام</label><input type="date" name="date" value="${todayStr()}" required></div>
        <div><label>طريقة الدفع</label><select name="method">${METHODS.map(m => `<option>${m}</option>`).join('')}</select></div>
        <div><label>ملاحظة</label><input name="note" placeholder="مثال: دفعة جزئية"></div>
      </div>
      <p class="muted" id="rcPreview" style="margin-top:8px"></p>
      <div class="toolbar"><button class="btn">إصدار الوصل</button></div>
    </form>` : '<p class="muted">أضف عقداً أولاً.</p>'}
  </div>
  <div class="card">
    <div class="toolbar"><h3 style="margin:0;flex:1">سجل الوصولات</h3>
      <button class="btn ghost sm" data-act="exportCsv">تصدير CSV</button></div>
    <div class="scroll"><table>
      <tr><th>الرقم</th><th>التاريخ</th><th>الشهر</th><th>المستأجر</th><th>الوحدة</th><th>المبلغ</th><th>الطريقة</th><th>المتبقي بعد الوصل</th><th></th></tr>
      ${rows || '<tr><td colspan="9" class="muted">لا توجد وصولات.</td></tr>'}
    </table></div>
  </div>
  <div class="card">
    <h3>سجل الفواتير والعدادات والمصروفات</h3>
    ${db.buildings.length ? `<form data-form="bill">
      <div class="form-grid">
        <div><label>العمارة</label><select name="buildingId" id="blBuilding">${db.buildings.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div>
        <div><label>الوحدة (اختياري)</label><select name="unitId"><option value="">عامة للعمارة</option>
          ${db.units.map(u => `<option value="${u.id}">${esc(u.number)} ${u.type ? '(' + esc(u.type) + ')' : ''}</option>`).join('')}</select></div>
        <div><label>النوع</label><select name="kind">${BILL_KINDS.map(k => `<option>${k}</option>`).join('')}</select></div>
        <div><label>المبلغ</label><input type="number" min="0" step="any" name="amount" required></div>
        <div><label>العملة</label><select name="currency">${db.currencies.map(c => `<option value="${c.code}">${esc(c.name)}</option>`).join('')}</select></div>
        <div><label>التاريخ</label><input type="date" name="date" value="${todayStr()}" required></div>
        <div><label>قراءة العداد (اختياري)</label><input name="reading"></div>
        <div><label>ملاحظة</label><input name="note"></div>
      </div>
      <div class="toolbar" style="margin-top:10px"><button class="btn">حفظ القيد</button></div>
    </form>` : '<p class="muted">أضف عمارة أولاً.</p>'}
    <div class="scroll"><table>
      <tr><th>التاريخ</th><th>العمارة</th><th>النوع</th><th>المبلغ</th><th>القراءة</th><th>ملاحظة</th><th></th></tr>
      ${billRows || '<tr><td colspan="7" class="muted">لا توجد قيود.</td></tr>'}
    </table></div>
  </div>`;
}

/* ----- التذكيرات ----- */
function vReminders(){
  const t = db.templates;
  const active = db.contracts.filter(c => contractInfo(c).active);
  const rows = active.map(c => {
    const u = db.units.find(x => x.id === c.unitId) || {};
    const b = db.buildings.find(x => x.id === u.buildingId) || {};
    const i = contractInfo(c);
    const sent = db.log.some(l => l.contractId === c.id && l.month === curMonth() && l.kind === 'reminder');
    const st = STATUS[i.status] || STATUS.paid;
    return `<tr>
      <td>${esc(c.tenantName)}</td><td dir="ltr">${esc(c.tenantPhone) || '—'}</td>
      <td>${esc(b.name)} — ${esc(u.number)}</td>
      <td><span class="badge b-${st.cls}">${st.label}</span></td>
      <td>${i.owed > 0 ? `<span class="txt-late">${money(i.owed,c.currency)}</span>` : '—'}</td>
      <td>${i.nextDue ? fmtDate(i.nextDue) : '—'}</td>
      <td>${sent ? '<span class="ok">✓ تم</span>' : '<span class="muted">لم يُرسل</span>'}</td>
      <td class="row-actions">
        ${c.tenantPhone ? `<button class="btn sm wa" data-act="remind" data-id="${c.id}">واتساب</button>` : ''}
        <button class="btn sm ghost" data-act="remindCopy" data-id="${c.id}">نسخ</button>
        <button class="btn sm ghost" data-act="markSent" data-id="${c.id}">تم التذكير يدوياً</button></td></tr>`;
  }).join('');

  return `
  <div class="card">
    <h3>قوالب الرسائل</h3>
    <p class="muted">المتغيرات: {tenant} اسم المستأجر، {unit} الوحدة، {building} العمارة، {amount} المبلغ مع العملة، {date} تاريخ الاستحقاق، {month} الشهر، {serial} رقم الوصل، {remainder} المتبقي.</p>
    <form data-form="templates" class="form-grid">
      <div style="grid-column:1/-1"><label>تذكير قبل الاستحقاق</label><textarea name="before" rows="3">${esc(t.before)}</textarea></div>
      <div style="grid-column:1/-1"><label>تنبيه تأخر السداد</label><textarea name="late" rows="3">${esc(t.late)}</textarea></div>
      <div style="grid-column:1/-1"><label>إرسال ملخص الوصل بعد الدفع</label><textarea name="receipt" rows="3">${esc(t.receipt)}</textarea></div>
      <div><button class="btn">حفظ القوالب</button></div>
    </form>
  </div>
  <div class="card">
    <h3>المستأجرون النشطون</h3>
    <p class="muted">زر «واتساب» يفتح الرسالة جاهزة لمراجعتها والإرسال يدوياً. أدخل الجوال بصيغة دولية بدون + (مثال: 967770000001).</p>
    <div class="scroll"><table>
      <tr><th>المستأجر</th><th>الجوال</th><th>العين</th><th>الحالة</th><th>المتأخرات</th><th>الاستحقاق القادم</th><th>هذا الشهر</th><th></th></tr>
      ${rows || '<tr><td colspan="8" class="muted">لا يوجد مستأجرون نشطون.</td></tr>'}
    </table></div>
  </div>`;
}
function remindKind(c){
  return contractInfo(c).status === 'late' ? 'late' : 'before';
}
function reminderMessage(c){
  return fillTpl(db.templates[remindKind(c)], ctxFor(c));
}
function logEvent(c, kind, extra = {}){
  db.log.push({id:uid('l'), contractId:c.id, unitId:c.unitId, month:curMonth(), kind, at:Date.now(), ...extra});
}

/* ----- الإعدادات والحساب ----- */
function vSettings(){
  const rows = db.currencies.map(c => {
    const used = db.contracts.some(x => x.currency === c.code) || db.bills.some(x => x.currency === c.code);
    return `<tr><td>${esc(c.name)}</td><td>${esc(c.code)}</td><td>${esc(c.symbol)}</td>
      <td>${used ? '<span class="muted">مستخدمة</span>' : `<button class="btn sm danger" data-act="delCurrency" data-id="${c.code}">حذف</button>`}</td></tr>`;
  }).join('');
  return `
  <div class="card quick-links">
    <a href="#/reminders">التذكيرات والواتساب</a>
    <a href="#/about">عن التطبيق والشروط</a>
    ${isAdmin() ? '<a href="#/admin">لوحة المدير</a>' : ''}
  </div>
  <div class="card">
    <h3>دفع الاشتراك الشهري</h3>
    <p class="muted">حوّل قيمة الاشتراك إلى المحفظة التالية، ثم أرسل إشعار الدفع للمطور.</p>
    ${payBox()}
    <div class="toolbar" style="margin-top:10px"><button class="btn" data-act="copyWallet">نسخ رقم المحفظة</button></div>
  </div>
  <div class="card">
    <h3>الحساب</h3>
    <p>أنت مسجّل الدخول باسم: <b>${esc(session)}</b></p>
    <div class="toolbar"><button class="btn danger" data-act="logout">تسجيل الخروج</button></div>
  </div>
  <div class="card">
    <h3>العملات</h3>
    <div class="scroll"><table><tr><th>الاسم</th><th>الرمز</th><th>العرض</th><th></th></tr>${rows}</table></div>
    <form data-form="currency" class="form-grid" style="margin-top:12px">
      <div><label>الرمز (مثل EUR)</label><input name="code" required maxlength="6"></div>
      <div><label>الاسم</label><input name="name" required></div>
      <div><label>رمز العرض</label><input name="symbol" required></div>
      <div><button class="btn">إضافة عملة</button></div>
    </form>
  </div>
  <div class="card">
    <h3>النسخ الاحتياطي</h3>
    <p class="muted">بيانات هذا الحساب محفوظة في متصفحك فقط. صدّر نسخة بشكل دوري، ومن جهاز آخر استوردها لنقل البيانات.</p>
    <div class="toolbar">
      <button class="btn" data-act="exportBackup">تصدير نسخة JSON</button>
      <label class="btn ghost" style="cursor:pointer">استيراد نسخة<input type="file" id="importFile" accept="application/json" hidden></label>
      <button class="btn ghost" data-act="loadDemo">إضافة بيانات تجريبية</button>
      <button class="btn danger" data-act="resetDemo">مسح بيانات هذا الحساب</button>
    </div>
  </div>`;
}

/* ---------- الإجراءات والنماذج ---------- */
function openModal(title, html){
  $('#mTitle').textContent = title;
  $('#mBody').innerHTML = html;
  $('#modal').hidden = false;
}
function closeModal(){ $('#modal').hidden = true; }

const forms = {
  async login(d){
    const { data, error } = await sb.auth.signInWithPassword({email:d.email.trim(), password:d.password});
    if(error) return toast(translateAuthErr(error)), false;
    await enterSession(data.user);
    return false;
  },
  async forgot(d){
    const { error } = await sb.auth.resetPasswordForEmail(d.email.trim(), {redirectTo: location.href.split('#')[0]});
    if(error) return toast(translateAuthErr(error)), false;
    toast('إذا كان البريد مسجلاً فقد أرسلنا إليه رابط الاستعادة');
    return false;
  },
  async newpass(d){
    if(d.password.length < 6) return toast('كلمة المرور 6 أحرف على الأقل'), false;
    const { data, error } = await sb.auth.updateUser({password: d.password});
    if(error) return toast(translateAuthErr(error)), false;
    ui.recovery = false;
    toast('تم تغيير كلمة المرور');
    await enterSession(data.user);
    return false;
  },
  async register(d){
    if(!d.username.trim()) return toast('أدخل اسمك'), false;
    if(d.password.length < 6) return toast('كلمة المرور 6 أحرف على الأقل'), false;
    const email = d.email.trim();
    const { data, error } = await sb.auth.signUp({email, password:d.password, options:{data:{username:d.username.trim()}}});
    if(error) return toast(translateAuthErr(error)), false;
    if(data.session){ db = emptyDb(); await enterSession(data.user); save(); return false; }
    ui.auth.email = email; ui.auth.mode = 'verify';
    toast('أرسلنا رمز التأكيد إلى بريدك');
    render();
    return false;
  },
  async verify(d){
    const { data, error } = await sb.auth.verifyOtp({email: ui.auth.email, token: d.code.trim(), type: 'signup'});
    if(error) return toast(translateAuthErr(error)), false;
    db = emptyDb();
    await enterSession(data.user);
    save();
    toast('تم تفعيل حسابك. لديك 3 أيام مجانية');
    return false;
  },
  building(d){
    const data = {name:d.name.trim(), street:(d.street||'').trim(), alley:(d.alley||'').trim(),
      ownerName:d.ownerName.trim(), ownerCapacity:d.ownerCapacity, ownerId:(d.ownerId||'').trim(), terms:splitLines(d.terms)};
    if(d.id){ Object.assign(db.buildings.find(b => b.id === d.id), data); }
    else db.buildings.push({id:uid('b'), ...data});
    return true;
  },
  async payment(d){
    const value = { name: (d.name||'').trim(), wallet: (d.wallet||'').trim() };
    if(!value.name || !value.wallet) { toast('أدخل الاسم ورقم المحفظة'); return false; }
    const { error } = await sb.from('app_settings').upsert({ key:'payment', value, updated_at: new Date().toISOString() });
    if(error) { toast(error.message); return false; }
    payInfo = value;
    toast('تم حفظ بيانات الدفع');
    return false;
  },
  unit(d){
    db.units.push({id:uid('u'), buildingId:d.buildingId, number:d.number.trim(), type:d.type, purpose:(d.purpose||'').trim(), layout:(d.layout||'').trim()});
    return true;
  },
  contract(d){
    const unit = db.units.find(u => u.id === d.unitId);
    if(!unit) return toast('اختر وحدة صالحة'), false;
    const rent = Number(d.rent) || 0;
    const data = {
      unitId:d.unitId, composition:(d.composition||'').trim(), street:(d.street||'').trim(), alley:(d.alley||'').trim(), purpose:(d.purpose||'').trim(),
      ownerName:d.ownerName.trim(), ownerCapacity:d.ownerCapacity, ownerId:(d.ownerId||'').trim(),
      tenantName:d.tenantName.trim(), tenantPhone:(d.tenantPhone||'').replace(/\s/g,''), tenantId:(d.tenantId||'').trim(),
      gName:(d.gName||'').trim(), gPhone:(d.gPhone||'').replace(/\s/g,''), w1:(d.w1||'').trim(), w2:(d.w2||'').trim(),
      rent, currency:d.currency, startDate:d.startDate, months:Math.max(1, Number(d.months) || 12),
      terms:splitLines(d.terms)
    };
    if(d.id){
      Object.assign(db.contracts.find(c => c.id === d.id), data);
    } else {
      db.counters.contract++;
      const c = {id:uid('c'), serial:'C-' + String(db.counters.contract).padStart(4,'0'), createdAt:todayStr(), prepaidAmount:0, ...data};
      db.contracts.push(c);
      const pv = Number(d.prepaidValue) || 0;
      if(pv > 0){
        const amt = Math.round(d.prepaidUnit === 'أيام' ? rent / 30 * pv : rent * pv);
        c.prepaidAmount = amt;
        addReceipt({contractId:c.id, amount:amt, month:c.startDate.slice(0,7), date:todayStr(), method:d.prepaidMethod, note:`مقدم إيجار: ${pv} ${d.prepaidUnit}`});
      }
    }
    ui.contractEdit = null; ui.preUnit = null;
    return true;
  },
  receipt(d){
    const c = db.contracts.find(x => x.id === d.contractId);
    const amt = Number(d.amount);
    if(!c) return toast('اختر عقداً'), false;
    if(!(amt > 0)) return toast('أدخل مبلغاً صحيحاً'), false;
    const r = addReceipt({contractId:c.id, amount:amt, month:d.month || curMonth(), date:d.date || todayStr(), method:d.method, note:d.note});
    ui.lastReceipt = r.id;
    toast(`تم إصدار الوصل ${r.serial}`);
    return true;
  },
  bill(d){
    db.bills.push({id:uid('bl'), buildingId:d.buildingId, unitId:d.unitId||'', kind:d.kind, amount:Number(d.amount)||0,
      currency:d.currency, date:d.date || todayStr(), reading:(d.reading||'').trim(), note:(d.note||'').trim()});
    return true;
  },
  templates(d){
    db.templates = {before:d.before, late:d.late, receipt:d.receipt};
    toast('تم حفظ القوالب');
    return true;
  },
  currency(d){
    const code = d.code.trim().toUpperCase();
    if(curOf(code)) return toast('هذه العملة موجودة'), false;
    db.currencies.push({code, name:d.name.trim(), symbol:d.symbol.trim()});
    return true;
  }
};

const actions = {
  ...ADMIN_ACTIONS,
  go(id){ location.hash = id; },
  authMode(mode){ ui.auth.mode = mode || 'choose'; },
  async resendCode(){
    const { error } = await sb.auth.resend({type:'signup', email: ui.auth.email});
    toast(error ? translateAuthErr(error) : 'أعدنا إرسال الرمز');
  },
  extendContract(id){
    const c = db.contracts.find(x => x.id === id);
    if(!c) return;
    const n = Number(prompt('عدد الأشهر الإضافية للعقد ' + c.serial, '12'));
    if(!(n > 0)) return;
    c.months = (Number(c.months) || 12) + Math.round(n);
    toast(`تم تمديد العقد ${c.serial} إلى ${c.months} شهر`);
  },
  toggleText(){
    const big = !document.body.classList.contains('big');
    document.body.classList.toggle('big', big);
    try { localStorage.setItem('rent-big-text', big ? '1' : '0'); } catch(e){}
  },
  closeModal(){ closeModal(); },
  async logout(){
    await flush();
    await sb.auth.signOut();
    session = null; userId = null; me = null; db = null;
    location.hash = '#/dashboard';
    render();
  },
  addBuilding(){ openModal('عمارة جديدة', buildingFormHtml()); },
  editBuilding(id){ openModal('تعديل العمارة', buildingFormHtml(db.buildings.find(b => b.id === id))); },
  delBuilding(id){
    if(db.units.some(u => u.buildingId === id)) return toast('احذف وحدات العمارة أولاً');
    if(!confirm('حذف هذه العمارة؟')) return;
    db.buildings = db.buildings.filter(b => b.id !== id);
  },
  addUnit(id){ openModal('وحدة جديدة', unitFormHtml(id)); },
  delUnit(id){
    if(db.contracts.some(c => c.unitId === id)) return toast('لا يمكن حذف وحدة مرتبطة بعقد');
    if(!confirm('حذف هذه الوحدة؟')) return;
    db.units = db.units.filter(u => u.id !== id);
  },
  newContract(){ ui.contractEdit = 'new'; ui.preUnit = null; },
  newContractFor(id){ ui.contractEdit = 'new'; ui.preUnit = id; location.hash = '#/contracts'; },
  editContract(id){ ui.contractEdit = id; },
  cancelContract(){ ui.contractEdit = null; ui.preUnit = null; },
  delContract(id){
    if(db.receipts.some(r => r.contractId === id)) return toast('لا يمكن حذف عقد له وصولات، يمكن تعديله بدلاً من ذلك');
    if(!confirm('حذف هذا العقد؟')) return;
    db.contracts = db.contracts.filter(c => c.id !== id);
  },
  printContract(id){
    const c = db.contracts.find(x => x.id === id);
    if(c) printHtml(contractHtml(c));
  },
  pdfContract(id){ shareContractPdf(id); },
  pdfBlank(){ deliverPdf({terms:[]}, 'contract-blank.pdf', 'نموذج عقد فارغ'); },
  copyWallet(){ navigator.clipboard?.writeText(payInfo.wallet).then(()=>toast('تم نسخ رقم المحفظة'), ()=>toast('تعذر النسخ')); },
  printBlankContract(){
    printHtml(contractHtml({terms: []}));
  },
  printContractDraft(id, el){
    const f = el && el.closest('form');
    if(!f) return;
    const d = Object.fromEntries(new FormData(f));
    const u = db.units.find(x => x.id === d.unitId) || {};
    printHtml(contractHtml({
      ...d, months: d.months, terms: splitLines(d.terms), createdAt: '',
      serial: '', prepaidAmount: 0, unitId: d.unitId
    }));
  },
  printReceipt(id){
    const r = db.receipts.find(x => x.id === id);
    if(r) printHtml(receiptHtml(r));
  },
  waReceipt(id){
    const r = db.receipts.find(x => x.id === id);
    const c = r && db.contracts.find(x => x.id === r.contractId);
    if(!c) return;
    const msg = fillTpl(db.templates.receipt, ctxFor(c, {
      serial:r.serial, month:monthLabel(r.month), amount:money(r.amount,r.currency), remainder:remainderText(r.remainder,r.currency)
    }));
    const link = waLink(c.tenantPhone, msg);
    if(!link) return toast('أضف رقم جوال المستأجر أولاً');
    window.open(link, '_blank', 'noopener');
    logEvent(c, 'receipt', {receiptId:r.id});
  },
  copyReceipt(id){
    const r = db.receipts.find(x => x.id === id);
    const c = r && db.contracts.find(x => x.id === r.contractId);
    if(!c) return;
    copyText(fillTpl(db.templates.receipt, ctxFor(c, {
      serial:r.serial, month:monthLabel(r.month), amount:money(r.amount,r.currency), remainder:remainderText(r.remainder,r.currency)
    })));
    logEvent(c, 'receipt', {receiptId:r.id});
  },
  remind(id){
    const c = db.contracts.find(x => x.id === id);
    if(!c) return;
    const link = waLink(c.tenantPhone, reminderMessage(c));
    if(!link) return toast('أضف رقم جوال المستأجر أولاً');
    window.open(link, '_blank', 'noopener');
    logEvent(c, 'reminder');
  },
  remindCopy(id){
    const c = db.contracts.find(x => x.id === id);
    if(!c) return;
    copyText(reminderMessage(c));
    logEvent(c, 'reminder');
  },
  markSent(id){
    const c = db.contracts.find(x => x.id === id);
    if(!c) return;
    logEvent(c, 'reminder');
    toast('تم تسجيل التذكير');
  },
  delBill(id){
    if(!confirm('حذف هذا القيد؟')) return;
    db.bills = db.bills.filter(b => b.id !== id);
  },
  exportCsv(){
    const head = ['الرقم التسلسلي','التاريخ','الشهر','المستأجر','العمارة','الوحدة','المبلغ','العملة','طريقة الدفع','المتبقي بعد الوصل','ملاحظات'];
    const lines = db.receipts.map(r => {
      const c = db.contracts.find(x => x.id === r.contractId) || {};
      const u = db.units.find(x => x.id === c.unitId) || {};
      const b = db.buildings.find(x => x.id === u.buildingId) || {};
      return [r.serial, r.date, r.month, c.tenantName, b.name, u.number, r.amount, r.currency, r.method, r.remainder, r.note]
        .map(x => `"${String(x ?? '').replace(/"/g,'""')}"`).join(',');
    });
    download(`receipts-${todayStr()}.csv`, '\uFEFF' + [head.join(','), ...lines].join('\n'), 'text/csv;charset=utf-8');
  },
  exportBackup(){
    download(`rent-backup-${session}-${todayStr()}.json`, JSON.stringify(db, null, 2), 'application/json');
  },
  delCurrency(code){
    if(!confirm('حذف هذه العملة؟')) return;
    db.currencies = db.currencies.filter(c => c.code !== code);
  },
  loadDemo(){
    if(!confirm('سيُضاف مثال تجريبي إلى بيانات هذا الحساب. متابعة؟')) return;
    seed();
    toast('تمت إضافة البيانات التجريبية');
  },
  resetDemo(){
    if(!confirm('سيتم حذف كل بيانات هذا الحساب. متابعة؟')) return;
    db = emptyDb();
    save();
    toast('تم مسح بيانات الحساب');
  }
};

/* ---------- ربط الأحداث ---------- */
const RENDER_ONLY = ['copyWallet','pdfContract','pdfBlank','adminReload','adminSaveFee','adminExtend','adminStatus','adminDelete','toggleText','go','authMode','resendCode','closeModal','addBuilding','editBuilding','addUnit','newContract','cancelContract','printContract','printBlankContract','printContractDraft','printReceipt','exportCsv','exportBackup','copyReceipt','newContractFor','editContract','logout'];
document.addEventListener('click', e => {
  if(e.target.id === 'modal'){ closeModal(); return; }
  const el = e.target.closest('[data-act]');
  if(!el) return;
  const act = el.dataset.act;
  const fn = actions[act];
  if(!fn) return;
  e.preventDefault();
  fn(el.dataset.id, el);
  if(act === 'logout'){ render(); return; }
  if(['editBuilding','addUnit','addBuilding'].includes(act)) return;
  if(!RENDER_ONLY.includes(act)){ save(); }
  if(act !== 'printContract' && act !== 'printBlankContract' && act !== 'printContractDraft' && act !== 'printReceipt' && act !== 'exportCsv' && act !== 'exportBackup') render();
  if(act === 'go') render();
});

document.addEventListener('submit', async e => {
  const f = e.target;
  const key = f.dataset.form;
  if(!key) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  const ok = await forms[key](d, f);
  if(ok === false) return;
  save();
  closeModal();
  render();
});

document.addEventListener('input', onFilter);
document.addEventListener('change', e => { onFilter(e); onChange(e); });

function onFilter(e){
  if(e.target.closest && e.target.closest('#unitFilters')){
    ui.fq = $('#fq')?.value || '';
    ui.fcur = $('#fcur')?.value || '';
    ui.fst = $('#fst')?.value || '';
    updateUnits();
  }
}
function onChange(e){
  const t = e.target;
  if(t.id === 'rcContract' || t.id === 'rcAmount'){
    const c = db.contracts.find(x => x.id === $('#rcContract')?.value);
    if(!c) return;
    const i = contractInfo(c);
    if(t.id === 'rcContract') $('#rcAmount').value = i.owed > 0 ? i.owed : c.rent;
    const amt = Number($('#rcAmount').value) || 0;
    const after = i.owed - amt;
    $('#rcPreview').textContent = `المتبقي بعد هذا المبلغ: ${remainderText(after, c.currency)} — العملة: ${c.currency}`;
  }
  if(t.id === 'importFile'){
    const file = t.files[0];
    if(!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try{
        const obj = JSON.parse(rd.result);
        if(!Array.isArray(obj.buildings) || !Array.isArray(obj.units) || !Array.isArray(obj.contracts) || !Array.isArray(obj.receipts)) throw new Error('bad');
        if(!confirm('سيتم استبدال بيانات هذا الحساب بالنسخة المستوردة. متابعة؟')) return;
        db = normalize(obj);
        save(); render();
        toast('تم استيراد النسخة');
      }catch(err){
        toast('ملف النسخة غير صالح');
      }
    };
    rd.readAsText(file);
  }
}

window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#/','').split('/')[0];
  route = VIEWS[h] ? h : 'dashboard';
  if(route !== 'contracts') ui.contractEdit = null;
  render();
});

/* ---------- البدء ---------- */
try { if(localStorage.getItem('rent-big-text') === '1') document.body.classList.add('big'); } catch(e){}
function currentRoute(){
  const h = location.hash.replace('#/','').split('/')[0];
  return VIEWS[h] ? h : 'dashboard';
}
sb.auth.onAuthStateChange((event) => {
  if(event === 'PASSWORD_RECOVERY'){ ui.recovery = true; render(); }
});
(async () => {
  route = currentRoute();
  const { data } = await sb.auth.getSession();
  if(data.session){ await enterSession(data.session.user); }
  else { render(); }
})();
})();
