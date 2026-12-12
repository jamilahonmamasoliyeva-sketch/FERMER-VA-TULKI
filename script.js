const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W=960,H=540;
const ui = id=>document.getElementById(id);
let coins=120, level=1, collected=0, target=2, running=false, paused=false, won=false;
let fox={x:120,y:270,r:19,speed:2.35,carry:0};
let farmer={x:690,y:260,r:20,speed:1.45,active:true};
let chickens=[], upgrades={speed:0,trap:0,alarm:0}, keys={}, sound=true, last=0, elapsed=0, trapSlow=0;
let particles=[];fox.px=fox.x;fox.py=fox.y;let stepClock=0;
const rand=(a,b)=>Math.random()*(b-a)+a;

// Original procedural farm soundtrack + sound effects (Web Audio API).
let audioCtx=null, musicTimer=null, musicStep=0, masterGain=null;
const melody=[523.25,659.25,783.99,659.25,587.33,698.46,880,698.46,523.25,659.25,783.99,1046.5,880,783.99,659.25,587.33];
function initAudio(){
 if(!sound)return;
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)return;
 if(!audioCtx){audioCtx=new AC();masterGain=audioCtx.createGain();masterGain.gain.value=.22;masterGain.connect(audioCtx.destination);}
 if(audioCtx.state==='suspended')audioCtx.resume();
 if(!musicTimer){
   // Warm, gentle two-note ambient pad.
   const pad1=audioCtx.createOscillator(),pad2=audioCtx.createOscillator(),padGain=audioCtx.createGain();
   pad1.type='sine';pad2.type='triangle';pad1.frequency.value=130.81;pad2.frequency.value=196;
   padGain.gain.value=.035;pad1.connect(padGain);pad2.connect(padGain);padGain.connect(masterGain);pad1.start();pad2.start();
   musicTimer=setInterval(()=>{
     if(!audioCtx||!sound||paused||!running)return;
     const now=audioCtx.currentTime, freq=melody[musicStep%melody.length];musicStep++;
     const osc=audioCtx.createOscillator(),g=audioCtx.createGain();
     osc.type='sine';osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(freq*.995,now+.32);
     g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.10,now+.035);g.gain.exponentialRampToValueAtTime(.0001,now+.42);
     osc.connect(g);g.connect(masterGain);osc.start(now);osc.stop(now+.44);
     if(musicStep%4===0){const bass=audioCtx.createOscillator(),bg=audioCtx.createGain();bass.type='triangle';bass.frequency.value=[130.81,164.81,174.61,146.83][Math.floor(musicStep/4)%4];bg.gain.setValueAtTime(.0001,now);bg.gain.linearRampToValueAtTime(.055,now+.08);bg.gain.exponentialRampToValueAtTime(.0001,now+.65);bass.connect(bg);bg.connect(masterGain);bass.start(now);bass.stop(now+.7);}
   },430);
 }
}
function tone(freq=440,duration=.13,wave='sine',volume=.12,slide=1){
 if(!sound)return;initAudio();if(!audioCtx)return;
 const now=audioCtx.currentTime,o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type=wave;o.frequency.setValueAtTime(freq,now);o.frequency.exponentialRampToValueAtTime(Math.max(35,freq*slide),now+duration);
 g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(volume,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
 o.connect(g);g.connect(masterGain);o.start(now);o.stop(now+duration+.02);
}
function sfx(kind){
 if(!sound)return;
 if(kind==='pickup'){tone(660,.12,'sine',.13,1.25);setTimeout(()=>tone(880,.16,'sine',.10,1.1),85);}
 else if(kind==='coin'){tone(990,.10,'triangle',.10,1.3);setTimeout(()=>tone(1320,.13,'sine',.08,1.05),70);}
 else if(kind==='caught'){tone(210,.28,'sawtooth',.08,.55);setTimeout(()=>tone(145,.25,'triangle',.07,.7),100);}
 else if(kind==='win'){[523,659,784,1046].forEach((n,i)=>setTimeout(()=>tone(n,.32,'sine',.11,1.02),i*115));}
 else if(kind==='buy'){tone(440,.12,'triangle',.09,1.4);setTimeout(()=>tone(660,.16,'triangle',.09,1.2),80);}
 else if(kind==='step'){tone(115,.045,'sine',.025,.8);}
}
function burst(x,y,color='#ffe28b',count=12){
 for(let i=0;i<count;i++){let a=rand(0,Math.PI*2),v=rand(1,3);particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:rand(2,4),life:rand(18,34),color});}
}

function makeChickens(){chickens=[];for(let i=0;i<Math.min(3+level,8);i++){chickens.push({x:rand(360,790),y:rand(105,435),r:13,taken:false,w:rand(0,6.2)});} }
makeChickens();
function drawBackground(){
  ctx.fillStyle='#b8c991';ctx.fillRect(0,0,W,H);
  // grass pattern
  for(let i=0;i<160;i++){let x=(i*83)%W,y=(i*137)%H;ctx.strokeStyle=i%2?'#a8bd7e':'#c7d79d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+4,y-7);ctx.stroke();}
  // farm yard
  ctx.fillStyle='#d7c28d';ctx.fillRect(255,55,650,430);
  ctx.fillStyle='#cbb47d';for(let i=0;i<12;i++){ctx.fillRect(270+i*54,70,2,400);}
  // fence with opening on left
  ctx.strokeStyle='#76583b';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(255,55);ctx.lineTo(905,55);ctx.lineTo(905,485);ctx.lineTo(255,485);ctx.stroke();
  ctx.lineWidth=5;for(let x=270;x<900;x+=45){ctx.beginPath();ctx.moveTo(x,55);ctx.lineTo(x,75);ctx.moveTo(x,465);ctx.lineTo(x,485);ctx.stroke();}
  for(let y=70;y<480;y+=45){ctx.beginPath();ctx.moveTo(885,y);ctx.lineTo(905,y);ctx.stroke();}
  // opening highlighted
  ctx.clearRect(249,226,13,100);ctx.fillStyle='#8da967';ctx.fillRect(246,226,17,100);
  ctx.fillStyle='#fff5d9';ctx.font='bold 13px sans-serif';ctx.fillText('KIRISH / CHIQISH',265,214);
  // coop
  ctx.fillStyle='#9d5739';ctx.fillRect(700,75,155,95);ctx.fillStyle='#d88b56';ctx.fillRect(690,67,175,18);
  ctx.fillStyle='#f3d6a2';ctx.fillRect(745,112,65,58);ctx.fillStyle='#75452f';ctx.fillRect(766,132,25,38);
  ctx.fillStyle='#fff2d2';ctx.font='bold 13px sans-serif';ctx.fillText('TOVUQXONA',730,99);
  // hay bales
  for(const [x,y] of [[360,120],[555,420],[820,340]]){ctx.fillStyle='#d9aa4f';ctx.beginPath();ctx.ellipse(x,y,29,19,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#b88438';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.moveTo(x-20,y);ctx.lineTo(x+20,y);ctx.stroke();}
  // trees outside
  for(const [x,y] of [[80,80],[145,440],[70,350],[920,40]]){ctx.fillStyle='#72543a';ctx.fillRect(x-5,y,10,24);ctx.fillStyle='#4f8a4e';ctx.beginPath();ctx.arc(x,y,25,0,Math.PI*2);ctx.fill();ctx.fillStyle='#6ca75b';ctx.beginPath();ctx.arc(x-8,y-8,14,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#31452d';ctx.font='11px sans-serif';ctx.fillText('OCHIQ YO‘LAK',35,300);
}
function drawChicken(c){if(c.taken)return;let bob=Math.sin(elapsed*.004+c.w)*2;ctx.save();ctx.translate(c.x,c.y+bob);ctx.fillStyle='#fff3d5';ctx.beginPath();ctx.ellipse(0,0,14,11,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f2a34d';ctx.beginPath();ctx.arc(10,-8,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e85d48';ctx.beginPath();ctx.arc(10,-15,4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e9a54c';ctx.beginPath();ctx.moveTo(16,-7);ctx.lineTo(23,-4);ctx.lineTo(16,-1);ctx.fill();ctx.fillStyle='#302b22';ctx.beginPath();ctx.arc(12,-10,1.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#b77b37';ctx.fillRect(-5,9,3,6);ctx.fillRect(5,9,3,6);ctx.restore();}
function drawCharacter(x,y,emoji,scale=1,kind='fox'){
 const moving=kind==='fox'?(Math.abs(fox.x-fox.px||0)+Math.abs(fox.y-fox.py||0)>.1):true;
 const bob=Math.sin(elapsed*.009+(kind==='fox'?0:1.5))*(moving?2.6:1.2);
 const tilt=kind==='fox'?Math.sin(elapsed*.006)*.055:Math.sin(elapsed*.004+1)*.025;
 ctx.save();ctx.translate(x,y+bob);ctx.rotate(tilt);
 ctx.fillStyle='#17271d33';ctx.beginPath();ctx.ellipse(0,17,22,8,0,0,Math.PI*2);ctx.fill();
 if(kind==='fox'){ctx.save();ctx.rotate(Math.sin(elapsed*.012)*.28);ctx.font='24px "Apple Color Emoji","Segoe UI Emoji",sans-serif';ctx.fillText('〰',-25,12);ctx.restore();}
 ctx.font=`${36*scale}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(emoji,0,0);ctx.restore();
}
function draw(){
 drawBackground();chickens.forEach(drawChicken);
 // farmer detection radius
 ctx.beginPath();ctx.arc(farmer.x,farmer.y,90+upgrades.alarm*22,0,Math.PI*2);ctx.fillStyle='#e9a85b0d';ctx.fill();
 drawCharacter(farmer.x,farmer.y,'👨‍🌾',1.05,'farmer');drawCharacter(fox.x,fox.y,fox.carry?'🦊🐔':'🦊',1.05,'fox');
 particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/34);ctx.shadowBlur=8;ctx.shadowColor=p.color;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.shadowBlur=0;});
 // direction marker
 ctx.fillStyle='#203323';ctx.font='bold 11px sans-serif';ctx.fillText('FERMER',farmer.x-23,farmer.y-31);
 ctx.fillStyle='#713b22';ctx.fillText('TULKI',fox.x-18,fox.y-31);
 if(!running&&!won){ctx.fillStyle='#213b2b';ctx.font='bold 15px sans-serif';ctx.fillText('Boshlash uchun tugmani bosing',W/2-105,510);}
}
function update(dt){
 if(!running||paused||won)return;
 elapsed+=dt;
 let dx=0,dy=0;
 if(keys.ArrowUp||keys.w)dy--;if(keys.ArrowDown||keys.s)dy++;if(keys.ArrowLeft||keys.a)dx--;if(keys.ArrowRight||keys.d)dx++;
 if(dx||dy){let l=Math.hypot(dx,dy);fox.x+=dx/l*fox.speed;fox.y+=dy/l*fox.speed;
   stepClock+=dt;if(stepClock>240){stepClock=0;sfx('step');}
   if(Math.random()<.18)particles.push({x:fox.x-rand(-5,5),y:fox.y+12,vx:rand(-.5,.5),vy:rand(.2,1),r:rand(1.5,3),life:18,color:'#fff0c0'});
 }
 fox.px=fox.x;fox.py=fox.y;
 fox.x=Math.max(25,Math.min(930,fox.x));fox.y=Math.max(35,Math.min(505,fox.y));
 // farmer follows the fox, but can be outsmarted
 let fx=fox.x-farmer.x,fy=fox.y-farmer.y,dist=Math.hypot(fx,fy);
 if(dist<250){let speed=farmer.speed*(trapSlow>0?.35:1);farmer.x+=fx/(dist||1)*speed;farmer.y+=fy/(dist||1)*speed;}
 else {farmer.x+=Math.sin(elapsed*.0007)*.3;farmer.y+=Math.cos(elapsed*.0008)*.25;}
 farmer.x=Math.max(290,Math.min(875,farmer.x));farmer.y=Math.max(90,Math.min(450,farmer.y));
 if(trapSlow>0)trapSlow-=dt;
 // pickup chickens
 chickens.forEach(c=>{if(!c.taken&&Math.hypot(fox.x-c.x,fox.y-c.y)<30&&fox.carry<1){c.taken=true;fox.carry=1;burst(c.x,c.y,'#fff0b0',16);sfx('pickup');showToast('🐔 Tovuq olindi! Endi ochiq yo‘lakka qayt!');}});
 // return through opening on left
 if(fox.carry&&fox.x<260&&fox.y>205&&fox.y<335){collected++;fox.carry=0;coins+=25+level*5;burst(fox.x,fox.y,'#f6d66e',22);sfx('coin');updateUI();showToast('✨ Tovuq olib chiqildi! +'+(25+level*5)+' tanga');if(collected>=target){winLevel();}}
 // caught / tag
 if(Math.hypot(fox.x-farmer.x,fox.y-farmer.y)<27){burst(fox.x,fox.y,'#ff9b72',18);sfx('caught');fox.x=120;fox.y=270;fox.carry=0;chickens.forEach(c=>{if(c.taken)c.taken=false;});showToast('👨‍🌾 Fermer seni payqadi! Qayta urinib ko‘r.');}
 particles=particles.filter(p=>p.life>0);particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.life-=1;});
}
function winLevel(){won=true;running=false;coins+=60;burst(fox.x,fox.y,'#ffe28b',36);sfx('win');ui('startOverlay').classList.remove('hidden');ui('startOverlay').querySelector('.overlay-icon').textContent='🏆';ui('startOverlay').querySelector('h2').textContent='Bosqich bajarildi!';ui('startOverlay').querySelector('p').textContent='Ajoyib! +60 bonus tanga. Keyingi bosqichda tulki ham, fermer ham kuchayadi.';ui('startBtn').textContent='KEYINGI BOSQICH →';updateUI();}
function start(){initAudio();sfx('buy');if(won){level++;target=Math.min(2+Math.floor((level-1)/2),4);fox.speed=Math.min(2.35+level*.22,4.6);farmer.speed=Math.min(1.45+level*.12+upgrades.speed*.12,2.7);fox.x=120;fox.y=270;farmer.x=690;farmer.y=260;collected=0;makeChickens();won=false;ui('startOverlay').querySelector('.overlay-icon').textContent='🦊';ui('startOverlay').querySelector('h2').textContent='Rejaga tayyormisan?';ui('startOverlay').querySelector('p').textContent='Tulkini boshqar, ochiq yo‘lakdan kir va tovuqlarni olib chiq!';ui('startBtn').textContent='O‘YINNI BOSHLASH →';}
 running=true;paused=false;ui('startOverlay').classList.add('hidden');ui('pauseBtn').textContent='Ⅱ Pauza';updateUI();}
function updateUI(){ui('coins').textContent=coins;ui('level').textContent=level;ui('round').textContent=String(level).padStart(2,'0');ui('mission').textContent=target+' ta tovuqni olib chiq';ui('progressText').textContent=collected+' / '+target;ui('chickenCount').textContent=collected+' / '+target;ui('progressBar').style.width=(collected/target*100)+'%';ui('foxPower').textContent=level+'-daraja';ui('farmerState').textContent=running?'Harakatda':'Hushyor';ui('foxXp').style.width=(collected/target*100)+'%';ui('foxNext').textContent='Keyingi kuchayish: '+(level+1)+'-daraja';ui('speedLevel').textContent='Daraja '+upgrades.speed;ui('trapLevel').textContent='Daraja '+upgrades.trap;ui('alarmLevel').textContent='Daraja '+upgrades.alarm;document.querySelectorAll('.buy-btn').forEach(b=>b.disabled=coins<({speed:45,trap:65,alarm:80}[b.dataset.upgrade]+upgrades[b.dataset.upgrade]*35));}
function showToast(msg){let t=ui('toast');t.textContent=msg;t.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.remove('show'),1800);}
document.querySelectorAll('.buy-btn').forEach(b=>b.addEventListener('click',()=>{let k=b.dataset.upgrade,cost=({speed:45,trap:65,alarm:80}[k]+upgrades[k]*35);if(coins<cost)return;coins-=cost;upgrades[k]++;sfx('buy');if(k==='speed')farmer.speed+=.2;if(k==='trap')trapSlow=3000;if(k==='alarm')showToast('📣 Signal qo‘ng‘iroq yangilandi!');else showToast('✨ '+b.parentElement.querySelector('.upgrade-info b').textContent+' yangilandi!');updateUI();}));
ui('startBtn').addEventListener('click',start);
ui('pauseBtn').addEventListener('click',()=>{if(!running)return;paused=!paused;ui('pauseBtn').textContent=paused?'▶ Davom etish':'Ⅱ Pauza';showToast(paused?'O‘yin pauzada':'O‘yin davom etmoqda');});
ui('soundBtn').addEventListener('click',()=>{sound=!sound;ui('soundBtn').textContent=sound?'🔊':'🔇';
 if(sound){initAudio();sfx('buy');}else if(musicTimer){clearInterval(musicTimer);musicTimer=null;}
 showToast(sound?'Musiqa va tovushlar yoqildi':'Musiqa va tovushlar o‘chirildi');});
function takeAction(){if(!running)return;let c=chickens.find(c=>!c.taken&&Math.hypot(fox.x-c.x,fox.y-c.y)<55);if(c&&!fox.carry){c.taken=true;fox.carry=1;burst(c.x,c.y,'#fff0b0',16);sfx('pickup');showToast('🐔 Tovuq olindi! Ochiq yo‘lakka qayt!');}else if(!fox.carry)showToast('Tovuqga yaqinroq boring!');}
ui('takeBtn').addEventListener('click',takeAction);
window.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();keys[k]=true;if(k==='e')takeAction();});
window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
document.querySelectorAll('[data-dir]').forEach(b=>{let d=b.dataset.dir,map={up:'w',down:'s',left:'a',right:'d'};b.addEventListener('pointerdown',e=>{e.preventDefault();keys[map[d]]=true;});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[map[d]]=false));});
function loop(t){let dt=Math.min(32,t-last||16);last=t;update(dt);draw();requestAnimationFrame(loop);}
updateUI();requestAnimationFrame(loop);
