import { t, language } from './locale.js'
import { icons } from './decor.js'
import { mountPlanner } from './planner.js'
import { research, toolbox } from './workbench.js'
import { box, node, button, label, select, input, pre, action } from './fleet-ui.js'

const live = task=>['queued','preparing','running','finishing'].includes(task.state)
const count = n=>n.toLocaleString()
const time = ms=>ms<60000 ? Math.ceil(ms/1000)+'s' : Math.floor(ms/60000)+'m '+Math.floor(ms/1000%60)+'s'
const labels=()=>t({
  preparing:'准备环境',running:'执行中',finishing:'检查中',queued:'排队中',done:'已完成',failed:'失败',blocked:'已阻塞',
  cancelled:'已停止',timeout:'超时',interrupted:'中断',low:'低',normal:'一般',high:'高',review:'复核',synthesize:'汇总',research:'调查',implement:'实现'
},{})
const statusText=key=>labels()[key]||key
const locked=()=>t('仅启动服务的窗口可以派工。请使用原来的桌面窗口，或打开 npm run serve 输出的私有链接。','Use the desktop window that started this service or the private link printed by npm run serve.')

function review(name,args,{context,preview}){
  const dialog=node('dialog','fleet-review')
  dialog.setAttribute('aria-label',t('确认操作','Confirm action'))
  const warnings={
    land:t('将改动写入工作目录，保留为未提交状态。检查下面的文件和冲突。','Apply uncommitted edits to your working directory. Check files and conflicts below.'),
    cleanup:t('清理工作树和分支。强制清理会丢弃未写回的工作。','Remove worktrees and branches. Force cleanup discards unlanded work.'),
    cancel:t('停止所选任务。远程任务可能继续计费。','Stop the selected tasks. Remote work may still incur charges.'),
    integrate:t('合并至集成工作树，并执行指定或继承的检查命令。','Merge into the integration worktree and run the selected or inherited checks.'),
    quota:t('使用本机登录状态查询服务商额度。','Contact providers using local sign-in to check allowances.'),
    sources:t('检索词将发送到选定的公开数据源。','Send the query to the selected public sources.'),
    cloud:t('远程操作可能产生费用。永久取消 Devin 会话后无法恢复。','Remote work may incur charges. Cancelling a Devin session is permanent.')
  }
  dialog.append(node('h2','',t('确认操作','Confirm action')+' · '+name),
    node('p','fl-warning',warnings[name]||t('核对目标、授权与费用。启动工人可能向服务商发送代码、提示和报告。只运行可信命令，Git 工作树不隔离系统权限。','Check scope and cost. Workers may send code, prompts and reports to providers. Run trusted commands only. Worktrees share system permissions.')))
  if(args.sandbox==='off'||args.permissionMode==='bypassPermissions'||args.tasks?.some?.(x=>x?.sandbox==='off'||x?.cloud)||context?.tasks.some(x=>x.nextSettings?.sandbox==='off'||x.sandbox==='off'))
    dialog.append(node('p','fl-danger',t('包含云端任务或放宽权限的设置，请逐项检查。','Cloud tasks or relaxed permissions detected. Review each setting.')))
  if(preview)dialog.append(pre(preview))
  if(context)dialog.append(node('h3','',t('当前项目与继承设置','Current project and inherited settings')),pre(context))
  dialog.append(node('h3','',t('将提交以下参数','Requested parameters')),pre(args))
  const back=button(t('返回','Go back'),()=>dialog.close('cancel'))
  dialog.append(box('fl-actions fl-end',back,button(t('确认执行','Confirm and run'),()=>dialog.close('approved'),'gold')))
  document.body.append(dialog)
  return new Promise(resolve=>{
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='approved')}
    dialog.showModal()
    back.focus({preventScroll:true})
  })
}

export function createFleet({control,portrait,showLive,sync,kindOf}){
  const dialog=document.getElementById('fleet')
  let board={runs:[]},tools=[],selected='',focused='',tab='',body,nav,indicator,warning,cleanup
  let generation=0, polling=false, joined=false, dirty=false
  let timer, stageKey='[]', crewKey=''
  const draft={}, lab={}, explorer={}
  async function request(body){
    if(!control)throw Error(locked())
    const response=await fetch('/api/workers',{method:'POST',redirect:'error',credentials:'omit',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+control},body:JSON.stringify(body)})
    if(response.status===401)throw Error(locked())
    const data=await response.json().catch(()=>({error:'HTTP '+response.status}))
    if(!response.ok||data.error)throw Error(data.error||'HTTP '+response.status)
    return data
  }
  async function call(name,args={}){
    const saved=structuredClone(args)
    let data=await request({name,args:saved})
    if(data.review){
      if(!dialog.open||!await review(name,saved,data.review))throw new DOMException(t('已取消，未执行。','Cancelled. No changes made.'),'AbortError')
      data=await request({name,args:saved,ticket:data.review.ticket})
    }
    // Successful dispatches refresh through onRun, after selecting the new run.
    if(!['snapshot','tools','engines','plan','analyze','dispatch'].includes(name))void refresh()
    return data.result
  }
  const current=()=>board.runs.find(r=>r.id===selected)||board.runs[0]
  function close(){
    document.querySelector('.fleet-review')?.close('cancel')
    dialog.close()
  }
  dialog.onclose=()=>{
    cleanup?.();cleanup=null;generation++
    // A demo or interrupted re-open must not detach a previously live board.
    if(!joined&&crewKey){joined=true;void refresh()}
    else schedule()
  }
  dialog.onclick=e=>{if(e.target===dialog)close()}
  function banner(){
    const running=board.runs.reduce((n,r)=>n+r.tasks.filter(live).length,0)
    indicator.textContent=(board.hub?'Hub':t('本机','Local'))+' · '+(running?running+t(' 项待完成',' pending'):t('就绪','Ready'))
    indicator.dataset.ready='true'
  }
  function accept(next){
    board=next
    // Wall time and token counts update the board, not the studio portraits.
    const key=JSON.stringify(board.runs.map(r=>r.tasks.map(t=>[t.stageKey,t.phase,t.now])))
    if(key!==crewKey){crewKey=key;sync(board)}
  }
  function schedule(){
    clearTimeout(timer)
    if(!joined||document.hidden)return
    const active=board.runs.some(r=>r.tasks.some(live))
    if(dialog.open||active)timer=setTimeout(refresh,dialog.open&&active?1500:4000)
  }
  // The public stream only signals stage changes. Fetch details via the
  // authenticated route, skipping unrelated log/CLI updates.
  function changed(agents){
    const key=JSON.stringify(agents.filter(a=>a.source==='worker').map(a=>[a.id,a.provider,a.state]))
    if(key===stageKey)return
    stageKey=key
    if(joined&&!document.hidden)void refresh()
  }
  function refresh(){
    if(!joined)return
    if(polling){dirty=true;return polling}
    clearTimeout(timer)
    polling=readBoard(generation).finally(()=>{
      polling=false
      if(dirty){dirty=false;return refresh()}
      schedule()
    })
    return polling
  }
  async function readBoard(version){
    try{
      const next=await call('snapshot')
      if(version!==generation)return
      const redraw=dialog.open&&tab==='runs'&&JSON.stringify(board.runs)!==JSON.stringify(next.runs)
      accept(next)
      if(dialog.open){
        banner()
        warning.hidden=true
        if(redraw)body.update?.()
      }
    }catch(e){
      if(version===generation && dialog.open){warning.hidden=false;warning.textContent=e.message;indicator.textContent=t('连接中断','Disconnected')}
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer)
    else if(joined)void refresh()
  })
  function show(which){
    cleanup?.();cleanup=null
    tab=which
    for(const el of nav.children)el.setAttribute('aria-pressed',el.dataset.tab===which)
    const page=box('fl-page')
    body.replaceWith(page);body=page
    const openTools=(name,args)=>{
      Object.assign(explorer,{name,json:JSON.stringify(args,null,2)})
      show('tools')
    }
    const onRun=async id=>{
      const version=generation
      await refresh()
      if(version!==generation||!dialog.open)return
      selected=id;focused=''
      show('runs')
    }
    const options={call,portrait,tools,onRun,openTools,run:current(),openPlan(batch){
      for(const k of Object.keys(draft))delete draft[k]
      draft.batch=batch
      show('plan')
    }}
    switch(which){
      case 'plan': cleanup=mountPlanner(page,{zh:language==='zh',call,onRun,draft});break
      case 'runs': runsPage(page,options);break
      case 'lab': research(page,options,lab);break
      case 'tools': toolbox(page,options,explorer);break
    }
  }
  async function open({runId,taskId,demo}={}){
    const version=++generation
    clearTimeout(timer)
    joined=false
    cleanup?.();cleanup=null
    if(runId)selected=runId
    focused=taskId||''
    const title=node('h2','',t('工人调度台','Worker Orchestrator'))
    title.id='fleet-title'
    const cross=button('',close,'icon')
    cross.setAttribute('aria-label',t('关闭','Close'))
    cross.append(node('b'));cross.firstChild.dataset.icon='close';icons(cross)
    indicator=node('small','fl-indicator',t('正在连接…','Connecting…'))
    const heading=box('fl-heading',portrait(4),title,indicator,cross)
    nav=node('nav','fl-nav')
    warning=node('p','fl-warning')
    warning.hidden=true
    body=box('fl-page')
    dialog.replaceChildren(heading,nav,warning,body)
    if(!dialog.open)dialog.showModal()
    if(demo){
      indicator.textContent=t('演示','Demo')
      body.append(node('p','hint',t('演示中的小动物是模拟会话。切回实时工坊后，可以离线编排任务。只有确认派工才会启动工人。','Demo characters are simulated. Switch to Live to plan offline. Workers start only after confirmation.')),
        button(t('进入实时调度台','Open live planner'),()=>{showLive();open()},'gold'))
      return
    }
    try{
      const [catalog,next]=await Promise.all([call('tools'),call('snapshot')])
      if(version!==generation||!dialog.open)return
      tools=catalog;joined=true;accept(next);banner();schedule()
      const tabs={plan:t('编排任务','Plan'),runs:t('运行与复核','Runs & review'),lab:t('研究工作台','Research'),tools:t('全部工具','All tools')}
      for(const [key,name] of Object.entries(tabs)){
        const btn=button(name,()=>show(key),'')
        btn.dataset.tab=key
        nav.append(btn)
      }
      show(runId?'runs':tab||((board.runs.some(r=>r.tasks.some(live)))?'runs':'plan'))
    }catch(e){
      if(version!==generation)return
      indicator.textContent=t('尚未连接','Unavailable')
      body.append(node('p','fl-warning',e.message),button(t('重试','Retry'),()=>open()))
    }
  }

  function runsPage(page,{openTools}){
    const toolbar=box('fl-actions')
    const picker=select(t('选择运行','Select run'),[],selected,id=>{selected=id;focused='';show('runs')})
    picker.className='field fl-picker'
    const output=box('fl-output')
    const go=(text,name,args={},cls)=>action(text,()=>call(name,args),output,cls)
    function edit(text,name,base,fields){
      return button(text,()=>{
        const params={...base}
        const response=box('fl-output')
        const grid=box('fl-inputs')
        for(const [key,title,area] of fields){
          const control=input('',v=>{if(v.trim())params[key]=v.trim();else delete params[key]},area)
          const field=label(title,control)
          if(area)field.classList.add('fl-wide')
          grid.append(field)
        }
        const editJSON=button(t('高级参数…','Advanced…'),()=>openTools(name,params))
        output.replaceChildren(node('h3','',text+' · '+(base.taskId||base.runId)),grid,
          box('fl-actions',action(t('核对并执行…','Review and run…'),async()=>{
            if(name==='retry'&&!params.feedback)throw Error(t('请填写返工意见。','Enter feedback.'))
            if(name==='acceptance'&&base.action==='check'&&(!params.ci||!params.smoke))throw Error(t('请分别提供可信的 CI 和运行验证命令。','Enter both trusted CI and smoke commands.'))
            if(name==='acceptance'&&base.action==='audit'&&!params.engine)throw Error(t('请指定复核引擎。','Choose an audit engine.'))
            return call(name,params)
          },response,'gold'),editJSON),response)
        grid.querySelector('textarea,input').focus()
        output.scrollIntoView({block:'nearest'})
      })
    }
    toolbar.append(picker,go(t('高级面板 ↗','Panel ↗'),'panel'),button(t('刷新','Refresh'),refresh))
    const summary=box('fl-summary'),tasks=box('fl-tasks'),controls=box('fl-controls')
    const detail=box('fl-detail')
    page.append(toolbar,summary,tasks,detail,controls,output)
    let lastList='',lastTask='',lastControls='',lastRows=''
    function update(){
      const run=current()
      const runs=board.runs.map(r=>[r.id,(r.repo.split(/[\\/]/).pop()||r.repo)+'  ·  '+r.id+(r.landed?t('  · 已写回','  · landed'):'')])
      if(lastList!==JSON.stringify(runs)){
        lastList=JSON.stringify(runs)
        picker.replaceChildren(...runs.map(([id,text])=>new Option(text,id)))
      }
      picker.hidden=!run
      if(!run){
        lastControls=lastTask=lastRows=''
        summary.replaceChildren(node('p','hint',t('还没有运行中的项目。编排任务并确认派工后，在这里查看进度和补丁。','No runs yet. Plan and dispatch tasks to follow progress and review changes here.')),
          button(t('编排任务','Plan tasks'),()=>show('plan'),'gold'))
        tasks.replaceChildren();detail.replaceChildren();controls.replaceChildren()
        return
      }
      if(lastControls && lastControls!==run.id)output.replaceChildren()
      selected=picker.value=run.id
      const task=run.tasks.find(x=>x.id===focused)||run.tasks.find(live)||run.tasks[0]
      focused=task?.id
      const args={runId:run.id}
      const done=run.tasks.filter(x=>x.state==='done').length
      const reported=run.tasks.filter(x=>x.usage)
      const tokens=reported.reduce((n,x)=>n+x.usage.input+x.usage.output,0)
      const stat=(label,value)=>box('fl-stat',node('small','',label),node('strong','',value))
      const path=node('div','fl-path',run.repo)
      const stats=box('fl-stats',stat(t('完成','Completed'),done+' / '+run.tasks.length),
        stat(t('耗时','Wall time'),time(run.wallMs)),stat(t('已报告用量','Reported tokens'),reported.length?count(tokens):'—'),
        stat(t('并行上限','Concurrency'),run.maxParallel||'—'))
      summary.replaceChildren(path,stats)
      const flow=run.workflow
      const flags=[run.baseLabel,run.integrationSha?.slice(0,10),flow?.level&&t('风险 ','Risk ')+statusText(flow.level),
        run.requireReview&&t('需补丁复核','Review required'),flow?.required&&(flow.missing?.length?t('待验收 ','Missing ')+flow.missing.join(' · '):t('验收通过','Accepted')),
        flow?.conflict&&t('存在合并冲突','Merge conflict'),flow?.failedCheck&&t('集成检查失败','Integration check failed'),
        run.landed&&t('已写回','Landed'),reported.length<run.tasks.length&&t('部分用量未知','Usage incomplete')]
      summary.append(node('p','fl-flags',flags.filter(Boolean).join('   ·   ')))
      const rowsKey=JSON.stringify([run.id,task?.id,run.tasks.map(item=>[
        item.id,item.engine,item.model,item.role,item.dependsOn,item.state,item.phase,kindOf(item.stageKey)
      ])])
      if(lastRows!==rowsKey){
        lastRows=rowsKey
        const old=tasks.querySelector('button:focus')?.dataset.task
        const scroll=tasks.scrollTop
        tasks.replaceChildren()
        for(const [i,item] of run.tasks.entries()){
          const pick=button('',()=>{focused=item.id;update()},'fl-task')
          pick.dataset.task=item.id
          pick.setAttribute('aria-pressed',item===task)
          const name=node('strong','',item.id)
          const worker=item.engine+(item.model?' · '+item.model:'')
          const deps=item.dependsOn?.length?' ← '+item.dependsOn.join(', '):''
          const state=node('span','fl-state',statusText(item.state));state.dataset.phase=item.phase
          pick.append(portrait(kindOf(item.stageKey)??i%8),box('fl-name',name,node('small','',worker)),node('span','fl-role',statusText(item.role)+deps),state,
            node('small','fl-time',time(item.elapsedMs)))
          tasks.append(pick)
          if(old===item.id)pick.focus({preventScroll:true})
        }
        tasks.scrollTop=scroll
      }else{
        for(const [i,el] of tasks.querySelectorAll('.fl-time').entries()){
          const elapsed=time(run.tasks[i].elapsedMs)
          if(el.textContent!==elapsed)el.textContent=elapsed
        }
      }
      const taskKey=JSON.stringify([run.id,task?.id,task?.state,task?.attempts,task?.verdict,task?.verify,task?.changed,task?.title,task?.effort,task?.outOfScope])
      if(task && taskKey!==lastTask){
        lastTask=taskKey
        const focus={...args,taskIds:[task.id]}
        const facts=[task.title||task.id,task.effort,t('尝试 ','Attempts ')+task.attempts,
          t('更改文件 ','Files ')+task.changed,task.verify&&t('检查 ','Check ')+task.verify,task.verdict,
          task.outOfScope&&t('越界文件 ','Out of scope ')+task.outOfScope].filter(Boolean)
        const actions=box('fl-actions')
        if(live(task))actions.append(go(t('停止任务','Stop task'),'cancel',focus))
        else actions.append(go(t('报告与补丁','Report & patch'),'result',focus),
          edit(t('返工…','Retry…'),'retry',{...args,taskId:task.id},[
            ['feedback',t('返工意见','Feedback'),true],['engine',t('更换引擎（可选）','Switch engine (optional)')],['model',t('更换模型（可选）','Switch model (optional)')]]))
        const now=node('p','hint')
        now.dataset.progress=''
        detail.replaceChildren(node('strong','',facts.join(' · ')),now,actions)
      }
      if(task)detail.querySelector('[data-progress]').textContent=task.error||task.now||''
      if(run.id!==lastControls){
        lastControls=run.id
        const group=(title,...buttons)=>box('fl-group',node('h3','',title),box('fl-actions',...buttons))
        controls.replaceChildren(group(t('运行','Run'),
          go(t('获取新结果','New results'),'wait',{...args,mode:'any',format:'review',timeoutSec:1,batchSize:3}),
          go(t('用量与检查','Insights'),'insights',args),go(t('复盘','Retrospective'),'retrospective',args),
          go(t('全部停止','Stop all'),'cancel',args)),
        group(t('集成与验收','Integration'),
          go(t('集成改动','Integrate'),'integrate',args),go(t('验收状态','Acceptance'),'acceptance',{...args,action:'status'}),
          edit(t('独立复核…','Audit…'),'acceptance',{...args,action:'audit'},[
            ['engine',t('复核引擎','Reviewer engine')],['model',t('模型（可选）','Model (optional)')],['focus',t('验收标准','Acceptance criteria'),true]]),
          edit(t('运行检查…','Checks…'),'acceptance',{...args,action:'check'},[
            ['ci',t('可信 CI 命令','Trusted CI command')],['smoke',t('可信运行验证命令','Trusted smoke command')]])),
        group(t('交付','Delivery'),
          go(t('预演写回','Preview write'),'land',{...args,dryRun:true}),
          go(t('写回项目','Apply to project'),'land',{...args,dryRun:false}),
          go(t('清理工作树','Cleanup'),'cleanup',args)))
        if(run.studyRun)controls.append(group(t('研究','Research'),
          go(t('检查证据','Evidence'),'research',{...args,action:'status'}),
          go(t('导出稿件','Export report'),'research',{...args,action:'report'})))
      }
    }
    page.update=update
    update()
  }
  return {open,close,changed}
}
