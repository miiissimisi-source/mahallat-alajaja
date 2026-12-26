(() => {
'use strict';
const $f = s => document.querySelector(s);
const categories = [
 ['المدارس والمؤسسات التربوية','🏫'],['المساجد','🕌'],['المرافق الإدارية','🏛️'],['البريد','📮'],['التعليم القرآني','📖'],['الرياضة والشباب','⚽'],['الجمعيات','🤝'],['القطاع الصحي','🏥'],['النقل','🚌'],['الحدائق والترفيه','🌳'],['مرافق أخرى','🏢']
];
let facilities=[], activeCategory='', editingId=null, retainedGallery=[];
const escF = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const empty = v => v && String(v).trim() ? escF(v) : 'غير متوفر';
const urlOk = v => { try { const u=new URL(v); return ['http:','https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
const phoneDigits = v => String(v||'').replace(/[^\d+]/g,'');
function facilityError(err){
 console.error('Village facilities:',err);
 const msg = err?.message || String(err||'');
 const migrationHint = /relation .* does not exist|could not find the table|schema cache/i.test(msg)
  ? '<p class="v25-note">يلزم تنفيذ ملف <b>migration_v25_facilities.sql</b> مرة واحدة في SQL Editor داخل Supabase حتى تعمل إدارة المرافق.</p>' : '';
 $f('#v24FacilitiesContent').innerHTML=`<div class="v25-state"><b>تعذر تحميل مرافق القرية</b><p>${escF(msg)}</p>${migrationHint}<button class="v25-btn" type="button" id="v25Retry">إعادة المحاولة</button></div>`;
 $f('#v25Retry')?.addEventListener('click',loadFacilities);
}
async function loadFacilities(){
 if(!window.supabase || typeof db==='undefined' || !db){facilityError('تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت.');return}
 const {data,error}=await db.from('village_facilities').select('*').eq('village_id',window.currentVillageId||'alajaja').order('category').order('name');
 if(error){facilityError(error);return}
 facilities=data||[]; renderGroups();
}
function renderGroups(){
 const counts=categories.map(([name])=>facilities.filter(x=>x.category===name).length);
 $f('#v24FacilitiesContent').innerHTML=`<div class="v25-head"><span>♛ بلدية جبالة</span><h1>مرافق ${escF(window.currentVillageName||"العجائجة")}</h1><p>دليل المؤسسات والخدمات المحلية</p><div class="v25-count">${facilities.length} مرفق مسجل</div></div><div class="v25-grid">${categories.map(([name,icon],i)=>`<button class="v25-category" type="button" data-v25-category="${escF(name)}"><span>${icon}</span><b>${escF(name)}</b><small>${counts[i]||0} مرفق</small></button>`).join('')}</div>`;
}
function renderList(category){
 activeCategory=category;
 const [_,icon]=categories.find(x=>x[0]===category)||['','🏢'];
 const rows=facilities.filter(x=>x.category===category);
 $f('#v24FacilitiesContent').innerHTML=`<div class="v25-head v25-subhead"><button type="button" class="v25-back" id="v25BackGroups">← كل المرافق</button><span>${icon}</span><h1>${escF(category)}</h1><p>${rows.length} مرفق</p></div>${rows.length?`<div class="v25-list">${rows.map(f=>`<button class="v25-facility-card" type="button" data-v25-detail="${escF(f.id)}">${f.main_image?`<img src="${escF(f.main_image)}" alt="${escF(f.name)}">`:`<span class="v25-placeholder">${icon}</span>`}<span class="v25-card-copy"><b>${escF(f.name)}</b><small>${escF(f.address||((window.currentVillageName||'العجائجة')+' – بلدية جبالة'))}</small><em>عرض التفاصيل ←</em></span></button>`).join('')}</div>`:'<div class="v25-state">لا توجد مرافق مسجلة في هذا القسم حالياً.</div>'}`;
 $f('#v25BackGroups').onclick=renderGroups;
}
function renderDetail(id){
 const f=facilities.find(x=>String(x.id)===String(id)); if(!f)return;
 const [_,icon]=categories.find(x=>x[0]===f.category)||['','🏢'];
 const photos=[...(f.main_image?[f.main_image]:[]),...(Array.isArray(f.gallery_images)?f.gallery_images:[])];
 const phone=phoneDigits(f.phone), whatsapp=phoneDigits(f.whatsapp||f.phone).replace(/^00/,'');
 const fb=urlOk(f.facebook_url), site=urlOk(f.website), map=urlOk(f.map_url);
 $f('#v24FacilityDetailContent').innerHTML=`<article class="v25-detail"><div class="v25-detail-head"><span>${icon} ${escF(f.category)}</span><h1>${escF(f.name)}</h1><p>${escF(window.currentVillageName||'') } – بلدية جبالة</p></div>${photos.length?`<div class="v25-gallery">${photos.map((src,i)=>`<img src="${escF(src)}" alt="صورة ${escF(f.name)} ${i+1}" loading="lazy">`).join('')}</div>`:'<div class="v25-no-photo">${icon}<span>لم تتم إضافة صور لهذا المرفق بعد</span></div>'}<section class="v25-info"><h2>نبذة عن المؤسسة</h2><p>${empty(f.description)}</p></section><section class="v25-info"><h2>الخدمات المتوفرة</h2><p class="v25-preserve">${empty(f.services)}</p></section><section class="v25-info"><h2>معلومات الزيارة</h2><dl><div><dt>العنوان</dt><dd>${empty(f.address)}</dd></div><div><dt>أوقات العمل</dt><dd>${empty(f.hours)}</dd></div><div><dt>رقم الهاتف</dt><dd>${empty(f.phone)}</dd></div></dl></section><div class="v25-actions">${phone?`<a href="tel:${escF(phone)}">☎ اتصال بالمؤسسة</a>`:''}${whatsapp?`<a href="https://wa.me/${escF(whatsapp.replace(/\D/g,''))}" target="_blank" rel="noopener">◉ واتساب</a>`:''}${fb?`<a href="${escF(fb)}" target="_blank" rel="noopener">f فايسبوك</a>`:''}${site?`<a href="${escF(site)}" target="_blank" rel="noopener">🌐 الموقع الإلكتروني</a>`:''}${map?`<a href="${escF(map)}" target="_blank" rel="noopener">⌖ الاتجاهات إلى المرفق</a>`:''}</div><p class="v25-updated">آخر تحديث: ${f.updated_at?new Date(f.updated_at).toLocaleDateString('ar-DZ'):'غير محدد'}</p></article>`;
}
function openFacilities(){renderGroups();show('v24FacilitiesScreen')}
function manageFacilities(){
 if(!isAdmin){alert('يجب تسجيل دخول المدير أولاً.');return}
 const rows=facilities.map(f=>`<article class="v25-admin-card"><div><b>${escF(f.name)}</b><small>${escF(f.category)}</small></div><button type="button" data-v25-edit="${escF(f.id)}">تعديل</button><button type="button" class="danger" data-v25-delete="${escF(f.id)}">حذف</button></article>`).join('');
 panel('إدارة مرافق القرية',`<div class="v25-admin-tools"><p>إضافة وتعديل بيانات المؤسسات والصور ووسائل التواصل.</p><button class="goldbtn" type="button" id="v25Add">＋ إضافة مرفق جديد</button></div><div class="v25-admin-list">${rows||'<p>لا توجد مرافق بعد. أضف أول مرفق.</p>'}</div>`);
 $f('#v25Add').onclick=()=>facilityForm();
 document.querySelectorAll('[data-v25-edit]').forEach(b=>b.onclick=()=>facilityForm(b.dataset.v25Edit));
 document.querySelectorAll('[data-v25-delete]').forEach(b=>b.onclick=()=>deleteFacility(b.dataset.v25Delete));
}
function facilityForm(id=''){
 const f=id?facilities.find(x=>String(x.id)===String(id)):null; editingId=f?.id||null; retainedGallery=Array.isArray(f?.gallery_images)?[...f.gallery_images]:[];
 const opts=categories.map(([name])=>`<option value="${escF(name)}" ${f?.category===name?'selected':''}>${escF(name)}</option>`).join('');
 panel(f?'تعديل بيانات المرفق':'إضافة مرفق جديد',`<form id="v25Form" class="form-card v25-form"><label>اسم المرفق<input id="v25Name" required maxlength="140" value="${escF(f?.name||'')}" placeholder="اسم المؤسسة"></label><label>نوع المرفق<select id="v25Category" required><option value="">اختر النوع</option>${opts}</select></label><label>نبذة تعريفية<textarea id="v25Description" rows="3">${escF(f?.description||'')}</textarea></label><label>الخدمات المتوفرة<textarea id="v25Services" rows="3">${escF(f?.services||'')}</textarea></label><label>العنوان بالتفصيل<input id="v25Address" value="${escF(f?.address||'')}" placeholder="الحي أو الشارع"></label><label>الموقع على الخريطة (رابط Google Maps)<input id="v25Map" type="url" value="${escF(f?.map_url||'')}" placeholder="https://maps.google.com/..."></label><label>رقم الهاتف<input id="v25Phone" type="tel" value="${escF(f?.phone||'')}"></label><label>رقم واتساب (اختياري)<input id="v25Whatsapp" type="tel" value="${escF(f?.whatsapp||'')}"></label><label>رابط صفحة فايسبوك<input id="v25Facebook" type="url" value="${escF(f?.facebook_url||'')}"></label><label>الموقع الإلكتروني<input id="v25Website" type="url" value="${escF(f?.website||'')}"></label><label>أوقات العمل والاستقبال<textarea id="v25Hours" rows="2">${escF(f?.hours||'')}</textarea></label><label>الصورة الرئيسية<input id="v25MainImage" type="file" accept="image/*"><small>${f?.main_image?'توجد صورة حالية؛ اختر صورة جديدة لاستبدالها.':'لم يتم اختيار صورة.'}</small></label><label>صور إضافية (حتى 12 صورة إجمالاً)<input id="v25GalleryFiles" type="file" accept="image/*" multiple><small id="v25GalleryStatus">${retainedGallery.length} صورة محفوظة حالياً</small></label><div class="v25-existing-photos">${retainedGallery.map((src,i)=>`<label><img src="${escF(src)}" alt="صورة ${i+1}"><input type="checkbox" data-v25-remove-photo="${i}"> حذف</label>`).join('')}</div><p class="v25-note">كل المعلومات اختيارية باستثناء اسم المرفق ونوعه. لن يظهر للزائر أي زر تواصل لا تتوفر بياناته.</p><div class="v25-form-actions"><button class="goldbtn" type="submit">حفظ بيانات المرفق</button><button type="button" id="v25Cancel">إلغاء</button></div></form>`);
 $f('#v25Cancel').onclick=manageFacilities;
 $f('#v25GalleryFiles').onchange=()=>{$f('#v25GalleryStatus').textContent=`تم اختيار ${$f('#v25GalleryFiles').files.length} صور جديدة`};
 $f('#v25Form').onsubmit=saveFacility;
}
async function uploadFacilityImage(file){
 if(!file.type.startsWith('image/'))throw new Error('اختر ملف صورة صالحاً.');
 const dataUrl=await compressImage(file,1400,.72);
 const blob=await (await fetch(dataUrl)).blob();
 const path='facilities/'+crypto.randomUUID()+'.jpg';
 const {error}=await db.storage.from('app-media').upload(path,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});
 if(error)throw error;
 const {data}=db.storage.from('app-media').getPublicUrl(path);
 return data.publicUrl;
}
async function saveFacility(e){
 e.preventDefault(); if(!isAdmin){alert('انتهت جلسة المدير. سجل الدخول مجدداً.');return}
 const btn=e.currentTarget.querySelector('[type=submit]');btn.disabled=true;btn.textContent='جارٍ الحفظ...';
 try{
  const remove=[...document.querySelectorAll('[data-v25-remove-photo]:checked')].map(x=>Number(x.dataset.v25RemovePhoto));
  let gallery=retainedGallery.filter((_,i)=>!remove.includes(i));
  const files=[...($f('#v25GalleryFiles').files||[])];
  if(gallery.length+files.length>12)throw new Error('الحد الأقصى 12 صورة إضافية للمرفق.');
  for(const file of files){if(!file.type.startsWith('image/'))throw new Error('اختر ملفات صور فقط.');gallery.push(await uploadFacilityImage(file));}
  let main_image=facilities.find(x=>String(x.id)===String(editingId))?.main_image||null;
  const mainFile=$f('#v25MainImage').files[0]; if(mainFile){if(!mainFile.type.startsWith('image/'))throw new Error('الصورة الرئيسية غير صالحة.');main_image=await uploadFacilityImage(mainFile)}
  const row={village_id:window.currentVillageId||'alajaja',name:$f('#v25Name').value.trim(),category:$f('#v25Category').value,description:$f('#v25Description').value.trim()||null,services:$f('#v25Services').value.trim()||null,address:$f('#v25Address').value.trim()||null,map_url:$f('#v25Map').value.trim()||null,phone:$f('#v25Phone').value.trim()||null,whatsapp:$f('#v25Whatsapp').value.trim()||null,facebook_url:$f('#v25Facebook').value.trim()||null,website:$f('#v25Website').value.trim()||null,hours:$f('#v25Hours').value.trim()||null,main_image,gallery_images:gallery,updated_at:new Date().toISOString()};
  if(!row.name||!row.category)throw new Error('أدخل اسم المرفق واختر نوعه.');
  const result=editingId?await db.from('village_facilities').update(row).eq('id',editingId):await db.from('village_facilities').insert(row);
  if(result.error)throw result.error;
  await loadFacilities(); alert('تم حفظ بيانات المرفق بنجاح.');manageFacilities();
 }catch(err){alert('تعذر حفظ المرفق: '+(err.message||err));btn.disabled=false;btn.textContent='حفظ بيانات المرفق'}
}
async function deleteFacility(id){if(!confirm('هل تريد حذف هذا المرفق؟ لا يمكن التراجع عن الحذف.'))return;const {error}=await db.from('village_facilities').delete().eq('id',id);if(error){alert('تعذر الحذف: '+error.message);return}await loadFacilities();manageFacilities()}
$f('#v24Facilities').addEventListener('click',openFacilities);
$f('#v24FacilitiesContent').addEventListener('click',e=>{const c=e.target.closest('[data-v25-category]');if(c){renderList(c.dataset.v25Category);return}const d=e.target.closest('[data-v25-detail]');if(d){renderDetail(d.dataset.v25Detail);show('v24FacilityDetail')}});
$f('#v24FacilitiesScreen > [data-back]').addEventListener('click',e=>{e.stopPropagation();if(activeCategory){activeCategory='';renderGroups()}else{if(history.at(-1)==='v24FacilitiesScreen')history.pop();show('hub',false)}});
$f('#v24FacilityDetail > [data-back]').addEventListener('click',e=>{e.stopPropagation();if(history.at(-1)==='v24FacilityDetail')history.pop();show('v24FacilitiesScreen',false)});
document.addEventListener('click',e=>{if(e.target.closest('#v25ManageFacilities'))manageFacilities()});
window.loadVillageFacilities=loadFacilities;
loadFacilities();
})();
