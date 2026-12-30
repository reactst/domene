// The retro terminal look, shared by the tool and the terms page. Two phosphors with a meaning each: green
// is what the machine shows, amber is what the visitor types or presses. Everything is inside "@media screen",
// so the report saved as PDF keeps its own print layout (see "@media print" in page.js).
export const FONT_PRELOAD = '<link rel="preload" href="/font/vt323.woff2" as="font" type="font/woff2" crossorigin>';

export const THEME_CSS = `
  @font-face{font-family:VT323;src:url(/font/vt323.woff2) format("woff2");font-display:swap}
  @font-face{font-family:VT323;src:url(/font/vt323-hr.woff2) format("woff2");font-display:swap;unicode-range:U+0106-0107,U+010C-010D,U+0110-0111,U+0160-0161,U+017D-017E}
  @media screen{
    :root{--g:#5fdc9f;--c:#ff8a73;--y:#f0dc6a;--amber:#ffb23e;--ink:#d3efdf;--bg:#05130d;--card:#081c13;--line:#1f4633;--mute:#8db39f;
      --mono:ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace;--vt:VT323,var(--mono);color-scheme:dark}
    ::selection{background:var(--g);color:var(--bg)}
    body{background:radial-gradient(ellipse at center,transparent 60%,#0008),radial-gradient(1200px 700px at 50% -10%,#0d3322,transparent 70%),var(--bg);background-attachment:fixed;color:var(--ink);font:15px/1.6 var(--mono)}
    /* Scan lines, light enough to read through. The darker edge of the tube is in the background, behind the text. */
    body::after{content:"";position:fixed;inset:0;z-index:9;pointer-events:none;background:repeating-linear-gradient(0deg,#00000024 0 1px,transparent 1px 3px)}
    p,li{color:inherit}
    :is(a,button,summary):focus-visible{outline-color:var(--amber);border-radius:0}
    main a:not(.logo,.lang,.v):hover,footer a:hover{background:var(--g);color:var(--bg);text-decoration:none}
    h1,h2{font-family:var(--vt);font-weight:400;letter-spacing:0;text-shadow:0 0 18px #5fdc9f59}
    h1{color:var(--g);font-size:clamp(50px,11vw,112px);line-height:.82;margin:52px 0 22px;text-wrap:balance}
    h1 span{color:inherit}
    h2{font-size:32px;line-height:1.1;color:var(--g)}
    footer a{color:var(--ink)}
    table,details,.badge,.f,.lvl,.chip,.wait,.ask .card,.ask a.v::after,div.sec,.sec table{border-radius:0}
    table{background:none}
    td,th{font-size:14px;border-bottom-style:dotted}
  }`;

export const TOOL_CSS = `
  @media screen{
    .lang{border-radius:0;color:var(--ink)}.lang:hover{background:var(--g);color:var(--bg)}
    p.lead{font-size:16px;color:var(--ink)}
    body:not(.has) h1::after{content:"";display:inline-block;width:.38em;height:.62em;margin-left:.1em;background:var(--amber);animation:blink 1.1s steps(1) infinite}
    @keyframes blink{50%{opacity:0}}

    /* The prompt: what is typed is amber. */
    #f{flex-direction:row;align-items:stretch;gap:0;border:2px solid var(--amber);background:#130f05}
    #f::before{content:">";align-self:center;padding-left:16px;color:var(--amber);font:32px/1 var(--vt)}
    #f:focus-within{box-shadow:0 0 0 3px #ffb23e40,0 0 34px #ffb23e2e}
    #f input{border:0;border-radius:0;background:none;box-shadow:none;color:var(--amber);caret-color:var(--amber);font:18px var(--mono);padding:16px 12px}
    #f input::placeholder{color:#b58a47;opacity:1}
    #f:has([aria-invalid="true"]){border-color:var(--c)}
    button{border-radius:0;background:var(--amber);color:#1a1000;font-family:var(--mono)}
    button:not(.ghost,.link,.q):hover:not(:disabled){background:#ffd08a}
    body #f button{padding:0 26px;font:28px/1 var(--vt)}
    button:disabled{opacity:.75}
    button.ghost{border-radius:0;color:var(--ink)}button.ghost:hover{background:var(--g);border-color:var(--g);color:var(--bg)}
    button.link{color:var(--amber)}
    .learn{border-top:1px dashed var(--line);padding-top:26px}
    .learn b{color:var(--g);font:400 27px/1.1 var(--vt)}.learn li{font-size:14px}
    body.has main{padding-top:36px}
    body.has h1{font-size:34px;line-height:1;margin:22px 0 12px}
    .err{padding:12px 16px;border:1px solid var(--c)}

    /* The scan: the name is decoded as the sources answer, next to their state and a log of what they said. */
    #scan{margin:18px 0 0;padding:0;border-color:var(--line);background:#030d08}
    #scan>summary{display:flex;justify-content:space-between;gap:12px;padding:9px 16px;font-size:13px;color:var(--mute);list-style:none}
    #scan>summary::-webkit-details-marker{display:none}
    #scan>summary::before{content:"[+]";color:var(--g)}#scan[open]>summary::before{content:"[-]"}
    #scan>summary span:last-child{margin-left:auto}
    #scan .crt{display:grid;grid-template-columns:minmax(230px,300px) 1fr;gap:0 26px;padding:22px 20px 18px;border-top:1px solid var(--line);
      background:radial-gradient(ellipse at 50% 40%,#0c2f20,transparent 75%);container-type:inline-size}
    #sc-n{grid-column:1/-1;margin:0 0 18px;font-family:var(--vt);line-height:.9;white-space:nowrap;color:var(--g);text-shadow:0 0 22px #5fdc9f73}
    #sc-n .x{color:#3a8a63;text-shadow:none}
    #sc-c{list-style:none;margin:0;padding:0;font-size:13px}
    #sc-c li{display:grid;grid-template-columns:1fr auto;gap:4px 10px;margin-bottom:13px;color:var(--mute)}
    #sc-c i{grid-column:1/-1;height:9px;background:repeating-linear-gradient(90deg,#1b4a34 0 7px,transparent 7px 10px)}
    #sc-c li.run i{background:linear-gradient(90deg,transparent,#030d08) 0/0,repeating-linear-gradient(90deg,#1b4a34 0 7px,transparent 7px 10px);position:relative;overflow:hidden}
    #sc-c li.run i::after{content:"";position:absolute;inset:0;width:30%;background:repeating-linear-gradient(90deg,var(--amber) 0 7px,transparent 7px 10px);animation:sweep 1.3s steps(14) infinite alternate}
    @keyframes sweep{from{left:0}to{left:70%}}
    #sc-c li.ok{color:var(--ink)}#sc-c li.ok i{background:repeating-linear-gradient(90deg,var(--g) 0 7px,transparent 7px 10px)}
    #sc-c li.bad{color:var(--c)}#sc-c li.bad i{background:repeating-linear-gradient(90deg,var(--c) 0 7px,transparent 7px 10px)}
    #sc-l{height:208px;overflow-y:auto;overflow-wrap:anywhere;font-size:13px;line-height:1.6;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
    #sc-l div{display:grid;grid-template-columns:52px 1fr;color:var(--ink)}
    #sc-l div::before{content:attr(data-t);color:#6f9a84}
    #sc-l .ask{display:grid;margin:0;gap:0;color:var(--mute)}#sc-l .bad{color:var(--c)}#sc-l .end{color:var(--g)}
    body.scan #sc-l div:last-child span::after{content:"";display:inline-block;width:8px;height:14px;margin-left:6px;vertical-align:-2px;background:var(--g);animation:blink 1.1s steps(1) infinite}
    body.scan .head{display:none}

    .head{border-radius:0;border-color:var(--g);margin-top:14px;animation:lock .45s steps(6)}
    @keyframes lock{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
    .head .dom{font:400 44px/.95 var(--vt);color:var(--g)}
    .badge{width:118px;height:118px}.badge b{font:400 104px/.72 var(--vt);text-shadow:0 0 20px currentColor}.badge small{margin-top:10px}
    .ask a.v{color:var(--ink);font:400 27px/1.05 var(--vt);margin:5px 0}
    .f{margin-bottom:-1px}
    .lvl{border-radius:0;font-size:12px}
    .l-kriticno{background:var(--c);color:#260600}.l-upozorenje{background:var(--y);color:#211c00}.l-info{background:#17394a;color:#b5e2f7}.l-ok{background:#124a30;color:#a9f5cd}
    .sec{margin:0 0 -1px}.sec>summary,.sec>.row{color:var(--ink)}
    .sec>summary::after{content:"[+]";width:auto;height:auto;margin:0;border:0;transform:none;transition:none;color:var(--g);font-size:14px;line-height:1.4}
    .sec[open]>summary::after{content:"[-]";transform:none}
    .sec>summary:hover{background:#0f2f20}
    .sec h3{font-size:15px;color:var(--g)}
    .fold{border:0}
    table.subs td.sn{color:var(--ink);font:14px var(--mono)}
    .chip{background:#0c2719}
    td:first-child,th,pre,#gen dt,#gen label.l{color:#b3d3c2}
    .q{border-radius:0;border-color:#3f6e57;color:var(--mute);font-family:var(--mono)}.q:focus-visible{border-radius:0}
    #tip{border-radius:0;background:#0c2b1d;border-color:var(--g);color:var(--ink);font-size:13px}
    .dot{border-radius:0;animation:blink 1.1s steps(1) infinite}
    #gen :is(input,select,.res,.rec,.warn),#gen .add button,.fix{border-radius:0}
    #gen :is(input,select){color:var(--amber);font-family:var(--mono)}#gen label.o input{accent-color:var(--amber)}
    #gen .res{background:#030d08}#gen h4{font:400 27px/1.1 var(--vt);color:var(--g)}
  }
  @media screen and (max-width:600px){
    h1{margin:34px 0 18px}h2{font-size:28px}
    body #f button{padding:0 16px;font-size:25px}#f::before{padding-left:12px}#f input{font-size:16px;padding:15px 8px}
    body.has h1{font-size:28px}
    .head .dom{font-size:34px}.badge{width:84px;height:84px}.badge b{font-size:72px}.badge small{margin-top:6px}
    .head .txt{flex-basis:calc(100% - 110px)}
    .sec>summary::after{top:13px}
    #scan .crt{grid-template-columns:1fr;padding:18px 14px 14px}
    #sc-c{display:grid;gap:9px;margin-bottom:16px}#sc-c li{margin:0;grid-template-columns:110px 1fr 56px;align-items:center}#sc-c i{grid-column:auto;order:0}#sc-c b{order:1;text-align:right}
    #sc-l{height:170px;font-size:12px}
  }
  #sc-c b{font-weight:400}
  @media print{#scan{display:none}}`;

export const TERMS_CSS = `
  @media screen{h1{font-size:clamp(40px,8vw,68px);line-height:.9;margin:28px 0 14px}h2{margin-top:40px}.back{font-size:14px}main{max-width:820px}td{overflow-wrap:anywhere}}`;
