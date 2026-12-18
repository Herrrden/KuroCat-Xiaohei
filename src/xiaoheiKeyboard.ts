// Coordinates live in Xiaohei's illustration plane. The caps, depression and
// tail trajectory all use the same projection, even with the keyboard reversed.
type XhKey = { id:string; x:number; y:number; width:number };
type CapSpec = [string,number];
const xhLetters=(s:string):CapSpec[]=>Array.from(s,id=>[id,1]);
const xhRows:CapSpec[][]=[
  [['tab',1.35],...xhLetters('qwertyuiop'),['bs',1.65]],
  [['caps',1.65],...xhLetters('asdfghjkl'),['enter',2.35]],
  [['lshift',2.1],...xhLetters('zxcvbnm'),['comma',1],['dot',1],['rshift',1.9]],
  [['lctrl',1.25],['lalt',1.25],['lwin',1.5],['space',5.5],['rwin',1.5],['ralt',1],['right',1]],
];
const xhAliases:Record<string,string>={
  np_ent:'enter',lcommand:'lwin',rcommand:'rwin',loption:'lalt',roption:'ralt',rctrl:'lctrl',
};
function buildXhBoard(cat:boolean){
  const keys=new Map<string,XhKey>();
  xhRows.forEach((row,j)=>{
    let offset=0;
    for(const [id,w] of row){
      const u=cat?13-offset-w/2:offset+w/2;
      const v=cat?3.5-j:j+.5;
      keys.set(id,{id,x:440+42.6*u-28.5*v,y:708+10.2*u+33.8*v,width:w*48-5.5});
      offset+=w;
    }
  });
  return keys;
}
const xhBoards=[buildXhBoard(false),buildXhBoard(true)];
const xhGreen=new Set(['lshift','rshift','enter','space','bs','tab','caps']);
const xhMarks:Record<string,string>={
  enter:'M14 -8 V3 H-12 M-6 -4 L-13 3 L-6 10',
  lshift:'M-6 9 V0 H-13 L0 -11 L13 0 H6 V9 Z',
  rshift:'M-6 9 V0 H-13 L0 -11 L13 0 H6 V9 Z',
  bs:'M13 0 H-12 M-5 -7 L-12 0 L-5 7',
  space:'M-33 0 V5 H33 V0',
};
function xhBox(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,
  fill:string,stroke?:string,line=4){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
}
function drawXhCap(c:CanvasRenderingContext2D,key:XhKey,cat:boolean,amount:number,flash:number){
  const {width:w,id,x,y}=key;
  const mint=xhGreen.has(id);
  c.save();
  c.translate(x,y+amount*9);
  c.transform(.8875,.2125,-.59375,.70417,0,0);
  xhBox(c,-w/2,-21,w,42,7,mint?'#b6dcab':id.length===1?'#fffce6':'#fce7c7','#815940',3.65);
  if(flash>.01){
    c.save();c.globalAlpha*=flash;
    xhBox(c,-w/2,-21,w,42,7,'#ffcb54','#be6827',4);
    c.restore();
  }
  xhBox(c,-w/2+5,-17,w-10,4,2,'rgba(255,255,249,.76)');
  if(xhMarks[id]){
    if(cat)c.rotate(Math.PI);
    c.strokeStyle='#567451';c.lineWidth=4.1;c.stroke(new Path2D(xhMarks[id]));
  }
  c.restore();
}
export type XhStroke={
  x:number; y:number; key?:XhKey; depth:number; flash:number; impact:number;
};
export function drawXhBoard(c:CanvasRenderingContext2D,cat:boolean,...poses:XhStroke[]){
  c.save();c.lineCap='round';c.lineJoin='round';
  // The case and top plate have the same vanishing directions as the keycaps.
  c.save();c.translate(440,759);
  c.transform(.8875,.2125,-.59375,.70417,0,0);
  xhBox(c,-12,-12,648,216,16,'rgba(92,48,20,.14)');
  c.restore();
  c.beginPath();c.moveTo(315,850);c.lineTo(315,879);
  c.quadraticCurveTo(315,889,329,892);c.lineTo(866,1021);
  c.quadraticCurveTo(882,1025,890,1015);c.lineTo(1002,881);
  c.quadraticCurveTo(1006,876,1006,868);c.lineTo(1006,850);
  c.lineTo(450,730);c.closePath();
  c.fillStyle='#ffe4ba';c.fill();c.lineWidth=8;c.strokeStyle='#684532';c.stroke();
  c.beginPath();c.moveTo(881,984);c.lineTo(881,1018);c.lineTo(1001,875);c.lineTo(1001,858);
  c.closePath();c.fillStyle='#edc89e';c.fill();
  c.beginPath();c.moveTo(880,985);c.lineTo(880,1018);c.strokeStyle='#906645';c.lineWidth=6;c.stroke();
  c.save();c.translate(440,720);c.transform(.8875,.2125,-.59375,.70417,0,0);
  xhBox(c,-12,-12,648,216,16,'#fff1ce','#684532',8);
  xhBox(c,-1,-1,626,194,8,'#b58b68');
  c.restore();
  const keys=xhBoards[Number(cat)];
  for(const cap of keys.values()){
    c.save();c.translate(cap.x,cap.y+11);c.transform(.8875,.2125,-.59375,.70417,0,0);
    xhBox(c,-cap.width/2,-20,cap.width,42,6,xhGreen.has(cap.id)?'#86ab7e':'#e7be8d','#815940',3);
    c.restore();
  }
  for(const cap of keys.values()){
    let press=0, glow=0;
    for(const pose of poses){
      if(pose.key===cap){press=Math.max(press,pose.depth);glow=Math.max(glow,pose.flash)}
    }
    drawXhCap(c,cap,cat,press,glow);
  }
  c.restore();
}
function xhSmooth(t:number){
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}
function xhRest(side=0):XhStroke{
  return {x:side<0?532:side>0?790:634,y:side<0?730:side>0?778:716,depth:0,flash:0,impact:0};
}
type Hop={from:XhStroke; to:XhKey; start:number; land:number; height:number; shown:boolean};
// Keep only short-lived visual targets. Multiple events between frames must
// not overwrite each other, nor be replayed after a long frame or privacy.
export class XhKeyboard {
  private pending:{cap:XhKey; at:number}[]=[];
  private hop?:Hop;
  private pose:XhStroke;
  private side:number;
  private lastFrame=-1;
  constructor(side=0){this.side=side;this.pose=xhRest(side)}
  // An event is claimed once. A stroke already in flight finishes on its own limb.
  splitPending(left:XhKeyboard,right:XhKeyboard){
    for(const {cap,at} of this.pending){
      const arm=cap.x<657 ? left : right;
      arm.push(cap.id,at,this.facing);
    }
    this.pending.length=0;
  }
  // A held key may never get a new keyDown when the user starts or stops
  // moving the mouse. Move its ownership once and release the previous pad.
  transferHeld(now:number,held:ReadonlySet<string>|undefined,left:XhKeyboard,right=left){
    const h=this.hop;
    if(!h||this.releasedAt||!held?.has(h.to.id))return;
    const dest=h.to.x<657?left:right;
    if(!dest.pending.length)dest.push(h.to.id,now,this.facing);
    if(h.shown)this.releasedAt=now;
    else{
      this.hop=undefined;
      this.pose={x:this.pose.x,y:this.pose.y,depth:0,flash:0,impact:0};
    }
  }
  get queued(){return this.pending.length>0}
  private facing=true;
  private releasedAt=0;
  reset(){
    this.pending.length=0;this.hop=undefined;this.pose=xhRest(this.side);this.releasedAt=0;this.lastFrame=-1;
  }
  push(id:string,now:number,cat:boolean,repeat=false){
    if(this.facing!==cat){this.reset();this.facing=cat}
    const cap=xhBoards[Number(cat)].get(xhAliases[id]??id);
    if(!cap)return;
    const last=this.pending.at(-1);
    if(repeat && (last?.cap===cap || (this.hop?.to===cap && now<this.hop.land+40)))return;
    if(this.pending.length===5)this.pending.shift();
    this.pending.push({cap,at:now});
  }
  busy(now:number){
    return this.pending.length>0 || (!!this.hop && (!this.hop.shown || now<this.hop.land+82 || (this.releasedAt>0 && now<this.releasedAt+61)));
  }
  step(now:number,cat:boolean,held:ReadonlySet<string>|undefined,reach:number,mix:number){
    if(cat!==this.facing){this.reset();this.facing=cat}
    if(this.lastFrame>=0 && now-this.lastFrame>300){
      this.hop=undefined;this.pose=xhRest(this.side);
      this.pending=this.pending.filter(q=>now-q.at<=180);
    }
    this.lastFrame=now;
    if(this.pending.length && (!this.hop || (this.hop.shown && now>=this.hop.land+(this.pending.length>1?16:32)))){
      const next=this.pending.shift()!.cap;
      const from=this.pose;
      const distance=Math.hypot(next.x-from.x,next.y-18-from.y);
      const fast=this.pending.length>0;
      const lead=this.side ? (1-reach)*111 : Math.max(reach<.96?109:0,mix>.043?161:0);
      const duration=Math.max(lead,fast?29:Math.min(81,39+distance*.114));
      this.hop={from,to:next,start:now,land:now+duration,shown:false,height:this.side?(fast?19:31):((fast?19:30)+Math.min(35,distance*.098))};
      this.releasedAt=0;
    }
    const h=this.hop;
    if(!h)return this.pose;
    const age=now-h.land;
    if(age<0){
      const t=(now-h.start)/(h.land-h.start), u=xhSmooth(t);
      const lift=h.height*4*t*(1-t);
      this.pose={x:h.from.x+(h.to.x-h.from.x)*u,y:h.from.y+(h.to.y-18-h.from.y)*u-lift,
        key:h.from.key,depth:h.from.depth*(1-xhSmooth(t*2.6)),flash:h.from.flash*(1-u),impact:0};
    }else{
      h.shown=true;
      if(!this.releasedAt&&!held?.has(h.to.id))this.releasedAt=Math.max(now,h.land+63);
      const release=this.releasedAt?xhSmooth((now-this.releasedAt)/75):0;
      const depth=(.42+.58*xhSmooth(age/22))*(1-release);
      this.pose={key:h.to,x:h.to.x,y:h.to.y-18+9*depth-56*xhSmooth((release-.13)/.87),depth,
        flash:Math.max(.65*depth,1-xhSmooth((age-48)/105)),impact:1-xhSmooth((age-28)/94)};
      if(this.side && release===1){
        const home=xhRest(this.side), retreat=xhSmooth((now-this.releasedAt-80)/153);
        this.pose.x+=(home.x-this.pose.x)*retreat;
        this.pose.y+=(home.y-this.pose.y)*retreat;
      }
      if(age>700 && release===1){this.hop=undefined;this.pose=xhRest(this.side)}
    }
    return this.pose;
  }
}

export function xhHit(x:number,y:number,cat:boolean){
  for(const cap of xhBoards[Number(cat)].values()){
    const dx=x-cap.x,dy=y-cap.y;
    const det=.8875*.70417+.59375*.2125;
    const u=(.70417*dx+.59375*dy)/det, v=(.8875*dy-.2125*dx)/det;
    if(Math.abs(u)<cap.width/2+2.7&&Math.abs(v)<24)return cap.id;
  }
  return null;
}
export function xhCapId(id:string){return xhAliases[id]??id}
