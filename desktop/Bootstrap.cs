using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;
[assembly: AssemblyTitle("LumaPier · 灯岬工坊")]
[assembly: AssemblyDescription("本地 AI 助手像素工作室")]
[assembly: AssemblyProduct("LumaPier")]
[assembly: AssemblyCompany("LumaPier")]
[assembly: AssemblyFileVersion("1.4.0.0")]
[assembly: AssemblyVersion("1.4.0.0")]
[assembly: AssemblyInformationalVersion("1.4.0")]
namespace LumaPier {
    internal static class Bootstrap {
        [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)]
        static extern bool SetDllDirectory(string path);
        [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
        static extern int SetCurrentProcessExplicitAppUserModelID(string id);
        static string Sum(Stream data) {
            using(var hash=SHA256.Create())
                return BitConverter.ToString(hash.ComputeHash(data)).Replace("-","").ToLowerInvariant();
        }
        static bool Valid(string path,string expected) {
            if(!File.Exists(path)) return false;
            using(var f=File.OpenRead(path)) return Sum(f)==expected;
        }
        static string Unpack(string home) {
            var app=Assembly.GetExecutingAssembly();
            using(var payload=app.GetManifestResourceStream("studio.zip"))
            using(var manifest=app.GetManifestResourceStream("studio.files")) {
                string tag=Sum(manifest).Substring(0,16);
                manifest.Position=0;
                var baseDir=Path.Combine(home,"app","1.4.0-"+tag);
                Directory.CreateDirectory(baseDir);
                using(var list=new StreamReader(manifest))
                using(var zip=new ZipArchive(payload,ZipArchiveMode.Read)) {
                    string row;
                    while((row=list.ReadLine())!=null) {
                        if(String.IsNullOrWhiteSpace(row)) continue;
                        var expected=row.Substring(0,64);
                        var name=row.Substring(65);
                        string dest=Path.GetFullPath(Path.Combine(baseDir,name));
                        if(!dest.StartsWith(baseDir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                            throw new InvalidDataException("应用资源路径无效");
                        if(Valid(dest,expected)) continue;
                        Directory.CreateDirectory(Path.GetDirectoryName(dest));
                        string temp=dest+"."+Guid.NewGuid().ToString("N")+".tmp";
                        try {
                            using(var output=File.Open(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                            using(var input=zip.GetEntry(name).Open()) input.CopyTo(output);
                            if(!Valid(temp,expected)) throw new InvalidDataException("应用资源校验失败");
                            if(File.Exists(dest)) File.Replace(temp,dest,null);
                            else File.Move(temp,dest);
                        } finally {
                            if(File.Exists(temp)) File.Delete(temp);
                        }
                    }
                }
                return baseDir;
            }
        }
        [STAThread]
        static int Main(string[] args) {
            SetDllDirectory("");
            SetCurrentProcessExplicitAppUserModelID("LumaPier.Desktop");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            bool test=args.Contains("--self-test");
            string qa=null;
            try {
                var home=Environment.GetEnvironmentVariable("LUMAPIER_HOME");
                if(String.IsNullOrWhiteSpace(home))
                    home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LumaPier");
                if(test) {
                    qa=Path.Combine(Environment.CurrentDirectory,"LumaPier-check-"+Guid.NewGuid().ToString("N").Substring(0,8));
                    Directory.CreateDirectory(qa);
                    home=Path.Combine(qa,"data");
                    Environment.SetEnvironmentVariable("LUMAPIER_HOME",home);
                    Environment.SetEnvironmentVariable("LUMAPIER_TOKEN",null);
                    Environment.SetEnvironmentVariable("LUMAPIER_WATCH","0");
                    Environment.SetEnvironmentVariable("LUMAPIER_HISTORY","0");
                }
                home=Path.GetFullPath(home);
                var instance=@"Local\LumaPier.Studio.1"+(test?Guid.NewGuid().ToString("N"):"");
                bool first;
                using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,instance,out first)) {
                    if(!first) {signal.Set();return 0;}
                    var root=Unpack(home);
                    SetDllDirectory(root);
                    Directory.SetCurrentDirectory(root);
                    var shell=Assembly.LoadFrom(Path.Combine(root,"LumaPier.Windows.dll"));
                    var run=shell.GetType("LumaPier.Desktop").GetMethod("Run");
                    return (int)run.Invoke(null,new object[]{root,home,signal,args,qa});
                }
            } catch(Exception ex) {
                var cause=ex.GetBaseException();
                if(test&&qa!=null)File.WriteAllText(Path.Combine(qa,"error.txt"),cause.ToString());
                else MessageBox.Show("无法打开灯岬工坊。\n\n"+cause.Message,"LumaPier",MessageBoxButtons.OK,MessageBoxIcon.Warning);
                return 1;
            }
        }
    }
}
