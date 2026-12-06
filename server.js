const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const PORT=Number(process.env.PORT||3000);
let q=[],tick={bid:0,ask:0,t:0},bars=[],account=null,liveDirection=null,seenEvents=new Set();
const giftLots={rose:.01,"gül":.01,"finger heart":.02,"parmak kalp":.02,"heart me":.02,donut:.05,panda:.1,"lion":.5,aslan:.5,universe:1,evren:1};
function giftKey(name){return String(name||"").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
function enqueueGift(name,eventId){const key=String(eventId||"");if(key&&seenEvents.has(key))return false;if(key){seenEvents.add(key);if(seenEvents.size>5000)seenEvents.delete(seenEvents.values().next().value)}const lot=giftLots[giftKey(name)];if(!lot||!liveDirection)return false;const id="gift"+Date.now().toString(36);q.push(`open|${id}|${liveDirection}|${lot}`);return true}
function body(req,cb){let b="";req.on("data",d=>{b+=d;if(b.length>2e6)req.destroy()});req.on("end",()=>cb(b))}
function json(res,o){res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(o))}
http.createServer((req,res)=>{
  const u=req.url.split("?")[0];
  if(req.method==="GET"&&u==="/tiktokMh1Fmf7cKlBFTDhywAlxusakX0pNooos.txt"){res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8"});return res.end("tiktok-developers-site-verification=Mh1Fmf7cKlBFTDhywAlxusakX0pNooos")}
  if(req.method==="GET"&&u==="/terms"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(`<!doctype html><meta charset="utf-8"><title>Terms of Service - MT5 Live Gifts</title><h1>Terms of Service</h1><p>MT5 Live Gifts is a demonstration service connecting TikTok LIVE gift events to a MetaTrader 5 demo account. It is not financial advice and does not support real-money trading.</p><p>Use of the service is at your own risk. No guarantee of availability or trading results is provided.</p>`)}
  if(req.method==="GET"&&u==="/privacy"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(`<!doctype html><meta charset="utf-8"><title>Privacy Policy - MT5 Live Gifts</title><h1>Privacy Policy</h1><p>MT5 Live Gifts processes only the information required to operate the demo integration, including TikTok event identifiers and trading-demo status.</p><p>We do not sell personal information. Data is retained only as needed to provide and secure the service.</p>`)}
  if(req.method==="GET"&&(u==="/"||u==="/index.html")){
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
    return res.end(fs.readFileSync(path.join(__dirname,"mt5-sim.html")));
  }
  if(req.method==="POST"&&u==="/event"){
    return body(req,b=>{
      try{
        const e=JSON.parse(b),id=String(e.id||"");
        if(e.type==="command"&&(e.command==="buy"||e.command==="sell")){liveDirection=e.command;res.end("direction-set");return;}
        if(!/^[a-z0-9]{1,20}$/.test(id))throw 0;
        if(e.type==="open"&&(e.side==="buy"||e.side==="sell")&&e.lot>0&&e.lot<=100)q.push(`open|${id}|${e.side}|${e.lot}`);
        else if(e.type==="close"){res.end("close-disabled");return;}
        else throw 0;
        console.log("->",q[q.length-1]);
      }catch(x){}
      res.end("ok");
    });
  }
  if(req.method==="POST"&&u==="/tiktok/webhook"){
    return body(req,b=>{try{
      const secret=process.env.TIKTOK_CLIENT_SECRET||"",sig=String(req.headers["tiktok-signature"]||""),m=/\bt=(\d+),s=([a-f0-9]+)\b/i.exec(sig);
      if(!secret||!m||Math.abs(Date.now()/1000-Number(m[1]))>300){res.writeHead(401);return res.end("invalid-signature")}
      const expected=crypto.createHmac("sha256",secret).update(m[1]+"."+b).digest("hex");if(!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(m[2].toLowerCase()))){res.writeHead(401);return res.end("invalid-signature")}
      const e=JSON.parse(b),content=typeof e.content==="string"?JSON.parse(e.content||"{}"):e.content||e,type=String(e.event||e.type||content.type||"").toLowerCase();
      if(type.includes("comment")&&/^(buy|sell)$/i.test(String(content.comment||content.text||"")))liveDirection=String(content.comment||content.text).toLowerCase();
      else if(type.includes("gift"))enqueueGift(content.giftName||content.gift||content.name,content.eventId||content.id||e.create_time);
    }catch(_){}res.end("ok")});
  }
  if(req.method==="POST"&&u==="/sync"){
    return body(req,b=>{
      try{
        const d=JSON.parse(b);
        if(d.bid>0&&d.ask>0)tick={bid:+d.bid,ask:+d.ask,t:+d.t};
        if(d.account){account={...(account||{}),...d.account,positions:Array.isArray(d.positions)?d.positions:(account?.positions||[]),history:Array.isArray(d.history)?d.history:(account?.history||[]),connected:true,updatedAt:Date.now()};} else if(d.bid>0&&d.ask>0){account={...(account||{}),connected:true,updatedAt:Date.now(),positions:account?.positions||[],history:account?.history||[]};}
      }catch(err){console.error("sync parse failed",err.message,b.slice(0,240));const p=b.split("|"),bid=+p[0],ask=+p[1],t=+p[2];if(bid>0&&ask>0)tick={bid,ask,t}}
      const out=q.join("\n");q=[];res.end(out);
    });
  }
  if(req.method==="POST"&&u==="/bars"){
    return body(req,b=>{
      const a=[];
      for(const l of b.split("\n")){const p=l.trim().split("|").map(Number);if(p.length>=5&&p.every(isFinite))a.push(p.slice(0,5))}
      if(a.length)bars=a;
      res.end("ok");
    });
  }
  if(req.method==="GET"&&u==="/price")return json(res,tick);
  if(req.method==="GET"&&u==="/account")return json(res,account||{connected:false});
  if(req.method==="GET"&&u==="/bars")return json(res,bars);
  res.writeHead(404);res.end();
}).listen(PORT,"0.0.0.0",()=>console.log("Köprü hazır: http://0.0.0.0:"+PORT));
