export const providers = {
  codex:'Codex', claude:'Claude Code', antigravity:'Antigravity', deepseek:'DeepSeek',
  gemini:'Gemini CLI', cursor:'Cursor', copilot:'GitHub Copilot', opencode:'OpenCode',
  cloudcode:'Google Cloud Code', other:'自定义助手'
}
export const states = {
  working:'执行中', thinking:'思考中', reading:'查阅中', writing:'编写中', testing:'测试中',
  waiting:'等你确认', idle:'休息中', error:'需要检查', done:'已完成'
}
export const sources = {worker:'工人调度',watch:'本机日志',cli:'命令行',hook:'客户端事件',mcp:'MCP 工具',api:'本机接口',demo:'演示数据'}
export const working = state => ['working','thinking','reading','writing','testing'].includes(state)
export const tones = {working:'#66e2bc',thinking:'#d4acff',reading:'#83ceff',writing:'#6ceac0',testing:'#94ccff',waiting:'#ffcb70',idle:'#afbad2',error:'#ff908d',done:'#aadd85'}
export const keyOf = row => row.provider + ':' + row.id
