using System;
using System.Threading.Tasks;
using Windows.ApplicationModel;
using Windows.ApplicationModel.Activation;
using Windows.UI.Core;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;

namespace Veyrmarch
{
    public sealed partial class App : Application
    {
        private MainPage page;

        public App()
        {
            // read when WebView2 starts: a controller press is not the kind of touch a browser waits for before it plays sound
            Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--autoplay-policy=no-user-gesture-required");
            InitializeComponent();
            Suspending += OnSuspending;
            Resuming += (s, e) => page?.Resume();
        }

        protected override void OnLaunched(LaunchActivatedEventArgs e)
        {
            if (page == null)
            {
                // real television pixels, drawn to the very edge: the game keeps its own safe margin (Settings, Television)
                ApplicationViewScaling.TrySetDisableLayoutScaling(true);
                ApplicationView.GetForCurrentView().SetDesiredBoundsMode(ApplicationViewBoundsMode.UseCoreWindow);
                // B is the game's own button. Unhandled, the console takes it as Back and closes the app
                SystemNavigationManager.GetForCurrentView().BackRequested += (s, back) => back.Handled = true;
                page = new MainPage();
                Window.Current.Content = page;
            }
            Window.Current.Activate();
        }

        private async void OnSuspending(object sender, SuspendingEventArgs e)
        {
            var deferral = e.SuspendingOperation.GetDeferral();
            try
            {
                page?.Suspend();
                // time for the page to write its save, well inside what the system allows
                var left = e.SuspendingOperation.Deadline - DateTimeOffset.Now - TimeSpan.FromSeconds(1);
                var wait = TimeSpan.FromSeconds(3);
                if (left > TimeSpan.Zero) await Task.Delay(left < wait ? left : wait);
            }
            finally { deferral.Complete(); }
        }
    }
}
