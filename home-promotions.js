/* Home promotions and administration */
(()=>{
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='home_promotions';
const defaults={enabled:true,contactEnabled:true,title:'أصحاب المحلات والمشاريع والخدمات والحرف',message:'أعلن عن محلك أو مشروعك أو خدمتك أو حرفتك الآن — اتصل بمدير التطبيق عبر فيسبوك',ads:[]};
let cfg={...defaults},general={};
async function read(){
 const {data,error}=await db.from('app_settings').select('setting_key,setting_value').in('setting_key',[key,'general']);
 if(error)throw error;
 cfg={...defaults,...(data||[]).find(x=>x.setting_key===key)?.setting_value};
 general=(data||[]).find(x=>x.setting_key==='general')?.setting_value||{};
}
function facebook(){
 try{const u=new URL(general.facebook_url);return u.protocol==='https:'&&(/(^|\.)facebook\.com$/.test(u.hostname)||u.hostname==='m.me')?u.href:''}catch{return ''}
}
function render(){
 let box=el('homePromotions');if(!box)return;
 const ads=Array.isArray(cfg.ads)?cfg.ads.filter(a=>a.enabled):[];
 box.innerHTML=(cfg.enabled?ads.map((a,i)=>'<button type="button" class="hp-ad" data-hp="'+i+'">'+(a.image?'<img alt="" src="'+esc(a.image)+'">':'')+'<span><small>إعلان مميز</small><b>'+esc(a.name)+'</b><small>صاحب المحل: '+esc(a.owner)+'</small></span></button>').join(''):'')+(cfg.contactEnabled?'<button type="button" class="hp-contact" id="hpContact"><b>📣 '+esc(cfg.title)+'</b><span>'+esc(cfg.message)+'</span><strong>التواصل عبر فيسبوك ‹</strong></button>':'');
 box.querySelectorAll('[data-hp]').forEach(b=>b.onclick=()=>{const a=ads[Number(b.dataset.hp)];if(a.shopId&&shops.some(s=>String(s.id)===String(a.shopId))){document.querySelector('[data-open="'+CSS.escape(String(a.shopId))+'"]')?.click();return}if(a.link&&/^https:\/\//i.test(a.link))window.open(a.link,'_blank','noopener');else if(a.image){const d=document.createElement('dialog');d.innerHTML='<button type="button">إغلاق ×</button><h2>'+esc(a.name)+'</h2><p>'+esc(a.owner)+'</p><img style="max-width:100%" src="'+esc(a.image)+'">';document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal()}});
 if(el('hpContact'))el('hpContact').onclick=()=>{const url=facebook();if(url)window.open(url,'_blank','noopener');else alert('لم يحدد المدير رابط فيسبوك بعد.');};
}
async function openAdmin(){
 if(!isAdmin)return;
 try{await read()}catch(e){alert(e.message);return}
 show('dashboard');panel('إدارة إعلانات الرئيسية','<form id="hpForm" class="form-card"><label><input id="hpEnabled" type="checkbox"> إظهار إعلانات المحلات</label><label><input id="hpCE" type="checkbox"> إظهار إعلان أصحاب المحلات</label><label>عنوان إعلان التواصل<input id="hpTitle" required></label><label>نص إعلان التواصل<textarea id="hpMessage"></textarea></label><label>رابط فيسبوك المدير<input id="hpFb" type="url" placeholder="https://facebook.com/..."></label><h3>إعلانات المحلات</h3><div id="hpRows"></div><button type="button" id="hpAdd">+ إضافة إعلان</button><button type="submit" class="goldbtn">حفظ التغييرات</button><p id="hpStatus"></p></form>');
 el('hpEnabled').checked=cfg.enabled;el('hpCE').checked=cfg.contactEnabled;el('hpTitle').value=cfg.title;el('hpMessage').value=cfg.message;el('hpFb').value=general.facebook_url||'';
 const add=(a={})=>{
 const row=document.createElement('div');row.className='form-card';row.innerHTML='<label>اسم المحل<input class="hn" required></label><label>اسم صاحبه<input class="ho"></label><label>الصورة من الهاتف<input class="hf" type="file" accept="image/*"></label><label>رابط الإعلان (اختياري)<input class="hl" type="url"></label><label><input class="he" type="checkbox"> إظهار الإعلان</label><button type="button" class="hd">حذف الإعلان</button>';
 row.dataset.image=a.image||'';row.querySelector('.hn').value=a.name||'';row.querySelector('.ho').value=a.owner||'';row.querySelector('.hl').value=a.link||'';row.querySelector('.he').checked=a.enabled!==false;row.querySelector('.hd').onclick=()=>row.remove();el('hpRows').append(row);
 };
 (Array.isArray(cfg.ads)?cfg.ads:[]).forEach(add);el('hpAdd').onclick=()=>add();
 el('hpForm').onsubmit=async e=>{e.preventDefault();const status=el('hpStatus');status.textContent='جار الحفظ...';try{
 const ads=[];for(const row of el('hpRows').children){const f=row.querySelector('.hf').files[0];let image=row.dataset.image;if(f){image=await uploadImageFile(f,'home-promotions');row.dataset.image=image}ads.push({name:row.querySelector('.hn').value.trim(),owner:row.querySelector('.ho').value.trim(),link:row.querySelector('.hl').value.trim(),enabled:row.querySelector('.he').checked,image});}
 const value={enabled:el('hpEnabled').checked,contactEnabled:el('hpCE').checked,title:el('hpTitle').value.trim(),message:el('hpMessage').value.trim(),ads};
 const fb=el('hpFb').value.trim();if(fb&&!/^https:\/\/(?:[a-z0-9-]+\.)?(?:facebook\.com|m\.me)(?:\/|$)/i.test(fb))throw Error('أدخل رابط فيسبوك صحيحاً');
 const {error}=await db.from('app_settings').upsert([{setting_key:key,setting_value:value},{setting_key:'general',setting_value:{...general,facebook_url:fb}}],{onConflict:'setting_key'});if(error)throw error;await read();render();status.textContent='تم الحفظ بنجاح';
 }catch(err){status.textContent='تعذر الحفظ: '+err.message}};
}
const section=el('hub');if(!section)return;
const style=document.createElement('style');style.textContent='.hp-ad,.hp-contact{display:flex;align-items:center;gap:12px;width:100%;padding:12px;margin:10px 0;border:1px solid #b88a35;border-radius:16px;background:linear-gradient(135deg,#302411,#0b0b0b);color:#f4d27c;text-align:right;font:inherit;cursor:pointer}.hp-ad img{width:88px;height:72px;object-fit:cover;border-radius:9px}.hp-ad span,.hp-contact{display:flex;flex-direction:column;align-items:flex-start}.hp-contact span,.hp-ad small{color:#eee}.hp-contact strong{color:#f4d27c}.hp-bismillah{text-align:center;color:#f1cf7b;font-family:serif;font-size:clamp(20px,5vw,30px);padding:10px;border-bottom:1px solid #8d692d}.hp-admin{display:block;width:100%;margin:12px 0;padding:12px;border:1px solid #b88a35;border-radius:12px;background:#20190e;color:#f4d27c;font:inherit;cursor:pointer}';document.head.append(style);
const b=document.createElement('div');b.className='hp-bismillah';b.textContent='❦ بسم الله الرحمن الرحيم ❦';section.prepend(b);
const box=document.createElement('div');box.id='homePromotions';section.querySelector('.hub-search').after(box);
const btn=document.createElement('button');btn.type='button';btn.className='hp-admin';btn.textContent='إدارة إعلانات الواجهة الرئيسية';btn.onclick=openAdmin;el('v25ManageFacilities').after(btn);
read().then(render).catch(console.warn);
})();
