import { XhKeyboard, drawXhBoard, xhHit, type XhStroke } from './xiaoheiKeyboard';
import { drawSantaHat2D } from './knitting2dSantaHat';
import type { PlazaSprite2DFrameState } from './plazaSprite2dRenderer';

type Context = CanvasRenderingContext2D;
type Point = [number,number];
const ink='#482b20', black='#050405', faceBlack='#000000', mint='#b3d39d', ivory='#fffbe1', blue='#89d6eb';
const pi=Math.PI;
const unit=(n:number)=>Math.min(1,Math.max(0,n));
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k;
const ramp=(a:number,b:number,x:number)=>unit((x-a)/(b-a));
const ease=(a:number,b:number,x:number)=>{const v=ramp(a,b,x);return v*v*(3-2*v)};
const pulse=(a:number,b:number,c:number,d:number,t:number)=>ease(a,b,t)*(1-ease(c,d,t));
const jump=(start:number,end:number,t:number)=>{const u=ramp(start,end,t);return 4*u*(1-u)};
const paths=new Map<string,Path2D>();
function shape(c:Context,d:string,fill:string|null,stroke:string|null=ink,w=15,fixed=true){
  let p=fixed?paths.get(d):null;
  if(!p){p=new Path2D(d);if(fixed)paths.set(d,p)}
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke&&w){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
}
function stroke(c:Context,d:string,w=15,col=ink){shape(c,d,null,col,w)}
function oval(c:Context,x:number,y:number,a:number,b:number,fill:string,border:string|null=null,w=0,angle=0){
  c.beginPath();c.ellipse(x,y,Math.max(a,.1),Math.max(b,.1),angle,0,2*pi);c.fillStyle=fill;c.fill();
  if(border){c.strokeStyle=border;c.lineWidth=w;c.stroke()}
}
function tipMouth(c:Context,x:number,y:number,rx:number,h:number,strength:number,border=8){
  if(strength<.035)return;
  c.save();c.translate(x,y);c.scale(.72+.28*strength,strength);
  c.beginPath();c.moveTo(-rx+4,0);c.lineTo(rx-3,0);c.quadraticCurveTo(rx+2,0,rx-1,6);
  c.lineTo(4,h-3);c.quadraticCurveTo(0,h+4,-4,h-3);c.lineTo(-rx+1,6);c.quadraticCurveTo(-rx-2,0,-rx+4,0);
  c.fillStyle=blue;c.fill();c.strokeStyle=ink;c.lineWidth=border;c.stroke();c.restore();
}
function sparkle(c:Context,x:number,y:number,r:number,col='#f3b448'){
  if(r<.1)return;
  c.save();c.translate(x,y);c.scale(r,r);
  shape(c,'M0 -1 C.14 -.24 .23 -.14 .84 0 C.24 .14 .13 .24 0 1 C-.14 .24 -.24 .14 -.84 0 C-.23 -.15 -.14 -.24 0 -1Z',col,null);
  c.restore();
}
function shadow(c:Context,x:number,y:number,w:number,h:number,a=.17){
  c.save();c.globalAlpha*=a;oval(c,x,y,w,h,'#71422b');c.restore();
}
function arcLid(c:Context,x:number,y:number,w:number,h:number,weight:number,rotate=0){
  c.save();c.translate(x,y);c.rotate(rotate);c.beginPath();c.moveTo(-w,0);c.quadraticCurveTo(0,h,w,0);
  c.strokeStyle=ink;c.lineWidth=weight;c.stroke();c.restore();
}
type Mood='watch'|'sleep'|'grin'|'ooh';
function heixiu(c:Context,x:number,y:number,mood:Mood,rot=0,sx=1,sy=1,mouth=0,glance=0,hatTime?:number){
  if(Math.min(sx,sy)<.02)return;
  c.save();c.translate(x,y);c.rotate(rot);c.scale(sx,sy);
  shape(c,'M-85 11 Q-83 -33 -45 -56 Q-38 -82 -19 -64 Q-7 -68 17 -65 Q36 -86 44 -60 C77 -46 97 1 82 38 C61 91 -87 83 -85 11Z',black,ink,14);
  if(mood==='watch'||mood==='ooh'){
    const f=mood==='ooh'?.84:1;
    c.save();c.translate(0,mood==='ooh'?-11:0);c.scale(1,f);
    oval(c,-40,3,34,44,ivory,ink,8,-.11);oval(c,37,9,38,45,ivory,ink,8,-.15);
    oval(c,-40+glance*7,9,20,27,faceBlack,ink,7,-.1);oval(c,37+glance*8,14,23,29,faceBlack,ink,7,-.14);c.restore();
    if(mouth)tipMouth(c,0,25,12,21,mouth,6);
  }else if(mood==='grin'){
    stroke(c,'M-59 -4 Q-38 -23 -15 -5 M16 -6 Q37 -25 58 -9',14);
    if(mouth>.05)tipMouth(c,0,13,19,32,mouth,7);
    else arcLid(c,0,16,13,11,7);
  }else stroke(c,'M-60 -1 Q-37 10 -15 3 M13 4 Q36 14 59 5',14);
  if(hatTime!==undefined)drawSantaHat2D(c,0,-61,.04,hatTime*2,2.12);
  c.restore();
}
function sitting(c:Context,armsUp:boolean,rest:number){
  shape(c,'M1126 696 C1194 665 1254 721 1246 759 C1242 805 1185 818 1111 805Z',black,ink,17);
  if(armsUp){
    shape(c,'M911 549 C887 614 849 737 902 791 C931 824 1028 824 1072 816 C1130 827 1161 786 1158 718 Q1157 633 1063 536Z',black,ink,17);
  }else if(rest>0){
    // The shoulders rise under the chin, with both paws planted on the desk.
    const p=(base:number,level:number)=>lerp(base,level,rest);
    c.beginPath(); c.moveTo(p(911,927),p(549,532));
    c.bezierCurveTo(p(887,886),p(614,602),p(849,873),p(737,752),p(902,904),p(791,793));
    c.quadraticCurveTo(p(933,933),p(824,825),p(975,978),p(798,801));
    c.quadraticCurveTo(p(1015,1012),p(836,834),p(1068,1067),p(810,810));
    c.bezierCurveTo(p(1126,1127),p(834,829),p(1160,1161),p(787,786),p(1158,1156),p(718,714));
    c.quadraticCurveTo(p(1157,1150),p(633,605),p(1063,1078),p(536,517));
    c.closePath(); c.fillStyle=black; c.fill(); c.strokeStyle=ink; c.lineWidth=17; c.stroke();
    c.beginPath(); c.moveTo(p(958,966),p(674,665));
    c.quadraticCurveTo(p(980,978),744,p(975,978),p(798,801));
    c.moveTo(p(1069,1074),p(666,659));
    c.quadraticCurveTo(p(1085,1083),758,p(1061,1066),800);
    c.quadraticCurveTo(p(1052,1059),820,p(1015,1018),819);
    c.quadraticCurveTo(p(970,972),815,p(978,979),759);
    c.lineTo(p(996,992),p(672,665)); c.lineWidth=15; c.stroke();
  }else{
    shape(c,'M911 549 C887 614 849 737 902 791 Q933 824 975 798 Q1015 836 1068 810 C1126 834 1160 787 1158 718 Q1157 633 1063 536Z',black,ink,17);
    stroke(c,'M958 674 Q980 744 975 798 M1069 666 Q1085 758 1061 800 Q1052 820 1015 819 Q970 815 978 759 L996 672',15);
  }
}
function cover(c:Context){
  shape(c,'M896 644 C827 632 731 539 734 429 C731 384 751 360 778 367 C797 345 826 356 830 374 C863 369 873 405 857 444 C830 509 875 548 930 587',black,ink,17);
  shape(c,'M1000 644 C1034 589 924 544 914 464 C909 424 931 402 954 406 C964 381 998 379 1012 403 C1040 389 1069 418 1062 457 C1050 526 1133 598 1086 673',black,ink,17);
  stroke(c,'M771 369 l-1 13 M830 374 l3 13 M954 409 l-1 14 M1013 404 l6 13',11);
}
function fold(c:Context){
  shape(c,'M894 637 C862 677 868 749 895 758 C920 766 961 740 972 709 C983 665 940 669 920 690',black,ink,15);
  shape(c,'M1078 642 C1113 706 1077 789 1004 752 C964 734 954 688 986 675 Q1003 665 1031 685',black,ink,15);
  c.save();c.translate(637,298);c.rotate(-.27);
  shape(c,'M0 23 C-10 12 -35 -1 -29 -17 C-25 -31 -9 -31 0 -18 C10 -31 26 -30 30 -16 C35 0 10 14 0 23Z','#f08c85',ink,5);c.restore();
}
function head(c:Context,rest:number,flick:number){
  // The ears pivot independently. The contour below stays identical to A.
  const p=(base:number,level:number)=>lerp(base,level,rest);
  c.save();c.translate(760,309);c.rotate(flick*.09);c.translate(-760,-309);
  if(rest===0){
    shape(c,'M711 389 C684 322 686 161 731 126 Q760 90 905 160 L961 221Z',black,ink,17);
    shape(c,'M711 369 C694 278 691 179 735 125 Q789 161 807 220Z',mint,ink,16);
  }else{
    c.beginPath();c.moveTo(711,389);
    c.bezierCurveTo(p(684,676),322,p(686,668),p(161,172),p(731,706),p(126,146));
    c.quadraticCurveTo(p(760,739),p(90,121),905,p(160,169));c.lineTo(961,221);c.closePath();
    c.fillStyle=black;c.fill();c.lineWidth=17;c.strokeStyle=ink;c.stroke();
    c.beginPath();c.moveTo(711,369);
    c.bezierCurveTo(p(694,679),p(278,289),p(691,675),p(179,175),p(735,709),p(125,145));
    c.quadraticCurveTo(p(789,767),p(161,172),807,p(220,224));c.closePath();
    c.fillStyle=mint;c.fill();c.lineWidth=16;c.stroke();
  }
  c.restore();
  if(rest===0){
    shape(c,'M1001 200 Q1123 165 1222 207 Q1258 219 1245 282 Q1232 359 1179 412Z',black,ink,17);
    shape(c,'M1144 290 Q1196 237 1243 222 Q1260 284 1183 403Z',mint,ink,16);
  }else{
    c.beginPath();c.moveTo(1001,200);
    c.quadraticCurveTo(1123,p(165,144),p(1222,1218),p(207,179));
    c.quadraticCurveTo(p(1258,1250),p(219,189),p(1245,1241),p(282,257));
    c.quadraticCurveTo(p(1232,1232),p(359,347),1179,412);c.closePath();
    c.fillStyle=black;c.fill();c.lineWidth=17;c.strokeStyle=ink;c.stroke();
    c.beginPath();c.moveTo(1144,290);
    c.quadraticCurveTo(1196,p(237,221),p(1243,1234),p(222,189));
    c.quadraticCurveTo(p(1260,1257),p(284,261),1183,403);c.closePath();
    c.fillStyle=mint;c.fill();c.lineWidth=16;c.stroke();
  }
  c.beginPath();c.moveTo(944,596);
  c.bezierCurveTo(833,596,727,530,712,421);
  c.bezierCurveTo(696,316,751,224,847,193);
  c.bezierCurveTo(956,158,1085,199,1145,289);
  c.bezierCurveTo(1212,389,1175,515,1050,574);
  c.fillStyle=faceBlack;c.fill();c.strokeStyle=ink;c.lineWidth=16;c.stroke();
}
const far='M782 257 C731 267 700 368 719 449 C729 497 754 535 798 533 C846 532 865 456 861 391 C857 312 831 251 782 257Z';
const near='M968 299 C906 308 871 373 874 453 C876 537 932 588 1007 571 C1086 553 1135 465 1111 386 C1094 323 1028 290 968 299Z';
// Both eyes face the viewer at rest. Match the four curves of the side-view
// eyes so turning back to the keys always uses a single outline per eye.
const eyeShapes = [far,near].map(d=>d.match(/-?\d+/g)!.map(Number));
const portraitEye = [0,-130,-60,-130,-101,-65,-100,8,-99,88,-60,130,0,130,64,130,100,81,100,5,100,-73,57,-130,0,-130];
function lensPath(left:boolean,x:number,y:number,fx:number,fy:number,q:number){
  const p = eyeShapes[left ? 0 : 1];
  const a = p.map((n,i)=>lerp(n,(i%2?y:x)+portraitEye[i]/(i%2?fy:fx),q));
  const path=new Path2D();path.moveTo(a[0],a[1]);
  for(let i=2;i<a.length;i+=6)path.bezierCurveTo(a[i],a[i+1],a[i+2],a[i+3],a[i+4],a[i+5]);
  return path;
}
function eyes(c:Context,down:number,gx:number,gy:number,lid:number,happy:boolean,shy:boolean,front:number){
  // Each eye is drawn once. Never composite an idle face underneath the typing pose.
  for(const left of [true,false]){
    const ox=left?787:993,oy=left?395:437;
    const x=lerp(lerp(left?799:994,ox,down),left?837:1053,front)+gx*lerp(left?5:7,4,front);
    const y=lerp(lerp(left?385:405,oy,down),left?381:403,front)+gy*9+(shy?38:0);
    const fx=lerp(left?1.047:0.95,1,down)*(shy?.9:1);
    const fy=lerp(0.923,1,down)*(shy?.76:1);
    const bow=happy?(left?-57:-64):34;
    const fold=ease(.03,.96,lid);
    if(lid<.95){
      c.save();c.translate(x,y);c.rotate(.101*front);c.scale(fx,fy);c.translate(-ox,-oy);
      const contour=left?far:near;
      if(lid>.01){
        // Lower and upper lids close around the pupil without flattening the iris.
        const w=lerp(left?88:131,112/fx,front),mid=oy+16*fold,h=169*(1-fold);
        c.beginPath();c.moveTo(ox-w,mid-h*.6);c.quadraticCurveTo(ox,mid+bow*fold-h*1.48,ox+w,mid-h*.6);
        c.lineTo(ox+w,mid+h*.6);c.quadraticCurveTo(ox,mid+bow*fold+h*1.48,ox-w,mid+h*.6);
        c.closePath();c.clip();
      }
      if(front>0){
        const path=lensPath(left,ox,oy,fx,fy,front);
        c.fillStyle=ivory;c.fill(path);c.strokeStyle=ink;c.lineWidth=lerp(left?14:15,15/fx,front);c.stroke(path);c.clip(path);
      }else{
        shape(c,contour,ivory,ink,left?14:15);
        c.clip(paths.get(contour)!);
      }
      const px=lerp(lerp(left?788:991,left?785:967,down),ox+(left?6:-6)/fx,front)+gx*lerp(left?16:31,24/fx,front);
      const py=lerp(lerp(left?399:439,left?416:463,down),oy-2/fy,front)+gy*26;
      oval(c,px,py,lerp(left?41:68,57/fx,front),lerp(82,78/fy,front),faceBlack,ink,lerp(left?14:16,15/fx,front),((left?-.09:-.15)+.09*(1-down))*(1-front));
      c.restore();
    }
    if(lid>.63){
      c.save();c.globalAlpha*=ease(.63,.94,lid);
      arcLid(c,x,y+19,lerp(left?51:70,63,front),bow,17,lerp(left?-.05:.055,.101,front));c.restore();
    }
  }
}

// One set of timing and weight choices for the entire gesture, independent of FPS.
function makeCarry(random:()=>number){
  const start=3.19+.045*random();
  const duration=1.02+.18*random();
  return {
    start,duration,land:start+duration,
    brakeAt:.40+.10*random(),brakeX:.37+.14*random(),brakeSpeed:.29+.40*random(),
    crest:184+32*random(),overshoot:.009+.011*random(),bounce:19+13*random()
  };
}
type Carry=ReturnType<typeof makeCarry>;
const defaultCarry=makeCarry(()=>.5);
// Hermite positions with explicit velocities at the two beats of the swing.
// A little preload, a pull, a brief check, then a faster flick and a soft catch.
function sweep(u:number,p:Carry){
  if(u<=0)return 0;
  if(u>=1)return 1;
  if(u<.09)return -.009*ease(0,.09,u);
  if(u>.87)return 1+p.overshoot*(1-ease(.87,1,u));
  const first=u<p.brakeAt;
  const span=first?p.brakeAt-.09:.87-p.brakeAt;
  const v=(u-(first ? .09 : p.brakeAt))/span;
  const eased=v*v*(3-2*v);
  const drift=p.brakeSpeed*span*v*(v-1);
  return first?lerp(-.009,p.brakeX,eased)+drift*v
              :lerp(p.brakeX,1+p.overshoot,eased)+drift*(v-1);
}
// Tail tip, traveller and gaze all use this same point.
export function traveller(t:number,p:Carry=defaultCarry){
  const launch=jump(.91,1.62,t),exit=jump(1.78,2.57,t);
  const u=unit((t-p.start)/p.duration);
  const tuck=pulse(.72,.88,.91,1.03,t)+pulse(2.48,2.58,2.62,2.79,t)
      +.45*pulse(0,.065,.075,.16,u)+.63*pulse(p.land-.045,p.land,p.land+.01,p.land+.075,t);
  const bounce=jump(p.land,p.land+.225,t);
  const visibility=1-pulse(1.555,1.612,1.76,1.845,t);
  const carry=sweep(u,p);
  const x=t<1.7 ? 282+launch*49 : lerp(1310,282,carry)+exit*27;
  const lift=p.crest*(.80*ease(.05,.30,u)-.14*ease(.30,p.brakeAt,u)
               +.34*ease(p.brakeAt,.69,u))*(1-ramp(.69,1,u)**2);
  const y=844+12*tuck-219*launch-153*exit-lift-p.bounce*bounce;
  const talk=pulse(2.57,2.69,2.77,2.86,t)*.63 + pulse(2.85,2.94,3.13,3.34,t);
  const body=1+.16*tuck-.085*(launch+exit)+.13*bounce;
  const lag=carry-sweep((t-p.start)/p.duration-.06,p);
  const rot=-.1-.22*launch+.24*exit+.11*Math.sin(pi*u*2)+.72*lag;
  return {x,y,body,visibility,talk,rot,carry,lag,u};
}
function gate(c:Context,x:number,t:number){
  const p=jump(0,.54,t);
  if(p===0)return;
  c.save();
  c.beginPath();c.ellipse(x,910,108*p,16*p,0,0,pi*2);
  c.strokeStyle='#000000';c.lineWidth=15*Math.sqrt(p);c.stroke();
  for(let i=0;i<6;i++){
    const k=t/.54;
    sparkle(c,x+(i%2?1:-1)*(67+15*(i%3)+40*k),901-(30+17*i)*k,16*p,i%2?'#85d6be':'#ffc873');
  }
  c.restore();
}
function blackTail(c:Context,start:Point,b1:Point,b2:Point,end:Point,mid?:Point,m1?:Point,m2?:Point){
  c.beginPath();c.moveTo(...start);
  if(mid&&m1&&m2)c.bezierCurveTo(...m1,...m2,...mid);
  c.bezierCurveTo(...b1,...b2,...end);
  c.strokeStyle=ink;c.lineWidth=73;c.stroke();c.strokeStyle=black;c.lineWidth=44;c.stroke();
}
// A desk mouse drawn in the same projection as the mint keyboard.
function deskMouse(c:Context,x:number,y:number,pressed:boolean){
  c.save();c.translate(x,y);c.rotate(.20);
  shadow(c,0,31,84,34,.16);
  shape(c,'M-75 6 Q-68 -43 -4 -50 C47 -59 87 -35 75 10 C66 48 33 61 -21 56 Q-81 50 -75 6Z','#e9cba3',ink,10);
  if(pressed)c.translate(0,5);
  shape(c,'M-76 1 C-72 -34 -43 -60 4 -60 C64 -60 91 -24 66 11 C41 45 -81 48 -76 1Z',ivory,ink,10);
  shape(c,'M-66 -19 Q-49 -58 6 -55 Q49 -55 63 -29 Q26 -5 -66 -19Z',mint,null);
  stroke(c,'M-69 -19 Q1 -5 65 -27 M9 -56 L1 -15',7);
  shape(c,'M-5 -40 Q-1 -51 10 -47 Q17 -44 13 -33 L8 -23 Q0 -15 -8 -24Z',ivory,ink,6);
  c.restore();
}
// A critically damped spring retains its velocity when a new input reverses the reach.
class Spring {
  value=0; velocity=0;
  reset(){this.value=this.velocity=0}
  step(goal:number,dt:number,rate:number){
    const d=this.value-goal, v=this.velocity+rate*d, fall=Math.exp(-rate*dt);
    this.velocity=(this.velocity-rate*v*dt)*fall;
    this.value=goal+(d+v*dt)*fall;
    if(Math.abs(this.value-goal)<.001 && Math.abs(this.velocity)<.00005){this.value=goal;this.velocity=0}
    return this.value;
  }
}
// Keep the case, visible contact, and hit-test projection in one frame.
const deskScale=.935,deskX=178,deskY=29;
function deskPoint(p:XhStroke):Point{return [deskX+p.x*deskScale,deskY+p.y*deskScale]}
function strikeLines(c:Context,key:XhStroke,amount:number){
  if(!key.key||key.impact*amount<.015)return;
  c.save();c.translate(deskX+key.key.x*deskScale,deskY+(key.key.y+key.depth*9)*deskScale);
  c.globalAlpha*=key.impact*amount;
  const k=1+(1-key.impact)*.28;
  c.scale(deskX+key.key.x*deskScale<hipX?-k:k,k);
  stroke(c,'M43 -27 l13 -22 M54 -9 l22 -6',9,'#f6ab36');
  c.restore();
}
// A single round stroke from the screen-left hip. Both ends of the handoff
// have the same cross section, even when the tail folds over its own base.
const hipX=901,hipY=704,tailRadius=33,tailCore=27;
function tailPose(reach:number,mix:number,mx:number,my:number,key:XhStroke,lean:number,arms:number){
  reach=unit(reach/.96);
  mix=ease(.046,.954,mix);
  const [kx,ky]=deskPoint(key);
  const sx=hipX+lean,sy=hipY+19*arms;
  const bow=4*mix*(1-mix);
  const tx=lerp(kx,mx+23,mix);
  // The bottom of the rounded tip, rather than its centre, touches the cap.
  const ty=lerp(ky+18*deskScale-tailRadius,my+6,mix)-bow*74;
  const dx=tx-sx,dy=ty-sy;
  const fold=ease(-159,34,dx);
  const lift=ease(58,332,Math.hypot(dx,dy))*(24+24*(1-key.depth)+10*key.impact);
  const bend=lerp(lift,221-71*arms,mix)+bow*32;
  const ax=lerp(dx*.32,-86,fold)-32*mix;
  const ay=lerp(dy*.24-6,19,fold)+mix*35;
  const bx=lerp(-dx*.25,-Math.max(22,Math.min(155,dx+69)),fold);
  const by=lerp(-dy*.32,-dy*.34,fold)-bend;
  // Retract into the body without squeezing the stroke into a thin upright line.
  return {sx,sy,ax:sx+ax*reach,ay:sy+ay*reach,bx:sx+(dx+bx)*reach,by:sy+(dy+by)*reach,
    tx:sx+dx*reach,ty:sy+dy*reach,reach,mix};
}
function typeTail(c:Context,reach:number,mix:number,mx:number,my:number,key:XhStroke,lean:number,arms:number){
  if(reach<=.003)return;
  const p=tailPose(reach,mix,mx,my,key,lean,arms);
  c.save();
  const width=ease(0,.21,p.reach);
  c.beginPath();c.moveTo(p.sx,p.sy);c.bezierCurveTo(p.ax,p.ay,p.bx,p.by,p.tx,p.ty);
  c.lineCap='round';
  c.strokeStyle=ink;c.lineWidth=tailRadius*2*width;c.stroke();
  c.strokeStyle=black;c.lineWidth=tailCore*2*width;c.stroke();
  oval(c,p.sx+9*width,p.sy-4*width,31*width,28*width,black);
  c.restore();
  if(p.reach>.96)strikeLines(c,key,1-ease(.01,.11,p.mix));
}

function pawPose(side:-1|1,stroke:XhStroke,amount:number,lean:number){
  const [cx,cy]=deskPoint(stroke);
  const low=side<0;
  const lift=Math.sin(Math.PI*amount)*49;
  const pressure=stroke.depth*amount;
  // Rotate the pad about its contact point, including the slight compression.
  const pad=42*(1-pressure*.11);
  let tx=lerp(low?930:1023,cx,amount),ty=lerp(low?765:774,cy+18*deskScale-pad,amount)-lift;
  let sx=(low?928:1036)+lean+side*24*amount;
  let sy=659+30*amount;
  const turn=-Math.atan2(tx-sx,ty-sy)*.16;
  tx+=pad*Math.sin(turn)*amount;
  ty+=pad*(1-Math.cos(turn))*amount;
  const dx=tx-sx,dy=ty-sy,len=Math.hypot(dx,dy);
  // A forward reach is shared with the shoulder instead of stretching a paw.
  const follow=Math.max(0,1-239/Math.max(1,len));
  sx+=follow*dx;sy+=follow*dy;
  return {side,tx,ty,sx,sy,pressure,turn};
}
function forepaw(c:Context,p:ReturnType<typeof pawPose>,amount:number){
  const {side,sx,sy,tx,ty,pressure}=p;
  const dx=tx-sx,dy=ty-sy,len=Math.max(1,Math.hypot(dx,dy));
  const ux=dx/len,uy=dy/len;
  const bend=side*amount*Math.min(32,len*.22);
  const elbowX=sx+dx*.50+bend*uy,elbowY=sy+dy*.52-bend*ux;
  c.save();c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(elbowX,elbowY,tx,ty);
  c.lineCap='round';c.strokeStyle=ink;c.lineWidth=89;c.stroke();
  c.strokeStyle=black;c.lineWidth=62;c.stroke();
  // Join at an open shoulder, with no duplicate planted paws underneath.
  // Open the contour at the chest; cap the outer elbow, not the shoulder.
  c.save();c.translate(sx,sy);c.rotate(-Math.atan2(dx,dy)*.28);
  oval(c,-side*5,-17,41,44,black);
  c.restore();
  c.translate(tx,ty);c.rotate(p.turn);
  c.scale(1+pressure*.092,1-pressure*.11);
  shape(c,'M-31 -11 C-43 10 -31 33 -13 33 Q0 42 14 33 C38 32 41 5 31 -11',black,ink,12);
  if(amount>.1){
    c.globalAlpha*=amount;
    stroke(c,'M-13 32 l1 -10 M13 32 l-2 -10',7);
  }
  c.restore();
}
function carryTail(c:Context,t:number,h:ReturnType<typeof traveller>,p:Carry){
  const reach=pulse(2.79,p.start-.015,p.land,p.land+.36,t);
  if(!reach)return;
  const anchorX=hipX;
  const tipX=lerp(anchorX,h.x,reach);
  // After landing, let the heixiu bounce free of the retreating tail.
  const tipY=lerp(740,t>=p.land?936:h.y+91/h.body,reach);
  const span=tipX-anchorX;
  const bend=107*Math.sin(h.u*pi);
  blackTail(c,[anchorX,743],[anchorX+span*.31-59*reach,743+(72+bend)*reach],
    [tipX-span*.34+370*h.lag,tipY+54*reach+200*h.lag],[tipX,tipY]);
}

type Frame=PlazaSprite2DFrameState & { xhNow?:number; xhAge?:number; xhMove?:number; xhInside?:boolean; xhHat?:boolean; xhPointerX?:number; xhPointerY?:number; xhCat?:boolean; xhHeld?:ReadonlySet<string> };
const sentinel=-100000;
export class Xiaohei {
  enabled=false;
  readonly keys=new XhKeyboard();
  private pawL=new XhKeyboard(-1);
  private pawR=new XhKeyboard(1);
  private armProgress=0;
  private shoulder=new Spring();
  private handsUntil=sentinel;
  private directingToPaws=false;
  private boardTransform?:DOMMatrix;
  private catFacing=true;
  hitKey(canvasX:number,canvasY:number){
    if(!this.boardTransform)return null;
    const p=this.boardTransform.transformPoint({x:canvasX,y:canvasY});
    return xhHit(p.x,p.y,this.catFacing);
  }
  private carry=defaultCarry;
  get interactionEndMs(){return 5120}
  get returnAtMs(){return this.carry.land*1000}
  get retriggerMs(){return 5800}
  private started=sentinel;
  private wasInside=false;
  private cool=sentinel;
  private lastKey=sentinel;
  private began=sentinel;
  private lastSide=0;
  private mx=0;
  private my=0;
  private follow=0;
  private previous=sentinel;
  private press=sentinel;

  private blend=new Spring();
  private reach=new Spring();
  private mouseX=new Spring();
  private mouseY=new Spring();
  private px=0.5; private py=0.5;
  private offsetX=0; private offsetY=0;
  private resetMouse(){
    this.handsUntil=sentinel;this.directingToPaws=false;
    this.armProgress=0;this.shoulder.reset();
    this.pawL.reset();this.pawR.reset();
    this.blend.reset();this.reach.reset();this.mouseX.reset();this.mouseY.reset();
    this.offsetX=this.offsetY=0;
  }
  setActive(value:boolean){
    if(this.enabled===value)return;
    this.enabled=value;this.reset();
  }
  reset(){
    this.keys.reset();this.boardTransform=undefined;
    this.resetMouse();
    this.wasInside=false;this.started=this.lastKey=this.began=this.previous=this.press=this.cool=sentinel;
    this.mx=this.my=this.follow=0;
  }
  isBusy(now:number){
    return this.enabled && (now-this.started<this.interactionEndMs+50 || now-this.lastKey<615 || this.armProgress>0 || this.keys.busy(now) || this.follow>.005 || this.reach.value>.002 || this.mouseX.value**2+this.mouseY.value**2>.05);
  }
  static over(x:number,y:number,center:number,top:number,height:number){
    const unit=Math.max(216,Math.min(268,height*1.18))*1.75/1536;
    const xx=768+(x-center-8)/unit,yy=512+(y-top-height*.52+6)/unit;
    const disc=(x:number,y:number,w:number,h:number)=>((xx-x)/w)**2+((yy-y)/h)**2<=1;
    return disc(961,369,242,218)||disc(1015,671,152,155)||disc(752,221,73,100)||disc(1174,211,71,98);
  }
  step(s:Frame){
    const now=s.xhNow??performance.now();
    const dt=Math.min(80,Math.max(0,now-this.previous));
    this.previous=now;
    const sleeping=s.sleepAmount>.45&&!this.keys.busy(now)&&now-this.lastKey>200;
    const blocked=s.privacyMode||sleeping||s.scruffAmount>.18;
    const left=s.leftTapTarget>.35,right=s.rightTapTarget>.35;
    const keyAge=s.xhAge??1e6;
    if(blocked){
      this.keys.reset();this.resetMouse();
      this.started=this.began=this.lastKey=this.press=sentinel;
      this.mx=this.my=this.follow=0;
    }else if(left||right||keyAge<135||this.keys.busy(now)||this.pawL.busy(now)||this.pawR.busy(now)||s.xhHeld?.size){
      if(now-this.lastKey>480)this.began=now;
      this.lastKey=now;
      this.started=sentinel;
      if(keyAge<135)this.press=now-keyAge;
      if(left||right)this.lastSide=left&&right?0:left?-1:1;
    }
    const since=now-this.lastKey;
    const extend=ease(0,95,now-this.began)*(1-ease(242,459,since));
    const typing=since<462;
    const inside=!!s.xhInside;
    if(inside&&!this.wasInside&&!blocked&&!typing&&now>this.cool){
      this.carry=makeCarry(Math.random);
      this.started=now;this.cool=now+this.retriggerMs;
    }
    this.wasInside=inside;
    const t=now-this.started<this.interactionEndMs?(now-this.started)/1000:-1;
    const mouseFresh=!blocked&&t<0&&(s.xhMove??1e6)<=1000;
    // Eyes track for one second. A shorter release interval keeps the tail
    // on the mouse through ordinary gaps between successive pointer events.
    const moved=s.xhMove??1e6, held=!!(s.mouseLeftDown||s.mouseRightDown);
    const canMove=!blocked&&t<0;
    const control=canMove&&(moved<190||held);
    const toPaws=control && typing;
    if(toPaws!==this.directingToPaws){
      if(toPaws){
        this.keys.transferHeld(now,s.xhHeld,this.pawL,this.pawR);
      }else{
        this.pawL.transferHeld(now,s.xhHeld,this.keys);
        this.pawR.transferHeld(now,s.xhHeld,this.keys);
      }
      this.directingToPaws=toPaws;
    }
    if(toPaws && (this.keys.queued||keyAge<145||s.xhHeld?.size)){
      this.keys.splitPending(this.pawL,this.pawR);
      this.handsUntil=now+304;
    }
    const striking=this.pawL.busy(now)||this.pawR.busy(now);
    const useHands=canMove&&(striking || (control && now<this.handsUntil));
    const cat=s.xhCat??true;
    const armL=this.pawL.step(now,cat,toPaws?s.xhHeld:undefined,this.armProgress,0);
    const armR=this.pawR.step(now,cat,toPaws?s.xhHeld:undefined,this.armProgress,0);
    this.armProgress=unit(this.armProgress+(useHands?dt/108:-dt/159));
    const arms=ease(0,1,this.armProgress);
    const useMouse=canMove&&(control||useHands||(!typing&&moved<480))&&!this.keys.busy(now);
    const age=now-this.press;
    const stroke=this.keys.step(now,cat,toPaws?undefined:s.xhHeld,this.reach.value,this.blend.value);
    const mix=this.blend.step(useMouse?1:typing?0:this.blend.value,dt,.032);
    const reach=this.reach.step(useMouse||typing?1:0,dt,useMouse?.028:typing?.049:.023);
    const center=lerp(armL.x,armR.x,.5);
    const lean=arms*(-124+this.shoulder.step(Math.max(-47,Math.min(36,(center-661)*.32)),dt,.035));
    const pawL=pawPose(-1,armL,arms,lean),pawR=pawPose(1,armR,arms,lean);
    const px=s.xhPointerX??(.5+s.lookX*.5),py=s.xhPointerY??(.5+s.lookY*.5);
    if(mouseFresh && moved<125){
      const damp=Math.exp(-dt/550);
      this.offsetX=Math.max(-31,Math.min(31,this.offsetX*damp+203*(px-this.px)));
      this.offsetY=Math.max(-17,Math.min(17,this.offsetY*damp+133*(py-this.py)));
    }else{
      this.offsetX*=Math.exp(-dt/220);this.offsetY*=Math.exp(-dt/220);
    }
    this.px=px;this.py=py;
    const contact=ease(.65,.94,mix*reach);
    const mouseX=393+this.mouseX.step(this.offsetX*contact,dt,.033);
    const mouseY=655+this.mouseY.step(this.offsetY*contact,dt,.033);
    const alpha=1-Math.exp(-dt/50);
    this.follow+=((mouseFresh?1:0)-this.follow)*alpha;
    if(this.follow<.004)this.follow=0;
    this.mx+=(s.lookX-this.mx)*alpha;this.my+=(s.lookY-this.my)*alpha;
    const down=extend*(1-this.follow);
    const h=traveller(t,this.carry);
    const track=pulse(.62,1.01,this.carry.land+.12,this.carry.land+.61,t);
    const cross=ease(1.55,1.88,t);
    const focusX=t<1.88?lerp(-1,1,cross):Math.tanh((h.x-920)/235);
    let gx=lerp(this.mx*this.follow,focusX,track),gy=lerp(this.my*this.follow,unit((h.y-408)/342),track);
    const shy=!blocked&&t<0&&!typing&&s.petEnergy>.25;
    if(shy){gx=.86;gy=.84}
    const meow=pulse(.07,.28,.57,.87,t);
    const eyesShut=pulse(.04,.35,.64,.94,t);
    const lid=sleeping?1:t>=0?eyesShut:shy||typing?0:ease(.05,.85,Math.min(s.blinkProgress,2-s.blinkProgress));
    return {now,t,h,shy,sleeping,stroke,arms,armL,armR,pawL,pawR,lean,useHands,useMouse,extend,typing,reach,mix,mouseX,mouseY,held,mouseFresh,down,gx,gy,track,lid,meow,age,side:this.lastSide};
  }
  render(c:Context,s:Frame,size:number){
    const z=this.step(s),{now,t,h,shy,extend,down,gx,gy,track,lid,meow}=z;
    const time=now/1000,sleeping=z.sleeping,privatePose=s.privacyMode;
    c.save();c.translate(8,-6);c.scale(size*1.75/1536,size*1.75/1536);c.translate(-768,-512);
    c.lineJoin='round';c.lineCap='round';
    const bob=10*Math.sin(time*2.77);
    const travelY=548+bob-65*pulse(1.48,1.92,3.35,3.96,t);
    shadow(c,961+z.lean,814,322,36);shadow(c,1277,657,45+.55*bob,11);
    const friendHop=t<0&&z.side>=0?49*jump(0,195,z.age):0;
    const rest=t<.71 || t>=this.carry.land+.33;
    shadow(c,h.x,915,90-.13*friendHop,17,.16*h.visibility*(1-unit((844-h.y)/305)));
    heixiu(c,1277,travelY,t>1.75&&t<3.42?'watch':'sleep',.1+.08*Math.sin(time*2.5),.97,.97,0,-.7);
    const level=1-Math.max(extend,track,Number(shy||privatePose||sleeping));
    const alive=level*(1-meow);
    const pawsOut=z.arms>0;
    deskMouse(c,z.mouseX,z.mouseY,z.held&&!privatePose);
    c.save();c.translate(z.lean,z.arms*19);
    sitting(c,shy||privatePose||pawsOut,level);
    c.restore();
    c.save();c.translate(deskX,deskY);c.scale(deskScale,deskScale);
    this.boardTransform=c.getTransform().inverse();this.catFacing=s.xhCat??true;
    drawXhBoard(c,this.catFacing,z.stroke,z.armL,z.armR);
    c.restore();
    typeTail(c,z.reach,z.mix,z.mouseX,z.mouseY,z.stroke,z.lean,z.arms);
    if(pawsOut){
      // The nearer paw occludes the farther one on adjacent keys.
      const leftFront=z.pawL.ty>z.pawR.ty;
      forepaw(c,leftFront?z.pawR:z.pawL,z.arms);
      forepaw(c,leftFront?z.pawL:z.pawR,z.arms);
      strikeLines(c,z.armL,z.arms);strikeLines(c,z.armR,z.arms);
    }
    const twitch=Math.sin(time*19)*pulse(0,.08,.23,.35,time%4.75)*alive;
    const tilt=alive*.015*Math.sin(time*1.8)-.101*level+.044*gx*track-.052*meow-.045*Number(shy);
    c.save();c.translate(945+36*level+z.lean,590-16*level+z.arms*24+alive*Math.sin(time*2.16)*5+meow*-14+track*9);c.rotate(tilt);c.translate(-945,-590);
    head(c,level,twitch);
    const top:Mood=shy||meow>.3?'grin':sleeping||privatePose||lid>.92?'sleep':'watch';
    heixiu(c,978,133-5*alive*Math.sin(time*2.7),top,.064+.07*alive*Math.sin(time*2),1,1,top==='grin'?.93:0,gx-down*.8,s.xhHat?time:undefined);
    if(!privatePose){
      if(sleeping){
        stroke(c,'M751 429 Q785 464 836 430 M928 462 Q1006 502 1063 458',17);
        stroke(c,'M1173 154 l44 -8 -33 49 45 -9 M1248 85 l57 -8 -39 62 58 -8',17,'#85bdb1');
      }else{
        eyes(c,down,gx,gy,lid,t>=0&&t<1,shy,level);
        if(shy)stroke(c,'M775 483 l-9 14 M796 487 l-10 16 M817 489 l-10 16 M1063 509 l-12 19 M1084 497 l-11 19 M1103 483 l-10 20',10,'#fa9689');
        else{
          const mouth=(1-extend)*(1-track);
          c.save();c.translate(lerp(880,932,level)+gx*11,517+gy*5-meow*29);c.rotate(.101*level);
          tipMouth(c,0,0,21+meow*17,36+22*meow,mouth*(.84+.09*Math.sin(time*2.2)+.27*meow));
          c.restore();
          if(meow>.05){
            sparkle(c,633,287,34*meow);sparkle(c,582,352,18*meow,'#92d4c2');
          }
        }
      }
    }
    c.restore();
    if(privatePose)cover(c);else if(shy)fold(c);
    gate(c,282,t-1.27);gate(c,1310,t-1.62);
    if(t>2.79&&t<this.carry.land+.36)carryTail(c,t,h,this.carry);
    const mood:Mood=rest?'grin':t<.93?'sleep':t<2.54?'ooh':'grin';
    const say=rest?.91:t<2.54?.68:h.talk;
    heixiu(c,h.x,h.y-friendHop,mood,h.rot-.002*friendHop,h.body*h.visibility,h.visibility/h.body,say,-gx);
    if(h.talk>0){sparkle(c,1404,767,23*h.talk);sparkle(c,1428,818,12*h.talk,'#88d6c0')}
    if(friendHop>12)stroke(c,'M211 895 L202 874 M244 895 L246 877',10,'#edaf52');
    c.restore();
    return z;
  }
}

// Concert mode shares the normal head, eyes and heixiu art, but has a separate
// torso. Only the stage's two live paw targets create arms in this pose.
export function drawXiaoheiPianist(c:Context,x:number,rail:number,pose:{
  phase:number; energy:number; leftAge:number; rightAge:number;
  look:number; bliss:number; hat:boolean; time:number;
}){
  const {phase,energy,leftAge,rightAge,look,bliss,hat,time}=pose;
  const age=Math.min(leftAge,rightAge), playing=1-ease(460,1430,age);
  const sway=Math.sin(phase)*(.18+.82*energy), nod=1.9*Math.sin(phase*2)+2.3*jump(0,195,age);
  const lid=Math.max(pulse(0,.075,.115,.199,time%4.85),ease(.40,.83,bliss));
  const gx=look*playing, gy=.98*playing;
  c.save();c.translate(x,rail);c.lineCap='round';c.lineJoin='round';
  // A curled tail keeps time behind the instrument.
  c.beginPath();c.moveTo(35,-4);
  c.bezierCurveTo(103,6,73,-53,100,-49+sway*8);
  c.quadraticCurveTo(111,-49+sway*8,114+sway*4,-38+sway*11);
  c.lineWidth=21;c.strokeStyle=ink;c.stroke();c.lineWidth=14;c.strokeStyle=black;c.stroke();
  shape(c,'M-50 8 C-51 -27 -46 -54 -26 -68 L25 -68 C48 -58 53 -18 51 8Z',black,ink,5);
  for(const dir of [-1,1]){
    const beat=jump(0,339,dir<0?leftAge:rightAge);
    const bounce=jump(337,486,dir<0?leftAge:rightAge);
    const width=.257-.017*beat+.021*bounce;
    heixiu(c,dir*124,-91-22*beat+2*bounce+3*Math.sin(phase+dir),beat>.21?'grin':'watch',
      dir*(.08+beat*.19),width,.066/width,beat*.88,-dir*.85);
  }
  c.save();c.translate(5*sway,-52+nod);
  c.rotate(-.101+.064*sway+.032*gx);c.scale(.317,.317);c.translate(-945,-590);
  head(c,1,.59*jump(22,206,leftAge));
  eyes(c,0,gx,gy,lid,true,false,1);
  tipMouth(c,932+8*gx,518+gy*12,20,31,.88*(1-playing)+.75*lid);
  heixiu(c,978,133-7*Math.sin(phase*2),lid>.8?'grin':'watch',.064+.09*sway,1,1,0,gx,hat?time:undefined);
  c.restore();c.restore();
}

export function drawXiaoheiArm(c:Context,side:'left'|'right',sx:number,sy:number,tx:number,ty:number,squash=0){
  c.save();c.lineCap='round';c.lineJoin='round';
  const sign=side==='left'?-1:1;
  c.beginPath();c.moveTo(sx,sy);
  c.quadraticCurveTo((sx+tx)/2+sign*5,(sy+ty)/2-2,tx,ty);
  c.strokeStyle=ink;c.lineWidth=26;c.stroke();
  c.strokeStyle=black;c.lineWidth=18.5;c.stroke();
  c.translate(tx,ty);c.scale(1+squash*.28,1-squash*.25);
  shape(c,'M-10 -6 C-19 4 -10 14 -5 12 Q0 16 6 12 C13 13 17 1 10 -6',black,ink,3.6);
  stroke(c,'M-5 11 L-5 7 M5 11 L5 7',2.25);
  c.restore();
}
