using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Windows.ApplicationModel;
using Windows.Data.Json;
using Windows.System;
using Windows.UI.Core;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;
using Windows.UI.Xaml.Media;

namespace Veyrmarch
{
    /// <summary>The live game, full screen, with this console's controllers handed to it. Nothing of the game lives here.</summary>
    public sealed partial class MainPage : Page
    {
        private static readonly Uri Home = new Uri("https://veyrmarch.vercel.app/");
        /// <summary>A UWP app on a console has 1 GB; one set to run as a game has 5.</summary>
        private const ulong GameMemory = 3UL * 1024 * 1024 * 1024;

        private readonly PadBridge pads;
        private CoreWebView2 core;
        /// <summary>The cover is up and A does something: go on, or try again.</summary>
        private Action onA;
        private bool started;

        public MainPage()
        {
            InitializeComponent();
            pads = new PadBridge(Send);
            pads.Accept += () => { var act = onA; onA = null; act?.Invoke(); };
            Loaded += async (s, e) => { if (!started) { started = true; CompositionTarget.Rendering += (a, b) => pads.Poll(); await Begin(); } };
            Window.Current.Activated += (s, e) =>
            {
                if (e.WindowActivationState == CoreWindowActivationState.Deactivated) pads.Rest();
                else if (Cover.Visibility == Visibility.Collapsed) Web.Focus(FocusState.Programmatic);
            };
        }

        private async Task Begin()
        {
            var limit = MemoryManager.AppMemoryUsageLimit;
            if (Model().Contains("Xbox") && limit < GameMemory)
            {
                Show("This console is running Veyrmarch as an app, not as a game.",
                    $"It has {limit / (1024 * 1024)} MB to use and needs about 5 GB, so it may close itself. In Dev Home, set Veyrmarch's type to Game, or in Device Portal tick \"Treat UWP apps as games by default\", then start it again.\n\nPress A to go on anyway.",
                    async () => await Open());
                return;
            }
            await Open();
        }

        private async Task Open()
        {
            Show("Waking the march…", "", null);
            try
            {
                if (core == null)
                {
                    await Web.EnsureCoreWebView2Async();
                    var c = Web.CoreWebView2;
                    var s = c.Settings;
                    s.AreDefaultContextMenusEnabled = false;
                    s.IsStatusBarEnabled = false;
                    s.IsZoomControlEnabled = false;
                    s.AreBrowserAcceleratorKeysEnabled = false;
                    s.IsPasswordAutosaveEnabled = false;
                    s.IsGeneralAutofillEnabled = false;
                    c.NavigationStarting += (o, e) => e.Cancel = !Ours(e.Uri);
                    c.NewWindowRequested += (o, e) => e.Handled = true;
                    c.PermissionRequested += (o, e) => e.State = CoreWebView2PermissionState.Deny;
                    c.NavigationCompleted += OnNavigated;
                    c.ProcessFailed += OnFailed;
                    c.WebMessageReceived += OnMessage;
                    await c.AddScriptToExecuteOnDocumentCreatedAsync(await Script());
                    core = c;
                }
                core.Navigate(Home.AbsoluteUri);
            }
            catch (Exception e)
            {
                Show("The game's window could not be opened.", e.Message + "\n\nPress A to try again.", async () => await Open());
            }
        }

        private static async Task<string> Script()
        {
            var file = await Package.Current.InstalledLocation.GetFileAsync(@"Bridge\bridge.js");
            using (var read = new StreamReader(await file.OpenStreamForReadAsync()))
                return (await read.ReadToEndAsync()).Replace("%SHELL%", Version()).Replace("%MODEL%", Model().Replace("\"", "").Replace("\\", ""));
        }

        private static string Version()
        {
            var v = Package.Current.Id.Version;
            return $"{v.Major}.{v.Minor}.{v.Build}.{v.Revision}";
        }

        /// <summary>"Xbox Series X" and the like on a console; a PC's own name for itself otherwise.</summary>
        private static string Model()
        {
            if (!Windows.System.Profile.AnalyticsInfo.VersionInfo.DeviceFamily.Contains("Xbox")) return "Desktop";
            var name = Windows.System.Profile.AnalyticsInfo.DeviceForm ?? "";
            return name.Contains("Xbox") ? name : "Xbox " + name;
        }

        private static bool Ours(string uri) =>
            Uri.TryCreate(uri, UriKind.Absolute, out var u) && u.Scheme == Home.Scheme && u.Host == Home.Host && u.Port == Home.Port;

        private void OnNavigated(CoreWebView2 sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.IsSuccess)
            {
                onA = null;
                Cover.Visibility = Visibility.Collapsed;
                Web.Focus(FocusState.Programmatic);
            }
            else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                Show("Veyrmarch could not be reached.", $"Check the console's internet connection ({e.WebErrorStatus}).\n\nPress A to try again.", async () => await Open());
        }

        private void OnFailed(CoreWebView2 sender, CoreWebView2ProcessFailedEventArgs e)
        {
            // a helper process that dies is started again by WebView2; the page or the whole browser is not
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                Show("The game stopped.", "Your last save is kept.\n\nPress A to start it again.", async () => await Open());
            else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                Show("The game stopped.", "Your last save is kept. Close Veyrmarch and start it again.", null);
        }

        private void OnMessage(CoreWebView2 sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!Ours(e.Source) || !JsonObject.TryParse(e.WebMessageAsJson, out var m)) return;
            var t = m.GetNamedString("t", "");
            if (m.GetNamedNumber("v", 0) != 1) return;
            if (t == "ready") pads.Announce();
            else if (t == "rumble") pads.Rumble((int)m.GetNamedNumber("i", -1), m.GetNamedNumber("strong", 0), m.GetNamedNumber("weak", 0), m.GetNamedNumber("ms", 0));
        }

        private void Send(string json)
        {
            if (core == null) return;
            try { core.PostWebMessageAsJson(json); }
            catch (Exception) { /* between pages, or the page has stopped: OnFailed says so */ }
        }

        private void Show(string message, string detail, Action a)
        {
            Message.Text = message;
            Detail.Text = detail;
            onA = a;
            Cover.Visibility = Visibility.Visible;
        }

        public void Suspend()
        {
            pads.Rest();
            Send("{\"t\":\"suspend\"}");
        }

        public void Resume() => pads.Announce();
    }
}
