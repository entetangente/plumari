<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="The plumari bird">
</p>

<h1 align="center">plumari</h1>

<p align="center">
  52 small tools in one app for Mac and Windows.<br>
  No account, no uploads, your data stays with you.
</p>

<p align="center"><i>Small tools. Big possibilities.</i></p>

<p align="center">
  <a href="../../releases/latest"><b>Download</b></a> ·
  <a href="README.md">Deutsch</a>
</p>

<p align="center">
  <img src="docs/start-animation.gif" width="720" alt="At the start the bird hatches from an egg and opens the app in six colours">
</p>

## What have you got?

plumari starts with this question. Type something, paste it or drop a file, and plumari suggests the right tool. For `350 °F` the conversion is there at once, for a table, a link or a PDF you get the tools that can do something with it. If you would rather browse, “Studium”, “Büro” and “Zuhause” (studies, office, home) hold ready-made tasks, from your grade average to a Wi-Fi code for guests.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/start-dunkel.png">
  <img src="docs/start-hell.png" alt="The start page with the input field and the six groups of tools, shown in German">
</picture>

## Quick search

`Alt + Shift + Space` (`⌥ ⇧ Space` on the Mac) opens a small window over any program. It sees what is on your clipboard, but only reads it at that moment, never in the background. You can change the keys in the settings.

The app speaks English and German, and has a light and a dark look. The pictures here show the German version. Help appears only when you ask for it: bottom left, or by typing "help" into the search.

## The tools

| | |
|---|---|
| **Files** | compress and convert images, merge and compress PDFs, get tables out of PDFs, read invoices, open and create ZIP files, cut and convert video, video to GIF, extract audio, CSV to JSON |
| **Calculate** | percentages, units, date difference, VAT, note calculator, loans, savings, inflation, grade calculator |
| **Text** | word counter, case converter, text diff, anonymise text, cite sources, lorem ipsum |
| **Design** | colour converter, contrast checker, SVG optimiser, favicons and app icons |
| **Dev** | JSON, Base64, URL, UUID, JWT, regex, CSS gradient, shadow and easing, fluid type scale, CSS formatter |
| **Everyday** | QR codes, passwords, time zones, study timer, draw winners and teams, random numbers, dice and coin |

## Where the name comes from

*Pluma* is Latin for feather. The *plumarii* take their name from it: they were the embroiderers of ancient Rome, and the word also stands for fabrics with a feather pattern. Many small stitches make one large picture, and that is the idea behind plumari: each tool is small and does one job well, together they cover a lot of ground. plumari is always written in lower case.

## The design

<img src="src-tauri/icons/128x128@2x.png" width="96" align="right" alt="The bird: a violet tile with an eye, a pointed corner as its beak and a wing in six colours">

The design is called "Federkunst", feather art. Each of the six groups of tools is a feather with its own colour, and that colour follows you into the tool.

The logo began as a single feather and grew into the bird. Its body is the same tile as in the symbols of the groups. Three corners are round, the pointed one at the top right is its beak. The wing is made of the six feathers. In the app it blinks, watches what you do and hatches from its egg at every start.

## Install

Get the files from [Releases](../../releases/latest). plumari is not signed yet, so the system asks when you open it for the first time.

- **Windows 10 and 11 (64-bit):** run `plumari_…_x64-setup.exe`. If Windows shows "Windows protected your PC", choose **More info**, then **Run anyway**. The installer fetches Microsoft's WebView2 if your PC does not have it.
- **Mac with Apple silicon (macOS 14 or later):** unzip `plumari_…_mac-apple-silicon.zip`, move plumari to **Applications** and open it once. Then choose **Open Anyway** in **System Settings**, **Privacy & Security**.

## Your data

Everything is processed on your device, and a fixed rule in the app keeps the tools off the internet. Only the update check goes online: plumari asks GitHub for a new version, downloads it and installs it at the next start. GitHub sees your IP address, as with any page visit. You can switch this off in the settings. Results go to your **Downloads** folder and never replace existing files. You can export or delete everything in the settings.

## Ideas and problems

Missing a tool? In plumari, choose **Help and ideas** at the bottom left. Something does not work? Open an [issue](../../issues) with your system, the version and what you did. English is welcome.

## Licence

The source code of plumari is available to read, but plumari is not open source software. It is covered by the [PolyForm Shield License 1.0.0](LICENSE.md). In short:

- You may use plumari free of charge, at home and at work.
- You may read, change and share the code as long as the licence and the [notice](NOTICE) stay with it.
- You may not turn it into a product that competes with plumari, not even a free one.

The licence text is what counts. Version 0.1.2 was released under the MIT licence, which still applies to that version.

The software and fonts plumari uses have licences of their own. You find them in [public/licenses.txt](public/licenses.txt) and in the app under Settings.
