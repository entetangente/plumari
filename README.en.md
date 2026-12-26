<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="The plumari bird">
</p>

<h1 align="center">plumari</h1>

<p align="center">
  55 small tools in one app for Mac and Windows.<br>
  No account, no uploads, your data stays with you.
</p>

<p align="center"><i>Small tools. Big possibilities.</i></p>

<p align="center">
  <a href="../../releases/latest"><b>Download</b></a> ·
  <a href="README.md">Deutsch</a>
</p>

<p align="center">
  <img src="docs/en/start-animation.gif" width="720" alt="At the start the bird hatches from an egg and opens the app in six colours">
</p>

## What have you got?

plumari starts with this question. Type something, paste it or drop a file, and plumari suggests the right tool. For `350 °F` the conversion is there at once, for a table, a link or a PDF you get the tools that can do something with it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/en/start-dunkel.png">
  <img src="docs/en/start-hell.png" alt="The start page with the input field, the areas Study, Office and Home and the six groups of tools">
</picture>

## Study, Office and Home

You know what you want to get done, but not which tool does it? Below the input field are three areas with ready-made tasks, from your grade average with ECTS to a Wi-Fi code for guests. One click opens the right tool.

![The Study area with tasks for lectures, papers, exams and group work](docs/en/studium.png)

## Quick search

`Alt + Shift + Space` (`⌥ ⇧ Space` on the Mac) opens a small window over any program. It sees what is on your clipboard, but only reads it at that moment, never in the background. It answers sums like `19 % of 250` at once and finds tools and tasks by keyword. You can also drop files on it, and they open in the right tool. The keys can be changed in the settings.

<p align="center">
  <img src="docs/en/schnellsuche.png" width="640" alt="Quick search: wifi brings up the task Wi-Fi for guests as a QR code">
</p>

The app speaks English and German, and has a light and a dark look. At the first start a short tour shows you the basics, and you can skip it. After that, help appears only when you ask for it: bottom left, or by typing "help" into the search.

## Invoices and tables from PDFs

Drop an invoice, and plumari reads the seller, amount, date and IBAN. It checks the sums and turns the details into a QR code for a bank transfer in euros. Please compare the values with the original, which is shown right next to them.

![A sample invoice with the values read from it, the checks and a QR code for paying](docs/en/rechnung.png)

“PDF to Table” takes tables out of a PDF. You can change every cell and save the result for Excel or Word.

![On the left a PDF with measurements, on the right the same values as a table](docs/en/tabelle.png)

## Scan and read text

Drop a photo of a letter, a page of a book or a notice. plumari straightens the page, reads the printed text and turns it into a PDF you can search. It reads tables and invoices from photos too. This happens on your device, and the photo is not uploaded anywhere. It reads German and English. Handwriting does not work reliably.

![On the left a tilted photo of a notice, on the right the straightened page with its text recognised](docs/en/scan.png)

## Text to table

Paste text such as a bank statement, a list or a form. plumari divides it into columns, and you save the table for Word, Excel or CSV.

![Pasted text and next to it the finished table with date, item and amount](docs/en/text-tabelle.png)

## Check formatting

Drop your paper as a Word file or a PDF and paste your university's rules, such as font, line spacing and margins. plumari reads the rules from it and shows you what does not match. For Word files it can also adjust what it found and save the result as a copy. Your original stays as it is. Please look through the copy yourself before you hand it in.

![A term paper being checked against the rules for font, line spacing and alignment](docs/en/formatierung.png)

## For writing

- **LaTeX formulas:** type a formula and see it set at once. Copy it as a picture, or save it for Word, where you can still edit it.
- **Academic style:** plumari marks everyday language, vague words and places where a reference is missing. These are hints, not a grade.
- **Your own rules:** decide what plumari looks out for in academic texts. Write the rule as a sentence, for example "k must be explained as equilibrium constant".
- **Shorten text:** plumari shows what can be said in fewer words and where a specialist term fits. The suggestions come from word lists, so please read your text again afterwards.

![A formula in LaTeX and next to it the formula as it is set](docs/en/formel.png)

## The tools

| | |
|---|---|
| **Files** | compress and convert images, merge and compress PDFs, scan photos and read their text, get tables out of PDFs, turn text into tables, read invoices, open and create ZIP files, cut and convert video, video to GIF, extract audio, edit and convert tables |
| **Calculate** | percentages, units, date difference, VAT, note calculator, loans, savings, inflation, grade calculator |
| **Text** | write and check text, check formatting against a guide, clean up text, text diff, anonymise text, cite sources, LaTeX formulas, check for academic style, shorten text, lorem ipsum |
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
