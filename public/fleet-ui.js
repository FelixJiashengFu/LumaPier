import {t} from './locale.js'

export function node(tag,cls='',text=''){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  el.textContent=text
  return el
}
export function box(cls,...children){
  const el=node('div',cls)
  el.append(...children)
  return el
}
export function button(text,handler,cls='soft'){
  const el=node('button',cls,text)
  el.type='button'
  el.onclick=handler
  return el
}
export function pre(value){
  return node('pre','fl-result',typeof value==='string'?value:JSON.stringify(value,null,2))
}
export function label(text,el){
  const item=node('label','fl-label',text)
  item.append(el)
  return item
}
export function input(value,update,multi=false){
  const el=node(multi?'textarea':'input','field')
  el.value=value
  el.oninput=()=>update(el.value)
  return el
}
export function select(title,entries,value,update){
  const el=node('select','field')
  el.setAttribute('aria-label',title)
  for(const [id,text] of entries)el.append(new Option(text,id))
  el.value=value
  el.onchange=()=>update(el.value)
  return el
}
export function showResult(output,value){
  const text=pre(value)
  const copy=button(t('复制','Copy'),async()=>{
    try{await navigator.clipboard.writeText(text.textContent);copy.textContent=t('已复制','Copied')}
    catch{window.getSelection().selectAllChildren(text)}
  })
  output.replaceChildren(box('fl-actions',node('strong','',t('结果','Result')),copy),text)
  output.scrollIntoView({block:'nearest'})
}
export function action(text,fn,output,cls){
  const btn=button(text,async()=>{
    if(output.getAttribute('aria-busy')==='true')return
    output.setAttribute('aria-busy','true')
    btn.disabled=true
    output.replaceChildren(node('p','hint',t('处理中…','Working…')))
    try{
      const value=await fn()
      if(value?.opened)output.replaceChildren(node('p','hint',t('已请求系统浏览器打开本机面板，请勿分享地址。','Requested the local panel in your browser. Keep its address private.')))
      else if(value!==undefined)showResult(output,value)
    }catch(e){
      const error=node('p','fl-warning',e.message)
      error.setAttribute('role','alert')
      output.replaceChildren(error)
      error.scrollIntoView({block:'nearest'})
    }finally{btn.disabled=false;output.removeAttribute('aria-busy')}
  },cls)
  return btn
}
