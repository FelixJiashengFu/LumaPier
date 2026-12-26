import { liveList } from './list.js'
import { keyOf } from './model.js'
import { t, language, setLanguage, defaultName, isDefault, providers, states, sources, translatedDetail } from './locale.js'
import { icons } from './decor.js'

const $=id=>document.getElementById(id)
const pad=v=>String(v).padStart(2,'0')
const stamp=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const when=at=>new Date(at).toTimeString().slice(0,8)
const names=()=>t(['柯基','奶牛猫','白兔','企鹅','浣熊','小熊','小熊猫','绵羊'],['Corgi','Tuxedo cat','Rabbit','Penguin','Raccoon','Bear','Red panda','Sheep'])
const guide=()=>({
 codex:t('本机会话有新事件时自动出现。要同步权限请求等事件，可生成钩子配置。',"Local sessions appear when activity is detected. Add hooks to report permission requests and other events."),
 claude:t('自动读取近期 Claude Code 会话的事件类型。对等待确认等阶段有要求时，可选用钩子。',"Recent Claude Code session events appear automatically. Hooks can also report approval requests."),
 antigravity:t('支持应用、IDE 和 agy CLI 写出的本地会话记录。也可使用钩子或 MCP。',"Supports local logs from the app, IDE and agy CLI. You can also use hooks or MCP."),
 deepseek:t('支持本机 DeepSeek Harness 和 dsh 会话。压缩记录建议使用 Node.js 24。仅在网页聊天不会产生本机事件。',"Supports local DeepSeek Harness and dsh sessions. Use Node.js 24 for compressed logs. Web chats do not create local events."),
 gemini:t('支持 Gemini CLI 的本机聊天记录和事件钩子。',"Supports Gemini CLI session logs and hooks."),
 copilot:t('自动读取 Copilot CLI 的会话事件。在 VS Code 内可单独接入 MCP。',"Reads Copilot CLI session events. In VS Code, you can also connect through MCP."),
 cursor:t('部分版本没有时间戳，工坊启动后要观察到新的会话内容才会出现。',"Some versions omit timestamps. In that case a session appears after new activity is recorded while the studio is running."),
 opencode:t('通过命令行进程或本机 MCP 工具上报。工坊不打开 OpenCode 数据库。',"Report via CLI or local MCP. The studio does not access the OpenCode database."),
 cloudcode:t('通过 VS Code 任务跟踪本地进程。扩展内部对话和云端构建状态不可见。',"Track a local process through a VS Code task. Internal chats and cloud builds remain outside the studio."),
 other:t('可以接入本机脚本、命令行和支持标准输入输出的 MCP 客户端。',"Connect scripts, CLI tools or MCP clients that support stdio.")
})
const hooks={codex:'~/.codex/hooks.json',claude:'~/.claude/settings.json',antigravity:'~/.gemini/config/hooks.json',gemini:'~/.gemini/settings.json'}
const executables={codex:'codex',claude:'claude',deepseek:'dsh',antigravity:'agy',gemini:'gemini',copilot:'copilot',opencode:'opencode'}
function switchTabs(el,options,active,action){
  el.replaceChildren()
  for(const [v,label] of Object.entries(options)){
    const btn=document.createElement('button');btn.textContent=label
    btn.setAttribute('aria-pressed',v===active)
    btn.onclick=()=>{switchTabs(el,options,v,action);action(v)}
    el.append(btn)
  }
}

// Translate static template text before inserting any names, notes or log data.
const templateLabels={
  "显示昵称": "Display name",
  "角色": "Character",
  "恢复默认": "Reset",
  "保存": "Save",
  "工坊设置": "Studio settings",
  "工坊名称": "Studio name",
  "海港光照": "Harbor lighting",
  "显示角色名牌": "Show name tags",
  "减少动态效果": "Reduce motion",
  "保存设置": "Save settings",
  "留给自己的小记": "Personal note",
  "使用实时工坊": "Use the live studio",
  "这是独立演示，所有任务均为模拟数据。它不读取本机会话。": "This standalone demo uses sample tasks and does not read your sessions.",
  "接入自己的助手": "Connect your own agents",
  "解压完整项目，使用 Node.js 24。在 Windows 上双击 Start.cmd，或在项目目录运行 npm start。": "Open the desktop app, or extract the full project and run npm start with Node.js 24. On Windows you can also double-click Start.cmd.",
  "打开实时工坊后，点击「接入助手」可获取对应的命令或配置。": "Select Connect in the live studio for client-specific commands and settings.",
  "打开已启动的本地工坊": "Open the running local studio",
  "选择客户端": "Choose a client",
  "复制": "Copy",
  "关闭": "Close",
  "下一步要做什么？": "What comes next?",
  "语言": "Language",
  "点击小动物或下方头像可以改名、换角色。角色偏好和小记保存在这台电脑的应用数据中。": "Select a character or portrait to change its name and appearance. Preferences and notes stay on this computer.",
  "点击小动物或下方头像可以改名、换角色。角色偏好和小记保存在当前浏览器。": "Select a character or portrait to change its name and appearance. Preferences and notes stay in this browser."
}
function translateTemplate(el){
  if(language!=='en')return
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
    const node=walker.currentNode
    if(Object.hasOwn(templateLabels,node.data))node.data=templateLabels[node.data]
  }
  for(const node of el.querySelectorAll('[placeholder],[aria-label]')){
    for(const attr of ['placeholder','aria-label']){
      const value=node.getAttribute(attr)
      if(Object.hasOwn(templateLabels,value))node.setAttribute(attr,templateLabels[value])
    }
  }
}
function heading(title,html){
  $('sheet').innerHTML='<div class="heading"><h2></h2><button class="icon" id="close" aria-label="关闭"><b data-icon="close"></b></button></div>'+html
  translateTemplate($('sheet'))
  $('sheet').querySelector('h2').textContent=title
  icons($('sheet'))
  $('close').onclick=()=>$('dialog').close()
  if(!$('dialog').open)$('dialog').showModal()
  $('dialog').scrollTop=0
  $('close').focus({preventScroll:true})
}
export function setupPanels({prefs,portrait,stateNode,themes,save,stored,update,info,toast,desktop}){
  $('dialog').addEventListener('click',e=>{if(e.target===$('dialog'))$('dialog').close()})
  let syncPanel
  function profile(row){
    const p=row.provider
    let kind=prefs.pals[p]?.kind??row.kind
    heading(row.name,'<div class="row" id="who"></div><p id="detail"></p><label>显示昵称<input id="alias" class="field" maxlength="18" autocomplete="off"></label><h3>角色</h3><div class="avatars" id="avatars"></div><p class="hint" id="caption"></p><div class="pair"><button class="soft" id="restore">恢复默认</button><button class="gold" id="apply">保存</button></div>')
    const target=$('who')
    let last
    function read(){
      const live=info().rows.find(r=>keyOf(r)===keyOf(row))
      if($('who')!==target)return
      const signature=JSON.stringify([live?.at,live?.state,live?.detail,live?.source,kind,language])
      if(last===signature)return
      last=signature
      target.replaceChildren(portrait(kind))
      if(live){
        const text=document.createElement('small')
        text.textContent=sources[live.source]+' · '+when(live.at)
        $('who').append(stateNode(live.state),text)
        $('detail').textContent=live.detail?translatedDetail(live.detail):states[live.state]
      }else $('detail').textContent=t('该会话已离开工坊',"This session has left the studio.")
    }
    syncPanel=read
    $('alias').value=prefs.pals[p]?.name||'';$('alias').placeholder=providers[p]
    $('caption').textContent=t('保存后应用于 '+providers[p]+' 的所有会话。多个角色重合时会自动分配空闲形象。','Applies to all '+providers[p]+' sessions. Extra sessions use available characters.')
    function choose(i){
      kind=i
      for(const [k,b] of [...$('avatars').children].entries())b.setAttribute('aria-pressed',k===kind)
      read()
    }
    names().forEach((name,i)=>{
      const b=document.createElement('button');b.title=name;b.setAttribute('aria-label',name)
      b.append(portrait(i));b.onclick=()=>choose(i);$('avatars').append(b)
    })
    choose(kind)
    $('restore').onclick=()=>{delete prefs.pals[p];update();$('dialog').close()}
    $('apply').onclick=()=>{prefs.pals[p]={name:$('alias').value.trim(),kind};update();$('dialog').close()}
  }
  function settings(draft){
    const source=draft?.languageDraft?draft:prefs
    heading(t('工坊设置',"Studio settings"),'<h3>语言</h3><div class="tabs" id="language"></div><label>工坊名称<input class="field" id="rename" maxlength="18" autocomplete="off"></label><h3>海港光照</h3><div class="tabs" id="lighting"></div>'+
      '<label class="between">显示角色名牌<input id="show" type="checkbox"></label><label class="between">减少动态效果<input id="still" type="checkbox"></label>'+
      '<p class="hint">点击小动物或下方头像可以改名、换角色。角色偏好和小记保存在'+(desktop?'这台电脑的应用数据中。':'当前浏览器。')+'</p><div id="syncInfo" hidden><i class="dot"></i><span></span><time></time></div><p class="hint" id="localInfo"></p>'+
      '<div class="pair">'+(document.documentElement.hasAttribute('data-preview')?'':'<button class="soft" id="pairDevice">'+t('连接另一台设备','Pair a device')+'</button>')+
      '<button class="gold" id="apply">保存设置</button></div>')
    $('rename').value=source.name;$('show').checked=source.labels;$('still').checked=source.still
    let theme=source.theme
    switchTabs($('language'),{zh:'中文',en:'English'},language,next=>{
      if(next===language)return
      const draftName=$('rename').value
      setLanguage(next)
      if(isDefault(prefs.name))prefs.name=defaultName()
      update()
      settings({languageDraft:true,name:isDefault(draftName)?defaultName():draftName,theme,labels:$('show').checked,still:$('still').checked})
    })
    switchTabs($('lighting'),themes,theme,v=>theme=v)
    const local=$('localInfo'),sync=$('syncInfo')
    syncPanel=()=>{
      if($('localInfo')!==local)return
      const {online,watch,watching,receivedAt,saved,saveError,scanError}=info()
      let text
      sync.hidden=!online||document.documentElement.hasAttribute('data-preview')
      if(document.documentElement.hasAttribute('data-companion'))text=t('连接电脑后可在此查看实时状态。','Pair with your computer to see live activity.')
      else if(document.documentElement.hasAttribute('data-preview'))text=t('离线演示仅使用模拟任务。','Offline demo with sample tasks only.')
      else if(!online)text=t('本地服务暂未连接。','Local service disconnected.')
      else{
        const method=!watch?t('本机日志识别已关闭','Local detection off'):
          scanError?t('日志识别重试中','Retrying detection'):
          watching?t('文件监听 + 定期检查','File notifications + polling'):
          watching===false?t('定期检查日志','Polling local logs'):t('本机日志识别已开启','Local detection on')
        sync.classList.toggle('warning',!!scanError)
        sync.querySelector('span').textContent=method
        sync.querySelector('time').textContent=t('上次同步 ','Last sync ')+when(receivedAt)
        text=saveError?t('工作日志写入失败，正在重试。','Retrying activity save.'):
          saved?t('本机保留最近 48 小时内的 400 条状态变更。','Up to 400 updates from the past 48 hours are stored locally.'):
          t('本次活动只保留在内存中。','This run keeps activity in memory only.')
      }
      if(desktop)text+=t('  LumaPier 桌面版 ','  LumaPier Desktop ')+desktop.version
      if(local.textContent!==text)local.textContent=text
    }
    syncPanel()
    $('apply').onclick=()=>{
      Object.assign(prefs,{name:$('rename').value.trim()||defaultName(),theme,labels:$('show').checked,still:$('still').checked})
      update();$('dialog').close();toast(t('已保存工坊设置',"Settings saved"))
    }
  }
  function journal(){
    const {demo}=info()
    heading(demo?t('演示日志',"Demo activity"):t('工作日志',"Activity"),'<div class="tabs" id="days"></div><div id="summary" class="hint"></div><div id="entries" class="timeline"></div><div id="note" hidden><label>留给自己的小记<textarea class="field" maxlength="1500" placeholder="下一步要做什么？"></textarea></label><small id="noted"></small></div>')
    const timeline=$('entries')
    const syncEntries=liveList(timeline,ev=>[ev.at,ev.provider,ev.source,ev.state].join(':'),ev=>{
      const entry=document.createElement('div');entry.className='entry'
      const time=document.createElement('time');time.textContent=when(ev.at)
      const name=document.createElement('span');name.textContent=providers[ev.provider]
      const source=document.createElement('small');source.textContent=sources[ev.source];name.append(source)
      entry.append(time,name,stateNode(ev.state))
      return entry
    })
    let selected,previous
    function fill(mode){
      selected=mode
      previous=info().history
      $('entries').hidden=mode==='notes';$('note').hidden=mode!=='notes'
      if(mode==='notes'){
        $('summary').textContent=desktop?t('仅保存在这台电脑上。',"Stored only on this computer."):t('仅在这个浏览器中保存。',"Stored only in this browser.")
        const area=$('note').querySelector('textarea')
        area.value=stored('notebook','')
        area.oninput=()=>{save('notebook',area.value);$('noted').textContent=t('已保存 · ',"Saved · ")+when(Date.now())}
        return
      }
      const date=new Date()
      if(mode==='yesterday')date.setDate(date.getDate()-1)
      const day=stamp(date)
      const events=previous.filter(ev=>stamp(new Date(ev.at))===day)
      const summary=day+'　'+events.length+t(' 次状态变化，',' updates · ')+events.filter(ev=>ev.state==='done').length+t(' 次完成',' completed')+(demo?t(' · 模拟数据',' · Demo'):'')
      if($('summary').textContent!==summary)$('summary').textContent=summary
      if(timeline.classList.contains('empty')&&events.length)timeline.replaceChildren()
      syncEntries(events)
      timeline.classList.toggle('empty',!events.length)
      if(!events.length)timeline.textContent=t('这一天还没有记录。',"No activity on this day.")
    }
    switchTabs($('days'),demo?{today:t('今天',"Today"),yesterday:t('昨天',"Yesterday")}:{today:t('今天',"Today"),yesterday:t('昨天',"Yesterday"),notes:t('小记',"Note")},'today',fill)
    fill('today')
    syncPanel=()=>{
      if($('entries')!==timeline||selected==='notes'||info().history===previous)return
      const top=timeline.scrollTop
      fill(selected)
      timeline.scrollTop=top
    }
  }
  async function connect(){
    if(document.documentElement.hasAttribute('data-preview')){
      heading(t('使用实时工坊',"Use the live studio"),'<p>这是独立演示，所有任务均为模拟数据。它不读取本机会话。</p><h3>接入自己的助手</h3><p class="hint">解压完整项目，使用 Node.js 24。在 Windows 上双击 Start.cmd，或在项目目录运行 npm start。</p><p class="hint">打开实时工坊后，点击「接入助手」可获取对应的命令或配置。</p><div class="pair"><a class="soft" href="http://127.0.0.1:47631/" target="_blank" rel="noopener noreferrer">打开已启动的本地工坊</a></div>')
      return
    }
    heading(t('接入助手',"Connect an agent"),'<label>选择客户端<select id="provider" class="field"></select></label><p class="hint" id="intro"></p><div id="methods" class="tabs"></div><p class="hint" id="instructions"></p><pre id="command" tabindex="0"></pre><p class="hint" id="environment"></p><div class="pair"><button id="copy" class="gold"><b data-icon="copy"></b><span>复制</span></button></div>')
    for(const [k,v] of Object.entries(providers))$('provider').add(new Option(v,k))
    let context
    try{context=await (await fetch('/api/local')).json()}catch{
      if($('intro'))$('intro').textContent=t('请先启动并连接本机服务。',"Start the local service to connect an agent.")
      if($('copy'))$('copy').hidden=true
      return
    }
    if(!$('provider'))return
    const windows=desktop?desktop.windows!==false:context.windows
    const folder=(desktop?desktop.root:context.root).replaceAll('\\','/').replace(/\/$/,'')
    const shell=s=>"'"+s.replaceAll("'",windows?"''":"'\\''")+"'"
    const runtime=desktop?desktop.runtime.replaceAll('\\','/'):'node'
    const cli=(desktop?(windows?'& ':'')+shell(runtime):runtime)+' '+shell(folder+'/src/bridge.mjs')+' '
    const mcp=folder+'/src/mcp.mjs'
    function show(provider){
      $('intro').textContent=desktop&&provider==='deepseek'?t('支持本机 DeepSeek Harness 和 dsh 会话，包括压缩记录。仅在网页聊天不会产生本机事件。',"Supports local DeepSeek Harness and dsh sessions, including compressed logs. Web chats do not create local events."):guide()[provider]
      const methods={try:t('测试连接',"Test")}
      if(hooks[provider])methods.hook=t('钩子',"Hooks")
      if(provider==='cloudcode')methods.task=t('本地任务',"Local task")
      else{methods.run=t('跟踪命令',"Track CLI");methods.mcp='MCP'}
      function display(mode){
        const target=provider
        let text='',instructions=''
        if(mode==='try'){
          text=cli+'set '+target+t(' testing "本地连接测试" --id local-check\n',' testing "Local connection test" --id local-check\n')+cli+'set '+target+t(' done "连接正常" --id local-check',' done "Connected" --id local-check')
          instructions=t('在本机终端执行这两行，再切到实时模式查看完成状态。只测试上报通道，无需登录模型。',"Run these two lines locally and switch to Live to verify completion. No model login is required.")
        }else if(mode==='hook'){
          text=cli+'hooks '+target
          instructions=t('命令仅打印配置。备份 '+hooks[target]+' 后合并输出，在客户端审核并启用相应钩子。','This prints the configuration. Back up '+hooks[target]+', merge the output, then review and enable the hooks.')
        }else if(mode==='run'){
          text=cli+'run '+target+' -- '+(executables[target]||(desktop?shell(runtime):runtime)+' --version')
          instructions=t('在项目终端执行，或将 -- 后面换成要运行的本地命令。进程退出后工坊会显示结果。',"Run this from your project folder. You can replace the command after --. The studio shows the result when it exits.")
        }else if(mode==='task'){
          text=JSON.stringify({label:t('Cloud Code · 本地测试',"Cloud Code · Local tests"),type:'process',command:runtime,args:[folder+'/src/bridge.mjs','run','cloudcode','--',runtime,'--test'],problemMatcher:[]},null,2)
          instructions=t('加入 .vscode/tasks.json 的 tasks 数组，按实际情况替换 -- 后的命令和参数，再从 VS Code 运行任务。',"Add this entry to the tasks array in .vscode/tasks.json. Choose the command after -- and run the task in VS Code.")
        }else {
          const entry={command:runtime,args:[mcp,target]}
          if(target==='deepseek'){
            text=cli+'dsh-patch'
            instructions=t('生成 DeepSeek Harness 使用的 YAML。将输出保存到独立文件，交给 dsh --patch 加载。',"Generate YAML for DeepSeek Harness. Save the output to a file and load it with dsh --patch.")
          }else if(target==='opencode'){
            text=desktop?JSON.stringify(entry,null,2):'node '+shell(mcp)+' opencode'
            instructions=desktop?t('在 opencode mcp add 中选择本地服务，分别填入下方 command 指定的程序和 args 中的两个参数。',"Choose a local server in opencode mcp add. Enter the executable and two arguments shown below."):t('在 opencode mcp add 中选择本地服务，命令为 node，参数是以下脚本路径和 opencode。',"Choose a local server in opencode mcp add. Use node with the script path and opencode as its arguments.")
          }else if(target==='codex'){
            text='codex mcp add lumapier -- '+(desktop?shell(runtime):runtime)+' '+shell(mcp)+' codex'
            instructions=t('命令会添加本地 MCP 服务。请先检查是否已有同名服务。',"This adds a local MCP server. First check for another server with the same name.")
          }else{
            text=JSON.stringify(target==='copilot'?{servers:{lumapier:{type:'stdio',...entry}}}:{mcpServers:{lumapier:entry}},null,2)
            instructions=t('将此片段合并到客户端的本机 MCP 配置中，保留已有服务。',"Merge this snippet into the local MCP configuration and keep the existing servers.")
          }
          instructions+=t(' 助手需要主动调用 lumapier_status 来报告阶段。'," Ask your agent to call lumapier_status to report its current phase.")
        }
        $('command').textContent=text
        $('instructions').textContent=(desktop&&!text.startsWith('{')?(windows?t('请使用 PowerShell。','Use PowerShell. '):t('请使用本机终端。','Use a local shell. ')):'')+instructions
        $('environment').textContent=(mode==='mcp'||mode==='run'?t('同时使用自动识别可能出现重复角色。',"Automatic detection may show a duplicate character. "):'')+(info().demo?t('正在演示，真实上报仅在实时模式中显示。',"Real events appear only in Live mode. "):'')+
          (context.port!==47631||context.customHome||context.customToken?t('请让客户端沿用服务端的自定义环境变量。',"Match the custom environment variables used by the service. "):'')+
          (desktop?t('桌面版已内置运行环境。请勿公开含本机路径的配置。',"The runtime is bundled. Keep configurations containing local paths private."):t('更多设置见项目中的 docs/connect.md。',"See docs/connect.md for more options."))
        $('copy').querySelector('span').textContent=t('复制',"Copy")
      }
      switchTabs($('methods'),methods,'try',display);display('try')
    }
    $('provider').onchange=e=>show(e.target.value)
    show($('provider').value)
    $('copy').onclick=async ()=>{
      try{await navigator.clipboard.writeText($('command').textContent);$('copy').querySelector('span').textContent=t('已复制',"Copied")}
      catch{$('copy').querySelector('span').textContent=t('请选中文本复制',"Select text to copy")}
    }
  }
  return {profile,settings,journal,connect,sync(){if($('dialog').open)syncPanel?.()}}
}
