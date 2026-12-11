// Lua 3D Engine website: account, profile, friends and chat.
// Uses the game's own Supabase accounts (same rules as weapon/server_list.lua:
// the username becomes a made-up email). Tables and functions are in
// supabase_profiles_chat.sql.
{
  const API="https://zwnoiwntwwkwdsjxvlbk.supabase.co", KEY="sb_publishable_jOPXAq0J9eljHlmPRAdrnA_p7CIyvSx", DOMAIN="players.lua3d.example";
  const $=id=>document.getElementById(id);
  const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},
    set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
  const say=(id,t,bad)=>{const e=$(id);if(!e)return;e.textContent=t||"";e.classList.toggle("bad",!!bad)};
  const valid=u=>/^[A-Za-z0-9_]{3,16}$/.test(u);
  const FRAMES=[["none","None"],["orange","Orange"],["snow","Snow"],["lava","Lava"],["night","Night"],["gold","Gold"]];

  let token=null, me={name:"",avatar:null,frame:"none"};

  // ---------- talking to the account server ----------
  const call=async(path,body,tok,method)=>{
    const h={"apikey":KEY,"Content-Type":"application/json"};
    if(tok)h.Authorization="Bearer "+tok;
    let res;
    try{res=await fetch(API+path,{method:method||"POST",headers:h,body:body==null?undefined:JSON.stringify(body)})}
    catch(e){return {ok:false,data:null}}
    let data=null;try{data=await res.json()}catch(e){}
    return {ok:res.ok,status:res.status,data};
  };
  const rpc=(name,args)=>call("/rest/v1/rpc/"+name,args||{},token);
  const why=r=>{
    if(!r.data)return "Could not reach the account server. Try again later.";
    const t=String(r.data.msg||r.data.error_description||r.data.message||r.data.error||"").toLowerCase();
    if(t.includes("already"))return "That username is taken.";
    if(t.includes("invalid login")||t.includes("invalid_credentials"))return "Wrong username or password.";
    if(t.includes("could not find the function")||t.includes("schema cache"))return "This part is coming soon. Try again later.";
    if(t.includes("same")&&t.includes("password"))return "The new password must be different from the old one.";
    if(t.includes("password"))return "The password needs at least 6 characters.";
    if(t.includes("signup")&&t.includes("disabled"))return "New accounts are turned off right now.";
    if(t.includes("rate")||t.includes("too many"))return "Too many tries. Wait a minute and try again.";
    return "Something went wrong with the account server.";
  };
  const passwordLogin=(name,pass)=>call("/auth/v1/token?grant_type=password",{email:name.toLowerCase()+"@"+DOMAIN,password:pass});

  // ---------- pictures with frames ----------
  const avatar=(el,name,pic,frame)=>{
    el.className=el.className.replace(/\bf-\S+/g,"").trim()+" f-"+(frame||"none");
    el.replaceChildren();
    if(pic&&/^data:image\//.test(pic)){const i=new Image();i.alt="";i.src=pic;el.append(i)}
    else{const d=document.createElement("span");d.textContent=(name||"?").charAt(0).toUpperCase();el.append(d)}
    return el;
  };
  const newAv=(name,pic,frame)=>{const s=document.createElement("span");s.className="av";return avatar(s,name,pic,frame)};

  // ---------- signed in / out ----------
  const showMe=()=>{
    const on=!!token;
    $("signedOut").hidden=on;$("signedIn").hidden=!on;
    $("openChat").hidden=!on;
    $("whoTag").hidden=!on;$("whoTag").textContent=on?me.name:"";
    if(!on){if($("chat").open)$("chat").close();return}
    $("acctName").textContent=me.name;$("delName").textContent=me.name;
    $("passUserHidden").value=me.name.toLowerCase();
    avatar($("meAv"),me.name,me.avatar,me.frame);
    const r=document.querySelector('input[name=frame][value="'+me.frame+'"]');if(r)r.checked=true;
  };
  const loadProfile=async()=>{
    const r=await rpc("my_profile");
    if(r.ok&&Array.isArray(r.data)&&r.data[0]){me.avatar=r.data[0].avatar;me.frame=r.data[0].frame||"none"}
    showMe();
  };
  const useLogin=async d=>{
    token=d.access_token;
    const email=(d.user&&d.user.email)||"";
    me.name=(email.split("@")[0]||"player").toUpperCase();
    store.set("lem.refresh",d.refresh_token||null);
    clearTimeout(useLogin.t);
    useLogin.t=setTimeout(refresh,Math.max(60,(Number(d.expires_in)||3600)-300)*1000);
    // removed accounts are signed out, as in the game
    const st=await rpc("my_account_status");
    if(st.ok&&typeof st.data==="string"&&st.data){signOut();say("acctMsgOut","This account was removed: "+st.data,true);return false}
    showMe();loadProfile();checkNew();
    return true;
  };
  const refresh=async()=>{
    const saved=store.get("lem.refresh");if(!saved)return false;
    const before=token;
    const r=await call("/auth/v1/token?grant_type=refresh_token",{refresh_token:saved});
    if(token!==before)return false; // signed in or out meanwhile: this answer is old
    if(r.ok&&r.data&&r.data.access_token)return useLogin(r.data);
    if(r.data)signOut();
    return false;
  };
  const signOut=()=>{token=null;me={name:"",avatar:null,frame:"none"};store.set("lem.refresh",null);clearTimeout(useLogin.t);openChatId=null;showMe()};

  const busy=b=>{$("signInBtn").disabled=b;$("signUpBtn").disabled=b};
  const submit=async kind=>{
    const u=$("acctUser").value.replace(/\s/g,""), p=$("acctPass").value;
    if(!valid(u)){say("acctMsgOut","Username: 3 to 16 letters, numbers or _.",true);return}
    if(p.length<6){say("acctMsgOut","The password needs at least 6 characters.",true);return}
    busy(true);say("acctMsgOut",kind==="up"?"Creating your account...":"Signing in...");
    const r=kind==="up"
      ?await call("/auth/v1/signup",{email:u.toLowerCase()+"@"+DOMAIN,password:p,data:{username:u,display_name:u}})
      :await passwordLogin(u,p);
    $("acctPass").value=""; // never kept
    busy(false);
    if(r.ok&&r.data&&r.data.access_token){
      say("acctMsgOut","");
      if(await useLogin(r.data))say("acctMsg",kind==="up"?"Welcome, "+u.toUpperCase()+". Use this account in the game too.":"Signed in.");
    }else if(kind==="up"&&r.ok&&r.data&&r.data.id)say("acctMsgOut","Account made. Now sign in.");
    else say("acctMsgOut",why(r),true);
  };
  $("acctForm").addEventListener("submit",e=>{e.preventDefault();submit("in")});
  $("signUpBtn").addEventListener("click",()=>submit("up"));
  $("signOutBtn").addEventListener("click",()=>{signOut();say("acctMsgOut","Signed out.")});

  // ---------- profile picture (AI check on this computer first) ----------
  let ai=null;
  const loadScript=src=>new Promise((ok,bad)=>{const s=document.createElement("script");s.src=src;s.crossOrigin="anonymous";s.onload=ok;s.onerror=bad;document.head.append(s)});
  // The AI checker updates itself: it always uses the newest 4.x release
  // (same files and the same way to use it). If that ever fails to load, it
  // falls back to 4.2.1, the version this page was tested with.
  const AI_VERSIONS=[["4","4"],["4.2.1","4.22.0"]]; // [nsfwjs, tfjs]
  const getAI=async()=>{
    if(ai)return ai;
    let last;
    for(const [nv,tv] of AI_VERSIONS){
      try{
        if(!window.tf)await loadScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@"+tv+"/dist/tf.min.js");
        const N="https://cdn.jsdelivr.net/npm/nsfwjs@"+nv+"/dist/";
        await loadScript(N+"browser/nsfwjs.min.js");
        await loadScript(N+"models/mobilenet_v2/model.min.js");
        await loadScript(N+"models/mobilenet_v2/group1-shard1of1.min.js");
        const m=await window.nsfwjs.load("MobileNetV2");
        await m.classify(document.createElement("canvas")); // make sure it really works
        return ai=m;
      }catch(e){last=e}
    }
    throw last;
  };
  const readImage=file=>new Promise((ok,bad)=>{
    const url=URL.createObjectURL(file), i=new Image();
    i.onload=()=>ok({img:i,url});i.onerror=()=>{URL.revokeObjectURL(url);bad()};i.src=url;
  });
  // ---------- picture editor: size, turn and move before the check ----------
  const ED=256; // editor size on screen
  let edit=null; // {img,url,zoom,turn,x,y}
  const draw=(ctx,size,overlay)=>{
    const k=size/ED, w=edit.img.naturalWidth, h=edit.img.naturalHeight;
    const base=Math.max(ED/w,ED/h); // fills the circle at size 1
    ctx.save();
    ctx.fillStyle="#1f2d33";ctx.fillRect(0,0,size,size);
    ctx.translate(size/2+edit.x*k,size/2+edit.y*k);
    ctx.rotate(edit.turn*Math.PI/180);
    ctx.scale(base*edit.zoom*k,base*edit.zoom*k);
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(edit.img,-w/2,-h/2);
    ctx.restore();
    if(overlay){ // darken what will be cut off, outline the circle
      ctx.save();
      ctx.fillStyle="rgba(10,14,16,.62)";
      ctx.beginPath();ctx.rect(0,0,size,size);ctx.arc(size/2,size/2,size/2-2,0,Math.PI*2,true);ctx.fill("evenodd");
      ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    }
  };
  const render=size=>{const c=document.createElement("canvas");c.width=c.height=size;draw(c.getContext("2d"),size,false);return c};
  const redraw=()=>{
    if(!edit)return;
    const c=$("picCanvas"), dpr=Math.min(2,window.devicePixelRatio||1);
    if(c.width!==ED*dpr){c.width=c.height=ED*dpr}
    draw(c.getContext("2d"),ED*dpr,true);
    $("picZoom").value=edit.zoom;$("picTurn").value=((edit.turn%360)+540)%360-180;
  };
  const openEditor=loaded=>{
    edit={img:loaded.img,url:loaded.url,zoom:1,turn:0,x:0,y:0};
    $("picEdit").hidden=false;$("picButtons").hidden=true;
    say("picMsg","Drag the picture to move it. Use the sliders to resize and turn it.");
    redraw();$("picCanvas").focus();
  };
  const closeEditor=()=>{
    if(edit)URL.revokeObjectURL(edit.url);
    edit=null;$("picEdit").hidden=true;$("picButtons").hidden=false;
  };
  $("picZoom").addEventListener("input",()=>{edit.zoom=+$("picZoom").value;redraw()});
  $("picTurn").addEventListener("input",()=>{edit.turn=+$("picTurn").value;redraw()});
  $("picLeft").addEventListener("click",()=>{edit.turn=Math.round((edit.turn-90)/90)*90;redraw()});
  $("picRight").addEventListener("click",()=>{edit.turn=Math.round((edit.turn+90)/90)*90;redraw()});
  $("picReset").addEventListener("click",()=>{Object.assign(edit,{zoom:1,turn:0,x:0,y:0});redraw()});
  $("picCancel").addEventListener("click",()=>{closeEditor();say("picMsg","")});
  {
    const c=$("picCanvas");let drag=null;
    const scale=()=>ED/c.getBoundingClientRect().width;
    c.addEventListener("pointerdown",e=>{if(!edit)return;c.setPointerCapture(e.pointerId);drag={px:e.clientX,py:e.clientY,x:edit.x,y:edit.y}});
    c.addEventListener("pointermove",e=>{if(!drag)return;const s=scale();edit.x=drag.x+(e.clientX-drag.px)*s;edit.y=drag.y+(e.clientY-drag.py)*s;redraw()});
    const stop=()=>{drag=null};c.addEventListener("pointerup",stop);c.addEventListener("pointercancel",stop);
    c.addEventListener("wheel",e=>{if(!edit)return;e.preventDefault();edit.zoom=Math.min(4,Math.max(1,edit.zoom*Math.exp(-e.deltaY*0.0015)));redraw()},{passive:false});
    c.addEventListener("keydown",e=>{
      if(!edit)return;
      const step=e.shiftKey?20:4, keys={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
      if(keys[e.key]){e.preventDefault();edit.x+=keys[e.key][0];edit.y+=keys[e.key][1];redraw()}
      else if(e.key==="+"||e.key==="="){edit.zoom=Math.min(4,edit.zoom*1.1);redraw()}
      else if(e.key==="-"){edit.zoom=Math.max(1,edit.zoom/1.1);redraw()}
    });
  }

  $("picPick").addEventListener("click",()=>$("picFile").click());
  $("picFile").addEventListener("change",async()=>{
    const f=$("picFile").files[0];$("picFile").value="";
    if(!f)return;
    if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)){say("picMsg","Use a PNG, JPG, WEBP or GIF picture.",true);return}
    if(f.size>15*1024*1024){say("picMsg","That picture is too big (over 15 MB).",true);return}
    try{closeEditor();openEditor(await readImage(f));getAI().catch(()=>{})} // (start loading the checker while editing)
    catch(e){say("picMsg","Could not read that picture.",true)}
  });
  $("picSave").addEventListener("click",async()=>{
    if(!edit)return;
    $("picSave").disabled=true;
    try{
      say("picMsg","Loading the AI checker (first time takes a moment)...");
      const model=await getAI();
      say("picMsg","Checking the picture with AI on your computer...");
      const scores={};
      for(const p of await model.classify(render(224)))scores[p.className]=p.probability; // checks exactly what will be shown
      const adult=(scores.Porn||0)+(scores.Hentai||0), sexy=scores.Sexy||0;
      if(adult>0.25||sexy>0.5){say("picMsg","The AI check stopped this picture. Pick a different one.",true);return}
      const pic=render(128).toDataURL("image/jpeg",0.85);
      say("picMsg","Picture passed the check. Saving...");
      const r=await rpc("set_my_profile",{p_avatar:pic,p_frame:me.frame});
      if(r.ok&&r.data===true){me.avatar=pic;closeEditor();showMe();say("picMsg","Profile picture changed.")}
      else say("picMsg",why(r),true);
    }catch(e){
      say("picMsg",ai?"Could not check that picture.":"Could not load the AI checker. Check your internet and try again.",true);
    }finally{
      $("picSave").disabled=false;
    }
  });
  $("picRemove").addEventListener("click",async()=>{
    const r=await rpc("set_my_profile",{p_avatar:null,p_frame:me.frame});
    if(r.ok&&r.data===true){me.avatar=null;showMe();say("picMsg","Picture removed.")}
    else say("picMsg",why(r),true);
  });

  // ---------- background frame ----------
  for(const [v,label] of FRAMES){
    const l=document.createElement("label"), i=document.createElement("input");
    i.type="radio";i.name="frame";i.value=v;
    const sample=newAv("",null,v);
    l.append(sample,i,document.createTextNode(label));
    i.addEventListener("change",async()=>{
      const old=me.frame;me.frame=v;showMe();
      const r=await rpc("set_my_profile",{p_avatar:me.avatar,p_frame:v});
      if(!(r.ok&&r.data===true)){me.frame=old;showMe();say("acctMsg",why(r),true)}
    });
    $("frames").append(l);
  }
  const sampleFrames=()=>$("frames").querySelectorAll(".av").forEach(a=>avatar(a,me.name,me.avatar,a.className.match(/f-(\S+)/)[1]));
  new MutationObserver(sampleFrames).observe($("meAv"),{childList:true});

  // ---------- rename ----------
  $("renameForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const n=$("newName").value.replace(/\s/g,"");
    if(!valid(n)){say("renameMsg","Username: 3 to 16 letters, numbers or _.",true);return}
    if(n.toUpperCase()===me.name){say("renameMsg","That is already your username.",true);return}
    say("renameMsg","Renaming...");
    const r=await rpc("rename_me",{p_new:n});
    if(!r.ok){say("renameMsg",why(r),true);return}
    if(r.data){say("renameMsg",String(r.data).charAt(0).toUpperCase()+String(r.data).slice(1)+".",true);return}
    await refresh(); // new ticket with the new name
    $("newName").value="";
    say("renameMsg","You are now "+n.toUpperCase()+". Sign in with this name from now on.");
  });

  // ---------- change password ----------
  $("passForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const o=$("oldPass").value, a=$("newPass").value, b=$("newPass2").value;
    if(a.length<6){say("passMsg","The new password needs at least 6 characters.",true);return}
    if(a!==b){say("passMsg","The two new passwords are not the same.",true);return}
    say("passMsg","Checking your current password...");
    const check=await passwordLogin(me.name,o);
    $("oldPass").value="";
    if(!(check.ok&&check.data&&check.data.access_token)){$("newPass").value=$("newPass2").value="";say("passMsg",why(check),true);return}
    token=check.data.access_token;store.set("lem.refresh",check.data.refresh_token||store.get("lem.refresh"));
    const r=await call("/auth/v1/user",{password:a},token,"PUT");
    $("newPass").value=$("newPass2").value="";
    if(r.ok)say("passMsg","Password changed. Use the new one in the game too.");
    else say("passMsg",why(r),true);
  });

  // ---------- delete account ("Are you sure?" + password) ----------
  $("delStart").addEventListener("click",()=>{$("delForm").hidden=false;$("delStart").hidden=true;$("delPass").focus()});
  $("delCancel").addEventListener("click",()=>{$("delForm").hidden=true;$("delStart").hidden=false;$("delPass").value="";say("delMsg","")});
  $("delForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const p=$("delPass").value;$("delPass").value="";
    say("delMsg","Checking your password...");
    const check=await passwordLogin(me.name,p);
    if(!(check.ok&&check.data&&check.data.access_token)){say("delMsg",why(check),true);return}
    token=check.data.access_token;
    const r=await rpc("delete_my_account");
    if(r.ok&&r.data===true){
      const n=me.name;signOut();
      $("delForm").hidden=true;$("delStart").hidden=false;say("delMsg","");
      say("acctMsgOut","The account "+n+" was deleted.");
    }else say("delMsg",why(r),true);
  });

  // ---------- friends and chat ----------
  let friends=[], chats=[], openChatId=null, lastMsgId=0, pollT=null;
  const seen=()=>{try{return JSON.parse(store.get("lem.seen."+me.name)||"{}")}catch(e){return {}}};
  const markSeen=(id,last)=>{const s=seen();if(last&&(s[id]||0)<last){s[id]=last;store.set("lem.seen."+me.name,JSON.stringify(s))}};
  const isNew=c=>c.last_id&&c.last_id>(seen()[c.id]||0)&&c.id!==openChatId;

  const li=(name,pic,frame,sub,onClick,current,dot)=>{
    const l=document.createElement("li"), b=document.createElement("button");b.type="button";
    const t=document.createElement("span");t.className="t";
    const n=document.createElement("strong");n.textContent=name;t.append(n);
    if(sub){const s=document.createElement("span");s.textContent=sub;t.append(s)}
    b.append(newAv(name,pic,frame),t);
    if(dot){const d=document.createElement("span");d.className="new";d.setAttribute("aria-label","new messages");b.append(d)}
    if(current)b.setAttribute("aria-current","true");
    b.addEventListener("click",onClick);l.append(b);return l;
  };
  const empty=t=>{const p=document.createElement("p");p.className="empty";p.textContent=t;return p};

  const drawFriends=()=>{
    const req=$("requests");req.replaceChildren();
    const list=$("friendList");list.replaceChildren();
    const pick=$("teamPick");pick.querySelectorAll("label,p").forEach(x=>x.remove());
    for(const f of friends){
      if(f.status==="incoming"){
        const d=document.createElement("div");d.className="req";
        const n=document.createElement("span");n.className="n";n.textContent=f.username+" wants to be friends";
        const yes=document.createElement("button");yes.className="b2 main";yes.type="button";yes.textContent="Accept";
        const no=document.createElement("button");no.className="b2";no.type="button";no.textContent="No";
        yes.onclick=()=>answer(f.id,true);no.onclick=()=>answer(f.id,false);
        d.append(newAv(f.username,f.avatar,f.frame),n,yes,no);req.append(d);
      }else if(f.status==="sent"){
        list.append(li(f.username,f.avatar,f.frame,"Waiting for them to accept",()=>{}));
      }else{
        list.append(li(f.username,f.avatar,f.frame,"Private chat",()=>openPrivate(f.id)));
        const l=document.createElement("label"), c=document.createElement("input");
        c.type="checkbox";c.value=f.id;l.append(c,document.createTextNode(" "+f.username));pick.append(l);
      }
    }
    if(!list.children.length)list.append(empty("No friends yet. Add one by username above."));
    if(!pick.querySelector("label"))pick.append(empty("Add friends first."));
  };
  const drawChats=()=>{
    const list=$("chatList");list.replaceChildren();
    for(const c of chats){
      const sub=c.last_body?(c.kind==="team"?"Team: ":"")+c.last_body:(c.kind==="team"?"Team: "+c.members:"No messages yet");
      list.append(li(c.name,c.avatar,c.kind==="team"?"orange":c.frame,sub,()=>openChat(c.id),c.id===openChatId,isNew(c)));
    }
    if(!chats.length)list.append(empty("No chats yet. Pick a friend to start one."));
    $("chatDot").hidden=!chats.some(isNew);
  };
  const loadFriends=async()=>{const r=await rpc("list_friends");if(r.ok&&Array.isArray(r.data)){friends=r.data;drawFriends()}else if(!r.ok)say("friendMsg",why(r),true)};
  const loadChats=async()=>{const r=await rpc("list_chats");if(r.ok&&Array.isArray(r.data)){chats=r.data;drawChats()}};
  const checkNew=async()=>{if(token)await loadChats()};
  setInterval(()=>{if(token&&!$("chat").open)checkNew()},20000);

  const answer=async(id,yes)=>{await rpc("answer_friend",{p_other:id,p_accept:yes});await loadFriends()};
  $("addFriend").addEventListener("submit",async e=>{
    e.preventDefault();
    const n=$("friendName").value.replace(/\s/g,"");
    if(!valid(n)){say("friendMsg","Username: 3 to 16 letters, numbers or _.",true);return}
    const r=await rpc("add_friend",{p_username:n});
    if(!r.ok){say("friendMsg",why(r),true);return}
    const t={asked:"Friend request sent to "+n.toUpperCase()+".",friends:"You and "+n.toUpperCase()+" are now friends."}[r.data];
    say("friendMsg",t||String(r.data).charAt(0).toUpperCase()+String(r.data).slice(1)+".",!t);
    if(t)$("friendName").value="";
    loadFriends();
  });
  $("teamForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const name=$("teamName").value.trim(), ids=[...$("teamPick").querySelectorAll("input:checked")].map(i=>i.value);
    if(!name){say("teamMsg","Give the team a name.",true);return}
    if(!ids.length){say("teamMsg","Pick at least one friend.",true);return}
    if(ids.length>20){say("teamMsg","A team can have up to 20 friends.",true);return}
    const r=await rpc("create_team",{p_name:name,p_friends:ids});
    if(r.ok&&r.data){$("teamName").value="";say("teamMsg","");await loadChats();openChat(r.data)}
    else say("teamMsg",r.ok?"Could not make the team.":why(r),true);
  });

  const openPrivate=async id=>{const r=await rpc("open_private_chat",{p_friend:id});if(r.ok&&r.data){await loadChats();openChat(r.data)}};
  const fmt=t=>{const d=new Date(t), n=new Date();return d.toDateString()===n.toDateString()?d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):d.toLocaleDateString([],{month:"short",day:"numeric"})+" "+d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})};
  const openChat=id=>{
    openChatId=id;lastMsgId=0;$("msgs").replaceChildren();
    const c=chats.find(x=>x.id===id)||{name:"Chat",kind:"private"};
    $("chatName").textContent=c.name;
    $("chatWho").textContent=c.kind==="team"?c.members:"Private chat";
    avatar($("chatAv"),c.name,c.avatar,c.kind==="team"?"orange":c.frame);
    $("leaveTeam").hidden=c.kind!=="team";
    $("sendForm").hidden=false;$("cmain").parentElement.classList.add("inchat");
    drawChats();loadMessages();$("sendText").focus();
  };
  const loadMessages=async()=>{
    if(!openChatId)return;
    const id=openChatId;
    const r=await rpc("chat_messages",{p_chat:id,p_after:lastMsgId});
    if(id!==openChatId||!r.ok||!Array.isArray(r.data)||!r.data.length)return;
    const box=$("msgs"), atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<60;
    const team=(chats.find(x=>x.id===id)||{}).kind==="team";
    for(const m of r.data){
      if(m.id<=lastMsgId)continue;
      const l=document.createElement("li");if(m.mine)l.className="mine";
      if(team&&!m.mine){const w=document.createElement("span");w.className="who";w.textContent=m.sender||"Deleted player";l.append(w)}
      l.append(document.createTextNode(m.body));
      const tm=document.createElement("span");tm.className="tm";tm.textContent=fmt(m.sent_at);l.append(tm);
      box.append(l);lastMsgId=m.id;
    }
    markSeen(id,lastMsgId);
    if(atEnd||r.data.some(m=>m.mine))box.scrollTop=box.scrollHeight;
  };
  $("sendForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const t=$("sendText").value.trim();if(!t||!openChatId)return;
    $("sendText").value="";
    const r=await rpc("send_message",{p_chat:openChatId,p_body:t});
    if(r.ok&&r.data)await loadMessages();
    else{$("sendText").value=t;say("friendMsg",r.ok?"Message not sent.":why(r),true)}
  });
  $("leaveTeam").addEventListener("click",async()=>{
    if(!openChatId||!confirm("Leave this team chat?"))return;
    await rpc("leave_chat",{p_chat:openChatId});
    closeConversation();await loadChats();
  });
  const closeConversation=()=>{
    openChatId=null;$("msgs").replaceChildren();$("chatName").textContent="Pick a chat";$("chatWho").textContent="";
    $("chatAv").replaceChildren();$("leaveTeam").hidden=true;$("sendForm").hidden=true;
    $("cmain").parentElement.classList.remove("inchat");drawChats();
  };
  $("chatBack").addEventListener("click",closeConversation);

  const chatDlg=$("chat");
  $("openChat").addEventListener("click",()=>{
    chatDlg.showModal();loadFriends();loadChats();
    clearInterval(pollT);
    let n=0;
    pollT=setInterval(()=>{if(!token)return;loadMessages();if(++n%4===0){loadChats();loadFriends()}},3000);
  });
  $("closeChat").addEventListener("click",()=>chatDlg.close());
  chatDlg.addEventListener("click",e=>{if(e.target===chatDlg)chatDlg.close()});
  chatDlg.addEventListener("close",()=>{clearInterval(pollT);checkNew()});

  // stay signed in between visits (only the login ticket is kept, never the password)
  showMe();
  refresh();
}
