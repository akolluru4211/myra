import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { join } from "node:path";

function xml(value:string) {
  return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

export async function certificate(name:string, award:"winner"|"participation", id:string, submitted=false) {
  const won=award==="winner";
  const chars=Array.from(name.trim());
  const mid=Math.ceil(chars.length/2);
  const lines=chars.length>34 ? [chars.slice(0,mid).join(""),chars.slice(mid).join("")] : [name];
  const logo=readFileSync(join(process.cwd(),"src/lib/edthon-logo.png")).toString("base64");
  const svg=`<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="1500" height="1000" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="gold"><stop stop-color="#c09542"/><stop offset=".5" stop-color="#ffe6a8"/><stop offset="1" stop-color="#c09542"/></linearGradient></defs>
    <rect width="1500" height="1000" fill="#000000"/>
    <path stroke="url(#gold)" fill="none" stroke-width="3" d="M36 36H1464V964H36Z M49 49H1451V951H49Z"/>
    <g fill="#eaca82" font-family="Noto Sans" text-anchor="middle">
      <text x="110" y="139" text-anchor="start" font-size="30" letter-spacing="5">EDWORLD CO.</text>
      <text x="1390" y="139" text-anchor="end" font-size="30" letter-spacing="5">EDTHON / 2027</text>
      <image x="680" y="58" width="140" height="140" xlink:href="data:image/png;base64,${logo}"/>
      <text x="750" y="250" font-size="26" letter-spacing="9">${won?"CERTIFICATE OF ACHIEVEMENT":"CERTIFICATE OF"}</text>
      <text x="750" y="375" fill="url(#gold)" font-size="115" letter-spacing="5">${won?"WINNER":"PARTICIPATION"}</text>
      <text x="750" y="455" font-size="29">Presented to</text>
      ${lines.map((line,i)=>'<text x="750" y="'+(lines.length===1?580:535+65*i)+'" font-size="'+Math.min(84,Math.floor(1200/Math.max(1,Array.from(line).length)))+'" fill="#ffe8b3">'+xml(line)+'</text>').join("")}
      <path stroke="#b38b44" d="M280 640H1220"/>
      <text x="750" y="715" font-size="33">${won?"For a winning project at EdThon 2027":submitted?"For submitting a final project at EdThon 2027":"For participating in the EdThon 2027 presentation round"}</text>
      <text x="750" y="770" font-size="27">24-hour online hackathon   ·   23–24 January 2027</text>
      <text x="110" y="891" text-anchor="start" font-size="23">EdWorld Co.   /   Organising team</text>
      <text x="1390" y="891" text-anchor="end" font-size="21">Certificate ID   ${xml(id)}</text>
    </g></svg>`;
  const font=createRequire(join(process.cwd(),"package.json")).resolve("next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf");
  // Refuse to issue a blank certificate when the font is missing.
  if (!readFileSync(font).length) throw new Error("Empty certificate font");
  return new Resvg(svg,{font:{fontFiles:[font],loadSystemFonts:false}}).render().asPng();
}
