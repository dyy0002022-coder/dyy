(() => {
 const settings=window.summerPassion;
 if(settings){
   document.querySelectorAll('#summer-heading,#sp-title,#sp-brief').forEach(el=>{
     const italic=document.createElement('i');
     italic.textContent=settings.italic;
     el.replaceChildren(settings.title+' ',italic);
   });
   document.querySelector('.sp-landscape').src=settings.cover;
   for(const [selector,key] of [['h3','heading'],['p','intro']]){
     const el=document.querySelector(key==='intro'?'.sp-summary':'#sp-series');
     el.dataset.zh=settings[key];el.dataset.en=settings[key+'En'];
     el.textContent=el.dataset[document.documentElement.lang==='en'?'en':'zh'];
   }
 }
 const gallery = document.querySelector('#sp-gallery');
 const stream = gallery.querySelector('.sp-stream');
 const focus = document.querySelector('#sp-focus');
 const large = focus.querySelector('img');
 const nav = [...gallery.querySelectorAll('nav button')];
 const art=focus.querySelector('.sp-artwork');
 const bloomIndex=13;
 const rail = gallery.querySelector('.sp-rail');
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 const pad = n => String(n).padStart(2,'0');
 const mod = (x, m) => (x%m+m)%m;
 const sections=[0,3,9,12];
 const works=[
  ['ripple','Ripple','水之涟漪',1019,1543],
  ['amber','Amber','琥珀花影',1019,1543],
  ['blush','Blush','柔光',1024,1536],
  ['bergamot','Bergamot','佛手柑',1024,1536],
  ['jasmine','Jasmine','茉莉',1024,1536],
  ['chamomile','Chamomile','洋甘菊',1024,1536],
  ['gardenia','Gardenia','栀子',1024,1536],
  ['osmanthus','Osmanthus','桂花',1024,1536],
  ['sandalwood','Sandalwood','檀香',1024,1536],
  ['leaf','Leaf Study','叶脉与瓶影',1024,1536],
  ['coast-hd','Coastline','海岸瓶影',1672,941,'sea'],
  ['coast','Citrus','柑橘与蓝色植物插画',1121,1403,'citrus'],
  ['gift','Gift Set','精油礼盒',1122,1402],
  ['bloom','In Bloom','花卉插画',1144,1375]
 ];
 const photos=works.map(([id,en,zh,w,h,cut],i)=>{
   const button=document.createElement('button');
   button.className='sp-photo';
   button.dataset.cut=cut||'';
   button.dataset.id=id;
   const box=document.createElement('div');
   const img=new Image(w,h);
   img.alt=zh+' / '+en;
   img.decoding='async';
   box.append(img);
   const label=document.createElement('span');
   label.textContent=en;
   button.append(box,label);
   button.onclick=()=>detail(i);
   stream.append(button);
   return {id,en,zh,w,h,cut,button,img};
 });
 const notes=document.querySelector('#sp-notes');
 const index=gallery.querySelector('.sp-index'), menu=gallery.querySelector('nav');
 function menuOpen(on){
   menu.hidden=!on;
   index.setAttribute('aria-expanded',String(on));
 }
 index.onclick=()=>menuOpen(menu.hidden);
 gallery.querySelector('.sp-about').onclick=()=>{menuOpen(false);notes.showModal()};
 notes.querySelector('button').onclick=()=>notes.close();
 notes.onclick=e=>{if(e.target===notes)notes.close()};
 gallery.addEventListener('pointerdown',e=>{if(!e.target.closest('.sp-side'))menuOpen(false)});
 const count=photos.length;
 let height=0,width=0,current=0,goal=0,active=0,selected=-1,frame=0,last=0,snapTimer;
 const delta=a=>mod(a+count/2,count)-count/2;
 const loadPhoto=p=>{if(!p.img.hasAttribute('src'))p.img.src='assets/lohaj/'+p.id+'.webp'};
 // Each featured composition has a full viewport. Smaller portraits alternate in the sequence.
 function layout(){
   if(!gallery.open)return;
   width=stream.clientWidth;height=stream.clientHeight;
   if(!width||!height)return;
   const narrow=width<height*.95;
   const positions=[-.082,.09,-.062,.074,-.09,.05,-.08,.067,-.06];
   photos.forEach((p,i)=>{
     const wide=i>=9;
     const ratio=p.cut==='citrus'?1121/714:p.w/p.h;
     const cap=narrow ? width*.91 : width*(wide?.79:.58);
     let h=Math.min(height*(wide?.912:i%2?.737:.83),cap/ratio);
     if(narrow)h=Math.min(h,height-155);
     if(p.cut==='citrus')h=Math.min(h,height-136);
     let w=h*ratio;
     if(p.cut==='sea'){w=width;h=height}
     p.width=w;p.height=h;
     p.step=wide?1:(narrow?.95:.92);
     p.button.style.width=w+'px';
     p.button.style.height=h+'px';
     p.button.style.left=((width-w)/2+(wide||narrow?0:width*positions[i]))+'px';
   });
   draw();
 }
 function draw(){
   if(!height)return;
   active=mod(Math.round(current),count);
   const sea=active===10;
   gallery.classList.toggle('sp-board-view',active===11);
   gallery.classList.toggle('sp-sea',sea);
   rail.querySelector('span').textContent=pad(active+1);
   nav.forEach((b,i)=>{if(active>=sections[i]&&active<(sections[i+1]??count))b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
   photos.forEach((p,i)=>{
     const d=delta(i-current);
     if(Math.abs(d)<2.3||i<3)loadPhoto(p);
     const y=(height-p.height)/2+d*height*p.step;
     const visible=y<height&&y+p.height>0;
     p.button.classList.toggle('sp-current',active===i);
     p.button.hidden=!visible;
     p.button.tabIndex=active===i?0:-1;
     if(!visible)return;
     p.button.style.transform='translate3d(0,'+y+'px,0)';
     p.button.style.opacity=(i>=9||reduced.matches)?1:1-.48*Math.min(1,Math.abs(d));
   });
 }
 function animate(now){
   frame=0;
   current+=(goal-current)*(1-Math.exp(-Math.min(now-last,55)/112));last=now;
   if(Math.abs(goal-current)<.0004)current=goal;
   draw();
   if(current!==goal)frame=requestAnimationFrame(animate);
 }
 function move(value,instant=false){
   goal=value;
   if(instant||reduced.matches){
     cancelAnimationFrame(frame);frame=0;current=goal;draw();
   }else if(!frame){last=performance.now();frame=requestAnimationFrame(animate)}
 }
 function go(i,instant=false){
   clearTimeout(snapTimer);snapTimer=0;
   move(current+delta(i-current),instant);
 }
 function step(n){go(Math.round(goal)+n)}
 function open(section){
   gallery.showModal();gallery.focus({preventScroll:true});
   layout();go(sections[section],true);
   if(section===0)detail(bloomIndex);
 }
 document.querySelectorAll('[data-gallery]').forEach(b=>b.onclick=()=>open(+b.dataset.gallery));
 nav.forEach((b,i)=>b.onclick=()=>{menuOpen(false);gallery.focus({preventScroll:true});go(sections[i])});
 rail.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>step(i?1:-1));
 gallery.querySelector('.sp-replay').onclick=()=>{menuOpen(false);detail(bloomIndex)};
 gallery.querySelector('.sp-exit').onclick=()=>gallery.close();
 gallery.oncancel=e=>{if(!menu.hidden){e.preventDefault();menuOpen(false);index.focus()}};
 gallery.onclose=()=>{
   clearTimeout(snapTimer);cancelAnimationFrame(frame);frame=0;menuOpen(false);
   if(location.hash==='#summer-gallery'){
     history.replaceState(null,'','#summer-passion');
     document.querySelector('#summer-passion').scrollIntoView({behavior:'instant'});
   }
 };
 new ResizeObserver(layout).observe(stream);
 let wheelOrigin=0,wheelTravel=0;
 gallery.addEventListener('wheel',e=>{
   if(e.ctrlKey||!e.deltaY)return;
   e.preventDefault();menuOpen(false);
   if(!snapTimer){wheelOrigin=Math.round(goal);wheelTravel=0}
   clearTimeout(snapTimer);snapTimer=0;
   wheelTravel+=e.deltaY*(e.deltaMode===1?25:e.deltaMode===2?height:1);
   const travel=wheelTravel/(height*.68);
   move(wheelOrigin+travel);
   snapTimer=setTimeout(()=>{
     snapTimer=0;
     go(wheelOrigin+(Math.abs(wheelTravel)>42?Math.sign(travel)*Math.max(1,Math.round(Math.abs(travel))):0));
   },126);
 },{passive:false});
 let touch;
 gallery.addEventListener('touchstart',e=>{
   if(e.touches.length!==1||e.target.closest('.sp-side,.sp-rail,.sp-exit')){touch=null;return}
   clearTimeout(snapTimer);snapTimer=0;
   touch={y:e.touches[0].clientY,start:current};
 },{passive:true});
 gallery.addEventListener('touchmove',e=>{
   if(!touch||e.touches.length!==1)return;
   move(touch.start+(touch.y-e.touches[0].clientY)/height,true);
 },{passive:true});
 gallery.addEventListener('touchend',()=>{
   if(!touch)return;
   const travel=current-touch.start;
   go(Math.round(touch.start)+(Math.abs(travel)>.06?Math.sign(travel):0));
   touch=null;
 });
 gallery.ontouchcancel=()=>{touch=null;go(active)};
 gallery.onkeydown=e=>{
   if(['ArrowDown','PageDown','ArrowRight','ArrowUp','PageUp','ArrowLeft'].includes(e.key)){
     e.preventDefault();step(['ArrowDown','PageDown','ArrowRight'].includes(e.key)?1:-1);
   }
   if(e.key==='Home')go(0);
   if(e.key==='End')go(count-1);
 };
 const timing={duration:510,easing:'cubic-bezier(.2,.75,.23,1)'};
 let closing=false;
 function transition(back){
   if(reduced.matches||photos[selected].cut)return;
   const a=photos[selected].img.getBoundingClientRect();
   const b=large.getBoundingClientRect();
   if(!b.width||!a.width)return;
   const transform='translate('+(a.left+a.width/2-b.left-b.width/2)+'px,'+(a.top+a.height/2-b.top-b.height/2)+'px) scale('+a.width/b.width+')';
   const frames=[{transform},{transform:'none'}];
   return large.animate(back?frames.reverse():frames,timing);
 }
 function detail(index){
   if(closing)return;
   const opening=!focus.open;
   selected=mod(index,photos.length);
   const p=photos[selected];
   const flower=selected===bloomIndex;
   focus.classList.toggle('sp-flower',flower);
   gallery.classList.toggle('sp-under',flower);
   art.dataset.cut=p.cut||'';
   if(!p.img.hasAttribute('src'))p.img.src='assets/lohaj/'+p.id+'.webp';
   stopBloom();
   if(!flower)go(selected,true);
   const w=p.img.getAttribute('width'), h=p.img.getAttribute('height');
   large.width=w;large.height=h;
   large.style.aspectRatio=w+'/'+h;
   large.alt=p.zh+' / '+p.en;
   large.src=p.img.src;
   focus.querySelector('small').textContent=pad(selected+1)+' / '+photos.length;
   focus.querySelector('h3').textContent=p.en;
   const caption=focus.querySelector('.sp-note span');
   caption.dataset.zh=p.zh;
   caption.dataset.en=nav[sections.findLastIndex(start=>selected>=start)].lastElementChild.dataset.en;
   caption.textContent=caption.dataset[document.documentElement.lang==='en'?'en':'zh'];
   if(opening){
     focus.showModal();
     if(flower)focus.focus({preventScroll:true});
     else if(large.complete)transition(false);
     else large.decode().then(()=>{if(focus.open&&selected===index&&!closing)transition(false)}).catch(()=>{});
   }
   else if(!reduced.matches&&!flower)large.animate([{opacity:0},{opacity:1}],{duration:300});
   if(flower){
     if(!reduced.matches)art.animate([{opacity:0,transform:'translateY(12px) scale(.91)'},{opacity:1,transform:'none'}],{duration:750,easing:'cubic-bezier(.2,.7,.25,1)'});
     startBloom();
   }
   if(!reduced.matches)focus.querySelector('.sp-note').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],timing);
 }
 async function back(){
   if(closing)return;
   closing=true;
   const flower=selected===bloomIndex;
   const animation=flower ? (reduced.matches?null:focus.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-in'})) : transition(true);
   if(animation && flower)await animation.finished.catch(()=>{});
   else if(animation) {
     const fade=focus.animate([{opacity:1},{opacity:0}],{...timing,fill:'forwards'});
     await animation.finished.catch(()=>{});
     fade.cancel();
   }
   stopBloom();
   focus.close();
   gallery.classList.remove('sp-under');
   draw();
   (flower?gallery:photos[selected].button).focus({preventScroll:true});
   closing=false;
 }
 focus.oncancel=e=>{e.preventDefault();back()};
 focus.onclick=e=>{if(e.target===focus||art.contains(e.target))back()};
 focus.querySelector('.sp-browse').onclick=back;
 focus.addEventListener('wheel',e=>{
   if(e.ctrlKey)return;
   e.preventDefault();
   if(selected===bloomIndex&&Math.abs(e.deltaY)>5)back();
 },{passive:false});
 focus.querySelector('.sp-exit').onclick=back;
 focus.querySelectorAll('.sp-turn button').forEach((b,i)=>b.onclick=()=>detail(selected+(i?1:-1)));
 let swipe=null;
 focus.addEventListener('touchstart', e=>{swipe=e.touches.length===1?e.touches[0]:null},{passive:true});
 focus.addEventListener('touchend',e=>{
   if(!swipe||window.visualViewport?.scale>1)return;
   const dx=e.changedTouches[0].clientX-swipe.clientX;
   const dy=e.changedTouches[0].clientY-swipe.clientY;
   if(selected===bloomIndex&&Math.abs(dy)>45&&Math.abs(dy)>Math.abs(dx))back();
   else if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))detail(selected-Math.sign(dx));
   swipe=null;
 });
 focus.onkeydown=e=>{
   if(selected===bloomIndex && ['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)){e.preventDefault();back()}
   if(e.key==='ArrowRight')detail(selected+1);
   if(e.key==='ArrowLeft')detail(selected-1);
 };
 // The original transparent print is the texture of a flexible, lit petal surface.

 function flowerMotion(art,large,isActive){
 const canvas=art.querySelector('canvas');
 let bloomFrame=0,run=0,render;
 function createSurface(){
   const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true});
   if(!gl)return null;
   const program=gl.createProgram();
   function shader(type,code){
     const s=gl.createShader(type);
     gl.shaderSource(s,code);gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
     gl.attachShader(program,s);
   }
   shader(gl.VERTEX_SHADER,`
     attribute vec2 uv;
     uniform float time;
     varying vec2 coord;
     varying float light;
     const float aspect=1.2019;
     float field(vec2 p,vec2 root,float radius){
       return 1.-smoothstep(radius*.52,radius,length((p-root)*vec2(1.,aspect)));
     }
     vec3 surface(vec2 p){
       float t=time;
       float sway=sin(t*1.14)*.017+sin(t*.63)*.008;
       vec2 center=vec2(.628,.351);
       vec2 d=(p-center)*vec2(1.,aspect);
       float r=length(d);
       float angle=atan(d.y,d.x+.0001);
       float sunflower=field(p,center,.492);
       float blue=field(p,vec2(.159,.336),.195);
       float pink=field(p,vec2(.402,.791),.238);
       float stem=(1.-p.y)*(1.-p.y);
       float fan=sin(t*1.61+angle*3.)*.55+sin(t*1.05+angle*5.)*.45;
       float tips=smoothstep(.092,.36,r)*sunflower;
       float bend=sin(1.45*t+.7)*.046*sunflower+sin(t*1.8)*.08*blue;
       vec2 point=(p-.5)*vec2(1.,aspect);
       point.x+=stem*sway+blue*.012*sin(t*1.8)+pink*.011*sin(t*1.18);
       point.y+=.009*sin(t*1.52+.8)*sunflower+.009*cos(t*1.8)*blue;
       point+=vec2(-d.y,d.x)*bend;
       point+=d*tips*(.03*fan+.022*sin(t*1.62));
       float z=tips*(.057*fan+.024*sin(t*1.62))+.034*sunflower+.035*blue*sin(1.8*t)+.026*pink*cos(t*1.26);
       z+=.018*sin(t*1.31+7.*p.x+3.*p.y);
       return vec3(point,z);
     }
     void main(){
       coord=uv;
       vec3 p=surface(uv);
       vec3 a=surface(uv+vec2(.002,0.))-p;
       vec3 b=surface(uv+vec2(0.,.002))-p;
       vec3 normal=normalize(cross(a,b));
       light=.87+.16*dot(normal,normalize(vec3(-.5,-.32,1.)));
       gl_Position=vec4(p.xy*vec2(2.,-2./aspect)/1.1,p.z,1.-p.z*.48);
     }`);
   shader(gl.FRAGMENT_SHADER,`
     precision mediump float;
     varying vec2 coord;
     varying float light;
     uniform sampler2D painting;
     void main(){
       vec4 rgba=texture2D(painting,coord);
       gl_FragColor=vec4(min(vec3(rgba.a),rgba.rgb*light),rgba.a);
     }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const points=[],faces=[],nx=78,ny=94;
   for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
     points.push(x/nx,y/ny);
     const n=y*(nx+1)+x;
     if(x<nx&&y<ny)faces.push(n,n+1,n+nx+1,n+1,n+nx+2,n+nx+1);
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
   const uv=gl.getAttribLocation(program,'uv');
   gl.enableVertexAttribArray(uv);
   gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces),gl.STATIC_DRAW);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,large);
   const time=gl.getUniformLocation(program,'time');
   return t=>{
     const w=Math.min(1258,Math.round(art.clientWidth*1.1*Math.min(2,devicePixelRatio)));
     if(canvas.width!==w){
       canvas.width=w;canvas.height=Math.round(w*1375/1144);
       gl.viewport(0,0,canvas.width,canvas.height);
     }
     gl.clear(gl.COLOR_BUFFER_BIT);
     gl.uniform1f(time,t);
     gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
   };
 }
 function stopBloom(){
   run++;
   cancelAnimationFrame(bloomFrame);
   art.classList.remove('is-moving','sp-drift');
 }
 async function startBloom(){
   const id=run;
   if(reduced.matches)return;
   try{
     await large.decode();
     if(id!==run||!isActive())return;
     render=render||createSurface();
     if(!render){art.classList.add('sp-drift');return}
     let last=-50;
     const tick=now=>{
       if(id!==run||!isActive())return;
       if(now-last>30){render(now*.00125);last=now}
       bloomFrame=requestAnimationFrame(tick);
     };
     tick(performance.now());
     art.classList.add('is-moving');
   }catch{if(id===run)art.classList.add('sp-drift')}
 }
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();stopBloom();render=null;
   if(isActive())art.classList.add('sp-drift');
 });
 reduced.addEventListener('change',()=>{
   stopBloom();
   if(isActive())startBloom();
 });


   return {start:startBloom,stop:stopBloom};
 }
 const {start:startBloom,stop:stopBloom}=flowerMotion(art,large,()=>focus.open&&selected===bloomIndex);
 // The coast is the cover. The remaining thirteen images form the horizontal strip.
 const wall=document.querySelector('.sp-grid');
 const picker=document.querySelector('.sp-select');
 const choices=document.querySelector('.sp-filter');
 const filters=[...choices.querySelectorAll('button')];
 const meter=document.querySelector('.sp-marks');
 const paging=document.querySelector('.sp-paging');
 const blossom=document.querySelector('.sp-botanical');
 const cards=new Map();
 const order=[0,13,12,1,9,3,11,4,2,5,6,7,8];
 for(const i of order){
   const p=photos[i], card=i===bloomIndex?blossom:document.createElement('button');
   card.dataset.id=p.id;
   if(i!==bloomIndex){
     card.className='sp-card';
     const thumb=new Image(p.w,p.h);
     thumb.alt=p.zh+' / '+p.en;
     thumb.src='assets/lohaj/'+p.id+'.webp';
     if(i<9){
       card.classList.add('sp-vial');
       const side=thumb.cloneNode();
       side.alt='';side.className='sp-extension';card.append(side);
     }
     card.append(thumb);
     card.onclick=()=>{gallery.showModal();layout();go(i,true)};
   }
   cards.set(i,card);
 }
 let sequence=order,position=0,destination=0,stripFrame=0,stepWidth=0,slots=0;
 let gesture=null,suppress=false,wheelEnd,stripActive=-1;
 function drawStrip(){
   const n=sequence.length;
   const currentIndex=mod(Math.round(position),n);
   const fits=n<=slots;
   const offset=slots>5&&n>slots ? .5 : 0;
   const viewport=wall.clientWidth;
   sequence.forEach((id,k)=>{
     const el=cards.get(id);
     const relative=fits?k-(n-1)/2:mod(k-position-offset+n/2,n)-n/2;
     const x=(viewport-stepWidth)/2+relative*stepWidth;
     el.style.transform='translate3d('+Math.round(x)+'px,0,0)';
     el.style.width=Math.ceil(stepWidth)+'px';
     el.classList.toggle('current',k===currentIndex);
     el.tabIndex=k===currentIndex?0:-1;
   });
   if(currentIndex!==stripActive){
     stripActive=currentIndex;
     paging.querySelector('span').textContent=pad(currentIndex+1)+' / '+pad(n);
     [...meter.children].forEach((mark,k)=>mark.classList.toggle('active',k===currentIndex));
   }
 }
 function resizeStrip(){
   slots=parseFloat(getComputedStyle(wall).getPropertyValue('--slots'));
   stepWidth=wall.clientWidth/(sequence.length<=slots?Math.max(sequence.length,slots*.76):slots);
   wall.classList.toggle("sp-short",sequence.length<=slots);
   drawStrip();
 }
 function slide(target){
   destination=target;
   cancelAnimationFrame(stripFrame);
   const start=position,time=performance.now();
   function tick(now){
     const t=reduced.matches?1:Math.min(1,(now-time)/375);
     position=start+(target-start)*(1-(1-t)**3);
     drawStrip();
     if(t<1)stripFrame=requestAnimationFrame(tick);
   }
   tick(time);
 }
 function chooseGroup(i){
   cancelAnimationFrame(stripFrame);clearTimeout(wheelEnd);
   sequence=i===0?order:order.filter(id=>id>=sections[i-1]&&id<(sections[i]??count));
   stripActive=-1;
   destination=position=i===0?2:Math.floor((sequence.length-1)/2);
   wall.replaceChildren(...sequence.map(id=>cards.get(id)));
   meter.replaceChildren(...sequence.map(()=>document.createElement('i')));
   filters.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
   const label=picker.querySelector('span');
   Object.assign(label.dataset,filters[i].dataset);
   label.textContent=filters[i].textContent;
   resizeStrip();
 }
 function toggleChoices(on){
   choices.hidden=!on;picker.setAttribute('aria-expanded',String(on));
 }
 picker.onclick=()=>toggleChoices(choices.hidden);
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.sp-categories'))toggleChoices(false)});
 choices.parentElement.onkeydown=e=>{if(e.key==='Escape'){toggleChoices(false);picker.focus()}};
 filters.forEach((b,i)=>b.onclick=()=>{chooseGroup(i);toggleChoices(false);picker.focus({preventScroll:true})});
 chooseGroup(0);
 new ResizeObserver(resizeStrip).observe(wall);
 paging.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>slide(destination+(i?1:-1)));
 wall.onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
   e.preventDefault();
   slide(destination+(e.key==='ArrowRight'?1:-1));
   cards.get(sequence[mod(destination,sequence.length)]).focus({preventScroll:true});
 };
 wall.addEventListener('wheel',e=>{
   if(e.ctrlKey||!(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey))return;
   e.preventDefault();
   cancelAnimationFrame(stripFrame);clearTimeout(wheelEnd);
   position+=(e.deltaX||e.deltaY)/stepWidth;
   drawStrip();
   wheelEnd=setTimeout(()=>slide(Math.round(position)),110);
 },{passive:false});
 wall.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   clearTimeout(wheelEnd);suppress=false;
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:position};
 };
 wall.onpointermove=e=>{
   if(!gesture||gesture.id!==e.pointerId)return;
   const dx=e.clientX-gesture.x;
   if(!suppress){
     if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(e.clientY-gesture.y))return;
     cancelAnimationFrame(stripFrame);
     suppress=true;wall.setPointerCapture(e.pointerId);
     wall.classList.add('dragging');
   }
   position=gesture.start-dx/stepWidth;
   drawStrip();
 };
 wall.onpointerup=wall.onpointercancel=e=>{
   if(!gesture||gesture.id!==e.pointerId)return;
   if(suppress){slide(Math.round(position));wall.classList.remove('dragging')}
   gesture=null;
 };
 wall.addEventListener('click',e=>{if(suppress&&e.detail){e.preventDefault();e.stopPropagation();suppress=false}},true);
 const print=document.querySelector('.sp-botanical .sp-artwork');
 const board=document.querySelector('#sp-original');
 document.querySelector('.sp-read').onclick=()=>notes.showModal();
 document.querySelector('.sp-board').onclick=()=>board.showModal();
 board.onclick=e=>{if(e.target!==board.querySelector('img'))board.close()};
 let present=false;
 const visible=()=>present&&!gallery.open&&!notes.open&&!board.open&&!document.hidden;
 const illustration=flowerMotion(print,print.querySelector('img'),visible);
 function sync(){
   illustration.stop();
   print.style.animationPlayState=visible()?'running':'paused';
   if(visible())illustration.start();
 }
 new IntersectionObserver(([entry])=>{present=entry.isIntersecting;sync()}).observe(print);
 const dialogs=new MutationObserver(sync);
 for(const dialog of [gallery,board,notes])dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
 document.addEventListener('visibilitychange',sync);
 function route(){if(location.hash==='#summer-gallery'&&!gallery.open)open(0)}
 addEventListener('hashchange',route);
 route();
})();
