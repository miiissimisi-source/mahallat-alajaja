const SUPABASE_URL='https://svphdgavmjrmdsiohsvc.supabase.co';
const SUPABASE_KEY='sb_publishable_-wmjM769whFWSgvBnzGkzg_QU7FzAE3';
const db=window.supabase?.createClient(SUPABASE_URL,SUPABASE_KEY);

const PUSH_FUNCTION_URL=SUPABASE_URL+'/functions/v1/web-push';
function base64UrlBytes(value){
 const pad='='.repeat((4-value.length%4)%4);
 const raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function enablePushNotifications(){
 const button=$('#enablePushBtn');
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
  alert('هذا المتصفح لا يدعم إشعارات الويب. افتح التطبيق عبر Chrome وثبّته على الهاتف.');return;
 }
 if(Notification.permission==='denied'){alert('إذن الإشعارات مرفوض من إعدادات المتصفح. فعّله من إعدادات الموقع ثم أعد المحاولة.');return}
 const old=button?.textContent;if(button){button.disabled=true;button.textContent='جارٍ تفعيل الإشعارات...'}
 try{
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw new Error('لم يتم السماح بالإشعارات.');
  const registration=await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  const keyResponse=await fetch(PUSH_FUNCTION_URL+'?action=public-key',{headers:{apikey:SUPABASE_KEY}});
  const keyData=await keyResponse.json();if(!keyResponse.ok||!keyData.publicKey)throw new Error(keyData.error||'تعذر تجهيز خدمة الإشعارات.');
  let subscription=await registration.pushManager.getSubscription();
  if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(keyData.publicKey)});
  const response=await fetch(PUSH_FUNCTION_URL,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY},body:JSON.stringify({action:'subscribe',subscription:subscription.toJSON()})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'تعذر حفظ الاشتراك.');
  if(button)button.textContent='✓ الإشعارات مفعّلة على هذا الجهاز';
  alert('تم تفعيل الإشعارات على هذا الجهاز بنجاح.');
 }catch(err){alert('تعذر تفعيل الإشعارات: '+err.message);if(button)button.textContent=old||'تفعيل إشعارات الهاتف'}
 finally{if(button)button.disabled=false}
}

const cats=[
 ['ملابس وأحذية','👟'],['مطاعم ومقاهي','☕'],['حلاقة وتجميل','✂️'],
 ['مواد البناء','🧱'],['مواد غذائية','🛒'],['صيدليات','💊'],
 ['خدمات مختلفة','🛠️'],['خضر وفواكه','🥬'],['أجهزة إلكترونية','📱'],
 ['حلويات ومخابز','🥐'],['نقل وتوصيل','🚚'],['مشاريع منزلية','🏡']
];

const transportTypes=['سيارة أجرة','نقل','حافلة','سيارة توصيل','كورسة','أخرى'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let shops=[],comments=[],currentShop=null,history=['hub'],isAdmin=false;
let villages=[],activeVillageId='alajaja',activeVillageName='العجائجة';

function mapShop(s){
 return {...s,image:s.image_url||'',gallery:Array.isArray(s.gallery_images)?s.gallery_images:[],videos:Array.isArray(s.videos)?s.videos:[],social:s.social_url||'',likes:0};
}

function compressImage(file,maxSide=1100,quality=.68){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=reject;
  reader.onload=()=>{
   const img=new Image();
   img.onerror=reject;
   img.onload=()=>{
    const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(img.width*scale);
    canvas.height=Math.round(img.height*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    resolve(canvas.toDataURL('image/jpeg',quality));
   };
   img.src=reader.result;
  };
  reader.readAsDataURL(file);
 });
}

const IMAGE_BUCKET='app-media';
async function uploadImageFile(file,folder='shops',maxSide=1200,quality=.7){
 const dataUrl=await compressImage(file,maxSide,quality);
 const blob=await (await fetch(dataUrl)).blob();
 const path=folder+'/'+crypto.randomUUID()+'.jpg';
 const {error}=await db.storage.from(IMAGE_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});
 if(error)throw error;
 const {data}=db.storage.from(IMAGE_BUCKET).getPublicUrl(path);
 return data.publicUrl;
}

async function collectGallery(input,folder='shops'){
 const files=[...(input?.files||[])];
 if(files.length>6)throw new Error('يمكن إضافة 6 صور إضافية كحد أقصى في كل مرة.');
 const out=[];
 for(const file of files){
  if(!file.type.startsWith('image/'))continue;
  out.push(await uploadImageFile(file,folder));
 }
 return out;
}

const VIDEO_BUCKET='shop-videos',MAX_VIDEO_BYTES=50*1024*1024,MAX_SHOP_VIDEOS=3;

function videoExt(file){
 const byType={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/ogg':'ogv'};
 return byType[file.type]||'';
}

function validateShopVideoFiles(input,already=0){
 const files=[...(input?.files||[])];
 if(already+files.length>MAX_SHOP_VIDEOS)throw new Error('الحد الأقصى 3 فيديوهات.');
 for(const file of files){
  if(!videoExt(file))throw new Error('صيغة غير مدعومة. استخدم MP4 أو MOV أو WebM أو OGG.');
  if(file.size>MAX_VIDEO_BYTES)throw new Error('حجم كل فيديو يجب ألا يتجاوز 50 ميغابايت.');
 }
 return files;
}

async function uploadShopVideos(shopId,input){
 const files=validateShopVideoFiles(input);
 if(!files.length)return [];
 const out=[];
 for(const file of files){
  const ext=videoExt(file);
  const path=`${shopId}/${crypto.randomUUID()}.${ext}`;
  const {error}=await db.storage.from(VIDEO_BUCKET).upload(path,file,{
   contentType:file.type,upsert:false,cacheControl:'3600'
  });
  if(error)throw error;
  const {data}=db.storage.from(VIDEO_BUCKET).getPublicUrl(path);
  out.push({path,url:data.publicUrl,name:file.name||'فيديو'});
 }
 return out;
}

async function deleteShopVideos(items){
 const paths=(items||[]).map(v=>v.path).filter(Boolean);
 if(!paths.length)return;
 const {error}=await db.storage.from(VIDEO_BUCKET).remove(paths);
 if(error)throw error;
}

function videosMarkup(s){
 const videos=s.videos||[];
 const label=s.category==='نقل وتوصيل'?'وسيلة النقل':'المحل';
 return videos.length
  ?`<div class="detail-video-grid">${videos.map((v,i)=>`<video controls playsinline preload="metadata" src="${esc(v.url)}" aria-label="فيديو ${i+1} من ${esc(s.name)}"></video>`).join('')}</div>`
  :`<div class="detail-empty">لم تتم إضافة فيديوهات لـ${label} بعد.</div>`;
}

function galleryMarkup(s){
 const images=[...(s.image?[s.image]:[]),...(s.gallery||[])];
 const label=s.category==='نقل وتوصيل'?'وسيلة النقل':'المحل';
 return images.length
  ?`<div class="detail-gallery-grid">${images.map((src,i)=>`<button class="gallery-photo" type="button" data-gallery-image="${i}" aria-label="تكبير الصورة ${i+1}"><img src="${src}" alt="صورة ${esc(s.name)} ${i+1}" loading="lazy"></button>`).join('')}</div>`
  :`<div class="detail-empty">لم تتم إضافة صور لـ${label} بعد.</div>`;
}

async function loadData(){
 if(!db)return;
 let shopQuery=db.from('shops').select('*');
 if(!isAdmin)shopQuery=shopQuery.eq('is_visible',true);
 const [sr,cr]=await Promise.all([
  shopQuery.order('created_at',{ascending:false}),
  db.from('shop_comments').select('*').order('created_at',{ascending:false})
 ]);
 if(sr.error)throw sr.error;
 if(cr.error)throw cr.error;
 shops=(sr.data||[]).map(mapShop);
 comments=(cr.data||[]).map(c=>({
  id:c.id,shop:c.shop_id,rating:c.rating,text:c.comment_text,created_at:c.created_at
 }));
}

function show(id,push=true){
 if(id==='addShop'&&!isAdmin){
  alert('صفحة إضافة المحلات مخصّصة للمدير فقط. سجل الدخول أولاً.');
  return;
 }
 if(!$('#'+id))return;
 if(push&&history.at(-1)!==id)history.push(id);
 document.querySelectorAll('.screen').forEach(x=>x.classList.toggle('active',x.id===id));
 document.body.classList.toggle('category-open',id==='listing'&&$('#listing').classList.contains('category-poster-screen'));
 window.scrollTo({top:0,behavior:'auto'});
}

function back(){
 if(history.at(-1)==='listing'&&activeHomeSub){
  activeHomeSub='';
  renderHomeSubcategories();
  return;
 }
 if(history.length>1)history.pop();
 show(history.at(-1)||'home',false);
}

const catImages=['clothes','food','barber','pharmacy','groceries','building','electronics','produce','services','homebiz-sweets','transport','homebiz'];

const homebizSubs=[
 ['حلويات ومأكولات منزلية','homebiz-sweets.jpg','🧁'],
 ['خياطة وتطريز','homebiz-sewing.jpg','🧵'],
 ['هدايا وصناعات يدوية','homebiz-gifts.jpg','🎁'],
 ['عطور ومستحضرات تجميل','homebiz-perfume.jpg','🌸'],
 ['أطباق تقليدية ومناسبات','homebiz-food.jpg','🍲'],
 ['أشغال يدوية وإبداعية','homebiz-crafts.jpg','🎨']
];

let activeHomeSub='';

function renderCats(){
 $('#categories').innerHTML=cats.map(([n,i],k)=>`
  <button class="cat" data-cat="${n}" aria-label="${n}">
   <img src="${catImages[k]}.jpg" alt="">
   <span class="cat-label"><b>${n}</b><small>استكشف المحلات</small></span>
  </button>`).join('');

 $('#shopCategory').innerHTML='<option value="">اختر القسم</option>'+cats.map(([n])=>`<option>${n}</option>`).join('');

 $('#shopSubcategory').innerHTML='<option value="">اختر القسم الفرعي</option>'+homebizSubs.map(([n])=>`<option>${n}</option>`).join('');
}

function renderHomeSubcategories(){
 activeHomeSub='';
 $('#listing').classList.remove('category-poster-screen');
 $('#listing').classList.add('homebiz-poster-screen');
 $('#listingTitle').textContent='مشاريع منزلية';
 $('#listingCount').textContent='6 أقسام';
 $('#shopList').innerHTML=`
  <div class="homebiz-poster">
   <img src="homebiz-reference.webp" alt="مشاريع منزلية: ستة أقسام">
   <button class="poster-back" data-back aria-label="رجوع إلى الصفحة الرئيسية"></button>
   ${homebizSubs.map(([name],i)=>`<button class="poster-card poster-card-${i+1}" data-subcat="${name}" aria-label="فتح قسم ${name}"></button>`).join('')}
  </div>`;
 show('listing');
}

function categoryCard(s,idx){
 const cover=s.image||`${idx}.jpg`;
 const isTransport=s.category==='نقل وتوصيل';
 const title=isTransport?(s.owner_name||s.name||'وسيلة نقل'):s.name;
 const owner=isTransport?(s.subcategory||'وسيلة نقل'):(s.owner_name||'لا يوجد');

 return `
 <button class="p22-shop" type="button" data-open="${esc(s.id)}" aria-label="فتح تفاصيل ${esc(title)}">
  <span class="p22-shop-image">
   <img src="${esc(cover)}" alt="صورة ${esc(title)}" loading="lazy"
    onerror="this.onerror=null;this.src='${idx}.jpg'">
  </span>
  <span class="p22-shop-name">${esc(title)}${s.is_vip?' <b class="vip-mark">♛ VIP</b>':''}</span>
  <span class="p22-owner">${esc(owner)}</span>
  <span class="p22-open">عرض التفاصيل ←</span>
 </button>`;
}

function renderList(cat,subcat=''){
 $('#listing').classList.remove('homebiz-poster-screen');
 $('#listing').classList.add('category-poster-screen');
 activeHomeSub=subcat;

 const title=subcat||cat;
 const idx=cats.findIndex(([n])=>n===cat);
 const a=shops.filter(s=>s.village_id===activeVillageId&&s.category===cat&&(!subcat||s.subcategory===subcat)).sort((x,y)=>Number(!!y.is_vip)-Number(!!x.is_vip));

 $('#listingTitle').textContent=title;
 const villageLabel=activeVillageName;
 $('#listingCount').textContent=String(a.length);

 const art=subcat
  ?`${homebizSubs.find(x=>x[0]===subcat)?.[1]||'homebiz.jpg'}`
  :`${idx}.jpg`;

 const emptyText=cat==='نقل وتوصيل'?'لا توجد وسائل نقل حالياً':'لا توجد محلات حالياً';

 $('#shopList').innerHTML=`
  <div class="p22-poster">
   <div class="p22-head">
    <img class="p22-art" src="${art}" alt="">
    <div class="p22-top">
     <button type="button" data-back class="p22-back" aria-label="رجوع">← رجوع</button>
     <span>♛ ${esc(villageLabel)} · بلدية جبالة</span>
    </div>
    <h1>${esc(title)}</h1>
   </div>
   <div class="p22-body">
    ${a.length
     ?`<div class="p22-grid ${a.length===1?'p22-single':''}">${a.map(s=>categoryCard(s,idx)).join('')}</div>`
     :`<div class="p22-empty"><span class="p22-crown">♛</span><strong>${emptyText}</strong><button type="button" data-back class="p22-open">← رجوع</button></div>`}
   </div>
   <div class="p22-foot">✦ محلات العجائجة ✦</div>
  </div>`;
 show('listing');
}

async function openShop(id){
 let s=shops.find(x=>x.id===id);
 if(!s)return;
 currentShop=s;

 const isTransport=s.category==='نقل وتوصيل';
 const displayName=isTransport?(s.owner_name||s.name||'وسيلة نقل'):s.name;
 const cm=comments.filter(c=>c.shop===id);
 let likes=0;

 if(db){
  const lr=await db.from('shop_likes').select('*',{count:'exact',head:true}).eq('shop_id',id);
  if(!lr.error)likes=lr.count||0;
 }

 const ratings=cm.filter(c=>Number(c.rating)>0);
 const avg=ratings.length
  ?(ratings.reduce((n,c)=>n+Number(c.rating),0)/ratings.length).toFixed(1)
  :'—';

 const info=(label,value,icon='')=>`
  <div class="detail-info-row">
   <span>${icon} ${label}</span>
   <b>${value?esc(value):'لا يوجد'}</b>
  </div>`;

 const phone=s.phone
  ?`<a class="contact-pill primary" href="tel:${esc(s.phone)}">☎ اتصال هاتفي</a>`
  :'<span class="contact-pill unavailable">☎ لا يوجد رقم هاتف</span>';

 const social=s.social
  ?`<a class="contact-pill" href="${esc(s.social)}" target="_blank" rel="noopener">◎ التواصل الاجتماعي</a>`
  :'<span class="contact-pill unavailable">◎ لا يوجد رابط تواصل</span>';

 const whatsapp=s.whatsapp
  ?`<a class="contact-pill" href="https://wa.me/${esc(s.whatsapp.replace(/\D/g,''))}" target="_blank" rel="noopener">واتساب</a>`
  :'<span class="contact-pill unavailable">لا يوجد رقم واتساب</span>';

 const facebook=s.facebook_url
  ?`<a class="contact-pill" href="${esc(s.facebook_url)}" target="_blank" rel="noopener">فيسبوك</a>`
  :'<span class="contact-pill unavailable">لا يوجد فيسبوك</span>';

 const instagram=s.instagram_url
  ?`<a class="contact-pill" href="${esc(s.instagram_url)}" target="_blank" rel="noopener">إنستغرام</a>`
  :'<span class="contact-pill unavailable">لا يوجد إنستغرام</span>';

 const mapLink=s.map_url
  ?`<a class="contact-pill" href="${esc(s.map_url)}" target="_blank" rel="noopener">📍 الموقع على الخريطة</a>`
  :'<span class="contact-pill unavailable">لا يوجد موقع على الخريطة</span>';

 const detailTitle=isTransport?'تفاصيل وسيلة النقل':'تفاصيل المحل';
 const ownerLabel=isTransport?'صاحب وسيلة النقل':'صاحب المحل';
 const addressLabel=isTransport?'خط السير والوجهات':'العنوان';
 const hoursLabel=isTransport?'برنامج العمل':'أوقات العمل';

 $('#shopDetailContent').innerHTML=`
 <div class="detail-page">
  <div class="luxury-page-banner detail-luxury-banner">
   <img src="shop-detail-design-reference.webp" alt="التصميم الذهبي المعتمد لصفحة التفاصيل">
   <div>
    <span>♛ محلات العجائجة</span>
    <strong>${detailTitle}</strong>
    <small>${isTransport?'كل معلومات النقل والتوصيل في مكان واحد':'كل ما تحتاج معرفته عن المحل في مكان واحد'}</small>
   </div>
  </div>

  <div class="detail-cover">
   ${s.image
    ?`<img class="detail-cover-image" src="${s.image}" alt="صورة ${esc(displayName)}">`
    :`<div class="detail-cover-empty">♛<span>${isTransport?'صورة وسيلة النقل':'صورة المحل'}</span></div>`}
   <span class="detail-category">${esc(s.subcategory||s.category||'')}</span>
  </div>

  <section class="detail-title-card">
   <div class="detail-rating"><strong>★ ${avg}</strong><small>(${ratings.length} تقييم)</small></div>
   <div class="detail-name">
    <h1>${esc(displayName||'لا يوجد')}</h1>
    <p>${esc(isTransport?(s.subcategory||'نقل وتوصيل'):(s.category||'لا يوجد'))}</p>
   </div>
   <button id="likeBtn" class="detail-like">♥ ${likes}</button>
  </section>

  <section class="detail-panel">
   <div class="detail-description">${s.description?esc(s.description):'لا يوجد وصف حالياً.'}</div>
   <div class="detail-info-grid">
    ${info(addressLabel,s.address,'📍')}
    ${info(hoursLabel,s.hours,'🕒')}
    ${info(ownerLabel,s.owner_name,'👤')}
    ${isTransport?'':info('القسم',s.category,'🏪')}
   </div>
  </section>

  <section class="detail-contact">
   <h2>معلومات التواصل</h2>
   <div class="contact-grid">${phone}${whatsapp}${social}${facebook}${instagram}${mapLink}</div>
  </section>

  ${s.is_vip?'<div class="vip-banner">♛ هذا المحل من شركاء VIP المميزين</div>':''}
  ${(s.offers||[]).length?'<section class="detail-panel"><h2>العروض الحالية</h2>'+s.offers.map(o=>'<article class="public-offer"><b>'+esc(o.title||'عرض')+'</b><p>'+esc(o.description||'')+'</p>'+(o.end_date?'<small>ينتهي في '+esc(o.end_date)+'</small>':'')+'</article>').join('')+'</section>':''}
  ${(s.products||[]).length?'<section class="detail-panel"><h2>المنتجات والأسعار</h2>'+s.products.map(p=>'<article class="public-product"><b>'+esc(p.name||'منتج')+'</b><span>'+esc(p.price||'السعر غير محدد')+'</span><p>'+esc(p.description||'')+'</p></article>').join('')+'</section>':''}
  <section class="detail-panel">
   <div class="detail-section-heading">
    <h2>معرض الصور</h2>
    <span>${(s.gallery||[]).length+(s.image?1:0)} صور</span>
   </div>
   ${galleryMarkup(s)}
  </section>

  <div id="galleryLightbox" class="gallery-lightbox hidden" role="dialog" aria-modal="true">
   <button type="button" class="gallery-close" aria-label="إغلاق">×</button>
   <button type="button" class="gallery-prev" aria-label="الصورة السابقة">‹</button>
   <img id="galleryLightboxImage" alt="عرض الصورة">
   <button type="button" class="gallery-next" aria-label="الصورة التالية">›</button>
  </div>

  <section class="detail-panel">
   <div class="detail-section-heading">
    <h2>الفيديوهات</h2>
    <span>${(s.videos||[]).length} فيديو</span>
   </div>
   ${videosMarkup(s)}
  </section>

  <section class="detail-panel">
   <div class="detail-section-heading">
    <h2>التقييمات والتعليقات</h2>
    <span>${ratings.length} تقييم</span>
   </div>
   <form id="commentForm" class="detail-comment-form">
    <label>تقييمك
     <select id="rating">
      <option value="5">★★★★★</option><option value="4">★★★★</option>
      <option value="3">★★★</option><option value="2">★★</option><option value="1">★</option>
     </select>
    </label>
    <label>تعليقك
     <textarea id="commentText" required maxlength="1200" placeholder="اكتب رأيك..."></textarea>
    </label>
    <button class="goldbtn">إرسال التعليق</button>
   </form>
   <div class="comments">
    ${cm.map(c=>`<article class="comment"><b>${'★'.repeat(c.rating)}</b><p>${esc(c.text)}</p><small>${c.created_at?new Date(c.created_at).toLocaleDateString('ar-DZ'):''}</small></article>`).join('')||'<p class="muted">لا توجد تعليقات بعد.</p>'}
   </div>
  </section>
 </div>`;

 const galleryImages=[...(s.image?[s.image]:[]),...(s.gallery||[])];
 let galleryIndex=0;
 const lightbox=$('#galleryLightbox');
 const lightboxImage=$('#galleryLightboxImage');

 const showGalleryImage=i=>{
  if(!galleryImages.length)return;
  galleryIndex=(i+galleryImages.length)%galleryImages.length;
  lightboxImage.src=galleryImages[galleryIndex];
  lightbox.classList.remove('hidden');
 };

 document.querySelectorAll('[data-gallery-image]').forEach(btn=>{
  btn.addEventListener('click',()=>showGalleryImage(Number(btn.dataset.galleryImage)));
 });

 $('.gallery-close')?.addEventListener('click',()=>lightbox.classList.add('hidden'));
 $('.gallery-prev')?.addEventListener('click',()=>showGalleryImage(galleryIndex-1));
 $('.gallery-next')?.addEventListener('click',()=>showGalleryImage(galleryIndex+1));
 lightbox?.addEventListener('click',e=>{if(e.target===lightbox)lightbox.classList.add('hidden')});

 $('#likeBtn').onclick=async()=>{
  let token=localStorage.getItem('ma_visitor_token');
  if(!token){
   token=crypto.randomUUID();
   localStorage.setItem('ma_visitor_token',token);
  }
  const {error}=await db.from('shop_likes').insert({shop_id:id,visitor_token:token});
  if(error&&error.code!=='23505'){
   alert('تعذر تسجيل الإعجاب. حاول لاحقاً.');
   return;
  }
  openShop(id);
 };

 $('#commentForm').onsubmit=async e=>{
  e.preventDefault();
  const text=$('#commentText').value.trim();
  if(!text)return;
  const {error}=await db.from('shop_comments').insert({
   shop_id:id,rating:+$('#rating').value,comment_text:text
  });
  if(error){
   alert('تعذر إرسال التعليق: '+error.message);
   return;
  }
  await loadData();
  openShop(id);
 };

 show('shopDetail');
}

function panel(title,html){
 $('#adminPanel').classList.remove('hidden');
 $('#adminPanel').innerHTML=`<h2>${title}</h2>${html}`;
}

function adminShopCard(s){
 const image=s.image||'0.jpg';
 const isTransport=s.category==='نقل وتوصيل';
 const title=isTransport?(s.owner_name||s.name||'وسيلة نقل'):s.name;
 const sub=isTransport?(s.subcategory||'نقل وتوصيل'):s.category;

 return `
 <article class="shop-card">
  <div class="thumb"><img src="${esc(image)}" alt="${esc(title)}" loading="lazy"></div>
  <div class="shop-info">
   <h3>${esc(title)}</h3>
   <p>${esc(sub||'لا يوجد')} · ${esc(s.owner_name||'لا يوجد')}</p>
   <p>${s.is_visible===false?'مخفي':'ظاهر'}</p>
  </div>
  <button type="button" data-edit="${esc(s.id)}">تعديل</button>
  <button type="button" class="danger" data-del="${esc(s.id)}">حذف</button>
 </article>`;
}

function editShop(id){
 if(!isAdmin){
  alert('يجب تسجيل دخول المدير أولاً');
  return;
 }

 const s=shops.find(x=>x.id===id);
 if(!s){
  alert('لم يتم العثور على البيانات');
  return;
 }

 const isTransport=s.category==='نقل وتوصيل';
 const categoryOptions=cats.map(([n])=>`
  <option value="${esc(n)}" ${s.category===n?'selected':''}>${esc(n)}</option>`).join('');

 const subOptions=homebizSubs.map(([n])=>`
  <option value="${esc(n)}" ${s.subcategory===n?'selected':''}>${esc(n)}</option>`).join('');

 const transportOptions=transportTypes.map(n=>`
  <option value="${esc(n)}" ${s.subcategory===n?'selected':''}>${esc(n)}</option>`).join('');

 panel(isTransport?'تعديل بيانات وسيلة النقل':'تعديل بيانات المحل',`
 <form id="editShopForm" class="form-card">

  <label>${isTransport?'اسم صاحب وسيلة النقل':'اسم المحل'}
   <input id="editShopName" value="${esc(isTransport?(s.owner_name||'') :s.name)}" ${isTransport?'':'required'}>
  </label>

  <label>القسم
   <select id="editShopCategory" required>
    <option value="">اختر القسم</option>${categoryOptions}
   </select>
  </label>

  <label id="editSubcategoryWrap" class="${s.category==='مشاريع منزلية'?'':'hidden'}">
   القسم الفرعي
   <select id="editShopSubcategory">
    <option value="">اختر القسم الفرعي</option>${subOptions}
   </select>
  </label>

  <label id="editTransportTypeWrap" class="${isTransport?'':'hidden'}">
   نوع وسيلة النقل
   <select id="editTransportType">
    <option value="">اختر نوع وسيلة النقل</option>${transportOptions}
   </select>
  </label>

  <label>${isTransport?'وصف الخدمة':'وصف المحل'}
   <textarea id="editShopDescription">${esc(s.description||'')}</textarea>
  </label>

  <label>${isTransport?'خط السير أو الوجهات':'العنوان'}
   <input id="editShopAddress" value="${esc(s.address||'')}">
  </label>

  <label>رقم الهاتف
   <input id="editShopPhone" inputmode="tel" value="${esc(s.phone||'')}">
  </label>

  <label>${isTransport?'اسم صاحب وسيلة النقل':'اسم صاحب المحل'}
   <input id="editShopOwnerName" value="${esc(s.owner_name||'')}">
  </label>

  <label>رقم واتساب
   <input id="editShopWhatsapp" value="${esc(s.whatsapp||'')}">
  </label>

  <label>رابط فيسبوك
   <input id="editShopFacebook" value="${esc(s.facebook_url||'')}">
  </label>

  <label>رابط إنستغرام
   <input id="editShopInstagram" value="${esc(s.instagram_url||'')}">
  </label>

  <label>رابط الخريطة
   <input id="editShopMap" value="${esc(s.map_url||'')}">
  </label>

  <label>رابط تواصل إضافي
   <input id="editShopSocial" value="${esc(s.social||'')}">
  </label>

  <label>${isTransport?'برنامج العمل وأيام وساعات العمل':'أوقات العمل'}
   <input id="editShopHours" value="${esc(s.hours||'')}">
  </label>

  <label>تغيير الصورة الرئيسية (اختياري)
   <input id="editShopImage" type="file" accept="image/*">
  </label>

  <label class="gallery-upload-label">إضافة صور للمعرض (حتى 6 في كل مرة)
   <input id="editShopGallery" type="file" accept="image/*" multiple>
  </label>

  <div class="edit-gallery-manager">
   <p class="muted">الصور الإضافية الحالية: ${(s.gallery||[]).length}. حدّد الصور التي تريد حذفها:</p>
   ${(s.gallery||[]).map((src,i)=>`
    <label class="edit-gallery-item">
     <input type="checkbox" class="remove-gallery-image" value="${i}">
     <img src="${src}" alt="صورة ${i+1}">
     <span>حذف الصورة ${i+1}</span>
    </label>`).join('')}
  </div>

  <label class="video-upload-label">إضافة فيديوهات من الهاتف (حتى 3 فيديوهات، 50 ميغابايت لكل فيديو)
   <input id="editShopVideos" type="file" accept="video/mp4,video/quicktime,video/webm,video/ogg" multiple>
  </label>

  <div class="edit-video-manager">
   <p class="muted">الفيديوهات الحالية: ${(s.videos||[]).length}. حدّد ما تريد حذفه:</p>
   ${(s.videos||[]).map((v,i)=>`
    <label class="edit-video-item">
     <input type="checkbox" class="remove-shop-video" value="${i}">
     <video src="${esc(v.url)}" preload="metadata"></video>
     <span>حذف الفيديو ${i+1}</span>
    </label>`).join('')}
  </div>

  <button class="goldbtn" type="submit">حفظ التعديلات</button>
  <button type="button" id="cancelEditShop">إلغاء</button>
 </form>`);

 const updateEditFields=()=>{
  const category=$('#editShopCategory').value;
  const home=category==='مشاريع منزلية';
  const transport=category==='نقل وتوصيل';
  $('#editSubcategoryWrap').classList.toggle('hidden',!home);
  $('#editTransportTypeWrap').classList.toggle('hidden',!transport);
 };

 $('#editShopCategory').onchange=updateEditFields;
 $('#cancelEditShop').onclick=()=>adminAction('shops');

 $('#editShopForm').onsubmit=async e=>{
  e.preventDefault();

  if(!isAdmin){
   alert('انتهت جلسة المدير. سجل الدخول من جديد.');
   return;
  }

  const category=$('#editShopCategory').value;
  const transport=category==='نقل وتوصيل';
  const home=category==='مشاريع منزلية';
  const owner=$('#editShopOwnerName').value.trim()||$('#editShopName').value.trim();

  let name=transport?(owner||'وسيلة نقل'):$('#editShopName').value.trim();
  let subcategory=transport
   ?($('#editTransportType').value||null)
   :home?($('#editShopSubcategory').value||null):null;

  if(!category||(!transport&&!name)){
   alert('أدخل الاسم واختر القسم.');
   return;
  }

  if(home&&!subcategory){
   alert('اختر القسم الفرعي للمشروع المنزلي.');
   return;
  }

  const row={
   name,
   category,
   subcategory,
   description:$('#editShopDescription').value.trim()||null,
   address:$('#editShopAddress').value.trim()||null,
   phone:$('#editShopPhone').value.trim()||null,
   social_url:$('#editShopSocial').value.trim()||null,
   owner_name:owner||null,
   whatsapp:$('#editShopWhatsapp').value.trim()||null,
   facebook_url:$('#editShopFacebook').value.trim()||null,
   instagram_url:$('#editShopInstagram').value.trim()||null,
   map_url:$('#editShopMap').value.trim()||null,
   hours:$('#editShopHours').value.trim()||null
  };

  const file=$('#editShopImage').files[0];
  if(file){
   try{
    row.image_url=await uploadImageFile(file,'shops',1400,.72);
   }catch(err){
    alert('تعذر تجهيز الصورة: '+(err.message||err));
    return;
   }
  }

  let removedVideos=[];

  try{
   const added=await collectGallery($('#editShopGallery'));
   const remove=[...document.querySelectorAll('.remove-gallery-image:checked')].map(x=>Number(x.value));

   row.gallery_images=(s.gallery||[]).filter((_,i)=>!remove.includes(i)).concat(added);

   if(row.gallery_images.length>24){
    alert('الحد الأقصى 24 صورة في المعرض.');
    return;
   }

   const removeVideoIndexes=[...document.querySelectorAll('.remove-shop-video:checked')].map(x=>Number(x.value));
   removedVideos=(s.videos||[]).filter((_,i)=>removeVideoIndexes.includes(i));
   const keptVideos=(s.videos||[]).filter((_,i)=>!removeVideoIndexes.includes(i));

   validateShopVideoFiles($('#editShopVideos'),keptVideos.length);
   const addedVideos=await uploadShopVideos(id,$('#editShopVideos'));
   row.videos=keptVideos.concat(addedVideos);

  }catch(err){
   alert('تعذر تجهيز الفيديوهات أو الصور: '+(err.message||err));
   return;
  }

  const {error}=await db.from('shops').update(row).eq('id',id);

  if(error){
   try{
    const newlyAdded=(row.videos||[]).filter(v=>!(s.videos||[]).some(old=>old.path===v.path));
    await deleteShopVideos(newlyAdded);
   }catch(_){}
   alert('تعذر حفظ التعديلات: '+error.message);
   return;
  }

  try{
   await deleteShopVideos(removedVideos);
  }catch(err){
   console.warn('تعذر حذف بعض الفيديوهات من التخزين',err);
  }

  await loadData();
  alert(transport?'تم تحديث بيانات وسيلة النقل بنجاح.':'تم تحديث بيانات المحل بنجاح.');
  adminAction('shops');
 };
}

async function adminAction(a){
 if(!isAdmin){
  alert('يجب تسجيل دخول المدير أولاً');
  return;
 }

 if(a==='villages'){
  const rows=villages.map(v=>`<article class="admin-village-row"><div><b>${esc(v.name)}</b><small>${v.enabled?'مفعّلة':'مخفية'} · ترتيب ${v.sort_order}</small></div><button type="button" data-village-edit="${esc(v.id)}">تعديل</button></article>`).join('');
  panel('إدارة قرى بلدية جبالة',`
   <form id="villageAdminForm" class="form-card">
    <h3 id="villageFormTitle">إضافة قرية</h3>
    <label>معرّف القرية (باللاتينية دون مسافات)<input id="villageId" required pattern="[a-zA-Z0-9_-]+" placeholder="v19"></label>
    <label>اسم القرية<input id="villageName" required maxlength="100" placeholder="اسم القرية"></label>
    <label>ترتيب الظهور<input id="villageOrder" type="number" min="1" value="19" required></label>
    <label class="admin-village-toggle"><input id="villageEnabled" type="checkbox" checked> إظهار القرية للزوار</label>
    <button class="goldbtn" type="submit">حفظ القرية</button>
    <button type="button" id="villageFormReset">تفريغ النموذج لإضافة قرية</button>
   </form>
   <div class="admin-village-list">${rows}</div>`);
  const reset=()=>{ $('#villageAdminForm').reset();$('#villageId').disabled=false;$('#villageFormTitle').textContent='إضافة قرية';$('#villageOrder').value=String(villages.length+1); };
  $('#villageFormReset').onclick=reset;
  document.querySelectorAll('[data-village-edit]').forEach(b=>b.onclick=()=>{
   const v=villages.find(x=>x.id===b.dataset.villageEdit);if(!v)return;
   $('#villageId').value=v.id;$('#villageId').disabled=true;$('#villageName').value=v.name;$('#villageOrder').value=v.sort_order;$('#villageEnabled').checked=v.enabled;$('#villageFormTitle').textContent='تعديل '+v.name;
   $('#villageAdminForm').scrollIntoView({behavior:'smooth',block:'start'});
  });
  $('#villageAdminForm').onsubmit=async e=>{
   e.preventDefault();
   const id=$('#villageId').value.trim(),value={id,name:$('#villageName').value.trim(),sort_order:Number($('#villageOrder').value),enabled:$('#villageEnabled').checked};
   const {error}=await db.from('directory_villages').upsert(value,{onConflict:'id'});
   if(error){alert('تعذر حفظ القرية: '+error.message);return;}
   await loadVillageDirectory();reset();adminAction('villages');alert('تم حفظ بيانات القرية.');
  };
  return;
 }

 if(a==='add'){
  show('addShop');
  if($('#shopForm'))$('#shopForm').classList.remove('hidden');
  if($('#transportForm'))$('#transportForm').classList.add('hidden');
  return;
 }

 if(a==='shops'){
  panel('إدارة المحلات ووسائل النقل',shops.length
   ?shops.map(adminShopCard).join('')
   :'<p>لا توجد بيانات بعد.</p>');
  return;
 }

 if(a==='comments'){
  panel('التعليقات والتقييمات',comments.map(c=>`
   <div class="comment">
    <b>${'★'.repeat(c.rating)}</b>
    <p>${esc(c.text)}</p>
    <button class="danger" data-cdel="${c.id}">حذف التعليق</button>
   </div>`).join('')||'<p>لا توجد تعليقات.</p>');
  return;
 }

 if(a==='stats'){
  panel('إحصائيات التطبيق',`
   <div class="stats">
    <b>${shops.length}<small>المحلات ووسائل النقل</small></b>
    <b>${comments.length}<small>التعليقات</small></b>
   </div>`);
  return;
 }

 if(a==='backup'){
  let blob=new Blob([JSON.stringify({shops,comments,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});
  let u=URL.createObjectURL(blob);
  let l=document.createElement('a');
  l.href=u;
  l.download='mahallat-alajaja-backup.json';
  l.click();
  setTimeout(()=>URL.revokeObjectURL(u),1000);
  panel('النسخ الاحتياطي','<p>تم تنزيل نسخة من البيانات المحمّلة.</p>');
  return;
 }

 if(a==='settings'){
  let saved={};
  try{
   const {data,error}=await db.from('app_settings').select('setting_value').eq('setting_key','general').maybeSingle();
   if(error)throw error;
   saved=data?.setting_value||{};
  }catch(err){console.error('Settings load:',err);}
  panel('إعدادات التطبيق',`
   <form id="settingsForm" class="form-card">
    <label>اسم التطبيق<input id="setName" maxlength="80" value="${esc(saved.app_name||'بلدية جبالة')}"></label>
    <label>الشعار التعريفي<input id="setTagline" maxlength="120" value="${esc(saved.tagline||'دليلك المحلي للتسوق والخدمات')}"></label>
    <label>رابط فيسبوك<input id="setFb" type="url" value="${esc(saved.facebook_url||'')}"></label>
    <button class="goldbtn" type="submit">حفظ الإعدادات على جميع الأجهزة</button>
   </form>`);
  $('#settingsForm').onsubmit=async e=>{
   e.preventDefault();
   const value={app_name:$('#setName').value.trim()||'بلدية جبالة',tagline:$('#setTagline').value.trim(),facebook_url:$('#setFb').value.trim()};
   const {error}=await db.from('app_settings').upsert({setting_key:'general',setting_value:value,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
   if(error){alert('تعذر حفظ الإعدادات: '+error.message);return;}
   localStorage.setItem('ma_appname',value.app_name);
   localStorage.setItem('ma_fb',value.facebook_url);
   document.title=value.app_name;
   alert('تم حفظ الإعدادات في قاعدة البيانات.');
  };
  return;
 }

 if(a==='offers'){
  const vip=shops.filter(x=>x.is_vip);
  panel('إدارة VIP والإعلانات',`
   <p class="muted">فعّل شارة VIP للمحل ليظهر ضمن المحلات المميزة. يمكنك أيضاً إضافة عرض مرتبط بكل محل.</p>
   <h3>محلات VIP</h3>
   ${shops.map(x=>`<article class="admin-village-row"><div><b>${esc(x.name||x.owner_name||'محل')}</b><small>${esc(x.category||'')} · ${x.is_vip?'مميز حالياً':'عادي'}</small></div><button type="button" data-vip-toggle="${esc(x.id)}">${x.is_vip?'إلغاء VIP':'تفعيل VIP'}</button></article>`).join('')||'<p>لا توجد محلات.</p>'}
   <h3>إضافة عرض لمحل</h3>
   <form id="offerForm" class="form-card">
    <label>المحل<select id="offerShop" required><option value="">اختر المحل</option>${shops.map(x=>`<option value="${esc(x.id)}">${esc(x.name||x.owner_name||'محل')}</option>`).join('')}</select></label>
    <label>عنوان العرض<input id="offerTitle" required maxlength="100" placeholder="مثلاً: تخفيضات نهاية الأسبوع"></label>
    <label>تفاصيل العرض<textarea id="offerDescription" maxlength="500"></textarea></label>
    <label>تاريخ نهاية العرض (اختياري)<input id="offerEnd" type="date"></label>
    <button class="goldbtn" type="submit">حفظ العرض</button>
   </form>
   <h3>العروض المسجلة</h3>
   ${shops.flatMap(x=>(Array.isArray(x.offers)?x.offers:[]).map((o,i)=>`<article class="admin-village-row"><div><b>${esc(o.title||'عرض')}</b><small>${esc(x.name||'محل')} · ${esc(o.description||'')}</small></div><button class="danger" type="button" data-offer-delete="${esc(x.id)}" data-offer-index="${i}">حذف</button></article>`)).join('')||'<p>لا توجد عروض بعد.</p>'}
  `);
  $('#offerForm').onsubmit=async e=>{
   e.preventDefault();const id=$('#offerShop').value,shop=shops.find(x=>x.id===id);if(!shop)return;
   const offers=[...(shop.offers||[]),{id:crypto.randomUUID(),title:$('#offerTitle').value.trim(),description:$('#offerDescription').value.trim(),end_date:$('#offerEnd').value||null,created_at:new Date().toISOString()}];
   const {error}=await db.from('shops').update({offers}).eq('id',id);
   if(error){alert('تعذر حفظ العرض: '+error.message);return}
   await loadData();adminAction('offers');alert('تم حفظ العرض.');
  };
  $('#adminPanel').querySelectorAll('[data-vip-toggle]').forEach(b=>b.onclick=async()=>{
   const shop=shops.find(x=>x.id===b.dataset.vipToggle);if(!shop)return;
   const {error}=await db.from('shops').update({is_vip:!shop.is_vip}).eq('id',shop.id);
   if(error){alert('تعذر تحديث VIP: '+error.message);return}
   await loadData();adminAction('offers');
  });
  $('#adminPanel').querySelectorAll('[data-offer-delete]').forEach(b=>b.onclick=async()=>{
   const shop=shops.find(x=>x.id===b.dataset.offerDelete);if(!shop)return;
   const offers=[...(shop.offers||[])];offers.splice(Number(b.dataset.offerIndex),1);
   const {error}=await db.from('shops').update({offers}).eq('id',shop.id);
   if(error){alert('تعذر حذف العرض: '+error.message);return}
   await loadData();adminAction('offers');
  });
  return;
 }

 if(a==='products'){
  panel('إدارة المنتجات والأسعار',`
   <p class="muted">المنتجات تحفظ داخل بيانات المحل المرتبط بها.</p>
   <form id="productForm" class="form-card">
    <label>المحل<select id="productShop" required><option value="">اختر المحل</option>${shops.map(x=>`<option value="${esc(x.id)}">${esc(x.name||x.owner_name||'محل')}</option>`).join('')}</select></label>
    <label>اسم المنتج<input id="productName" required maxlength="100"></label>
    <label>السعر<input id="productPrice" maxlength="60" placeholder="مثلاً 250 دج"></label>
    <label>الوصف<input id="productDescription" maxlength="250"></label>
    <button class="goldbtn" type="submit">إضافة المنتج</button>
   </form>
   ${shops.flatMap(x=>(Array.isArray(x.products)?x.products:[]).map((p,i)=>`<article class="admin-village-row"><div><b>${esc(p.name||'منتج')}</b><small>${esc(x.name||'محل')} · ${esc(p.price||'السعر غير محدد')}</small></div><button class="danger" type="button" data-product-delete="${esc(x.id)}" data-product-index="${i}">حذف</button></article>`)).join('')||'<p>لا توجد منتجات مسجلة.</p>'}
  `);
  $('#productForm').onsubmit=async e=>{
   e.preventDefault();const id=$('#productShop').value,shop=shops.find(x=>x.id===id);if(!shop)return;
   const products=[...(shop.products||[]),{id:crypto.randomUUID(),name:$('#productName').value.trim(),price:$('#productPrice').value.trim(),description:$('#productDescription').value.trim()}];
   const {error}=await db.from('shops').update({products}).eq('id',id);
   if(error){alert('تعذر حفظ المنتج: '+error.message);return}
   await loadData();adminAction('products');alert('تم حفظ المنتج.');
  };
  $('#adminPanel').querySelectorAll('[data-product-delete]').forEach(b=>b.onclick=async()=>{
   const shop=shops.find(x=>x.id===b.dataset.productDelete);if(!shop)return;
   const products=[...(shop.products||[])];products.splice(Number(b.dataset.productIndex),1);
   const {error}=await db.from('shops').update({products}).eq('id',shop.id);
   if(error){alert('تعذر حذف المنتج: '+error.message);return}
   await loadData();adminAction('products');
  });
  return;
 }

 if(a==='notifications'){
  let notice={};
  const {data,error}=await db.from('app_settings').select('setting_value').eq('setting_key','public_notice').maybeSingle();
  if(error)console.warn(error);else notice=data?.setting_value||{};
  const {data:{session}}=await db.auth.getSession();
  let pushCount='غير متاح';
  if(session?.access_token){
   try{const r=await fetch(PUSH_FUNCTION_URL+'?action=count',{headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+session.access_token}});const j=await r.json();if(r.ok)pushCount=String(j.count||0)}catch(_){}
  }
  panel('الإشعارات الفورية والإعلانات',`
   <section class="form-card">
    <h3>إشعارات الهاتف الفورية</h3>
    <p class="muted">عدد الأجهزة التي فعّلت استقبال الإشعارات: <b>${esc(pushCount)}</b></p>
    <p class="muted">على كل زائر تفعيل الإشعارات من هاتفه مرة واحدة. بعد ذلك تصل الرسائل حتى عندما يكون التطبيق مغلقاً، إذا سمح نظام الهاتف والمتصفح بذلك.</p>
    <form id="pushSendForm">
     <label>عنوان الإشعار<input id="pushTitle" required maxlength="100" placeholder="إعلان جديد من بلدية جبالة"></label>
     <label>نص الإشعار<textarea id="pushBody" required maxlength="500" placeholder="اكتب الرسالة التي ستصل إلى الأجهزة المشتركة"></textarea></label>
     <label>رابط داخل التطبيق (اختياري)<input id="pushUrl" placeholder="/"></label>
     <button class="goldbtn" type="submit">إرسال إشعار فوري لكل المشتركين</button>
    </form>
    <p id="pushSendStatus" class="muted" aria-live="polite"></p>
   </section>
   <section class="form-card">
    <h3>إعلان داخل الصفحة الرئيسية</h3>
    <form id="noticeForm">
     <label>عنوان الإعلان<input id="noticeTitle" maxlength="100" value="${esc(notice.title||'')}"></label>
     <label>نص الإعلان<textarea id="noticeMessage" maxlength="1000">${esc(notice.message||'')}</textarea></label>
     <label>رابط اختياري<input id="noticeLink" type="url" value="${esc(notice.link||'')}"></label>
     <label><input id="noticeEnabled" type="checkbox" ${notice.enabled?'checked':''}> إظهار الإعلان للزوار</label>
     <button class="goldbtn" type="submit">حفظ ونشر الإعلان</button>
     <button type="button" id="noticeClear">إيقاف الإعلان</button>
    </form>
   </section>`);
  $('#pushSendForm').onsubmit=async e=>{
   e.preventDefault();const btn=e.currentTarget.querySelector('[type=submit]'),status=$('#pushSendStatus');
   btn.disabled=true;status.textContent='جارٍ إرسال الإشعار...';
   try{
    const {data:{session:active}}=await db.auth.getSession();if(!active?.access_token)throw new Error('انتهت جلسة المدير. سجل الدخول مجدداً.');
    const response=await fetch(PUSH_FUNCTION_URL,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY,Authorization:'Bearer '+active.access_token},body:JSON.stringify({action:'send',title:$('#pushTitle').value.trim(),body:$('#pushBody').value.trim(),url:$('#pushUrl').value.trim()||'/'})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'تعذر إرسال الإشعار.');
    status.textContent='تم الإرسال إلى '+result.sent+' جهاز. اشتراكات منتهية: '+result.expired+'، وأخطاء: '+result.failed+'.';
   }catch(err){status.textContent='تعذر الإرسال: '+err.message}
   finally{btn.disabled=false}
  };
  $('#noticeForm').onsubmit=async e=>{
   e.preventDefault();const value={title:$('#noticeTitle').value.trim(),message:$('#noticeMessage').value.trim(),link:$('#noticeLink').value.trim(),enabled:$('#noticeEnabled').checked,updated_at:new Date().toISOString()};
   const {error}=await db.from('app_settings').upsert({setting_key:'public_notice',setting_value:value,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
   if(error){alert('تعذر نشر الإعلان: '+error.message);return}
   await loadPublicNotice();alert('تم حفظ الإعلان.');
  };
  $('#noticeClear').onclick=async()=>{
   const value={title:'',message:'',link:'',enabled:false,updated_at:new Date().toISOString()};
   const {error}=await db.from('app_settings').upsert({setting_key:'public_notice',setting_value:value,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
   if(error){alert('تعذر إيقاف الإعلان: '+error.message);return}
   await loadPublicNotice();adminAction('notifications');
  };
  return;
 }
}

$('#categories').addEventListener('click',e=>{
 let b=e.target.closest('[data-cat]');
 if(b){
  if(b.dataset.cat==='مشاريع منزلية')renderHomeSubcategories();
  else renderList(b.dataset.cat);
 }
});

$('#shopList').addEventListener('click',e=>{
 let b=e.target.closest('[data-subcat]');
 if(b)renderList('مشاريع منزلية',b.dataset.subcat);
});

$('#shopCategory').addEventListener('change',()=>{
 const category=$('#shopCategory').value;
 const showSub=category==='مشاريع منزلية';

 $('#subcategoryWrap').classList.toggle('hidden',!showSub);
 if(!showSub)$('#shopSubcategory').value='';

 const transport=category==='نقل وتوصيل';

 if($('#shopForm'))$('#shopForm').classList.toggle('hidden',transport);
 if($('#transportForm'))$('#transportForm').classList.toggle('hidden',!transport);
});

$('#transportBackToShopForm')?.addEventListener('click',()=>{
 $('#transportForm')?.classList.add('hidden');
 $('#shopForm')?.classList.remove('hidden');
 $('#shopCategory').value='';
 $('#subcategoryWrap')?.classList.add('hidden');
});

function updateFileStatus(inputId,statusId,kind){
 const input=$('#'+inputId);
 const status=$('#'+statusId);
 if(!input||!status)return;

 input.addEventListener('change',()=>{
  const files=[...(input.files||[])];

  if(kind==='gallery'&&files.length>6){
   alert('يمكن اختيار 6 صور إضافية كحد أقصى.');
   input.value='';
   status.textContent='يمكنك اختيار حتى 6 صور';
   return;
  }

  if(kind==='videos'){
   try{
    validateShopVideoFiles(input);
   }catch(err){
    alert(err.message);
    input.value='';
    status.textContent='لم يتم اختيار فيديوهات بعد';
    return;
   }
  }

  status.textContent=files.length
   ?`تم اختيار ${files.length} ${kind==='videos'?'فيديو':kind==='gallery'?'صور':'صورة'}: ${files.map(f=>f.name).join('، ')}`
   :'لم يتم اختيار ملفات بعد';
 });
}

updateFileStatus('shopImage','shopImageStatus','image');
updateFileStatus('shopGallery','shopGalleryStatus','gallery');
updateFileStatus('shopVideos','shopVideosStatus','videos');

updateFileStatus('transportImage','transportImageStatus','image');
updateFileStatus('transportGallery','transportGalleryStatus','gallery');
updateFileStatus('transportVideos','transportVideosStatus','videos');

document.addEventListener('click',async e=>{
 const adminButton=e.target.closest('[data-admin]');
 if(adminButton){
  e.preventDefault();
  adminAction(adminButton.dataset.admin);
  return;
 }

 let edit=e.target.closest('[data-edit]');
 if(edit){
  editShop(edit.dataset.edit);
  return;
 }

 let b=e.target.closest('[data-open]');
 if(b)openShop(b.dataset.open);

 if(e.target.closest('[data-back]'))back();

 let d=e.target.closest('[data-del]');
 if(d&&confirm('هل تريد حذف هذه البيانات؟')){
  const {error}=await db.from('shops').delete().eq('id',d.dataset.del);
  if(error){
   alert('تعذر الحذف: '+error.message);
   return;
  }
  await loadData();
  adminAction('shops');
 }

 let cd=e.target.closest('[data-cdel]');
 if(cd&&confirm('حذف التعليق؟')){
  const {error}=await db.from('shop_comments').delete().eq('id',cd.dataset.cdel);
  if(error){
   alert('تعذر حذف التعليق: '+error.message);
   return;
  }
  await loadData();
  adminAction('comments');
 }
});

$('#homeBtn').onclick=()=>{
 activeHomeSub='';
 history=['hub'];
 show('hub',false);
};





$('#clearSearch').onclick=()=>{
 $('#searchInput').value='';
 $('#searchResults').classList.add('hidden');
};

$('#searchInput').oninput=()=>{
 let q=$('#searchInput').value.trim().toLocaleLowerCase('ar');
 let r=$('#searchResults');

 if(!q){
  r.classList.add('hidden');
  return;
 }

 let a=shops.filter(s=>
  (s.name||'').toLocaleLowerCase('ar').includes(q)||
  (s.owner_name||'').toLocaleLowerCase('ar').includes(q)||
  (s.subcategory||'').toLocaleLowerCase('ar').includes(q)
 );

 r.innerHTML=a.length
  ?a.map(s=>`<button data-open="${s.id}">${esc(s.owner_name||s.name)} · ${esc(s.category)}</button>`).join('')
  :'<p class="muted">لم يتم العثور على نتائج</p>';

 r.classList.remove('hidden');
};

$('#loginForm').onsubmit=async e=>{
 e.preventDefault();

 if(!db){
  alert('تعذر تحميل خدمة تسجيل الدخول. تحقق من اتصال الإنترنت.');
  return;
 }

 const {data,error}=await db.auth.signInWithPassword({
  email:$('#adminEmail').value.trim(),
  password:$('#adminPassword').value
 });

 if(error){
  alert('فشل تسجيل الدخول: '+error.message);
  return;
 }

 const {data:ok,error:rpcError}=await db.rpc('is_app_admin');

 if(rpcError||ok!==true){
  await db.auth.signOut();
  alert('هذا الحساب ليس مسجلاً كمدير في التطبيق.');
  return;
 }

 isAdmin=true;
 await loadData();
 show('dashboard');
};

$('#logoutBtn').onclick=async()=>{
 await db.auth.signOut();
 isAdmin=false;
 history=['hub'];
 show('hub',false);
};

function previewValue(id){
 return ($('#'+id)?.value||'').trim()||'لا يوجد';
}

function showShopPreview(){
 const name=previewValue('shopName');
 const category=previewValue('shopCategory');
 const imageFile=$('#shopImage').files[0];

 const fields=[
  ['القسم',category],
  ['القسم الفرعي',$('#shopCategory').value==='مشاريع منزلية'?previewValue('shopSubcategory'):'لا ينطبق'],
  ['الوصف',previewValue('shopDescription')],
  ['العنوان',previewValue('shopAddress')],
  ['الهاتف',previewValue('shopPhone')],
  ['صاحب المحل',previewValue('shopOwnerName')],
  ['واتساب',previewValue('shopWhatsapp')],
  ['أوقات العمل',previewValue('shopHours')]
 ];

 $('#shopPreviewContent').innerHTML=`
  <div class="preview-shop-heading">
   ${imageFile
    ?'<span class="preview-image-name">📷 '+esc(imageFile.name)+'</span>'
    :'<span class="preview-image-name">🏪 لم تُختر صورة رئيسية</span>'}
   <h3>${esc(name)}</h3>
  </div>
  <div class="preview-fields">
   ${fields.map(([k,v])=>`<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
  </div>
  <p class="preview-note">هذه معاينة فقط؛ لم يتم حفظ أي بيانات بعد.</p>`;

 $('#shopPreviewModal').classList.remove('hidden');
}

$('#previewShopBtn')?.addEventListener('click',()=>{
 if(!$('#shopName').value.trim()||!$('#shopCategory').value){
  alert('أدخل اسم المحل واختر القسم لمعاينة البيانات.');
  return;
 }
 showShopPreview();
});

$('#closeShopPreview')?.addEventListener('click',()=>$('#shopPreviewModal').classList.add('hidden'));
$('#previewBackToForm')?.addEventListener('click',()=>$('#shopPreviewModal').classList.add('hidden'));
$('#shopPreviewModal')?.addEventListener('click',e=>{
 if(e.target.id==='shopPreviewModal')e.currentTarget.classList.add('hidden');
});

/* حفظ المحلات بالطريقة الأصلية */
$('#shopForm').onsubmit=async e=>{
 e.preventDefault();

 const submitButton=e.target.querySelector('button[type=submit]');
 if(submitButton?.disabled)return;

 if(submitButton){
  submitButton.disabled=true;
  submitButton.textContent='جارٍ حفظ المحل...';
 }

 if($('#shopSubmitStatus'))$('#shopSubmitStatus').textContent='جارٍ تجهيز بيانات المحل...';

 const resetButton=()=>{
  if(submitButton){
   submitButton.disabled=false;
   submitButton.textContent='✓ حفظ المحل في قاعدة البيانات';
  }
 };

 if(!isAdmin){
  alert('انتهت جلسة المدير. سجل الدخول من جديد.');
  resetButton();
  return;
 }

 let name=$('#shopName').value.trim();
 let category=$('#shopCategory').value;
 let subcategory=category==='مشاريع منزلية'?($('#shopSubcategory').value||null):null;

 if(!name||!category){
  alert('أدخل اسم المحل واختر القسم على الأقل.');
  resetButton();
  return;
 }

 if(category==='مشاريع منزلية'&&!subcategory){
  alert('اختر القسم الفرعي للمشروع المنزلي.');
  resetButton();
  return;
 }

 let image_url='';
 try{
  const f=$('#shopImage').files[0];
  if(f)image_url=await uploadImageFile(f,'shops',1400,.72);
 }catch(err){
  alert('تعذر تجهيز الصورة الرئيسية: '+(err.message||err));
  resetButton();
  if($('#shopSubmitStatus'))$('#shopSubmitStatus').textContent='';
  return;
 }

 let gallery_images=[];
 try{
  gallery_images=await collectGallery($('#shopGallery'));
  validateShopVideoFiles($('#shopVideos'));
 }catch(err){
  alert(err.message);
  resetButton();
  if($('#shopSubmitStatus'))$('#shopSubmitStatus').textContent='';
  return;
 }

 const row={
  village_id:activeVillageId,
  name,category,subcategory,gallery_images,
  description:$('#shopDescription').value.trim()||null,
  address:$('#shopAddress').value.trim()||null,
  phone:$('#shopPhone').value.trim()||null,
  social_url:$('#shopSocial').value.trim()||null,
  owner_name:$('#shopOwnerName').value.trim()||null,
  whatsapp:$('#shopWhatsapp').value.trim()||null,
  facebook_url:$('#shopFacebook').value.trim()||null,
  instagram_url:$('#shopInstagram').value.trim()||null,
  map_url:$('#shopMap').value.trim()||null,
  hours:$('#shopHours').value.trim()||null,
  image_url:image_url||null
 };

 const {data:created,error}=await db.from('shops').insert(row).select('id').single();

 if(error){
  alert('تعذر حفظ المحل: '+error.message);
  resetButton();
  if($('#shopSubmitStatus'))$('#shopSubmitStatus').textContent='';
  return;
 }

 try{
  const videos=await uploadShopVideos(created.id,$('#shopVideos'));
  if(videos.length){
   const {error:videoError}=await db.from('shops').update({videos}).eq('id',created.id);
   if(videoError){
    await deleteShopVideos(videos);
    throw videoError;
   }
  }
 }catch(err){
  alert('تم حفظ المحل، لكن لم تكتمل إضافة الفيديوهات: '+(err.message||err));
 }

 await loadData();
 e.target.reset();

 ['shopImageStatus','shopGalleryStatus','shopVideosStatus'].forEach(id=>{
  if($('#'+id))$('#'+id).textContent='لم يتم اختيار ملفات بعد';
 });

 resetButton();
 if($('#shopSubmitStatus'))$('#shopSubmitStatus').textContent='';

 alert('تم حفظ المحل في قاعدة البيانات.');
 history=['dashboard'];
 show('dashboard');
 adminAction('shops');
};

/* حفظ وسيلة النقل والتوصيل */
$('#transportForm')?.addEventListener('submit',async e=>{
 e.preventDefault();

 const form=e.currentTarget;
 const submitButton=form.querySelector('button[type=submit]');
 if(submitButton?.disabled)return;

 if(submitButton){
  submitButton.disabled=true;
  submitButton.textContent='جارٍ حفظ وسيلة النقل...';
 }

 if($('#transportSubmitStatus'))$('#transportSubmitStatus').textContent='جارٍ تجهيز البيانات...';

 const resetButton=()=>{
  if(submitButton){
   submitButton.disabled=false;
   submitButton.textContent='✓ حفظ وسيلة النقل';
  }
 };

 if(!isAdmin){
  alert('انتهت جلسة المدير. سجل الدخول من جديد.');
  resetButton();
  return;
 }

 const owner=$('#transportOwner').value.trim();
 const type=$('#transportType').value||null;
 let image_url=null;
 let gallery_images=[];

 try{
  const imageFile=$('#transportImage').files[0];
  if(imageFile)image_url=await uploadImageFile(imageFile,'shops',1400,.72);

  gallery_images=await collectGallery($('#transportGallery'));
  validateShopVideoFiles($('#transportVideos'));

 }catch(err){
  alert('تعذر تجهيز الصور أو الفيديوهات: '+(err.message||err));
  resetButton();
  if($('#transportSubmitStatus'))$('#transportSubmitStatus').textContent='';
  return;
 }

 const row={
  village_id:activeVillageId,
  name:owner||'وسيلة نقل',
  category:'نقل وتوصيل',
  subcategory:type,
  owner_name:owner||null,
  address:$('#transportRoute').value.trim()||null,
  description:$('#transportDescription').value.trim()||null,
  phone:$('#transportPhone').value.trim()||null,
  whatsapp:$('#transportWhatsapp').value.trim()||null,
  facebook_url:$('#transportFacebook').value.trim()||null,
  instagram_url:$('#transportInstagram').value.trim()||null,
  social_url:$('#transportSocial').value.trim()||null,
  map_url:$('#transportMap').value.trim()||null,
  hours:$('#transportSchedule').value.trim()||null,
  image_url,
  gallery_images
 };

 const {data:created,error}=await db.from('shops').insert(row).select('id').single();

 if(error){
  alert('تعذر حفظ وسيلة النقل: '+error.message);
  resetButton();
  if($('#transportSubmitStatus'))$('#transportSubmitStatus').textContent='';
  return;
 }

 try{
  const videos=await uploadShopVideos(created.id,$('#transportVideos'));

  if(videos.length){
   const {error:videoError}=await db.from('shops').update({videos}).eq('id',created.id);
   if(videoError){
    await deleteShopVideos(videos);
    throw videoError;
   }
  }
 }catch(err){
  alert('تم حفظ وسيلة النقل، لكن لم تكتمل إضافة الفيديوهات: '+(err.message||err));
 }

 await loadData();
 form.reset();

 ['transportImageStatus','transportGalleryStatus','transportVideosStatus'].forEach(id=>{
  if($('#'+id))$('#'+id).textContent='لم يتم اختيار ملفات بعد';
 });

 resetButton();
 if($('#transportSubmitStatus'))$('#transportSubmitStatus').textContent='';

 alert('تم حفظ وسيلة النقل في قاعدة البيانات بنجاح.');
 history=['dashboard'];
 show('dashboard');
 adminAction('shops');
});

document.querySelector('[data-home-dashboard]').addEventListener('click',()=>{
 activeHomeSub='';
 history=['hub'];
 show('hub',false);
});


async function loadPublicNotice(){
 const {data,error}=await db.from('app_settings').select('setting_value').eq('setting_key','public_notice').maybeSingle();
 if(error){console.warn('Public notice:',error);return}
 const n=data?.setting_value||{}, old=$('#publicNotice');
 if(old)old.remove();
 if(!n.enabled||(!n.title&&!n.message))return;
 const el=document.createElement('aside');el.id='publicNotice';el.className='public-notice';
 el.innerHTML='<b>'+esc(n.title||'إعلان')+'</b><p>'+esc(n.message||'')+'</p>'+(n.link&&(n.link.startsWith('https://')||n.link.startsWith('http://'))?'<a href="'+esc(n.link)+'" target="_blank" rel="noopener">مزيد من المعلومات</a>':'');
 const hub=$('#hub');const search=hub?.querySelector('.hub-search');if(search)search.insertAdjacentElement('afterend',el);
}
async function loadVillageDirectory(){
 const {data,error}=await db.from('directory_villages').select('id,name,image_url,sort_order,enabled').eq('enabled',true).order('sort_order').order('name');
 if(error)throw error;
 villages=data||[];window.directoryVillages=villages;
 const grid=$('#villageGrid');
 $('#hubVillageCount').textContent=villages.length+' قرية';
 grid.innerHTML=villages.length?villages.map(v=>'<button type="button" class="village-card'+(v.image_url?' has-photo':'')+'" data-village="'+esc(v.id)+'">'+(v.image_url?'<img class="village-photo" loading="lazy" alt="" src="'+esc(v.image_url)+'">':'')+'<b>'+esc(v.name)+'</b><small>المحلات والمرافق والخدمات</small></button>').join(''):'<div class="hub-empty">لا توجد قرى مفعّلة حالياً.</div>';
}
function enterVillage(id){
 const v=villages.find(x=>x.id===id); if(!v)return;
 activeVillageId=v.id;activeVillageName=v.name;window.currentVillageId=v.id;window.currentVillageName=v.name;window.loadVillageFacilities?.();
 $('#home .home-intro h1').textContent='اكتشف محلات وخدمات '+v.name;
 $('#home .home-intro .eyebrow').textContent='مرحبا بكم في '+v.name;
 const hero=$('#home .poster-hero');
 const heroImg=hero?.querySelector('img');
 if(hero&&heroImg){
  if(v.image_url){heroImg.src=v.image_url;heroImg.alt='مناظر '+v.name;hero.style.display='block'}
  else {hero.style.display='none';heroImg.removeAttribute('src')}
 }
 const facilityTitle=$('#v24Facilities strong'); if(facilityTitle)facilityTitle.textContent='مرافق '+v.name;
 history=['hub','home'];show('home',false);
}
$('#villageGrid')?.addEventListener('click',e=>{const b=e.target.closest('[data-village]');if(b)enterVillage(b.dataset.village)});
$('#hubAdminBtn')?.addEventListener('click',()=>show('login'));
$('#enablePushBtn')?.addEventListener('click',enablePushNotifications);
$('#hubSearchInput')?.addEventListener('input',()=>{
 const q=$('#hubSearchInput').value.trim().toLocaleLowerCase('ar'),box=$('#hubSearchResults');
 if(!q){box.classList.add('hidden');box.innerHTML='';return}
 const matches=shops.filter(s=>[s.name,s.owner_name,s.category,s.subcategory,s.address].some(v=>String(v||'').toLocaleLowerCase('ar').includes(q))).slice(0,30);
 box.innerHTML=matches.length?matches.map(s=>{const v=villages.find(x=>x.id===s.village_id);return '<button type="button" data-open="'+esc(s.id)+'"><b>'+esc(s.name||s.owner_name||'محل')+'</b><small>'+esc(s.category||'')+' · '+esc(v?.name||'قرية غير محددة')+'</small></button>'}).join(''):'<div class="hub-empty">لا توجد نتائج مطابقة في القرى.</div>';
 box.classList.remove('hidden');
});

async function init(){
 renderCats();

 if(!db){
  alert('تعذر تحميل مكتبة الاتصال. تحقق من الإنترنت.');
  return;
 }

 try{await loadVillageDirectory()}catch(e){console.error('Village directory:',e);$('#villageGrid').innerHTML='<div class="hub-empty">تعذر تحميل القرى. <button type="button" id="retryVillages">إعادة المحاولة</button></div>';$('#retryVillages').onclick=()=>location.reload()}
 try{await loadPublicNotice()}catch(e){console.warn(e)}
 const {data:{session}}=await db.auth.getSession();

 if(session){
  const {data:ok}=await db.rpc('is_app_admin');
  if(ok===true)isAdmin=true;
 }

 try{
  await loadData();
 }catch(e){
  console.error(e);
  alert('تعذر تحميل البيانات من قاعدة البيانات: '+e.message);
 }
 show('hub',false);

 if('serviceWorker'in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
 }
}

$('#villageVipBtn')?.addEventListener('click',()=>{
 const items=shops.filter(s=>s.village_id===activeVillageId&&s.is_vip);
 activeHomeSub='';
 $('#listing').classList.remove('homebiz-poster-screen','category-poster-screen');
 $('#listingTitle').textContent='VIP والإعلانات · '+activeVillageName;
 $('#listingCount').textContent=items.length+' محل';
 $('#shopList').innerHTML=items.length?items.map(s=>'<button type="button" class="shop-card" data-open="'+esc(s.id)+'"><b>♛ '+esc(s.name||s.owner_name||'محل')+'</b><small>'+esc(s.category||'')+'</small></button>').join(''):'<p>لا توجد إعلانات مميزة حالياً.</p>';
 show('listing');
});
init();
