import { t } from './locale.js'
import { box, node, button, label, select, input, pre, showResult, action } from './fleet-ui.js'
import { dispatchedId } from './planner.js'

const examples=(run)=> {
  const runId=run?.id||'', taskId=run?.tasks[0]?.id||'', repo=run?.repo||''
  return {
    compose:{pattern:'jury',goal:t('改进 CSV 解析，保留现有接口。','Improve CSV handling and preserve the public API.'),
      workers:[{engine:'codex'},{engine:'muse'}],lead:{engine:'codex'},reviewers:[{engine:'muse'}],files:['src/csv.rs'],maxTokens:60000},
    plan:{tasks:[{id:'read',role:'research'},{id:'report',role:'research',dependsOn:['read']}]},
    dispatch:{repo,base:'head',sandbox:'on',tasks:[{id:'inspect',prompt:'',role:'research',engine:'codex'}]},
    sessions:{limit:50}, status:runId?{runId}:{}, engines:{}, quota:{engines:['codex']}, cloud:{action:'list'},
    math:{action:'doctor'},research:{action:'studio'},sources:{sources:[]},
    lessons:{action:'list',repo},acceptance:{runId,action:'status'},
    compare:{baseline:[{caseId:'A',passed:false}],collaboration:[{caseId:'A',passed:true}]},
    wait:{runId,mode:'any',format:'review',timeoutSec:2,batchSize:3},
    retry:{runId,taskId,feedback:''},land:{runId,dryRun:true}
  }
}

const titles=()=>t({
  engines:'本机引擎',quota:'额度',sessions:'会话',compose:'生成团队方案',plan:'离线预演',dispatch:'派工',status:'查询运行',
  wait:'等待结果',result:'报告和补丁',cancel:'停止任务',retry:'返工',insights:'用量和检查',integrate:'集成分支',acceptance:'最终验收',
  land:'写回',cleanup:'清理工作树',retrospective:'运行复盘',lessons:'项目经验',compare:'配对比较',cloud:'云端会话',
  math:'数学研究',research:'研究工作台',sources:'研究资料'
},{})

export function toolbox(page,{call,tools,run,onRun,openPlan},state){
  const names=titles()
  const entries=tools.map(({name})=>[name,names[name]?names[name]+' · '+name:name])
  const catalog=select(t('选择工具','Choose a tool'),entries,state.name||'engines',name=>load(name))
  const args=input('',value=>state.json=value,true)
  args.spellcheck=false
  args.classList.add('fl-code')
  const description=node('p','hint')
  const help=node('details','fl-schema')
  const result=box('fl-output')
  const execute=action(t('调用工具','Run tool'),async()=>{
    const name=state.name
    const data=JSON.parse(args.value)
    if(!data||Array.isArray(data)||typeof data!=='object')throw Error(t('请输入一个 JSON 对象。','Enter a JSON object.'))
    const answer=await call(name,data)
    if(name==='dispatch'&&dispatchedId(answer))return onRun(dispatchedId(answer))
    if(name==='compose' && answer?.tasks){
      showResult(result,answer)
      result.prepend(button(t('替换编排草稿并编辑','Replace plan draft and edit'),()=>openPlan(answer),'soft'))
      return
    }
    return answer
  },result,'gold')
  function load(name,restore=false){
    const tool=tools.find(x=>x.name===name)
    state.name=name
    catalog.value=name
    const data=examples(run)[name]||{runId:run?.id||''}
    args.value=state.json=restore&&state.json!==undefined?state.json:JSON.stringify(data,null,2)
    description.textContent=tool.description
    help.replaceChildren(node('summary','',t('参数与可选项','Parameters and options')),pre(tool.inputSchema))
    result.replaceChildren()
  }
  const reset=button(t('恢复示例','Reset example'),()=>load(catalog.value))
  page.append(box('fl-actions',node('strong','',tools.length+t(' 个工具',' tools')),catalog,reset),
    description,help,label(t('参数 · JSON','Arguments · JSON'),args),
    box('fl-actions',execute,node('small','',t('核对示例中的项目与运行编号。不要粘贴密钥。','Review sample paths and run IDs. Keep secrets out.'))),result)
  load(catalog.value,true)
}

export function research(page,{call,openTools,portrait,run},state){
  const output=box('fl-output')
  const open=action(t('打开完整工作台 ↗','Full workbench ↗'),()=>call('research',{action:'studio'}),output,'gold')
  const head=box('fl-lab',portrait(6),box('',node('strong','',t('从问题到稿件','From question to manuscript')),
    node('p','hint',t('在本机工作台导入资料、设计实验、管理数学课题和导出复现包。派出的工人会回到这间工坊。','Design studies, manage math projects and export reproducible bundles in the local workbench. Workers appear in this studio.'))),open)
  page.append(head,box('fl-actions',
    button(t('资料整理','Sources'),()=>openTools('sources',{sources:[]})),
    button(t('数学课题','Math projects'),()=>openTools('math',{action:'list'})),
    button(t('复核研究证据','Review evidence'),()=>openTools('research',{action:'status',runId:run?.studyRun?run.id:''}))),output)
  state.metric??=t('耗时','Duration')
  state.unit??='s'
  state.direction??='minimize'
  state.csv??=''
  const csv=input(state.csv,v=>state.csv=v,true)
  csv.spellcheck=false
  csv.classList.add('fl-table')
  csv.placeholder='caseId,baseline,A,B\nS1,12,10,11\nS2,8,9,6'
  const sample=button(t('填入模拟数据','Load example'),()=>{
    csv.value=state.csv='caseId,baseline,A,B\nS1,10,8,9\nS2,14,12,12\nS3,12,14,10\nS4,18,13,16\nS5,15,11,12\nS6,21,14,17'
    results.replaceChildren()
  })
  const results=box('fl-output')
  const analyze=action(t('离线分析','Analyze offline'),async()=>{
    const {csv,metric,unit,direction}=state
    const {summary,evidence,markdown}=await call('analyze',{csv,metric,unit,direction})
    const fmt=n=>n===null?'—':Number(n.toPrecision(5)).toString()
    results.replaceChildren()
    for(const r of summary.rounds){
      const change=node('strong',r.improvement>=0?'fl-good':'fl-danger',(r.improvement>0?'+':'')+fmt(r.improvement)+' '+unit)
      const bar=box('fl-bar')
      for(const [key,color] of [['wins','#6de8bd'],['ties','#8897b9'],['losses','#ff9189']]){
        const part=node('i')
        part.style.width=r[key]/r.pairs*100+'%'
        part.style.backgroundColor=color
        bar.append(part)
      }
      results.append(box('fl-round',
        box('fl-actions',node('strong','',r.method+' · '+metric),node('span','',fmt(r.baselineMean)+' → '+fmt(r.candidateMean)),change),
        bar,node('small','',t('改善 / 持平 / 退步','Better / equal / worse')+'   '+[r.wins,r.ties,r.losses].join(' / ')+'    ·    '+t('配对标准差 ','Paired SD ')+fmt(r.pairedSD))))
    }
    const details=node('details','fl-schema')
    details.append(node('summary','',t('复用分析结果与证据 JSON','Reuse report and evidence JSON')),pre(markdown),pre(evidence))
    results.append(node('p','hint',t('改善值为正表示优于基线。仅汇总导入数据，未独立复现实验。','Positive improvement favors the candidate. Descriptive results from supplied data only.')),details)
    results.scrollIntoView({block:'nearest'})
  },results,'gold')
  page.append(node('h3','',t('配对数据分析','Paired measurements')),
    box('fl-fields',label(t('指标','Metric'),input(state.metric,v=>state.metric=v)),
      label(t('单位','Unit'),input(state.unit,v=>state.unit=v)),
      label(t('优化方向','Direction'),select(t('方向','Direction'),[['minimize',t('越小越好','Lower is better')],['maximize',t('越大越好','Higher is better')]],state.direction,v=>state.direction=v))),
    label(t('粘贴 CSV 或 Excel 表格 · 样本编号、基线和 1–3 个方案','Paste CSV or TSV · caseId, baseline and 1–3 alternatives'),csv),
    box('fl-actions',analyze,sample),results)
  page.addEventListener('input',()=>results.replaceChildren())
}
