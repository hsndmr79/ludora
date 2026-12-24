// Acilis ekranindaki kosan cocugun 3B karelerini cizer (public/kosan-cocuk.webp bu karelerin yan yana hali).
// Calistirma: node render.cjs <kare sayisi> <genislik> "" <cikti klasoru>  (playwright gerekir)
const {chromium}=require('playwright');const fs=require('fs');
const N=+(process.argv[2]||12),W=+(process.argv[3]||336),only=process.argv[4]?process.argv[4].split(',').map(Number):null;const OUT=process.argv[5]||'.';const H=Math.round(W*1.25);
const frag=`precision highp float;
uniform vec2 R;uniform vec3 P,C,HD;uniform vec3 hip[2],kn[2],an[2],to[2],sh[2],el[2],ha[2];uniform vec3 sc[6];uniform float ph;
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cap(vec3 p,vec3 a,vec3 b,float r,float s){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(r,s,h);}
float ell(vec3 p,vec3 r){float k=length(p/r),k2=length(p/(r*r));return k*(k-1.)/k2;}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
vec3 rz(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.y,-s*p.x+c*p.y,p.z);}
vec3 hl(vec3 p){return rz(ry(p-HD,.30),.02);} // bas yerel: x ileri
vec2 mn(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 map(vec3 p){
 vec2 r=vec2(1e3,0.);
 float bd=length(p-HD);
 if(bd<.75){vec3 h=hl(p);
  float d=ell(h,vec3(.335,.335,.31));d=sm(d,ell(h-vec3(.10,-.15,0.),vec3(.215,.17,.215)),.12);
  d=sm(d,length(h-vec3(.345,-.055,0.))-.030,.035);
  vec3 e=vec3(h.x,h.y,abs(h.z));float ear=ell(e-vec3(-.02,-.05,.315),vec3(.062,.085,.040));ear=max(ear,-(length(e-vec3(-.012,-.05,.365))-.040));d=sm(d,ear,.025);
  r=mn(r,vec2(d,1.));
  // sac: kabuk + geriye savrulan tutamlar
  float hs=ell(h-vec3(-.035,.045,0.),vec3(.365,.350,.345));
  float cut=dot(h-vec3(.13,.115,0.),normalize(vec3(.86,-.62,0.)));
  float cut2=max(-(h.y+.16),-1.);
  hs=max(hs,cut);hs=max(hs,cut2);hs=max(hs,-(length(e-vec3(.02,-.10,.36))-.125));
  float w=.03*sin(ph*2.);
  hs=sm(hs,cap(h,vec3(.17,.255,.05),vec3(.33,.300+w*.3,.12),.085,.022),.05);
  hs=sm(hs,cap(h,vec3(.14,.27,-.10),vec3(.31,.335+w*.3,-.07),.085,.020),.05);
  hs=sm(hs,cap(h,vec3(.10,.30,.02),vec3(.17,.455+w*.4,.03),.10,.018),.06);
  hs=sm(hs,cap(h,vec3(-.05,.30,.06),vec3(-.13,.475+w,.05),.12,.018),.06);
  hs=sm(hs,cap(h,vec3(-.18,.23,.02),vec3(-.36,.385+w,.03),.13,.018),.06);
  hs=sm(hs,cap(h,vec3(-.26,.10,.04),vec3(-.49,.190+w,.05),.13,.018),.06);
  hs=sm(hs,cap(h,vec3(-.27,-.03,.05),vec3(-.47,-.03+w,.07),.11,.016),.06);
  hs=sm(hs,cap(e,vec3(.10,.20,.25),vec3(.175,.03,.30),.05,.012),.04);
  r=mn(r,vec2(hs*.85,2.));}
 else r=vec2(bd-.62,0.);
 // govde
 vec3 up=normalize(C-P);
 float t=max(cap(p,P+up*.13,C+up*.02,.192,.165),-(dot(p-P,up)-.035));
 t=sm(t,cap(p,sh[0],sh[1],.085,.085),.10);
 r=mn(r,vec2(t,3.));
 // kapuson
 vec3 q=p-(C+vec3(-.13,.115,0.));r=mn(r,vec2(sm(ell(q,vec3(.135,.10,.18)),cap(p,C+vec3(.05,.13,-.11),C+vec3(.05,.13,.11),.07,.07),.12),4.));
 r=mn(r,vec2(cap(p,C,HD-vec3(.02,.2,0.),.085,.085),1.));
 // sort
 float s=cap(p,P+vec3(0.,.03,-.06),P+vec3(0.,.03,.06),.165,.165);
 for(int i=0;i<2;i++){vec3 m=mix(hip[i],kn[i],.80);s=sm(s,max(cap(p,hip[i],m,.125,.135),dot(p-m,normalize(kn[i]-hip[i]))-.02),.07);}
 r=mn(r,vec2(s,5.));
 for(int i=0;i<2;i++){
  float l=sm(cap(p,hip[i],kn[i],.085,.072),cap(p,kn[i],an[i],.074,.050),.03);r=mn(r,vec2(l,1.));
  vec3 sd=normalize(an[i]-kn[i]);
  r=mn(r,vec2(cap(p,an[i]-sd*.10,an[i],.063,.060),6.));
  vec3 fd=normalize(to[i]-an[i]);vec3 un=normalize(cross(vec3(0.,0.,1.),fd));
  vec3 a=an[i]+sd*.035;vec3 b=a+fd*.17;
  float sh1=sm(cap(p,a-fd*.03,b,.088,.074),cap(p,a,a-sd*.05,.078,.074),.05);
  float pl=dot(p-a,un)+.045;
  r=mn(r,vec2(max(sh1,-pl),7.));
  float so=cap(p,a-fd*.045-un*.045,b+fd*.015-un*.045,.088,.080);so=max(so,abs(dot(p-a,un)+.062)-.026)-.008;
  r=mn(r,vec2(so,8.));
  // kol
  float ar=cap(p,sh[i],el[i],.088,.078);ar=sm(ar,cap(p,el[i],mix(el[i],ha[i],.62),.078,.068),.03);r=mn(r,vec2(ar,3.));
  vec3 ad=normalize(ha[i]-el[i]);
  r=mn(r,vec2(cap(p,mix(el[i],ha[i],.62),mix(el[i],ha[i],.72),.072,.072),4.));
  float hn=sm(cap(p,mix(el[i],ha[i],.8),ha[i],.045,.05),ell(p-ha[i]-ad*.035,vec3(.072,.075,.062)),.03);
  hn=sm(hn,cap(p,ha[i]+vec3(0.,.04,.0),ha[i]+ad*.05+vec3(.02,.075,0.),.028,.022),.02);
  r=mn(r,vec2(hn,1.));}
 return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.0012,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shd(vec3 p,vec3 l){float r=1.,t=.03;for(int i=0;i<28;i++){float d=map(p+l*t).x;r=min(r,9.*d/t);t+=clamp(d,.015,.12);if(r<.01||t>1.8)break;}return smoothstep(0.,1.,clamp(r,0.,1.));}
float ao(vec3 p,vec3 n){float o=0.,s=1.;for(int i=1;i<6;i++){float h=.035*float(i);o+=(h-map(p+n*h).x)*s;s*=.75;}return clamp(1.-1.9*o,0.,1.);}
vec4 shade(vec2 uv){
 float yaw=.62;vec3 f=-vec3(sin(yaw)*.99,.10,cos(yaw)*.99);f=normalize(f);vec3 rt=normalize(cross(f,vec3(0.,1.,0.))),u=cross(rt,f);
 vec3 ro=vec3(.02,1.045,0.)+rt*uv.x+u*uv.y-f*4.;
 float t=2.4;vec2 h;bool hit=false;
 for(int i=0;i<130;i++){h=map(ro+f*t);if(h.x<.0012){hit=true;break;}t+=h.x*.85;if(t>5.8)break;}
 if(!hit)return vec4(0.);
 vec3 p=ro+f*t,n=nrm(p);float m=h.y;vec3 c=vec3(1.,.70,.50);float gl=.25,sp=24.;float skin=0.;
 if(m<1.5){skin=1.;c=vec3(.90,.50,.31);if(length(p-HD)<.45){vec3 q=hl(p);
   if(q.x>.05){vec2 e=vec2(abs(q.z)-.132,q.y+.012);float sg=sign(q.z);
    c=mix(c,vec3(.98,.40,.30),.50*smoothstep(.085,.0,length((vec2(abs(q.z)-.205,q.y+.125))*vec2(1.,1.25))));
    float w=length(e/vec2(.064,.086));
    if(w<1.12)c=mix(vec3(.20,.09,.05),c,smoothstep(1.03,1.12,w));
    if(w<1.03){c=vec3(1.);vec2 g=vec2(q.z-sg*.132+ -.012,e.y+.004);float ir=length(g/vec2(.053,.072));
      c=mix(c,mix(vec3(.45,.22,.08),vec3(.20,.09,.03),smoothstep(-.03,.05,g.y)),smoothstep(1.05,.95,ir));
      c=mix(c,vec3(.02,.01,.01),smoothstep(.60,.52,ir));
      c=mix(c,vec3(1.),smoothstep(1.2,.8,length((g-vec2(.014,.026))/vec2(.016,.019))));
      c=mix(c,vec3(1.),.8*smoothstep(1.2,.8,length((g-vec2(-.014,-.026))/vec2(.009,.010))));gl=.9;sp=90.;skin=0.;}
    vec2 b=vec2(abs(q.z)-.135,q.y-.118+3.2*(abs(q.z)-.125)*(abs(q.z)-.125));if(abs(b.x)<.062&&abs(b.y)<.0155-.05*max(b.x,0.)*1.5)c=vec3(.22,.10,.05);
    vec2 mo=vec2(q.z,q.y+.158);float top=mo.y-1.6*mo.x*mo.x-.012;float bot=-(mo.y-10.5*mo.x*mo.x+.062);
    float ins=max(top,bot);if(ins<.004){c=vec3(.42,.08,.07);if(ins<-.002){c=vec3(.36,.05,.05);if(top>-.022)c=vec3(1.,.98,.95);else if(length((mo+vec2(0.,.062))/vec2(.05,.030))<1.)c=vec3(.95,.38,.34);}}
   }}}
 else if(m<2.5){vec3 q=hl(p);float st=sin(atan(q.z,q.y+.3)*46.+q.x*7.)*.5+.5;c=mix(vec3(.11,.040,.016),vec3(.22,.085,.030),st*.55+.2);gl=.55;sp=26.;}
 else if(m<3.5){c=vec3(.84,.13,.065);vec3 up=normalize(C-P);float k=dot(p-P,up);if(k>.165&&k<.225&&length(p-mix(P,C,.5))<.30)c=vec3(.95,.56,.10);gl=.12;sp=12.;}
 else if(m<4.5){c=vec3(.95,.56,.10);gl=.18;sp=16.;}
 else if(m<5.5){c=vec3(.045,.11,.30);gl=.14;sp=14.;}
 else if(m<6.5){c=vec3(.97);gl=.1;}
 else if(m<7.5){c=vec3(.96,.95,.93);gl=.45;sp=40.;float z=fract((p.x+p.y)*0.);}
 else {c=vec3(.85,.16,.08);gl=.3;}
 vec3 L=normalize(vec3(.55,.95,.95)),F=normalize(vec3(1.,.1,.5)),B=normalize(vec3(-.9,.55,-.55)),V=-f;
 float d=max(dot(n,L),0.)*shd(p+n*.01,L),a=ao(p,n);
 float wrap=clamp(dot(n,L)*.6+.4,0.,1.);
 vec3 col=c*(d*vec3(1.35,1.20,1.0)*.92+a*(.20+.12*n.y)*vec3(.85,.95,1.05)+.22*a*max(dot(n,F),0.)*vec3(1.,.8,.65));
 col+=skin*c*vec3(.30,.09,.04)*wrap*(1.-d)*a;
 vec3 hh=normalize(L+V);col+=gl*pow(max(dot(n,hh),0.),sp)*(.35+.65*d);
 float fr=pow(1.-max(dot(n,V),0.),3.);col+=fr*a*(.55*max(dot(n,B),0.)+.10)*vec3(1.,.82,.50)*1.5;
 col=col*(1.+col*.10)/(1.+col*.32)*1.10;
 return vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);}
void main(){vec4 s=vec4(0.);for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec2 q=(gl_FragCoord.xy+(vec2(float(i),float(j))+.5)/3.-.5-.5*R)/R.y*2.20;vec4 c=shade(q);s+=vec4(c.rgb*c.a,c.a);}gl_FragColor=s/9.;}`;
function pose(ph){const D=Math.PI/180;
 const K=[[0,38,14],[.12,18,34],[.25,-4,26],[.40,-34,10],[.52,-30,52],[.66,6,104],[.80,46,92],[.91,52,44],[1,38,14]];
 const at=(x,j)=>{x=((x%1)+1)%1;let i=0;while(K[i+1][0]<x)i++;const g=k=>{const n=K.length-1;const w=Math.floor(k/n);return [K[((k%n)+n)%n][0]+w,K[((k%n)+n)%n][j]]};
  const [p0,p1,p2,p3]=[g(i-1),g(i),g(i+1),g(i+2)];const u=(x-p1[0])/(p2[0]-p1[0]);const h=p2[0]-p1[0];const m1=(p2[1]-p0[1])/(p2[0]-p0[0])*h,m2=(p3[1]-p1[1])/(p3[0]-p1[0])*h;
  return (2*u**3-3*u*u+1)*p1[1]+(u**3-2*u*u+u)*m1+(-2*u**3+3*u*u)*p2[1]+(u**3-u*u)*m2;};
 const add=(a,b)=>a.map((v,i)=>v+b[i]);const dir=(a,l,z=0)=>[Math.sin(a)*l,-Math.cos(a)*l,z];
 const by=.80+.045*Math.cos(4*Math.PI*(ph-.47));const P=[0,by,0];const lean=15*D;const C=[Math.sin(lean)*.36,by+Math.cos(lean)*.36,0];
 const HD=[C[0]+.10,C[1]+.44,0];const o={P,C,HD,hip:[],kn:[],an:[],to:[],sh:[],el:[],ha:[]};
 [0,.5].forEach((off,i)=>{const s=i?-1:1;const th=at(ph+off,1)*D,k=at(ph+off,2)*D;const hip=add(P,[0,-.03,.10*s]);const kn=add(hip,dir(th,.30));const sa=th-k;const an=add(kn,dir(sa,.29));
  const x=((ph+off)%1+1)%1;const plant=x<.32?1:0;const fa=(x<.32)?Math.PI/2+(x<.08?.25*(1-x/.08):0):sa+Math.PI/2-(x<.75?.45:-.05);
  const to=add(an,dir(fa,.2));o.hip.push(hip);o.kn.push(kn);o.an.push(an);o.to.push(to);
  const sw=(-46*Math.cos(2*Math.PI*(ph+off)+.15)-8)*D;const sh=add(C,[Math.sin(-s*.0),.02,.20*s]);sh[0]+=-.05*Math.cos(2*Math.PI*(ph+off));
  const el=add(sh,dir(sw,.215,.075*s));const fw=sw+(92+16*Math.cos(2*Math.PI*(ph+off)+Math.PI))*D;const ha=add(el,dir(fw,.205,-.055*s));o.sh.push(sh);o.el.push(el);o.ha.push(ha);});
 return o;}
// En alttaki ayak yerin altina inmesin: gerekirse butun vucut yukari alinir
const low=o=>Math.min(...o.an.map(a=>a[1]),...o.to.map(a=>a[1]+.012));const GROUND=low(pose(.2));
function posed(ph){const o=pose(ph),d=Math.max(0,GROUND-low(o));for(const k of ['P','C','HD'])o[k]=[o[k][0],o[k][1]+d,0];for(const k of ['hip','kn','an','to','sh','el','ha'])o[k]=o[k].map(v=>[v[0],v[1]+d,v[2]]);return o;}
(async()=>{const br=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await br.newPage();
 await p.setContent('<canvas id=c></canvas>');
 console.log(await p.evaluate(({frag,W,H})=>{const c=document.getElementById('c');c.width=W;c.height=H;const g=c.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});window.g=g;const pr=g.createProgram();let e='';for(const [t,s] of [[g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'],[g.FRAGMENT_SHADER,frag]]){const s1=g.createShader(t);g.shaderSource(s1,s);g.compileShader(s1);e+=g.getShaderInfoLog(s1)||'';g.attachShader(pr,s1);}g.linkProgram(pr);e+=g.getProgramInfoLog(pr)||'';g.useProgram(pr);window.pr=pr;const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const l=g.getAttribLocation(pr,'a');g.enableVertexAttribArray(l);g.vertexAttribPointer(l,2,g.FLOAT,false,0,0);g.viewport(0,0,W,H);return e||'ok';},{frag,W,H}));
 for(let i=0;i<N;i++){if(only&&!only.includes(i))continue;const o=posed(i/N);const u=await p.evaluate(({o,W,H,ph})=>{const L=n=>g.getUniformLocation(pr,n);g.uniform2f(L('R'),W,H);g.uniform1f(L('ph'),ph);for(const k of ['P','C','HD'])g.uniform3fv(L(k),o[k]);for(const k of ['hip','kn','an','to','sh','el','ha'])g.uniform3fv(L(k),o[k].flat());g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
   // parcali cizim: yazilim GL zaman asimina ugramasin
   g.enable(g.SCISSOR_TEST);for(let y=0;y<H;y+=20){g.scissor(0,y,W,20);g.drawArrays(g.TRIANGLES,0,3);g.finish();}return document.getElementById('c').toDataURL();},{o,W,H,ph:i/N*Math.PI*2});
  fs.writeFileSync(`${OUT}/k${String(i).padStart(2,'0')}.png`,Buffer.from(u.split(',')[1],'base64'));}
 await br.close();})();
