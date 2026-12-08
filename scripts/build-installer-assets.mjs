import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svgDir = join(root, "assets", "installer");
const bmpDir = join(root, "build");
mkdirSync(svgDir, { recursive: true });
mkdirSync(bmpDir, { recursive: true });

const FONT = {
  A:["010","101","111","101","101"], B:["110","101","110","101","110"], C:["011","100","100","100","011"],
  D:["110","101","101","101","110"], E:["111","100","110","100","111"], F:["111","100","110","100","100"],
  G:["011","100","101","101","011"], H:["101","101","111","101","101"], I:["111","010","010","010","111"],
  J:["001","001","001","101","010"], K:["101","101","110","101","101"], L:["100","100","100","100","111"],
  M:["101","111","111","101","101"], N:["101","111","111","111","101"], O:["010","101","101","101","010"],
  P:["110","101","110","100","100"], Q:["010","101","101","111","011"], R:["110","101","110","101","101"],
  S:["011","100","010","001","110"], T:["111","010","010","010","010"], U:["101","101","101","101","111"],
  V:["101","101","101","101","010"], W:["101","101","111","111","101"], X:["101","101","010","101","101"],
  Y:["101","101","010","010","010"], Z:["111","001","010","100","111"],
  0:["111","101","101","101","111"], 1:["010","110","010","010","111"], 2:["110","001","010","100","111"],
  3:["110","001","010","001","110"], 4:["101","101","111","001","001"], 5:["111","100","110","001","110"],
  6:["011","100","110","101","010"], 7:["111","001","010","010","010"], 8:["010","101","010","101","010"],
  9:["010","101","011","001","110"], ".":["000","000","000","000","010"], " ":["000","000","000","000","000"]
};

function image(w,h,bg) { const im={w,h,pix:Buffer.alloc(w*h*3),svg:[]}; rect(im,0,0,w,h,bg); return im; }
function set(im,x,y,c) {
  x=Math.floor(x); y=Math.floor(y);
  if(x<0||y<0||x>=im.w||y>=im.h) return;
  const p=(y*im.w+x)*3; im.pix[p]=c[0]; im.pix[p+1]=c[1]; im.pix[p+2]=c[2];
}
function hex(c) { return "#" + c.map(v=>v.toString(16).padStart(2,"0")).join(""); }
function rect(im,x,y,w,h,c) {
  x=Math.floor(x); y=Math.floor(y); w=Math.ceil(w); h=Math.ceil(h);
  im.svg.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+hex(c)+'"/>');
  for(let yy=y;yy<y+h;yy++) for(let xx=x;xx<x+w;xx++) set(im,xx,yy,c);
}
function poly(im,pts,c) {
  im.svg.push('<polygon points="'+pts.map(p=>p.join(",")).join(" ")+'" fill="'+hex(c)+'"/>');
  const minX=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[0]))));
  const maxX=Math.min(im.w-1,Math.ceil(Math.max(...pts.map(p=>p[0]))));
  const minY=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[1]))));
  const maxY=Math.min(im.h-1,Math.ceil(Math.max(...pts.map(p=>p[1]))));
  for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
    let inside=false;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
      const [xi,yi]=pts[i], [xj,yj]=pts[j];
      if(((yi>y+.5)!==(yj>y+.5)) && x+.5<((xj-xi)*(y+.5-yi))/((yj-yi)||1e-9)+xi) inside=!inside;
    }
    if(inside) set(im,x,y,c);
  }
}
function text(im,s,y,scale,c) {
  const width=s.length*4*scale-scale;
  let x=Math.round((im.w-width)/2);
  for(const ch of s) {
    const glyph=FONT[ch] || FONT[" "];
    for(let r=0;r<5;r++) for(let k=0;k<3;k++) {
      if(glyph[r][k]==="1") rect(im,x+k*scale,y+r*scale,scale,scale,c);
    }
    x+=4*scale;
  }
}
function block(im,x,y,n) {
  const h=n/2,d=n*.27;
  poly(im,[[x+h,y],[x+n,y+d],[x+h,y+2*d],[x,y+d]],[126,188,66]);
  poly(im,[[x,y+d],[x+h,y+2*d],[x+h,y+n],[x,y+n-d]],[112,75,42]);
  poly(im,[[x+h,y+2*d],[x+n,y+d],[x+n,y+n-d],[x+h,y+n]],[79,55,34]);
  poly(im,[[x+2,y+d+2],[x+h,y+2*d+2],[x+h,y+2*d+6],[x+2,y+d+6]],[76,132,39]);
  poly(im,[[x+h,y+2*d+2],[x+n-2,y+d+2],[x+n-2,y+d+6],[x+h,y+2*d+6]],[57,103,34]);
  rect(im,x+n*.32,y+n*.20,5,3,[164,218,98]);
  rect(im,x+n*.22,y+n*.54,4,3,[164,116,69]);
  rect(im,x+n*.68,y+n*.72,4,3,[45,35,25]);
}
function sidebar(uninstall=false) {
  const im=image(164,314,[26,43,24]);
  rect(im,0,0,164,152,[107,171,202]);
  rect(im,12,35,35,7,[227,239,213]); rect(im,21,28,21,7,[227,239,213]); rect(im,40,35,17,7,[227,239,213]);
  rect(im,103,57,38,7,[239,244,218]); rect(im,111,50,23,7,[239,244,218]); rect(im,124,14,22,22,[255,219,111]);
  poly(im,[[0,122],[35,92],[68,119],[100,88],[164,126],[164,169],[0,169]],[75,133,67]);
  poly(im,[[0,144],[47,117],[86,145],[124,112],[164,140],[164,180],[0,180]],[91,153,67]);
  rect(im,20,104,8,33,[111,72,42]); rect(im,8,83,31,25,[55,123,52]); rect(im,14,73,21,15,[70,145,58]); rect(im,4,92,12,16,[62,132,54]);
  rect(im,131,112,8,29,[104,69,39]); rect(im,120,91,31,24,[54,117,49]); rect(im,126,81,20,16,[69,139,56]);
  poly(im,[[55,113],[86,94],[119,113],[119,153],[55,153]],[138,91,49]);
  poly(im,[[49,114],[86,91],[125,114],[118,120],[86,102],[56,120]],[82,132,48]);
  rect(im,65,123,12,30,[64,91,55]); rect(im,95,120,13,13,[179,205,130]); rect(im,98,123,7,7,[129,173,116]);
  rect(im,0,153,164,13,[82,139,49]); rect(im,0,166,164,148,[112,75,43]); rect(im,0,153,164,4,[144,196,74]);
  for(let y=176;y<314;y+=28) for(let x=(y%56===0?0:14);x<164;x+=39) { rect(im,x,y,10,5,[133,91,53]); rect(im,x+20,y+11,7,4,[83,54,34]); }
  rect(im,7,183,150,108,[29,42,24]); rect(im,10,186,144,102,[70,100,43]); rect(im,12,188,140,98,[30,46,25]); rect(im,12,188,140,3,[164,212,92]);
  block(im,67,16,30);
  text(im,"ZENTRIXPAD",202,2,[238,247,218]);
  text(im,uninstall?"UNINSTALLER":"OVERWORLD",222,1,[184,230,127]);
  text(im,uninstall?"SEE YOU AGAIN":"JAVA LAUNCHER",237,1,[210,226,194]);
  rect(im,41,252,82,1,[105,142,67]);
  text(im,uninstall?"THANKS FOR PLAYING":"VERSION 2.0.0",261,1,[247,204,101]);
  text(im,uninstall?"UNTIL NEXT TIME":"BUILD YOUR WORLD",298,1,[214,232,196]);
  return im;
}
function header() {
  const im=image(150,57,[29,43,25]);
  rect(im,0,0,150,5,[112,167,61]); rect(im,0,52,150,5,[17,29,14]); rect(im,0,5,150,47,[38,57,30]);
  for(let x=0;x<150;x+=12) rect(im,x,8,1,40,[45,65,34]);
  block(im,8,8,41);
  text(im,"ZENTRIXPAD",12,2,[242,247,224]);
  text(im,"OVERWORLD 2.0.0",34,1,[188,231,132]);
  rect(im,55,48,85,2,[91,133,54]);
  return im;
}
function bmp(im) {
  const row=Math.ceil(im.w*3/4)*4, size=row*im.h, b=Buffer.alloc(54+size);
  b.write("BM",0); b.writeUInt32LE(b.length,2); b.writeUInt32LE(54,10); b.writeUInt32LE(40,14);
  b.writeInt32LE(im.w,18); b.writeInt32LE(im.h,22); b.writeUInt16LE(1,26); b.writeUInt16LE(24,28);
  b.writeUInt32LE(size,34); b.writeInt32LE(2835,38); b.writeInt32LE(2835,42);
  for(let y=0;y<im.h;y++) for(let x=0;x<im.w;x++) {
    const s=(y*im.w+x)*3, d=54+(im.h-1-y)*row+x*3;
    b[d]=im.pix[s+2]; b[d+1]=im.pix[s+1]; b[d+2]=im.pix[s];
  }
  if(b.readUInt16LE(28)!==24 || b.readUInt32LE(2)!==b.length) throw new Error("Invalid NSIS BMP generated");
  return b;
}
function svg(im,label) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+im.w+'" height="'+im.h+'" viewBox="0 0 '+im.w+' '+im.h+'" role="img" aria-label="'+label+'" shape-rendering="crispEdges">\n'+im.svg.join("\n")+'\n</svg>\n';
}
const items=[
  {name:"installerHeader",im:header(),label:"ZentrixPad Overworld installer header"},
  {name:"installerSidebar",im:sidebar(false),label:"ZentrixPad Minecraft Overworld installer sidebar"},
  {name:"uninstallerSidebar",im:sidebar(true),label:"ZentrixPad Minecraft Overworld uninstaller sidebar"}
];
for(const item of items) {
  const b=bmp(item.im), s=svg(item.im,item.label);
  writeFileSync(join(svgDir,item.name+".svg"),s,"utf8");
  writeFileSync(join(bmpDir,item.name+".bmp"),b);
  console.log("Generated "+item.name+": "+item.im.w+"x"+item.im.h+", 24-bit BMP + SVG source");
}
