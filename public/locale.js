import { providers as originalProviders, states as zhStates, sources as zhSources } from './model.js'

const valid=value=>['en','zh'].includes(value)
const languageParam=new URLSearchParams(location.search).get('lang')
const browserLanguage=/^zh(?:-|$)/i.test(navigator.language)?'zh':'en'
let storedLanguage
try{storedLanguage=localStorage.getItem('lp.language')}catch{}
export let language=valid(languageParam)?languageParam:valid(storedLanguage)?storedLanguage:browserLanguage
export const t=(zh,en)=>language==='zh'?zh:en
export const providers={...originalProviders},states={},sources={},themes={}
const enStates={
  working:'Working',thinking:'Thinking',reading:'Reading',writing:'Writing',testing:'Testing',
  waiting:'Needs input',idle:'Idle',error:'Check task',done:'Done'
}
const enSources={worker:'Worker Orchestrator',watch:'Local log',cli:'Command line',hook:'Hook',mcp:'MCP tool',api:'Local API',demo:'Demo'}
export const defaultName=()=>t('灯岬工坊','Harbor Studio')
export const isDefault=name=>!name||name==='灯岬工坊'||name==='Harbor Studio'
const fixedDetails={
  '正在执行工具':'Running a tool','正在处理本轮任务':'Processing this turn','正在查阅资料':'Looking up references',
  '正在修改内容':'Editing files','正在运行检查':'Running checks','等待用户操作':'Waiting for your input',
  '本轮出现错误':'This turn encountered an error','本轮已停止':'This turn was stopped','已结束本轮任务':'Turn complete',
  '本次操作已结束':'Operation complete','暂未检测到新活动':'No recent activity','暂未收到新状态':'No recent updates',
  '命令未启动':'Command did not start','命令运行中':'Command in progress','命令已完成':'Command complete',
  '编写本地缓存模块':'Writing the local cache module','检查组件之间的数据流':'Reviewing data flow between components',
  '运行预览任务':'Running the preview','检查图表交互':'Testing chart interactions','查阅接入文档':'Reading the integration guide',
  '检查结束':'Review complete','整理测试样例':'Preparing test cases','等待选择导出格式':'Waiting for you to choose an export format',
  '查阅缓存接口':'Reading the cache API','示例检查未通过':'A sample check failed',
  '本地连接测试':'Testing the local connection','连接正常':'Connected'
}
export function translatedDetail(text){
  if(language==='zh')return text
  return Object.hasOwn(fixedDetails,text)?fixedDetails[text]:text.replace(/^命令退出码 (\d+)$/,'Exit code $1')
}

export function setLanguage(next){
  if(valid(next)){
    language=next
    try{localStorage.setItem('lp.language',next)}catch{}
    if(languageParam && location.protocol!=='file:'){
      const url=new URL(location.href);url.searchParams.delete('lang')
      history.replaceState(null,'',url)
    }
  }
  document.documentElement.lang=t('zh-CN','en')
  providers.other=t(originalProviders.other,'Custom agent')
  Object.assign(states,t(zhStates,enStates))
  Object.assign(sources,t(zhSources,enSources))
  sources.peer=t('配对电脑','Paired computer')
  Object.assign(themes,t({noon:'晴昼',sunset:'暮色',night:'星夜',auto:'跟随时间'},
    {noon:'Day',sunset:'Sunset',night:'Night',auto:'Local time'}))
  const $=id=>document.getElementById(id)
  const mark=(id,label)=>{
    const el=$(id)
    el.title=label;el.setAttribute('aria-label',label)
    const span=el.querySelector('span')
    if(span)span.textContent=label
  }
  document.querySelector('.segments').setAttribute('aria-label',t('数据来源','Data source'))
  $('members').setAttribute('aria-label',t('最近的助手会话','Recent agent sessions'))
  $('room').setAttribute('aria-label',t('海边工作室，角色会根据助手状态移动','Harbor studio with characters that move as tasks change'))
  $('live').querySelector('span').textContent=t('实时','Live')
  $('demo').lastChild.textContent=t('演示','Demo')
  mark('workers',t('调度台','Workers'))
  mark('connect',t('接入助手','Connect'))
  mark('config',t('工坊设置','Settings'))
  mark('photo',t('保存场景图片','Save a picture of the studio'))
  mark('journal',t('工作日志','Activity'))
  mark('sound',$('sound').getAttribute('aria-pressed')==='true'?t('关闭海浪声','Mute waves'):t('打开海浪声','Play waves'))
  mark('mini',document.body.classList.contains('compact')?t('恢复主窗口 (Esc)','Restore window (Esc)'):t('桌面小窗','Mini window'))
  mark('expand',document.body.classList.contains('wide')?t('退出全屏 (Esc)','Exit full screen (Esc)'):t('全屏','Full screen'))
  delete $('clock').dataset.value
}
setLanguage()
