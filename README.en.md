<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="The plumari bird">
</p>

<h1 align="center">plumari</h1>

<p align="center">
  61 small tools in one app for Mac, Windows and Linux (experimental).<br>
  No account, no uploads, your data stays with you.
</p>

<p align="center"><i>Small tools. Big possibilities.</i></p>

<p align="center">
  <b>Download:</b>
  <a href="../../releases/latest"><b>Mac</b></a> ·
  <a href="https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=en-us"><b>Windows (Microsoft Store)</b></a> ·
  <a href="../../releases/latest"><b>Windows (installer)</b></a> ·
  <a href="../../releases/tag/v0.9.0-linux-experimental"><b>Linux (experimental)</b></a>
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=en-us"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="200" alt="Get plumari from the Microsoft Store"></a>
</p>

<p align="center">
  <a href="README.md">Deutsch</a>
</p>

<p align="center">
  <img src="docs/en/start-animation.gif" width="720" alt="At the start the bird hatches from an egg and opens the app in six colours">
</p>

## What have you got?

plumari starts with this question. Type something, paste it or drop a file, and plumari suggests the right tool. For `350 °F` the conversion is there at once, for a table, a link or a PDF you get the tools that can do something with it.

This also works right in the Finder on a Mac and, with the Windows installer, in the Explorer: right-click one or more files, then “Open with plumari”. In Windows 11 the entry is under “Show more options”, on some Macs under “Services”.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/en/start-dunkel.png">
  <img src="docs/en/start-hell.png" alt="The start page with the input field, the areas Study, Office and Home, the academic mode and the six groups of tools">
</picture>

## Study, Office and Home

You know what you want to get done, but not which tool does it? Below the input field are three areas with ready-made tasks, from your grade average with ECTS to a Wi-Fi code for guests. One click opens the right tool.

![The Study area with tasks for lectures, papers, exams and group work](docs/en/studium.png)

## Quick search

`Alt + Shift + Space` (`⌥ ⇧ Space` on the Mac) opens a small window over any program. It sees what is on your clipboard, but only reads it at that moment, never in the background. It answers sums like `19 % of 250` at once. It finds tools and single functions even with typos or in whole sentences, such as `compres pdf` or `heic to jpg`. If plumari cannot do something, it says so. You can also drop files on it, and they open in the right tool. The keys can be changed in the settings.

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

## Convert files

Drop sound, video, pictures, documents or tables, several at once if you like, and pick the format you need. For example MP3 to WAV, HEIC to JPG, Word to PDF or Excel to CSV. Everything happens on your device. Documents get a simple layout, columns and headers are not copied.

## Academic mode

The academic mode is sorted by subject: physics, chemistry, biology and general.

![The formulas in physics with the one for a pendulum and the result](docs/en/faecher.png)

- **Formulas:** enter what you know, and plumari works out the missing value.
- **Check units:** plumari shows whether the right unit comes out of an equation. A missing number such as ½ goes unnoticed.
- **Reaction equations:** plumari counts atoms and charge, balances the equation if you like and works out the amounts. It cannot say whether the reaction really takes place.
- **General:** a calculator, a unit converter and a table of physical constants.

### Write and check papers

Essays, lab reports and theses have their place here too. Your paper is in the middle, and beside it you see what is still open before you hand it in. Write right there, or drop a Word file or a PDF.

![A paper in academic mode, beside it the list with your own rules, style, shortening, formatting and sources](docs/en/wissenschaft.png)

- **Correct everything:** One click puts right whatever is clear. You see every change and can undo it all. For Word files you can save a corrected copy, your original stays unchanged.
- **Your own rules:** decide what plumari looks out for in the text. Write the rule as a sentence, for example "k must be explained as equilibrium constant".
- **Style:** plumari marks everyday language, vague words and places where a reference is missing. These are hints, not a grade.
- **Shorten:** plumari shows what can be said in fewer words and where a specialist term fits. The suggestions come from word lists, so please read your text again afterwards.
- **Sources:** collect your sources and have the list of references made from them.
- **LaTeX formulas:** type a formula and see it set at once. Copy it as a picture, or save it for Word, where you can still edit it.

![A formula in LaTeX and next to it the formula as it is set](docs/en/formel.png)

## Write text

All of this works without the academic mode too, with any text: in "Write text", sources and formulas have tabs of their own. Under "Check" you find readability, style, your own rules, shortening and formatting.

![A message to the neighbours, beside it suggestions for shorter wording](docs/en/schreiben.png)

## Check formatting

Paste your university's rules, such as font, line spacing and margins, or load the guide as a PDF. plumari reads the rules from it and shows you what does not match in your Word file or PDF. For Word files it can also adjust the font, spacing and similar things and save the result as a copy. Your original stays as it is. Please look through the copy yourself before you hand it in.

For Word files you can also write rules in your own words, for example "Formulas must be centred". Below each rule you see what exactly plumari checks.

![A lab report being checked against three self-written rules for formulas and figures](docs/en/formatierung.png)

**With AI if you like, only on your device:** plumari understands simple rules without AI. If you word them freely, for example "Tables have to be referred to in the text", an AI can read them.

- **Your text stays with you.** The AI runs on your computer, even without internet. Rules, texts and files are not sent anywhere.
- **Only the download needs internet.** It starts when you click "Download": about 4.2 GB once, from Hugging Face and GitHub. As with any download, they see your IP address.
- **The AI only reads the rule.** plumari itself checks your file, with fixed rules. The AI does not write anything for you and does not grade anything.
- **You see what is checked.** Below each rule you can read whether the AI read it and what plumari makes of it. If that is not what you mean, change the sentence.
- **What does not work is stated.** plumari cannot check whether a text is objective or a reason is convincing. It then says why, so that you can look yourself.

Your computer needs 16 GB of memory. The AI uses about 4 GB of it while it reads and then ends by itself. You can delete it again in the settings. Without it, everything else works as usual. We have not tried the AI on Windows yet.

plumari uses [Gemma 4](https://huggingface.co/unsloth/gemma-4-E4B-it-qat-GGUF) by Google and [llama.cpp](https://github.com/ggml-org/llama.cpp).

## The tools

| | |
|---|---|
| **Files** | compress and convert images, merge and compress PDFs, scan photos and read their text, get tables out of PDFs, turn text into tables, read invoices, open and create ZIP files, cut and convert video, video to GIF, extract audio, edit and convert tables, convert files to other formats |
| **Calculate** | calculator, formulas, unit check, reaction equations, constants, percentages, units, date difference, VAT, note calculator, loans, savings, inflation, grade calculator |
| **Text** | write and check text, check formatting against a guide, clean up text, text diff, anonymise text, cite sources, LaTeX formulas, check for academic style, shorten text, lorem ipsum |
| **Design** | colour converter, contrast checker, SVG optimiser, favicons and app icons |
| **Dev** | JSON, Base64, URL, UUID, JWT, regex, CSS gradient, shadow and easing, fluid type scale, CSS formatter |
| **Everyday** | QR codes, passwords, time zones, study timer, draw winners and teams, random numbers, dice and coin |

## How plumari came about

Until now I needed a separate website for almost every task involving files. Many of them cost money, some seem dubious, and the few good ones are hard to find again next time. That is where the idea for plumari came from: one app that brings these tools together in one place and processes files only on your own device.

plumari was developed with the help of AI, specifically Claude by Anthropic. I study IT, but without this help I could not have built the app in such a short time. I want to be open about that.

I see AI as one more tool, and one that will probably shape the future decisively. How useful it is depends on who uses it and for what purpose. It can churn out any amount of random content, but it can also produce applications that really help in everyday life. It gets risky where the necessary expertise is missing and results are accepted unchecked.

Used responsibly and with a sense of proportion, AI opens up enormous possibilities. plumari is meant to be an example of that.

## Where the name comes from

*Pluma* is Latin for feather. The *plumarii* take their name from it: they were the embroiderers of ancient Rome, and the word also stands for fabrics with a feather pattern. Many small stitches make one large picture, and that is the idea behind plumari: each tool is small and does one job well, together they cover a lot of ground. plumari is always written in lower case.

## The design

<img src="src-tauri/icons/128x128@2x.png" width="96" align="right" alt="The bird: a violet tile with an eye, a pointed corner as its beak and a wing in six colours">

The design is called "Federkunst", feather art. Each of the six groups of tools is a feather with its own colour, and that colour follows you into the tool.

The logo began as a single feather and grew into the bird. Its body is the same tile as in the symbols of the groups. Three corners are round, the pointed one at the top right is its beak. The wing is made of the six feathers. In the app it blinks, watches what you do and hatches from its egg at every start.

## Install

Get the files for Mac and Windows from [Releases](../../releases/latest), those for Linux [here](../../releases/tag/v0.9.0-linux-experimental). These files are not signed, so the system asks when you open plumari for the first time.

- **Windows 10 and 11 (64-bit), Microsoft Store:** the easiest way is the [Microsoft Store](https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=en-us). There is no warning, and the Store keeps plumari up to date. New versions often arrive there a little later, because Microsoft reviews them first. The Store version has its own settings and takes over nothing from an installation from GitHub.
- **Windows 10 and 11 (64-bit), installer:** run `plumari_…_x64-setup.exe`. If Windows shows "Windows protected your PC", choose **More info**, then **Run anyway**. The installer fetches Microsoft's WebView2 if your PC does not have it.
- **Mac with Apple silicon (macOS 14 or later):** unzip `plumari_…_mac-apple-silicon.zip`, move plumari to **Applications** and open it once. Then choose **Open Anyway** in **System Settings**, **Privacy & Security**.
- **Linux (experimental):** on Ubuntu 22.04, Debian 13, Linux Mint 21 or later, download the [.deb](../../releases/download/v0.9.0-linux-experimental/plumari_0.9.0_linux_x64.deb) and double-click it. On other systems such as Fedora or Arch, download the [AppImage](../../releases/download/v0.9.0-linux-experimental/plumari_0.9.0_linux_x64.AppImage), allow it to run in the properties of the file and double-click it. Both need a 64-bit computer with Intel or AMD. So far this version has only run on virtual systems. [Its page](../../releases/tag/v0.9.0-linux-experimental) says what does not work yet.

## Your data

Everything is processed on your device, and a fixed rule in the app keeps the tools off the internet. The update check goes online: plumari asks GitHub for a new version, downloads it and installs it at the next start. GitHub sees your IP address, as with any page visit. You can switch this off in the settings. The version from the Microsoft Store does not ask GitHub, it gets updates from the Store. The AI for freely worded rules is only downloaded after your click, from Hugging Face and GitHub, who see your IP address too. Your texts and files are never sent along. Results go to your **Downloads** folder and never replace existing files. You can export or delete everything in the settings.

## Ideas and problems

Missing a tool? In plumari, choose **Help and ideas** at the bottom left. Something does not work? Open an [issue](../../issues) with your system, the version and what you did. English is welcome. To contribute code, see [CONTRIBUTING.md](CONTRIBUTING.md#english).

## Licence

plumari is free and open source software under the [GNU Affero General Public License, version 3](LICENSE), AGPL-3.0 for short. That means:

- You may use plumari free of charge, at home and at work.
- You may read, change and share the code, also for money.
- If you pass plumari on, changed or not, the people who get it also get the source code under the same licence. The same goes for a changed version that you offer for use over the internet.
- The name and the logo stay with plumari: [name and logo](TRADEMARKS.md).

The licence text is what counts, together with the additional permission for app stores in [NOTICE](NOTICE). Older versions keep their licence: 0.1.2 the MIT licence, 0.1.3 to 0.10.0 the PolyForm Shield License 1.0.0.

The software and fonts plumari uses have licences of their own. You find them in [public/licenses.txt](public/licenses.txt) and in the app under Settings, with an overview in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Legal

[Legal notice (Impressum)](https://impressum.plumari.app) · [Privacy](DATENSCHUTZ.md#privacy-in-plumari) · [Report a vulnerability](SECURITY.md)

plumari does not overwrite originals, but like any software it can make mistakes. Check a result before you delete the original or rely on it, above all with text recognition, calculators and AI.
