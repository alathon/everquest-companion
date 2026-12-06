# Installing EQ Legends Companion CE on Windows

The first install takes about a minute, and your browser and Windows will warn you along the way.
This page walks you past each warning.

**Why the warnings?** The app is new and free, and its installer is not code-signed yet (a signing
certificate costs money; we are looking into it). Windows trusts a file once many people have
downloaded it or once it is signed, and this one is neither yet. So Microsoft Defender SmartScreen
says it "isn't commonly downloaded" and that the publisher is "Unknown". That is not a virus
report. If you would like to check the file yourself, any of these works:

- scan it with your antivirus;
- compare its checksum with `SHA256SUMS.txt` on the release page (`Get-FileHash <file>` in
  PowerShell);
- build the app yourself from this repo's source code.

**You need 64-bit Windows 10 or 11.**

## 1. Download the file and keep it

1. Open the [latest release](https://github.com/kaltinril/everquest-companion/releases/latest).
   Under **Assets**, click `everquest-companion-ce-Setup-<version>.exe`.
2. **Microsoft Edge** shows the download in its **Downloads** panel at the top right, with a
   warning that the file "isn't commonly downloaded".

   ![Edge's Downloads panel: everquest-companion-ce-Setup-0.1.64.exe isn't commonly downloaded. Make sure you trust it before you open it.](screenshots/install/1-edge-not-commonly-downloaded.png)

3. Point at the download and click the **...** button beside it, then click **Keep**.

   ![The ... menu on the download: Delete, Keep, Report this file as safe, Learn more, Copy download link](screenshots/install/2-edge-keep.png)

4. Edge asks once more ("Make sure you trust ... before you open it"). Click the **arrow next to
   Delete** and choose **Keep anyway**.

   ![Edge's trust dialog with Cancel and Delete; the arrow beside Delete opens Keep anyway](screenshots/install/3-edge-keep-anyway.png)

The installer is now saved in your Downloads folder (or wherever you chose to save it).

**Using Chrome?** Google's help gives the same steps: at the top right click **More** (the three
dots), then **Downloads**, find the file, click its **More** and choose to download it anyway
([Chrome Help](https://support.google.com/chrome/answer/99020)).

**Seeing a file named `Unconfirmed 123456.crdownload`?** The browser keeps the download under a
temporary name until you click **Keep** (steps 3 and 4). Once you have, press **F5** in the folder
to refresh it, and the real file name appears.

## 2. Open the installer

Double-click the file, or click **Open file** under it in the Downloads panel.

Windows may show a blue box: **"Windows protected your PC"**, "Microsoft Defender SmartScreen
prevented an unrecognized app from starting."

1. Click **More info**.
2. It shows the file name, `everquest-companion-ce-Setup-<version>.exe`, and "Publisher: Unknown
   publisher".
3. Click **Run anyway**.

## 3. It installs

There are no questions to answer and no admin prompt. The installer runs by itself and opens the app
when it is done. You get a Start-menu and a desktop shortcut named **EQ Legends Companion CE**.

![The installer: EQ Legends Companion CE Setup, Installing, please wait...](screenshots/install/4-installing.png)

Then, in EverQuest, type `/log on`. The app finds your log by itself.

**You only do this once.** Later versions download in the background and install themselves when
you close the app, or when you click **Restart to update** at the bottom of the left menu.

## Still stuck?

Open an issue on [this repo's Issues page](https://github.com/kaltinril/everquest-companion/issues)
with a screenshot of what you see, and we will help.
