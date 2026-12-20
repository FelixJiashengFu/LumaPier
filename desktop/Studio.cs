using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Timer=System.Windows.Forms.Timer;

namespace LumaPier {
    public static class Desktop {
        public static int Run(string root,string home,EventWaitHandle signal,string[] args,string qa) {
            CoreWebView2Environment.SetLoaderDllFolderPath(root);
            using(var form=new Studio(root,home,signal,args,qa)) {
                Application.Run(form);
                return form.Result;
            }
        }
    }
    internal sealed partial class Studio : Form {
        [DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr handle,int attr,ref int value,int size);
        readonly string root,home,qa,origin,runtime;
        readonly string control;
        readonly WebView2 web=new WebView2();
        readonly Label splash=new Label();
        readonly NotifyIcon tray=new NotifyIcon();
        readonly ContextMenuStrip menu=new ContextMenuStrip();
        readonly Timer heartbeat=new Timer {Interval=450};
        readonly EventWaitHandle signal;
        readonly int port;
        readonly bool showDemo,startMini;
        readonly float scale;
        readonly Color ink=Color.FromArgb(21,25,46);
        ToolStripMenuItem miniItem,fullItem;
        Process service;
        bool closed,ready,owned,mini,full,wasMax,recovering;
        bool english=CultureInfo.CurrentUICulture.TwoLetterISOLanguageName!="zh";
        Rectangle saved;
        string pendingAction;
        Image beacon;
        Icon small;
        internal int Result;
        private static int FreePort() {
            var socket=new TcpListener(IPAddress.Loopback,0);
            try {socket.Start();return ((IPEndPoint)socket.LocalEndpoint).Port;}
            finally {socket.Stop();}
        }
        internal Studio(string root,string home,EventWaitHandle signal,string[] args,string qa) {
            this.root=root;this.home=home;this.signal=signal;this.qa=qa;
            var key=new byte[32];
            using(var rng=RandomNumberGenerator.Create())rng.GetBytes(key);
            control=BitConverter.ToString(key).Replace("-","").ToLowerInvariant();
            runtime=Path.Combine(root,"node.exe");
            port=qa==null?Int32.Parse(Environment.GetEnvironmentVariable("LUMAPIER_PORT")??"47631"):FreePort();
            if(port<1||port>65535)throw new InvalidOperationException(L("本机端口设置无效。","The local port setting is invalid."));
            origin="http://127.0.0.1:"+port;
            showDemo=qa==null&&args.Contains("--demo");
            startMini=qa==null&&args.Contains("--mini");
            Text=L("LumaPier · 灯岬工坊","LumaPier");
            Icon=new Icon(Path.Combine(root,"app.ico"),48,48);
            small=new Icon(Path.Combine(root,"app.ico"),20,20);
            BackColor=ink;
            using(var g=CreateGraphics())scale=g.DpiX/96f;
            int dark=1,bar=ColorTranslator.ToWin32(ink);
            DwmSetWindowAttribute(Handle,20,ref dark,4);
            DwmSetWindowAttribute(Handle,35,ref bar,4);
            AutoScaleMode=AutoScaleMode.None;
            var work=Screen.FromPoint(Cursor.Position).WorkingArea;
            MinimumSize=new Size(Math.Min(Px(585),work.Width),Math.Min(Px(430),work.Height));
            StartPosition=FormStartPosition.Manual;
            int h=Math.Min(Px(885),(int)(work.Height*.91));
            int w=Math.Min((int)(work.Width*.94),Math.Max(Px(720),(int)((h-Px(188))*1.79)+Px(64)));
            Bounds=new Rectangle(work.X+(work.Width-w)/2,work.Y+(work.Height-h)/2,w,h);
            if(qa!=null){ShowInTaskbar=false;Location=new Point(-25000,-25000);ClientSize=new Size(Px(1390),Px(873));}
            web.Dock=DockStyle.Fill;web.DefaultBackgroundColor=ink;web.AllowExternalDrop=false;
            Controls.Add(web);
            splash.Dock=DockStyle.Fill;splash.BackColor=ink;splash.ForeColor=Color.FromArgb(255,220,159);
            splash.Font=new Font("Microsoft YaHei UI",13,FontStyle.Bold);
            splash.TextAlign=ContentAlignment.MiddleCenter;
            splash.Text="\n\n\n\n"+L("正在打开灯岬工坊…","Opening LumaPier…");
            beacon=Icon.ToBitmap();
            splash.Paint+=(s,e)=>{e.Graphics.DrawImage(beacon,(splash.Width-48)/2,splash.Height/2-42,48,48);};
            Controls.Add(splash);splash.BringToFront();
            if(qa==null)BuildTray();
            Shown+=Start;
            FormClosing+=(s,e)=>{closed=true;heartbeat.Stop();tray.Visible=false;};
            FormClosed+=(s,e)=>{
                heartbeat.Dispose();tray.Dispose();menu.Dispose();
                web.Dispose();small.Dispose();beacon.Dispose();StopService();
            };
            heartbeat.Tick+=CheckService;
        }
        int Px(int n){return (int)Math.Round(scale*n);}
        string L(string zh,string en){return english?en:zh;}
        ToolStripMenuItem AddItem(string zh,string en,EventHandler click){
            var item=new ToolStripMenuItem(L(zh,en),null,click){Tag=new[]{zh,en}};
            menu.Items.Add(item);
            return item;
        }
        void SetLanguage(bool useEnglish){
            if(closed||english==useEnglish)return;
            english=useEnglish;
            Text=L("LumaPier · 灯岬工坊","LumaPier");
            splash.Text="\n\n\n\n"+L("正在打开灯岬工坊…","Opening LumaPier…");
            tray.Text=Text;
            foreach(var item in menu.Items.OfType<ToolStripMenuItem>()){
                var labels=(string[])item.Tag;
                item.Text=L(labels[0],labels[1]);
            }
        }
        void AddAction(string zh,string en,string action){
            AddItem(zh,en,(s,e)=>{Reveal();ChangeMode("normal");Send(action);});
        }
        void BuildTray(){
            tray.Icon=small;tray.Text=Text;
            tray.MouseDoubleClick+=(s,e)=>Reveal();
            AddItem("显示工坊","Show LumaPier",(s,e)=>Reveal());
            miniItem=AddItem("置顶小窗","Always-on-top mini window",(s,e)=>{Reveal();ChangeMode(mini?"normal":"mini");});
            fullItem=AddItem("全屏","Full screen",(s,e)=>{Reveal();ChangeMode(full?"normal":"full");});
            AddItem("隐藏到托盘","Hide to tray",(s,e)=>Hide());
            menu.Items.Add(new ToolStripSeparator());
            AddAction("实时状态","Live activity","mode:live");
            AddAction("演示模式","Demo mode","mode:demo");
            AddAction("调度台","Workers","open:workers");
            AddAction("工作日志","Activity log","open:journal");
            AddAction("接入助手","Connect an assistant","open:connect");
            AddAction("工坊设置","Studio settings","open:settings");
            menu.Items.Add(new ToolStripSeparator());
            AddItem("关于灯岬工坊","About LumaPier",(s,e)=>{
                Reveal();
                var info="LumaPier  1.4.0    ·    Windows\n\n"+
                    (owned?L("本机服务由本窗口启动，退出时自动关闭。","The local service will stop when you quit LumaPier."):
                        L("正在共享已运行的工坊服务，退出时保留该服务。","The shared service will keep running when you quit LumaPier."))+
                    "\n"+origin+"\n\n"+L("查看使用说明和组件许可？","Open the guides and component licenses?");
                if(MessageBox.Show(this,info,L("关于灯岬工坊","About LumaPier"),MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)
                    Process.Start(new ProcessStartInfo(Path.Combine(root,"docs")){UseShellExecute=true});
            });
            AddItem("退出","Quit LumaPier",(s,e)=>Close());
            tray.ContextMenuStrip=menu;tray.Visible=true;
        }
        void Reveal(){
            if(closed)return;
            if(!Visible)Show();
            if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
            BringToFront();Activate();
            if(ready)web.Focus();
        }
        void Send(string text){
            if(ready&&web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsString(text);
            else pendingAction=text;
        }
        void ChangeMode(string mode) {
            if(!ready||closed)return;
            var scr=Screen.FromControl(this);
            if(!mini&&!full) {
                if(mode=="normal")return;
                wasMax=WindowState==FormWindowState.Maximized;
                if(wasMax)WindowState=FormWindowState.Normal;
                saved=Bounds;
            }
            SuspendLayout();
            try {
                WindowState=FormWindowState.Normal;
                if(mini)Send("mini:off");
                if(full)Send("full:off");
                mini=mode=="mini";full=mode=="full";
                if(miniItem!=null){miniItem.Checked=mini;fullItem.Checked=full;}
                TopMost=mini;
                if(full){
                    MinimumSize=Size.Empty;
                    FormBorderStyle=FormBorderStyle.None;
                    Bounds=qa==null?scr.Bounds:new Rectangle(-25000,-25000,1380,810);
                    Send("full:on");
                }else if(mini){
                    MinimumSize=Size.Empty;
                    FormBorderStyle=FormBorderStyle.SizableToolWindow;
                    var area=scr.WorkingArea;
                    int width=Math.Min(Px(536),(int)(area.Width*.86));
                    ClientSize=new Size(width,width*9/16);
                    MinimumSize=new Size(Px(375),Px(234));
                    Location=qa==null?new Point(area.Right-Width-Px(18),area.Bottom-Height-Px(18)):new Point(-25000,-25000);
                    Send("mini:on");
                }else {
                    FormBorderStyle=FormBorderStyle.Sizable;
                    MinimumSize=new Size(Math.Min(Px(585),scr.WorkingArea.Width),Math.Min(Px(430),scr.WorkingArea.Height));
                    Bounds=saved;
                    if(wasMax)WindowState=FormWindowState.Maximized;
                }
            } finally {ResumeLayout(true);}
            web.Focus();
        }
        ProcessStartInfo StartInfo(string command) {
            var psi=new ProcessStartInfo(runtime,command){WorkingDirectory=root,UseShellExecute=false,
                CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
            psi.EnvironmentVariables["LUMAPIER_HOME"]=home;
            psi.EnvironmentVariables["LUMAPIER_PORT"]=port.ToString();
            psi.EnvironmentVariables.Remove("NODE_OPTIONS");
            psi.EnvironmentVariables.Remove("NODE_PATH");
            psi.EnvironmentVariables.Remove("NODE_REPL_HISTORY");
            psi.EnvironmentVariables.Remove("LUMAPIER_CONTROL");
            if(qa!=null){
                psi.EnvironmentVariables.Remove("LUMAPIER_DENO");
                psi.EnvironmentVariables["DS_WORKERS_HOME"]=Path.Combine(qa,"workers");
                psi.EnvironmentVariables["DS_WORKERS_HUB"]="off";
                psi.EnvironmentVariables["DENO_DIR"]=Path.Combine(qa,"deno");
            }
            return psi;
        }
        async Task StartService() {
            var child=new Process {StartInfo=StartInfo("desktop/service.mjs")};
            child.StartInfo.EnvironmentVariables["LUMAPIER_CONTROL"]=control;
            child.Start();service=child;
            child.BeginErrorReadLine();
            var line=child.StandardOutput.ReadLineAsync();
            if(await Task.WhenAny(line,Task.Delay(15000))!=line)throw new TimeoutException(L("工坊启动超时，请重新打开。","Startup timed out. Please reopen LumaPier."));
            var status=await line;
            if(closed)return;
            owned=status=="READY owned "+port;
            if(!owned&&(qa!=null||status!="READY shared "+port)){
                if(status=="ERROR port")throw new IOException(L("端口 "+port+" 已被其他程序使用。请关闭冲突的程序，或指定 LUMAPIER_PORT。",
                    "Port "+port+" is already in use. Close the other program or change LUMAPIER_PORT."));
                throw new IOException(L("无法启动本机服务，请检查本地数据目录的访问权限。","Unable to start the local service. Check the permissions on your data folder."));
            }
        }
        void StopService(){
            owned=false;
            var p=service;service=null;
            if(p==null)return;
            try{
                if(!p.HasExited){
                    try {p.StandardInput.WriteLine("stop");p.StandardInput.Close();}catch(IOException){}
                    if(!p.WaitForExit(6500))p.Kill();
                }
            }catch(InvalidOperationException){}finally{p.Dispose();}
        }
        async void CheckService(object sender,EventArgs e){
            if(closed||recovering)return;
            if(signal.WaitOne(0))Reveal();
            if(service!=null&&service.HasExited){
                recovering=true;
                try{
                    StopService();
                    if(qa!=null)throw new IOException("Service interrupted during self-test");
                    await StartService();
                }catch(Exception ex){Fail(ex);}
                finally{recovering=false;}
            }
        }
        bool Local(string url){
            Uri u;
            return Uri.TryCreate(url,UriKind.Absolute,out u)&&u.GetLeftPart(UriPartial.Authority)==origin&&u.UserInfo.Length==0;
        }
        // Serve only our packaged scripts, including when an older local service is shared.
        void Asset(object sender,CoreWebView2WebResourceRequestedEventArgs e){
            string url=e.Request.Uri;
            if(!Local(url))return;
            var path=new Uri(url).AbsolutePath;
            if(path.StartsWith("/api/",StringComparison.Ordinal)){
                if(path=="/api/workers"&&e.Request.Method=="POST"&&owned&&service!=null&&!service.HasExited&&
                   e.Request.Headers.Contains("Authorization")&&e.Request.Headers.GetHeader("Authorization")=="Bearer "+control)return;
                if(e.Request.Method=="GET"&&(path=="/api/stream"||path=="/api/state"||path=="/api/local"))return;
                e.Response=web.CoreWebView2.Environment.CreateWebResourceResponse(null,403,"Forbidden","");
                return;
            }
            var file=path=="/"?"index.html":path.Substring(1);
            string type=null;
            switch(Path.GetExtension(file)){
                case ".js": type="text/javascript";break;
                case ".css":type="text/css";break;
                case ".svg":type="image/svg+xml";break;
                case ".html":type="text/html";break;
            }
            if(type!=null&&Path.GetFileName(file)==file&&file.All(ch=>Char.IsLetterOrDigit(ch)||ch=='.'||ch=='-')){
                var asset=Path.Combine(root,"public",file);
                if(File.Exists(asset)){
                    var headers="Content-Type: "+type+"; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"+
                        "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'\r\n";
                    e.Response=web.CoreWebView2.Environment.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(asset)),200,"OK",headers);
                    return;
                }
            }
            e.Response=web.CoreWebView2.Environment.CreateWebResourceResponse(null,404,"Not found","");
        }
        bool saving;
        async void SavePhoto(){
            if(saving||closed||!ready)return;
            saving=true;
            try {
                string raw=await web.CoreWebView2.ExecuteScriptAsync(
                    "(function(){const out=document.createElement('canvas');out.width=1536;out.height=864;"+
                    "const c=out.getContext('2d');c.imageSmoothingEnabled=false;"+
                    "c.drawImage(document.getElementById('room'),0,0,1536,864);return out.toDataURL('image/png').split(',')[1]})()");
                if(closed)return;
                var bytes=Convert.FromBase64String(new JavaScriptSerializer().Deserialize<string>(raw));
                if(qa!=null){
                    File.WriteAllBytes(Path.Combine(qa,"photo.png"),bytes);
                    return;
                }
                using(var dialog=new SaveFileDialog {Title=L("保存场景","Save scene"),Filter=L("PNG 图片|*.png","PNG image|*.png"),DefaultExt="png",AddExtension=true,
                        OverwritePrompt=true,RestoreDirectory=true,FileName="LumaPier-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".png"}){
                    if(dialog.ShowDialog(this)!=DialogResult.OK)return;
                    if(!String.Equals(Path.GetExtension(dialog.FileName),".png",StringComparison.OrdinalIgnoreCase))
                        throw new IOException(L("请保存为 .png 文件。","Please save the image as a .png file."));
                    File.WriteAllBytes(dialog.FileName,bytes);
                    Send("photo:saved");
                }
            }catch(Exception ex){
                if(qa!=null)Fail(ex);
                else if(!closed)MessageBox.Show(this,ex.Message,L("保存场景","Save scene"),MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }finally{saving=false;}
        }
        async void Start(object sender,EventArgs e) {
            try{
                var start=StartService();
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"desktop-profile"));
                if(closed)return;
                await web.EnsureCoreWebView2Async(env);
                if(closed)return;
                var core=web.CoreWebView2;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsZoomControlEnabled=false;
                core.Settings.IsPinchZoomEnabled=false;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                core.Settings.IsPasswordAutosaveEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.Settings.IsWebMessageEnabled=true;
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.PermissionRequested+=(o,a)=>a.State=CoreWebView2PermissionState.Deny;
                core.DownloadStarting+=(o,a)=>a.Cancel=true;
                core.NavigationStarting+=(o,a)=>{if(!Local(a.Uri)||new Uri(a.Uri).AbsolutePath!="/")a.Cancel=true;};
                core.FrameNavigationStarting+=(o,a)=>a.Cancel=true;
                core.AddWebResourceRequestedFilter(origin+"/*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested+=Asset;
                core.WebMessageReceived+=(o,a)=>{
                    if(!Local(a.Source))return;
                    string command;
                    try {command=a.TryGetWebMessageAsString();}catch{return;}
                    if(command=="toggleMini")ChangeMode(mini?"normal":"mini");
                    if(command=="toggleFull")ChangeMode(full?"normal":"full");
                    if(command=="savePhoto")SavePhoto();
                    if(command=="lang:zh")SetLanguage(false);
                    if(command=="lang:en")SetLanguage(true);
                };
                var json=new JavaScriptSerializer().Serialize(new {root=root,runtime=runtime,version="1.4.0"});
                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "if(window.top===window && location.origin==='"+origin+"'){"+
                    "Object.defineProperty(window,'__LumaPierDesktop',{value:Object.freeze("+json+")});"+
                    "document.addEventListener('DOMContentLoaded',()=>{"+
                    "const root=document.documentElement;const sync=()=>{"+
                    "const lang=root.lang.toLowerCase().split('-')[0];"+
                    "if(lang==='zh'||lang==='en')window.chrome.webview.postMessage('lang:'+lang);};"+
                    "new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['lang']});sync();"+
                    "},{once:true});}");
                await start;
                if(closed)return;
                core.NavigationCompleted+=Loaded;
                core.Navigate(origin+(showDemo?"/?demo=1":"/")+(owned?"#workers="+control:""));
                heartbeat.Start();
            }catch(WebView2RuntimeNotFoundException){
                Fail(new Exception(L("需要 Microsoft Edge WebView2 Runtime。请安装后重新打开。","Please install the Microsoft Edge WebView2 Runtime and reopen LumaPier.")+"\nhttps://developer.microsoft.com/microsoft-edge/webview2/"));
            }catch(Exception ex){Fail(ex);}
        }
        async void Loaded(object sender,CoreWebView2NavigationCompletedEventArgs e) {
            if(closed)return;
            try{
                if(!e.IsSuccess)throw new IOException(L("本机界面加载失败。","Unable to load the studio. ")+e.WebErrorStatus);
                await WaitFor("document.body.classList.contains('desktop') && document.querySelector('#live.ok')!==null");
                if(closed)return;
                ready=true;splash.Hide();web.Focus();
                if(startMini)ChangeMode("mini");
                if(pendingAction!=null){Send(pendingAction);pendingAction=null;}
                if(qa!=null){await Test();Close();}
            }catch(Exception ex){Fail(ex);}
        }
        async Task WaitFor(string js){
            for(int i=0;i<110&&!closed;i++){
                if(await web.CoreWebView2.ExecuteScriptAsync("Boolean("+js+")")=="true")return;
                await Task.Delay(95);
            }
            if(!closed)throw new TimeoutException(qa==null?L("窗口未能连接本机工坊。请重新打开应用。","Could not connect to the local service. Please reopen LumaPier."):"Timed out: "+js);
        }
        void Fail(Exception ex) {
            if(closed||Result!=0)return;
            Result=1;
            if(qa!=null)File.WriteAllText(Path.Combine(qa,"error.txt"),ex.ToString());
            else MessageBox.Show(this,ex.GetBaseException().Message,"LumaPier",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            Close();
        }
    }
}
