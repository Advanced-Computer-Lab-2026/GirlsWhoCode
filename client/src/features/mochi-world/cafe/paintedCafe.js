// The painting is fixed architecture/furniture; the 24 seat coordinates and six table IDs remain authoritative.
const IDS=['general-1','general-2','flex-1','flex-2','flex-3','flex-4'];
const EXPECTED=['####################','#..................#','#.TT....TT....TT...#','#..................#','#..................#','#.TT....TT....TT...#','#..................#','#..................#','#.....CCCCCC.......#','#..................#','#########..#########'];
export function paintedCafe(map){
    return map?.id==='study-cafe' && map.tiles?.length===11 && map.tiles.every((row,i)=>row===EXPECTED[i]) && map.tables?.length===6 && IDS.every((id,i)=>{
        const t=map.tables.find(t=>t.id===id);const x=2+6*Math.floor(i/2),y=2+3*(i%2);
        return t?.tiles?.length===2&&t.tiles.every(p=>p.y===y&&(p.x===x||p.x===x+1))&&t.seats?.length===4&&t.seats.every(p=>(p.x===x||p.x===x+1)&&(p.y===y-1||p.y===y+1));
    });
}
export const cafeViewRows=(map,band)=>paintedCafe(map)?20*9/16:(map?.tiles?.length??0)+band;
const X=[0,1,2,3,5,8,9,11,14,15,17,19];
const BACK=[.10,.17,.222,.326,.37,.457,.558,.62,.70,.80,.87,.97];
const FRONT=[.07,.115,.155,.277,.34,.454,.575,.65,.76,.88,.92,.98];
const Y=[0,1,2,3,4,5,6,7,8,9,10];
const SCREEN_Y=[.29,.392,.425,.485,.625,.68,.77,.84,.88,.935,.98];
function lerp(xs,ys,v){let i=xs.findIndex(n=>n>=v);if(i<=0)i=i===0?1:xs.length-1;const a=i-1;return ys[a]+(ys[i]-ys[a])*(v-xs[a])/(xs[i]-xs[a]);}
export function cafeProject(x,y){const t=Math.max(0,Math.min(1,(y-2)/3));return {x:lerp(X,BACK.map((v,i)=>v*(1-t)+FRONT[i]*t),x),y:lerp(Y,SCREEN_Y,y)};}
export function cafeTableRect(table){const tx=Math.min(...table.tiles.map(p=>p.x)),ty=table.tiles[0].y;const a=cafeProject(tx,ty-1),b=cafeProject(tx+1,ty+1);return {x:a.x-.038,y:a.y-.042,w:b.x-a.x+.076,h:b.y-a.y+.068};}
export function cafePick(map,u,v){
    const table=map.tables.find(t=>{const r=cafeTableRect(t);return u>=r.x&&u<=r.x+r.w&&v>=r.y&&v<=r.y+r.h;});
    if(table)return table.tiles[0];
    let best={x:-1,y:-1},d=Infinity;
    if(v<.30||v>.99)return best;
    map.tiles.forEach((row,y)=>[...row].forEach((ch,x)=>{if(!map.legend[ch]?.walkable)return;const p=cafeProject(x,y);const dist=(p.x-u)**2+((p.y-v)*9/16)**2;if(dist<d){d=dist;best={x,y};}}));
    return best;
}
