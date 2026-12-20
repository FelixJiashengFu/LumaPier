using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace LumaPier {
    internal sealed partial class Studio {
        async Task Shot(string name){
            await Task.Delay(550);
            using(var target=File.Create(Path.Combine(qa,name+".png")))
                await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,target);
        }
        async Task Report(string state){
            using(var p=System.Diagnostics.Process.Start(StartInfo("src/bridge.mjs set deepseek "+state+" --id app-check"))) {
                var ok=await Task.Run(()=>p.WaitForExit(6000));
                if(!ok||p.ExitCode!=0)throw new Exception("Bundled bridge failed");
            }
        }
        async Task Test(){
            var page=web.CoreWebView2;
            if(!owned)throw new Exception("Test must have an isolated service");
            await WaitFor("window.__LumaPierDesktop && document.getElementById('room').width===512");
            await Report("testing");
            await WaitFor("document.querySelector('.member [data-state=testing]')!==null");
            await Shot("live");
            await Report("done");
            await WaitFor("document.querySelector('.member [data-state=done]')!==null");
            Send("open:connect");
            await WaitFor("document.getElementById('command')?.textContent.includes('node.exe')");
            await page.ExecuteScriptAsync("document.getElementById('close').click()");
            Send("mode:demo");
            await WaitFor("document.querySelectorAll('.tag').length===5");
            await Task.Delay(2500);
            await Shot("demo");
            await page.ExecuteScriptAsync("document.getElementById('photo').click()");
            var photo=Path.Combine(qa,"photo.png");
            for(int i=0;i<40&&!File.Exists(photo);i++)await Task.Delay(100);
            using(var image=System.Drawing.Image.FromFile(photo))
                if(image.Width!=1536||image.Height!=864)throw new Exception("Scene photo size mismatch");
            await page.ExecuteScriptAsync("document.getElementById('mini').click()");
            await WaitFor("document.body.classList.contains('compact')");
            if(!mini||!TopMost)throw new Exception("Compact mode not on top");
            await Shot("mini");
            await page.ExecuteScriptAsync("document.getElementById('mini').click()");
            await WaitFor("!document.body.classList.contains('compact')");
            if(mini||TopMost)throw new Exception("Compact restore failed");
            await page.ExecuteScriptAsync("document.getElementById('expand').click()");
            await WaitFor("document.body.classList.contains('wide')");
            if(!full)throw new Exception("Fullscreen failed");
            ChangeMode("normal");
            Send("open:journal");
            await WaitFor("document.getElementById('dialog').open");
            await page.ExecuteScriptAsync("document.getElementById('close').click()");
            Send("mode:live");
            await WaitFor("document.querySelectorAll('.tag').length===1");
            await WaitFor("location.hash===''");
            Send("open:workers");
            await WaitFor("document.querySelector('#fleet [data-ready=true]')");
            await page.ExecuteScriptAsync("document.querySelector('#fleet button[data-tab=plan]').click()");
            await page.ExecuteScriptAsync("document.querySelector('#fleet [data-preview-plan]').click()");
            await WaitFor("document.querySelectorAll('#fleet .lp-waves li').length===2");
            File.WriteAllText(Path.Combine(qa,"passed.txt"),"WebView2 desktop + bundled Node and Deno + workers + live updates + tools + demo + mini + fullscreen + journal + restore OK. Port "+port);
        }
    }
}
