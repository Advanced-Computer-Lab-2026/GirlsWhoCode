// Visual projection of the existing room grid onto the original painted scene.
// All coordinates stored/sent to the server remain logical tile coordinates.
export const paintedRoom = layout => layout?.id === 'student-room' && layout.width === 10 && layout.height === 8;
export const roomViewRows = (layout, band) => paintedRoom(layout) ? layout.width * 5 / 8 : (layout?.height ?? 0) + band;
const H = 25 / 4;
const top = 3.50;
const step = (H - top - .20) / 6;
const edge = y => 1.65 - (y - 1) * .22;
export function roomProject(x, y) {
    const left = edge(y);
    return { x: left + (x - 1) * (10 - 2 * left) / 8, y: top + (y - 1) * step };
}
export function roomUnproject(px, py) {
    const y = (py - top) / step + 1;
    const left = edge(y);
    return { fx: 1 + (px - left) * 8 / (10 - 2 * left), fy: y };
}
export function roomFootprint(x,y,w,h) {
    return [roomProject(x,y),roomProject(x+w,y),roomProject(x+w,y+h),roomProject(x,y+h)];
}
const PAINTED_ITEMS = new Set(['bookshelf-tall','lamp-reading','plant-potted','cat-tree','rug-round','desk-study']);
export const roomArtKey = (item,p) => PAINTED_ITEMS.has(item.id) ? `painted-furniture-${item.id}` : `furniture-${item.id}${p.rotation===90?'-r90':''}`;
export const roomCatScale = y => .63 + Math.max(0,Math.min(6,y))*.035;
export function roomCatHit(cat,px,py) {
    const y=cat.drawY??cat.y;const at=roomProject((cat.drawX??cat.x)+.5,y+.92);const scale=roomCatScale(y);
    return Math.abs(px-at.x)<.9*scale && py>=at.y-1.7*scale && py<=at.y+.12;
}
export function roomArtRect(item,p,art) {
    const w = p.rotation === 90 ? item.footprint.h : item.footprint.w;
    const h = p.rotation === 90 ? item.footprint.w : item.footprint.h;
    const a=roomProject(p.x,p.y+h), b=roomProject(p.x+w,p.y+h);
    // Scale tall household objects visually around the same floor anchor;
    // physical placement and collision remain the server's tile footprint.
    const visualScale = { 'chair-cushion': 1.55, 'wardrobe': 1.35, 'desk-study': 1.10, 'bookshelf-tall': 1.65, 'lamp-reading': .64, 'plant-potted': .88, 'cat-tree': 1.20, 'rug-round': 1.65, 'bed-cozy': 1.08 }[item.id] ?? 1;
    const center = (a.x+b.x)/2;
    const width = Math.min((b.x-a.x)*visualScale/(item.id==='cat-tree'&&p.rotation===90?2:item.id==='desk-study'&&p.rotation===90?.5:1), 2*center, 2*(10-center));
    const height=art && PAINTED_ITEMS.has(item.id) ? width*art.naturalHeight/art.naturalWidth : item.layer==='floor' ? Math.max(.2,b.y-roomProject(p.x,p.y).y) : art ? width*art.naturalHeight/art.naturalWidth : width;
    return {x:center-width/2,y:a.y-height,w:width,h:height};
}
const VISIBLE_BOUNDS={"furniture-cat-tree":[0.0703,0.2031,0.9297,0.9844],"furniture-plant-potted-r90":[0.0,0.0,1.0,1.0],"furniture-bed-cozy":[0.0,0.3789,1.0,1.0],"furniture-desk-study":[0.0,0.0,1.0,1.0],"furniture-plant-potted":[0.0,0.0,1.0,1.0],"furniture-bookshelf-tall-r90":[0.0625,0.03,0.9375,0.9828],"furniture-desk-study-r90":[0.0,0.707,1.0,1.0],"furniture-cat-tree-r90":[0.3945,0.2031,0.6055,0.9844],"furniture-lamp-reading":[0.0391,0.0,0.9609,0.9356],"furniture-chair-cushion-r90":[0.0,0.0859,1.0,1.0],"furniture-lamp-reading-r90":[0.0391,0.0,0.9609,0.9356],"furniture-bed-cozy-r90":[0.0,0.3789,1.0,1.0],"furniture-chair-cushion":[0.0,0.0859,1.0,1.0],"furniture-rug-round-r90":[0.0,0.543,1.0,1.0],"furniture-bookshelf-tall":[0.0625,0.03,0.9375,0.9828],"furniture-rug-round":[0.0,0.543,1.0,1.0],"furniture-wardrobe":[0.0,0.0,1.0,0.9942],"furniture-toy-basket":[0.0,0.0,1.0,1.0],"furniture-toy-basket-r90":[0.0,0.0,1.0,1.0],"furniture-feeding-station-r90":[0.0,0.3281,1.0,0.9922],"furniture-wardrobe-r90":[0.0,0.0,1.0,0.9942],"furniture-feeding-station":[0.0,0.3281,1.0,0.9922]};
export function roomArtHit(room,byId,px,py,imageFor) {
    const objects=room.items.filter(p=>byId.get(p.itemId)?.layer!=='floor').sort((a,b)=>{
        const end=p=>p.y+(p.rotation===90?byId.get(p.itemId)?.footprint.w:byId.get(p.itemId)?.footprint.h);
        return end(b)-end(a);
    });
    return objects.find(p=>{
        const item=byId.get(p.itemId); if(!item)return false;
        const img=imageFor(roomArtKey(item,p));
        if(!img)return false;
        const r=roomArtRect(item,p,img);
        const b=VISIBLE_BOUNDS[roomArtKey(item,p)]??[0,0,1,1];
        return px>=r.x+r.w*b[0] && px<=r.x+r.w*b[2] && py>=r.y+r.h*b[1] && py<=r.y+r.h*b[3];
    })??null;
}
