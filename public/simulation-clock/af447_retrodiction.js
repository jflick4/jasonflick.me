// Partial retrodiction of the AF447 Bayesian search with the clock's null-update rule.
// Grid: 1 NM cells, x = NM east of LKP, y = NM north of LKP. LKP 2.98N 30.59W.
const LKP={lat:2.98,lon:-30.59},R=40;
const toXY=(lat,lon)=>({x:(lon-LKP.lon)*60*Math.cos(3*Math.PI/180),y:(lat-LKP.lat)*60});
const wreck=toXY(3+3/60+57/3600,-(30+33/60+42/3600));          // 3°03'57"N 30°33'42"W (crash-site coordinate as listed on Wikipedia)
const cells=[];for(let x=-R;x<R;x++)for(let y=-R;y<R;y++){const cx=x+.5,cy=y+.5;if(cx*cx+cy*cy<=R*R)cells.push({cx,cy})}
// Prior: Stone et al. 2014 eq. 3.1 uses 0.35 D1 + 0.35 D2 + 0.30 D3. D3 (reverse drift of bodies) needs ocean-current data we don't have,
// so we renormalize to 0.5 D1 (uniform in circle) + 0.5 D2 (circular normal, sigma 8 NM, truncated at 40 NM).
function prior(){let s1=0,s2=0;for(const c of cells){c.d1=1;c.d2=Math.exp(-(c.cx*c.cx+c.cy*c.cy)/(2*64));s1+=c.d1;s2+=c.d2}for(const c of cells)c.p=.5*c.d1/s1+.5*c.d2/s2}
// The clock's null-search update, applied cell by cell: p_i <- p_i(1-d_i) / (1 - sum_j p_j d_j)
function nullSearch(pod){let tot=0;for(const c of cells){c.p*=1-pod(c);tot+=c.p}for(const c of cells)c.p/=tot}
// 2009 pinger search: towed-pinger-locator lines between 3°00'N and 3°30'N from 30°41'W to 30°22'W (Metron Table 1), plus lines near 3°41'-3°50'N.
// Line spacing is not given in text; treated as full coverage of those boxes. POD 0.9 if beacons work.
const boxPinger1={x0:toXY(3,-(30+41.36/60)).x,x1:toXY(3,-(30+22.86/60)).x,y0:toXY(3,0).y,y1:toXY(3.5,0).y};
const boxPinger2={x0:toXY(3,-(30+50/60)).x,x1:toXY(3,-(30+10/60)).x,y0:toXY(3+41/60,0).y,y1:toXY(3+50/60,0).y};
const inBox=(c,b)=>c.cx>=b.x0&&c.cx<=b.x1&&c.cy>=b.y0&&c.cy<=b.y1;
// Aug 2009 side-scan: three cells in a row S/SE of LKP, 19-36 NM away (exact cells only in a figure). Approximated as y in [-36,-19], x in [-6,14].
const boxSonar09={x0:-6,x1:14,y0:-36,y1:-19};
// 2010 (Phase III): ~6300 km² (~1840 NM²) "mostly to the north and north-west" of LKP plus a small SW area (exact areas only in a figure).
// Approximated as cells north of y=12 and west of x=8, plus a 10x10 NM SW box. POD 0.9.
const Y10=+(process.env.Y10||12),X10=+(process.env.X10||8);const in2010=c=>(c.cy>Y10&&c.cx<X10)||(c.cx>-25&&c.cx<-15&&c.cy>-20&&c.cy<-10);
function run(beaconPOD){prior();
  nullSearch(c=>inBox(c,boxPinger1)||inBox(c,boxPinger2)?0.9*beaconPOD:0);
  nullSearch(c=>inBox(c,boxSonar09)?0.9:0);
  nullSearch(c=>in2010(c)?0.9:0);
  return cells.map(c=>c.p);}
function report(label,ps){const w=cells.findIndex(c=>Math.abs(c.cx-wreck.x)<=.5&&Math.abs(c.cy-wreck.y)<=.5);const pw=ps[w];
  const sorted=ps.slice().sort((a,b)=>b-a);const rank=sorted.findIndex(v=>v<=pw)+1;let above=0;for(const v of ps)if(v>pw)above+=v;
  const area2010=cells.filter(in2010).length;
  console.log(label.padEnd(34),"wreck cell rank",String(rank).padStart(4),"of",ps.length,"(top",(rank/ps.length*100).toFixed(1)+"%)","prob mass ranked above it",(above*100).toFixed(1)+"%","cell p x uniform",(pw*ps.length).toFixed(1));}
console.log("wreck at",wreck.x.toFixed(1),"NM east,",wreck.y.toFixed(1),"NM north of LKP; 2010 area modelled",cells.filter(in2010).length,"NM²");
console.log("Uniform in circle: every cell ties, so on average half the circle is searched before the wreck");
prior();report("Prior only (0.5 D1 + 0.5 D2)",cells.map(c=>c.p));
report("Posterior, beacons assumed working",run(0.77));
report("Posterior, beacons failed",run(0));
