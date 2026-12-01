// Rebalancing engine: pure functions shared by the browser page and the API routes.
// No DOM, no storage, no Claude runtime. Works in Node 18+ and modern browsers.
export const LOCS=[{n:'Dallas DC',c:'DAL',dc:1,p:'b',lat:32.9,lon:-96.9},{n:'Atlanta',c:'ATL',p:'r',lat:33.75,lon:-84.39},{n:'Chicago',c:'CHI',p:'t',lat:41.88,lon:-87.63},{n:'Allentown',c:'ABE',p:'b',lat:40.6,lon:-75.47},{n:'Denver',c:'DEN',p:'t',lat:39.74,lon:-104.99},{n:'Ontario CA',c:'ONT',p:'b',lat:34.06,lon:-117.65}];
export const SKU0=[['A-1001','Cordless drill 18V',6],['A-1002','LED bulb 4-pack',24],['A-1003','Garden hose 50 ft',8],['A-1004','Paint roller kit',12],['A-1005','Extension cord 25 ft',12],['A-1006','Smoke detector',12],['A-1007','Work gloves, pair',48],['A-1008','Duct tape 3-pack',36],['A-1009','Air filter 20×25',12],['A-1010','Shop vac 5 gal',2]];
export const DEF={target:4,minq:24,round:'case',cpp:40,margin:14,fixed:60,rank:'cost'};
export const fmt=n=>Math.round(n).toLocaleString('en-US');
export const money=n=>'$'+Math.round(n).toLocaleString('en-US');
export const money2=n=>'$'+(+n).toFixed(2);
export const wk=(p,wd)=>wd>0?(p/wd).toFixed(1):'∞';

export function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function miles(a,b){const R=3959,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
export function gen(seed){
  const R=rng(seed),rnd=(a,b)=>a+R()*(b-a);
  const skus=SKU0.map(([id,n,cs])=>({id,n,cs}));
  const grid=skus.map(s=>{
    const base=rnd(25,180)*(s.cs>=24?1.8:s.cs<=2?.4:1);
    const idx=[1,2,3,4,5];for(let i=idx.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}const roles=Array(6).fill('ok');
    if(R()<.7)roles[0]='over';else roles[idx.pop()]='over';
    roles[idx.pop()]='short';if(R()<.6)roles[idx.pop()]='short';if(R()<.45)roles[idx.pop()]='over';
    if(R()<.15)roles.forEach((x,k)=>{if(x==='over')roles[k]='ok'});
    return LOCS.map((L,j)=>{
      const wd=Math.max(3,Math.round(base*(L.dc?rnd(.35,.6):rnd(.6,1.4))));
      const ss=Math.round(wd*rnd(1.5,2.5)),max=Math.round(wd*rnd(7,9));
      const cov=roles[j]==='over'?rnd(10,16):roles[j]==='short'?rnd(.2,1.3):rnd(3,6.5);
      const pos=Math.round(wd*cov),it=R()<.35?Math.round(pos*rnd(.1,.3)):0;
      return{oh:pos-it,it,wd,ss,max};
    });
  });
  const lanes=LOCS.map((a,i)=>LOCS.map((b,j)=>{if(i===j)return{cost:0,lt:0};const d=miles(a,b);return{cost:+((.15+d*.00042)*(a.dc||b.dc?.85:1)*rnd(.9,1.1)).toFixed(2),lt:Math.max(1,Math.round(1+d/450+rnd(0,1)))}}));
  return{seed,skus,grid,lanes};
}

export function compute(st){
  const S=st.S,{grid,lanes,skus}=st,T=+S.target||0,H=T;
  const unit=s=>S.round==='case'?Math.max(1,skus[s].cs):S.round==='pallet'?Math.max(1,skus[s].cs*S.cpp):1;
  const floorOf=c=>Math.max(Math.ceil(T*c.wd),c.ss);
  const pos=grid.map(r=>r.map(c=>c.oh+c.it)),aft=pos.map(r=>r.slice());
  const donors=grid.map((r,s)=>r.map((c,l)=>pos[s][l]>c.max?{l,avail:Math.max(0,Math.min(c.oh,pos[s][l]-floorOf(c)))}:null).filter(Boolean));
  const recv=[];grid.forEach((r,s)=>r.forEach((c,l)=>{if(pos[s][l]<c.ss)recv.push({s,l,short:c.ss-pos[s][l]})}));
  recv.sort((a,b)=>b.short-a.short);
  const lost=(P,wd,lt,q)=>{const w=lt/7;if(w>=H)return Math.max(0,wd*H-P);const pre=wd*w;return Math.max(0,pre-P)+Math.max(0,wd*(H-w)-Math.max(0,P-pre)-q)};
  const rk=to=>S.rank==='lt'?(a,b)=>lanes[a.l][to].lt-lanes[b.l][to].lt||lanes[a.l][to].cost-lanes[b.l][to].cost:(a,b)=>lanes[a.l][to].cost-lanes[b.l][to].cost||lanes[a.l][to].lt-lanes[b.l][to].lt;
  const tr=[],sk=[];
  for(const r of recv){
    const c=grid[r.s][r.l],u=unit(r.s),goal=Math.min(c.max,floorOf(c));let why=null,g=0;
    while(g++<20){
      const need=goal-aft[r.s][r.l];if(need<=0){why=null;break}
      const cands=donors[r.s].filter(d=>d.avail>0&&d.l!==r.l).sort(rk(r.l));
      if(!cands.length){why=tr.some(t=>t.s===r.s&&t.to===r.l)?'Donors ran out of surplus for this SKU':'No location holds surplus of this SKU above its max';break}
      let ok=false,first=null;
      for(let i=0;i<cands.length;i++){
        const d=cands[i],ln=lanes[d.l][r.l],room=c.max-aft[r.s][r.l],P=aft[r.s][r.l];
        const up=Math.ceil(need/u)*u;let q=(up<=d.avail&&up<=room)?up:Math.floor(Math.min(need,d.avail)/u)*u;
        if(q<S.minq){const qm=Math.ceil(S.minq/u)*u;if(qm<=d.avail&&qm<=room)q=qm}
        if(q<=0||q<S.minq){first??=`Best lane from ${LOCS[d.l].n} could ship only ${fmt(q)} units after rounding, under the ${fmt(S.minq)}-unit minimum`;continue}
        const avoid=lost(P,c.wd,ln.lt,0)-lost(P,c.wd,ln.lt,q),cost=q*ln.cost+S.fixed,val=avoid*S.margin;
        if(cost>val){first??=`Cheapest option (${fmt(q)} u from ${LOCS[d.l].n}) costs ${money(cost)} vs ${money(val)} of stockouts avoided`;continue}
        const dp=pos[r.s][d.l],dc=grid[r.s][d.l];
        const lane=i===0?(S.rank==='lt'?'Fastest':'Cheapest')+' lane with surplus':'Better lanes were short or uneconomic';
        tr.push({s:r.s,from:d.l,to:r.l,q,uc:ln.cost,cost,lt:ln.lt,avoid,val,
          why:`${LOCS[r.l].n} at ${wk(P,c.wd)} wks ${P<c.ss?`vs ${wk(c.ss,c.wd)} wks safety stock`:`(above safety stock, topping up to ${S.target}-wk target)`}; ${LOCS[d.l].n} over max at ${wk(dp,dc.wd)} wks. ${lane}. Avoids ~${fmt(avoid)} lost units (${money(val)}).`});
        aft[r.s][r.l]+=q;aft[r.s][d.l]-=q;d.avail-=q;ok=true;break;
      }
      if(!ok){why=first;break}
    }
    if(aft[r.s][r.l]<c.ss)sk.push({s:r.s,l:r.l,p:aft[r.s][r.l],why:why||'Rounding left it just under safety stock'});
  }
  return{pos,aft,tr,sk};
}
export const stat=(p,c)=>p<c.ss?'r':p>c.max?'a':'g';

export function toCSV(st,res){const q=v=>{const s=String(v);return/[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const h=['SKU','Description','From','To','Quantity','Cost per unit','Transfer cost','Lead time (days)','Units of stockout avoided','Margin protected','Reason'];
  return[h,...res.tr.map(t=>[st.skus[t.s].id,st.skus[t.s].n,LOCS[t.from].n,LOCS[t.to].n,t.q,t.uc.toFixed(2),t.cost.toFixed(2),t.lt,Math.round(t.avoid),Math.round(t.val),t.why])].map(r=>r.map(q).join(',')).join('\n')}

// Validates a state object sent from a client before it is computed on the server.
export function validateState(st){
  const isN=v=>typeof v==='number'&&isFinite(v)&&v>=0;
  if(!st||typeof st!=='object')return'Body must be a JSON object with skus, grid, lanes and S';
  const{skus,grid,lanes,S}=st;
  if(!Array.isArray(skus)||!skus.length||skus.length>500)return'skus must be an array of 1 to 500 items';
  for(const k of skus)if(!k||typeof k.id!=='string'||typeof k.n!=='string'||!isN(k.cs)||k.cs<1)return'Each sku needs id, n (description) and cs (case pack >= 1)';
  if(!Array.isArray(grid)||grid.length!==skus.length)return'grid must have one row per sku';
  for(const r of grid){if(!Array.isArray(r)||r.length!==LOCS.length)return`Each grid row must have ${LOCS.length} locations`;
    for(const c of r)if(!c||!['oh','it','wd','ss','max'].every(f=>isN(c[f])))return'Each grid cell needs non-negative numbers oh, it, wd, ss, max'}
  if(!Array.isArray(lanes)||lanes.length!==LOCS.length||lanes.some(r=>!Array.isArray(r)||r.length!==LOCS.length||r.some(x=>!x||!isN(x.cost)||!isN(x.lt))))return`lanes must be a ${LOCS.length}x${LOCS.length} matrix of {cost, lt}`;
  if(!S||typeof S!=='object')return'S (settings) is required';
  for(const k of['target','minq','cpp','margin','fixed'])if(!isN(S[k]))return`S.${k} must be a non-negative number`;
  if(!['each','case','pallet'].includes(S.round))return"S.round must be 'each', 'case' or 'pallet'";
  if(!['cost','lt'].includes(S.rank))return"S.rank must be 'cost' or 'lt'";
  return null;
}
