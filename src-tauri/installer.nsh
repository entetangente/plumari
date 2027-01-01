; The entry for the right mouse button in the Explorer. Part of the installer, see tauri.windows.conf.json.
; Everything stands under two keys that belong to plumari alone, so removing plumari removes them whole.
; ${BUNDLEID} differs for "plumari Test", so both can stand side by side.
!define MENU "Software\Classes\*\shell\${BUNDLEID}"
!define APPKEY "Software\Classes\Applications\${MAINBINARYNAME}.exe"

!macro PLUMARI_OPENS EXT
  WriteRegStr HKCU "${APPKEY}\SupportedTypes" ".${EXT}" ""
!macroend

; SHCNE_ASSOCCHANGED: the Explorer reads its entries again.
!macro PLUMARI_TELL_EXPLORER
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $LANGUAGE == 1031
    WriteRegStr HKCU "${MENU}" "" "Mit ${PRODUCTNAME} öffnen"
  ${Else}
    WriteRegStr HKCU "${MENU}" "" "Open with ${PRODUCTNAME}"
  ${EndIf}
  WriteRegStr HKCU "${MENU}" "Icon" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  ; Without this the entry disappears as soon as more than 15 files are marked.
  WriteRegStr HKCU "${MENU}" "MultiSelectModel" "Player"
  WriteRegStr HKCU "${MENU}\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  ; "Open with". plumari only offers itself there, no file type changes its usual program.
  WriteRegStr HKCU "${APPKEY}" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr HKCU "${APPKEY}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  DeleteRegKey HKCU "${APPKEY}\SupportedTypes"
  !insertmacro PLUMARI_OPENS pdf
  !insertmacro PLUMARI_OPENS docx
  !insertmacro PLUMARI_OPENS docm
  !insertmacro PLUMARI_OPENS dotx
  !insertmacro PLUMARI_OPENS odt
  !insertmacro PLUMARI_OPENS ott
  !insertmacro PLUMARI_OPENS rtf
  !insertmacro PLUMARI_OPENS epub
  !insertmacro PLUMARI_OPENS txt
  !insertmacro PLUMARI_OPENS md
  !insertmacro PLUMARI_OPENS markdown
  !insertmacro PLUMARI_OPENS tex
  !insertmacro PLUMARI_OPENS bib
  !insertmacro PLUMARI_OPENS ris
  !insertmacro PLUMARI_OPENS xlsx
  !insertmacro PLUMARI_OPENS xlsm
  !insertmacro PLUMARI_OPENS ods
  !insertmacro PLUMARI_OPENS csv
  !insertmacro PLUMARI_OPENS tsv
  !insertmacro PLUMARI_OPENS pptx
  !insertmacro PLUMARI_OPENS pptm
  !insertmacro PLUMARI_OPENS ppsx
  !insertmacro PLUMARI_OPENS potx
  !insertmacro PLUMARI_OPENS json
  !insertmacro PLUMARI_OPENS xml
  !insertmacro PLUMARI_OPENS yaml
  !insertmacro PLUMARI_OPENS yml
  !insertmacro PLUMARI_OPENS toml
  !insertmacro PLUMARI_OPENS css
  !insertmacro PLUMARI_OPENS srt
  !insertmacro PLUMARI_OPENS vtt
  !insertmacro PLUMARI_OPENS png
  !insertmacro PLUMARI_OPENS jpg
  !insertmacro PLUMARI_OPENS jpeg
  !insertmacro PLUMARI_OPENS webp
  !insertmacro PLUMARI_OPENS avif
  !insertmacro PLUMARI_OPENS gif
  !insertmacro PLUMARI_OPENS bmp
  !insertmacro PLUMARI_OPENS svg
  !insertmacro PLUMARI_OPENS heic
  !insertmacro PLUMARI_OPENS heif
  !insertmacro PLUMARI_OPENS tif
  !insertmacro PLUMARI_OPENS tiff
  !insertmacro PLUMARI_OPENS psd
  !insertmacro PLUMARI_OPENS tga
  !insertmacro PLUMARI_OPENS jp2
  !insertmacro PLUMARI_OPENS mp4
  !insertmacro PLUMARI_OPENS m4v
  !insertmacro PLUMARI_OPENS mov
  !insertmacro PLUMARI_OPENS webm
  !insertmacro PLUMARI_OPENS mkv
  !insertmacro PLUMARI_OPENS avi
  !insertmacro PLUMARI_OPENS wmv
  !insertmacro PLUMARI_OPENS flv
  !insertmacro PLUMARI_OPENS mpg
  !insertmacro PLUMARI_OPENS mpeg
  !insertmacro PLUMARI_OPENS 3gp
  !insertmacro PLUMARI_OPENS m2ts
  !insertmacro PLUMARI_OPENS vob
  !insertmacro PLUMARI_OPENS ogv
  !insertmacro PLUMARI_OPENS mp3
  !insertmacro PLUMARI_OPENS wav
  !insertmacro PLUMARI_OPENS m4a
  !insertmacro PLUMARI_OPENS m4b
  !insertmacro PLUMARI_OPENS ogg
  !insertmacro PLUMARI_OPENS opus
  !insertmacro PLUMARI_OPENS flac
  !insertmacro PLUMARI_OPENS aac
  !insertmacro PLUMARI_OPENS wma
  !insertmacro PLUMARI_OPENS aif
  !insertmacro PLUMARI_OPENS aiff
  !insertmacro PLUMARI_OPENS amr
  !insertmacro PLUMARI_OPENS ac3
  !insertmacro PLUMARI_OPENS zip
  !insertmacro PLUMARI_OPENS tar
  !insertmacro PLUMARI_OPENS gz
  !insertmacro PLUMARI_OPENS tgz
  !insertmacro PLUMARI_TELL_EXPLORER
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "${MENU}"
  DeleteRegKey HKCU "${APPKEY}"
  !insertmacro PLUMARI_TELL_EXPLORER
!macroend
