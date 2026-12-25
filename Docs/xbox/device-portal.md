# Device Portal guide: preparing the Xbox

Do this once. You need the Xbox, a controller, its Microsoft account and your home Wi-Fi.

## 1. Developer Mode

While the console is in Developer Mode **you cannot play your normal games or apps**. You can switch back.

1. Register a developer account. Microsoft's pages differ on any fee. **If it asks you to pay, stop** and decide first.
2. On the Xbox, install **Xbox Dev Mode** from the Microsoft Store and open it. It shows a code.
3. On a phone or computer, sign in to Partner Center, open <https://partner.microsoft.com/xboxconfig/devices>,
   enter the code, then **Agree and activate**.
4. On the Xbox, when activation finishes, open the app and choose **Switch and restart**.

Source: <https://learn.microsoft.com/en-us/windows/uwp/xbox-apps/devkit-activation>

To go back to normal: **Dev Home**, **Quick Actions**, **Leave Dev Mode**.
It is not known whether leaving Developer Mode keeps Veyrmarch and its saves. Before leaving, do the backup in
"Update and reinstall".

## 2. Turn on Device Portal

1. In **Dev Home**, **Home** tab, under **Remote Access**, open **Remote Access Settings**.
2. Tick **Enable Xbox Device Portal**.
3. Under **Authentication**, set a new username and password, used nowhere else. Do not send them to anyone or
   put them in Drive.
4. Close. Note the address under **Remote Access**, such as `https://192.168.1.50:11443`. It can change after
   a router restart, so read it from the screen each time.

Source: <https://learn.microsoft.com/en-us/windows/uwp/xbox-apps/device-portal-xbox>

Keep this on your home network. Never forward the port or open Device Portal to the internet.

## 3. What you use in the portal

| Page | For |
| --- | --- |
| Home, **My games & apps** | **Add** installs a package; the list shows what is installed and can launch it |
| Settings | **Treat UWP apps as games by default**: tick it |
| Media capture | **Capture Screenshot**, for reporting a problem |
