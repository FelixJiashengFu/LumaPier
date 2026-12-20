import { drawPortrait } from './pals.js'

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const efforts = ['none','minimal','low','medium','high','xhigh','max','ultra']
const roles = ['research','implement','synthesize','review']
const localEngines = ['codex','muse','dsh','claude','gemini','opencode','zcode','kimi','minimax']
const stringList = xs => Array.isArray(xs) && xs.every(x => typeof x === 'string')
const isRecord = o => o && typeof o === 'object' && !Array.isArray(o)
const language = zh => (cn,en) => zh ? cn : en

// Templates contain no setup or shell commands. Merely selecting one never starts a worker.
export function starter(key,zh){
  const t=language(zh)
  const defaults={base:'head',sandbox:'on',workflow:'adaptive',maxParallel:2,maxTokens:60000}
  const research=(id,engine,prompt)=>({id,engine,role:'research',prompt})
  if(key==='single')return {...defaults,tasks:[research('inspect','codex','')]}
  if(key==='csv')return {...defaults,requireReview:true,strictScope:true,requireAcceptance:true,tasks:[
    research('edge','muse',t('找出带引号的逗号触发 CSV 字段切分错误的最小输入，给出预期结果。不要修改文件。','Find a minimal CSV input where quoted commas break parsing. Give the expected fields without editing files.')),
    research('contract','codex',t('检查 CSV 调用点和测试，列出接口兼容性要求。不要修改文件。','Inspect CSV callers and tests. Report compatibility requirements without editing files.')),
    {id:'patch',role:'synthesize',engine:'codex',dependsOn:['edge','contract'],files:['src/csv.rs','tests/csv.rs'],
      prompt:t('结合两份报告复现 CSV 问题，增加回归测试，修复解析器并保持公开接口不变。','Use both reports to reproduce the CSV issue, add a regression test and fix the parser while preserving its public API.')},
    {id:'audit',role:'review',engine:'muse',dependsOn:['patch'],prompt:t('独立检查补丁、空字段和引号转义。给出测试或代码行证据，不改文件。结尾一行写 VERDICT: PASS 或 VERDICT: REVISE。','Check the diff for empty fields and escaped quotes. Cite tests or line evidence without editing files. End with VERDICT: PASS or VERDICT: REVISE.')}
  ]}
  return {...defaults,tasks:[
    research('structure','codex',t('阅读项目入口和核心模块，标出关键数据流与可能出错的位置。引用文件和行号，不要修改文件。','Trace the entry point and key data flows. Cite likely failure points by file and line. Do not edit files.')),
    research('coverage','muse',t('独立检查测试覆盖，找出未验证的边界条件，给出最小复现步骤。不要修改文件。','Check test coverage independently. Give minimal reproduction steps for uncovered edge cases. Do not edit files.')),
    {...research('summary','codex',t('对照两份报告核实证据，列出最值得优先处理的三个问题与验证办法。不要修改文件。','Cross-check both reports. Rank the top three findings and explain how to verify each. Do not edit files.')),dependsOn:['structure','coverage']}
  ]}
}

// Validate editable shapes without dropping advanced fields (study, risks, engineLimits, etc.).
// The orchestrator performs the authoritative graph, engine and risk validation.
export function parseBatch(json,zh){
  const t=language(zh)
  const batch=JSON.parse(json)
  if(!isRecord(batch)||!Array.isArray(batch.tasks)||!batch.tasks.length||batch.tasks.length>1024)
    throw new Error(t('请提供包含 1–1024 个任务的 tasks 数组。','Supply a tasks array with 1–1024 entries.'))
  for(const key of ['maxParallel','maxTokens']){
    if(batch[key]!==undefined&&(!Number.isSafeInteger(batch[key])||batch[key]<1))
      throw new Error(key+t(' 必须是正整数。',' must be a positive integer.'))
  }
  for(const key of ['strictScope','requireReview','requireAcceptance']){
    if(batch[key]!==undefined&&typeof batch[key]!=='boolean')
      throw new Error(key+t(' 必须是布尔值。',' must be a boolean.'))
  }
  const ids=new Set()
  for(const task of batch.tasks){
    if(!isRecord(task)||typeof task.id!=='string'||!idPattern.test(task.id)||ids.has(task.id))
      throw new Error(t('任务编号须唯一，只能用字母、数字、短横线和下划线，以字母或数字开头，最多 40 个字符。','Use unique task IDs of up to 40 letters, digits, hyphens or underscores. Start with a letter or digit.'))
    ids.add(task.id)
    if((task.role!==undefined&&!roles.includes(task.role))||
      ['dependsOn','files'].some(k=>task[k]!==undefined&&!stringList(task[k])))
      throw new Error(task.id+t(' 的角色、依赖或文件列表格式不正确。',' has an invalid role, dependency list or file list.'))
  }
  for(const obj of [batch,...batch.tasks]){
    if(['repo','base','context','engine','model','prompt','verify','setup'].some(k=>obj[k]!==undefined&&typeof obj[k]!=='string')||
       (obj.effort!==undefined&&!efforts.includes(obj.effort)))
      throw new Error(t('请检查文本字段和推理档位的格式。','Check text fields and reasoning effort values.'))
  }
  return batch
}

export function dispatchedId(result){
  if(typeof result?.runId==='string'&&/^[\w-]+$/.test(result.runId))return result.runId
  return typeof result==='string'?result.match(/^(?:(?:Started|Added) \d+ task\(s\) in run |Run )([\w-]+)(?:;| ·)/)?.[1]:undefined
}

function node(tag,cls='',text=''){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  return el
}
function button(text,fn,cls='soft'){
  const el=node('button',cls,text)
  el.type='button'
  el.onclick=fn
  return el
}
function details(label,opened=false){
  const box=node('details')
  box.open=opened
  box.append(node('summary','',label))
  return box
}

export function mountPlanner(container,{zh,call,onRun,draft={}}){
  const t=language(zh)
  const roleNames=zh?['调查','实现','综合实现','复核']:['Research','Implement','Synthesize','Review']
  const roleName=task=>roleNames[roles.indexOf(task.role??'implement')]
  const title=t('任务编号','Task ID')
  const root=node('section','lp-plan')
  const editor=node('div','lp-editor')
  const message=node('p','lp-message')
  const preview=node('div','lp-preview')
  const engines=new Map(localEngines.map(id=>[id,id]))
  if(!draft.batch){
    draft.batch=starter('audit',zh)
    draft.template='audit'
  }else if(draft.template&&draft.zh!==zh){
    const {repo}=draft.batch
    draft.batch=starter(draft.template,zh)
    if(repo)draft.batch.repo=repo
    delete draft.plan
  }
  draft.zh=zh
  let batch=draft.batch
  let active=true,pending=false,roster,engineMenu
  message.setAttribute('role','alert')
  root.append(editor,message,preview)
  container.replaceChildren(root)

  function invalidate(){
    delete draft.plan
    delete draft.template
    const templates=editor.querySelector('[data-templates]')
    if(templates)templates.value=''
    message.textContent=''
    preview.replaceChildren()
  }
  function error(text){
    message.textContent=text
    message.scrollIntoView({block:'nearest'})
  }
  function field(name,obj,key,options={}){
    const {type='text',choices,placeholder='',wide=false}=options
    const label=node('label',wide?'lp-span':'',name)
    const input=node(choices?'select':type==='area'||type==='lines'?'textarea':'input')
    if(choices){
      for(const [value,desc] of choices)input.add(new Option(desc,value))
      if(obj[key]!=null&&![...input.options].some(o=>o.value===obj[key]))input.add(new Option(obj[key],obj[key]))
    }else if(input.tagName==='INPUT')input.type=type
    if(type==='number')input.min=1
    input.autocomplete='off'
    input.placeholder=placeholder
    const value=obj[key]??options.fallback??''
    input.value=type==='lines'?value.join('\n'):value
    input.oninput=()=>{
      invalidate()
      let value=input.value
      if(type==='lines')value=value.split('\n').map(x=>x.trim()).filter(Boolean)
      if(type==='number'&&value)value=Number(value)
      if(type==='lines'?!value.length:value===''&&!options.keepEmpty)delete obj[key]
      else obj[key]=value
      options.changed?.()
    }
    label.append(input)
    return label
  }
  function checkbox(name,key){
    const label=node('label','lp-check')
    const input=node('input')
    input.type='checkbox'
    input.checked=!!batch[key]
    input.onchange=()=>{batch[key]=input.checked;invalidate()}
    label.append(input,name)
    return label
  }
  function setBatch(next,template){
    invalidate()
    batch=draft.batch=next
    draft.template=template
    draft.selected=0
    delete draft.json
    render()
  }
  function jsonEditor(){
    const source=node('textarea','lp-json')
    source.setAttribute('aria-label',t('派工参数 JSON','Dispatch JSON'))
    source.spellcheck=false
    source.value=draft.json
    source.oninput=()=>{draft.json=source.value;message.textContent=''}
    const actions=node('div','lp-actions')
    const file=node('input')
    file.type='file'
    file.accept='.json,application/json'
    file.hidden=true
    file.onchange=async()=>{
      const chosen=file.files[0]
      if(!chosen)return
      try{
        if(chosen.size>8*1024*1024)throw new Error(t('文件超过 8 MiB。','File exceeds 8 MiB.'))
        const text=await chosen.text()
        if(active&&source.isConnected){draft.json=source.value=text;message.textContent=''}
      }catch(e){error(e.message)}
      file.value=''
    }
    const copy=button(t('复制 JSON','Copy JSON'),async()=>{
      try{
        await navigator.clipboard.writeText(source.value)
        copy.textContent=t('已复制','Copied')
      }catch{source.focus();source.select();error(t('已全选，请手动复制。','Selected all. Copy manually.'))}
    })
    actions.append(file,button(t('导入文件','Import file'),()=>file.click()),copy,node('i','lp-push'),
      button(t('取消','Cancel'),()=>{delete draft.json;render()}),
      button(t('应用到表单','Apply to form'),()=>{
        try{setBatch(parseBatch(source.value,zh))}catch(e){error(e.message)}
      },'gold'))
    editor.append(node('p','lp-note',t('粘贴完整的派工参数，或导入 JSON 文件。请检查命令、云端授权与沙箱选项。应用后仍需预演和确认。','Paste dispatch arguments or import JSON. Check commands, cloud permissions and sandbox options. A preview and confirmation still follow.')),source,actions)
  }
  function taskList(){
    batch.tasks.forEach((task,i)=>{
      let pick=roster.children[i]
      if(!pick){
        pick=button('',()=>{draft.selected=i;taskEditor()},'lp-pick')
        const face=node('canvas')
        face.width=face.height=34
        face.setAttribute('aria-hidden','true')
        drawPortrait(face.getContext('2d'),i%8,17,17,250)
        const text=node('span')
        text.append(node('strong'),node('small'))
        pick.append(face,text)
        roster.append(pick)
      }
      pick.setAttribute('aria-pressed',i===draft.selected)
      pick.querySelector('strong').textContent=task.id
      pick.querySelector('small').textContent=roleName(task)+' · '+(task.engine||batch.engine||t('默认','Default'))
      pick.title=task.id+(task.dependsOn?.length?' ← '+task.dependsOn.join(', '):'')
    })
  }
  const available=()=>[['',batch.engine??t('跟随默认','Inherit')],...engines]
  function taskEditor(){
    const position=draft.selected
    const task=batch.tasks[position]
    taskList()
    const grid=node('div','lp-grid lp-fields')
    editor.querySelector('.lp-task').replaceChildren(grid)
    const idField=field(title,task,'id')
    const id=idField.lastChild
    id.maxLength=40
    id.oninput=()=>{invalidate();id.setCustomValidity('')}
    id.onchange=()=>{
      const value=id.value.trim()
      if(!idPattern.test(value)||batch.tasks.some(x=>x!==task&&x.id===value)){
        id.setCustomValidity(t('请使用唯一编号，以字母或数字开头，可含 - 和 _。','Choose a unique ID starting with a letter or digit. Hyphens and underscores are allowed.'))
        id.reportValidity()
        return
      }
      for(const x of batch.tasks)if(x.dependsOn)x.dependsOn=x.dependsOn.map(ref=>ref===task.id?value:ref)
      id.value=task.id=value
      taskList()
    }
    const main=node('div','lp-grid lp-two lp-span')
    main.append(idField,field(t('分工','Role'),task,'role',{choices:roles.map((v,i)=>[v,roleNames[i]]),fallback:'implement',changed:taskEditor}))
    const engine=field(t('引擎','Engine'),task,'engine',{choices:available(),changed:taskList})
    engineMenu=engine.lastChild
    grid.append(main,engine,
      field(t('模型','Model'),task,'model',{placeholder:batch.model||t('引擎默认','Default'),keepEmpty:true}),
      field(t('推理','Effort'),task,'effort',{choices:[['',batch.effort||t('默认','Default')],...efforts.map(v=>[v,v])]}),
      field(t('任务说明','Instructions'),task,'prompt',{type:'area',wide:true,placeholder:t('写明目标、范围和完成标准','Describe the goal, scope and acceptance criteria')}))
    if(batch.tasks.length>1||task.dependsOn?.length){
      const deps=node('div','lp-deps lp-span')
      deps.append(node('span','',t('等待完成','Wait for')))
      const ids=new Set([...batch.tasks.filter(x=>x!==task).map(x=>x.id),...task.dependsOn??[]])
      for(const ref of ids){
        const dep=button(ref,()=>{
          const list=new Set(task.dependsOn)
          if(list.has(ref))list.delete(ref)
          else list.add(ref)
          if(list.size)task.dependsOn=[...list]
          else delete task.dependsOn
          dep.setAttribute('aria-pressed',list.has(ref))
          invalidate()
          taskList()
        },'lp-dep')
        dep.setAttribute('aria-pressed',!!task.dependsOn?.includes(ref))
        deps.append(dep)
      }
      grid.append(deps)
    }
    const writes=!['research','review'].includes(task.role)
    if(writes||task.files?.length)grid.append(field(t('文件范围 · 每行一个路径或通配符','Scope · one path or glob per line'),task,'files',{type:'lines',wide:true,placeholder:'src/**\ntest/*.mjs'}))
    const actions=node('div','lp-actions lp-span')
    const verify=details(t('验证命令','Verification command'),!!task.verify)
    verify.className='lp-span'
    verify.append(field(t('仅输入可信的本机命令','Trusted local commands only'),task,'verify',{placeholder:batch.verify??'npm test',keepEmpty:true}))
    if(batch.tasks.length>1){
      const remove=button(t('删除任务','Remove task'),()=>{
        const prompt=node('div','lp-actions lp-span')
        prompt.append(node('span','',t('同时移除对此任务的依赖？','Also remove dependencies on this task?')),
          button(t('取消','Cancel'),taskEditor),button(t('确认删除','Remove'),()=>{
            batch.tasks.splice(position,1)
            for(const other of batch.tasks)if(other.dependsOn)other.dependsOn=other.dependsOn.filter(id=>id!==task.id)
            draft.selected=Math.min(position,batch.tasks.length-1)
            invalidate()
            render()
          }))
        actions.replaceWith(prompt)
      },'lp-remove')
      actions.append(node('i','lp-push'),remove)
    }
    grid.append(verify,actions)
  }
  function visualEditor(){
    const head=node('div','lp-actions')
    const templates=node('select')
    templates.setAttribute('aria-label',t('使用模板','Use a template'))
    templates.dataset.templates=''
    templates.add(new Option(t('自定义计划','Custom plan'),''))
    templates.options[0].disabled=true
    for(const [id,label] of [['audit',t('并行体检 · 仅报告','Project audit · reports')],['csv',t('CSV 修复与复核','CSV fix & review')],['single',t('单个任务','Single task')]])templates.add(new Option(label,id))
    templates.value=draft.template??''
    const confirm=node('div','lp-actions lp-swap')
    templates.onchange=()=>{
      const key=templates.value
      confirm.replaceChildren()
      if(!key)return
      const next=starter(key,zh)
      function use(){
        if(batch.repo)next.repo=batch.repo
        setBatch(next,key)
      }
      if(!draft.template){
        confirm.append(node('span','',t('替换当前任务和设置？保留项目路径。','Replace tasks and settings? The project path stays.')),
          button(t('取消','Cancel'),()=>{confirm.replaceChildren();templates.value=''}),button(t('替换','Replace'),use))
      }else use()
    }
    head.append(node('strong','',t('任务计划','Task plan')),node('i','lp-push'),templates,
      button(t('编辑 JSON','Edit JSON'),()=>{draft.json=JSON.stringify(batch,null,2);render()}))
    const settings=node('div','lp-grid lp-settings')
    settings.append(field(t('Git 项目路径','Git project path'),batch,'repo',{placeholder:t('绝对路径，预演时可留空','Absolute path, optional for preview')}),
      field(t('起点','Base'),batch,'base',{fallback:'snapshot',choices:[['head','HEAD'],['snapshot',t('含未提交改动','Working copy')]]}),
      field(t('并行数','Parallel'),batch,'maxParallel',{type:'number',placeholder:'6'}),
      field(t('Token 软上限','Token soft cap'),batch,'maxTokens',{type:'number',placeholder:t('不设上限','No limit')}))
    const options=details(t('调度策略、复核与验收','Scheduling, review & acceptance'))
    const gates=node('div','lp-actions')
    gates.append(field(t('调度','Scheduling'),batch,'workflow',{choices:[['adaptive',t('自适应','Adaptive')],['advisory',t('仅建议','Advisory')]]}),
      checkbox(t('严格范围','Strict scope'),'strictScope'),checkbox(t('必须复核','Require review'),'requireReview'),checkbox(t('最终验收','Acceptance'),'requireAcceptance'))
    options.append(gates,field(t('共享背景','Shared context'),batch,'context',{type:'area'}),field(t('默认验证命令 · 仅输入可信命令','Default verification · trusted commands only'),batch,'verify'))
    const team=node('div','lp-team')
    const left=node('div','lp-left')
    roster=node('div','lp-roster')
    const add=button(t('＋ 添加任务','＋ Add task'),()=>{
      let n=batch.tasks.length+1
      while(batch.tasks.some(x=>x.id==='task-'+n))n++
      draft.selected=batch.tasks.length
      batch.tasks.push({id:'task-'+n,role:'research',engine:batch.engine||'codex',prompt:''})
      invalidate()
      render()
      roster.lastChild.scrollIntoView({block:'nearest',inline:'nearest'})
      editor.querySelector('.lp-task textarea').focus()
    })
    add.disabled=batch.tasks.length>=1024
    left.append(roster,add)
    team.append(left,node('div','lp-task'))
    editor.append(head,confirm,settings,options,team)
    if(!batch.tasks[draft.selected])draft.selected=0
    taskEditor()
    if(draft.selected)roster.children[draft.selected].scrollIntoView({block:'nearest',inline:'nearest'})
    const bottom=node('div','lp-actions')
    const plan=button(t('预演计划','Preview plan'),()=>submit(false),'gold')
    plan.dataset.previewPlan=''
    bottom.append(node('span','lp-note lp-push',t('预演只计算依赖和风险，不启动模型。','Preview checks dependencies and risk locally, without models.')),plan)
    editor.append(bottom)
  }
  function renderPlan(){
    preview.replaceChildren()
    if(!draft.plan||draft.plan.key!==JSON.stringify(batch))return
    const {waves,risk,start,criticalPath,warnings}=draft.plan.result
    const head=node('div','lp-actions')
    const severity={low:t('低风险','Low risk'),normal:t('常规风险','Normal risk'),high:t('高风险','High risk')}
    head.append(node('strong','lp-push',t('依赖顺序','Dependency order')),node('strong',risk.level==='high'?'lp-warn':'lp-ok',severity[risk.level]??risk.level))
    const route=node('ol','lp-waves')
    for(const [i,wave] of waves.entries()){
      const stage=node('li','lp-actions')
      stage.append(node('small','',t('第 '+(i+1)+' 层','Layer '+(i+1))))
      for(const id of wave)stage.append(node('span',start.includes(id)?'lp-start':'',id))
      route.append(stage)
    }
    preview.append(head,route,node('p','lp-note',t('首批启动','Starts first')+' · '+start.join(', ')),
      node('p','lp-note',t('关键路径','Critical path')+' · '+criticalPath.join(' → ')))
    const gates=[risk.strictScope&&t('严格范围','Strict scope'),batch.requireReview&&t('必须复核','Review required'),risk.requireAcceptance&&t('最终验收','Acceptance required')].filter(Boolean)
    if(gates.length)preview.append(node('p','lp-note',gates.join(' · ')))
    if(risk.reasons.length)preview.append(node('p','lp-warn',risk.reasons.join(' · ')))
    if(risk.requireAcceptance)preview.append(node('p','lp-warn',t('写回前须对同一集成提交完成独立复核、CI 和运行验证。','Landing requires independent review, CI and a runtime check of the same integration commit.')))
    for(const warning of warnings)if(!warning.startsWith('Landing requires integrated commit'))preview.append(node('p','lp-warn',warning))
    const raw=details(t('查看完整预演与派工参数','Inspect full preview and dispatch arguments'))
    raw.append(node('pre','',JSON.stringify({plan:draft.plan.result,dispatch:batch},null,2)))
    preview.append(raw)
    const note=!/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(batch.repo??'')?t('先填写 Git 项目绝对路径，再预演并派工。','Enter an absolute Git project path, then preview again to dispatch.'):
      batch.tasks.some(x=>!x.prompt?.trim())?t('请补充所有任务说明。','Provide instructions for every task.'):
      risk.requireAcceptance&&risk.unscopedWriters?t('请给所有写入任务指定文件范围。','Set file scopes for every writing task.'):''
    const actions=node('div','lp-actions')
    const launch=button(t('确认派工…','Review & dispatch…'),()=>submit(true),'gold')
    launch.disabled=!!note
    actions.append(node('span','lp-note lp-push',note||t('派工可能发送代码和提示词并产生费用。Git 工作树不隔离系统权限。','Dispatch may share code and prompts and incur costs. Git worktrees do not isolate system permissions.')),launch)
    preview.append(actions)
  }
  async function submit(dispatch){
    if(!active||pending)return
    const invalid=editor.querySelector(':invalid')
    if(invalid){invalid.reportValidity();return}
    const key=JSON.stringify(batch)
    if(dispatch&&key!==draft.plan?.key)return
    // Do not offer this preview for a second launch if the panel is reopened
    // while the first launch or a fresh preview is still in flight.
    const previous=draft.plan
    delete draft.plan
    if(!dispatch)preview.replaceChildren()
    pending=true
    editor.inert=preview.inert=true
    message.textContent=t('处理中…','Working…')
    try{
      const args=parseBatch(key,zh)
      const result=await call(dispatch?'dispatch':'plan',args)
      if(!active||key!==JSON.stringify(batch))return
      message.textContent=''
      if(dispatch){
        if(!result){draft.plan=previous;renderPlan();return}
        preview.replaceChildren()
        const id=dispatchedId(result)
        if(id)onRun(id)
        else error(t('已收到派工响应，请到运行列表核对，避免重复派工。','Dispatch returned. Check Runs before submitting again.'))
      }else{
        draft.plan={key,result}
        renderPlan()
        preview.scrollIntoView({block:'nearest'})
      }
    }catch(e){
      if(!active)return
      if(e.name==='AbortError'&&dispatch){
        draft.plan=previous
        message.textContent=''
      }else{
        preview.replaceChildren()
        error(e.message)
      }
    }finally{
      pending=false
      editor.inert=preview.inert=false
    }
  }
  function render(){
    editor.replaceChildren()
    preview.replaceChildren()
    message.textContent=''
    if(draft.json!==undefined)jsonEditor()
    else {visualEditor();renderPlan()}
  }
  render()
  // Catalogue lookup only. Do not opt in to provider quota requests.
  call('engines',{}).then(result=>{
    if(!active||typeof result!=='string')return
    for(const line of result.split('\n')){
      const match=/^([\w-]+) — .*? \[(.*?)\] default-model:/.exec(line)
      if(!match||match[1].endsWith('-cloud'))continue
      const [,id,where]=match
      engines.set(id,id+(where==='not found'?t(' · 未检测到',' · not found'):''))
    }
    if(engineMenu?.isConnected){
      const id=engineMenu.value
      for(const [key,text] of available()){
        const option=[...engineMenu.options].find(x=>x.value===key)
        if(option)option.text=text
        else engineMenu.add(new Option(text,key))
      }
      engineMenu.value=id
    }
  }).catch(()=>{}) // Preview remains available even if the catalogue cannot be probed.
  return ()=>{active=false}
}
