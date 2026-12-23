; Adds Toolbench to Explorer's "Open with" list and to Settings > Default apps for the files it can open.
; It never makes itself the default for a type: Tauri's own fileAssociations would, so they aren't used.

!define TB_PROGID "Toolbench.File"
!define TB_CAP "Software\Toolbench\Capabilities"

!macro TB_EACH DO
  !insertmacro ${DO} "jpg"
  !insertmacro ${DO} "jpeg"
  !insertmacro ${DO} "png"
  !insertmacro ${DO} "webp"
  !insertmacro ${DO} "gif"
  !insertmacro ${DO} "bmp"
  !insertmacro ${DO} "heic"
  !insertmacro ${DO} "heif"
  !insertmacro ${DO} "avif"
  !insertmacro ${DO} "tif"
  !insertmacro ${DO} "tiff"
  !insertmacro ${DO} "pdf"
  !insertmacro ${DO} "epub"
  !insertmacro ${DO} "csv"
  !insertmacro ${DO} "tsv"
  !insertmacro ${DO} "xlsx"
  !insertmacro ${DO} "xls"
  !insertmacro ${DO} "json"
  !insertmacro ${DO} "zip"
  !insertmacro ${DO} "rar"
  !insertmacro ${DO} "7z"
  !insertmacro ${DO} "tar"
  !insertmacro ${DO} "gz"
  !insertmacro ${DO} "tgz"
  !insertmacro ${DO} "txt"
  !insertmacro ${DO} "md"
  !insertmacro ${DO} "mp3"
  !insertmacro ${DO} "wav"
  !insertmacro ${DO} "m4a"
  !insertmacro ${DO} "flac"
  !insertmacro ${DO} "ogg"
  !insertmacro ${DO} "aac"
  !insertmacro ${DO} "opus"
  !insertmacro ${DO} "mp4"
  !insertmacro ${DO} "mov"
  !insertmacro ${DO} "webm"
  !insertmacro ${DO} "mkv"
  !insertmacro ${DO} "avi"
  !insertmacro ${DO} "m4v"
!macroend

!macro TB_ADD EXT
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${TB_PROGID}" ""
  WriteRegStr SHCTX "${TB_CAP}\FileAssociations" ".${EXT}" "${TB_PROGID}"
!macroend

!macro TB_REMOVE EXT
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${TB_PROGID}"
!macroend

; ---------- the right-click menu ----------
; "Toolbench" for the files its tools take: a DLL Explorer loads (crates/explorer-menu), which hides itself for every
; other type. The page before installing asks, ticked by default; the answer is kept for updates.

; Also in crates/explorer-menu/src/com.rs.
!define TB_CLSID "{7B0C1D52-94C3-4F0E-9A67-2F5B8E3D6A41}"
!define TB_VERB "Software\Classes\*\shell\Toolbench"
!define TB_KEY "Software\Toolbench"

; 1 to add the menu, 0 not to, empty until read.
Var TbMenu
Var TbMenuBox

!macro TB_READ_CHOICE
  ${If} $TbMenu == ""
    ReadRegStr $TbMenu SHCTX "${TB_KEY}" "ExplorerMenu"
    ${If} $TbMenu != "0"
      StrCpy $TbMenu "1"
    ${EndIf}
  ${EndIf}
!macroend

; Tauri's template has no room for a page of ours, so it goes in with the one that installs. The rest of the macro is
; Modern UI's own.
!macroundef MUI_PAGE_INSTFILES
!macro MUI_PAGE_INSTFILES
  Page custom TbOptions TbOptionsLeave
  !verbose push
  !verbose ${MUI_VERBOSE}
  !insertmacro MUI_PAGE_INIT
  !insertmacro MUI_PAGEDECLARATION_INSTFILES
  !verbose pop

  Function TbOptions
    ${If} $PassiveMode = 1
      Abort
    ${EndIf}
    !insertmacro TB_READ_CHOICE
    !insertmacro MUI_HEADER_TEXT "Options" "Choose how Toolbench fits into Windows."
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateCheckbox} 0 0 100% 12u "&Add Toolbench to the right-click menu in File Explorer"
    Pop $TbMenuBox
    ${If} $TbMenu = 1
      ${NSD_Check} $TbMenuBox
    ${EndIf}
    ${NSD_CreateLabel} 12u 16u 95% 36u "Right-click a photo, PDF, video, spreadsheet or another file Toolbench knows to compress, convert or edit it there. Your default apps stay as they are."
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function TbOptionsLeave
    ${NSD_GetState} $TbMenuBox $TbMenu
  FunctionEnd
!macroend

; Explorer keeps the DLL open, and an open file can be moved but not replaced or deleted.
!macro TB_FREE_DLL
  Delete "$INSTDIR\toolbench-menu.*.old"
  Delete "$INSTDIR\toolbench-menu.dll"
  ${If} ${FileExists} "$INSTDIR\toolbench-menu.dll"
    Push $0
    System::Call 'kernel32::GetTickCount() i .r0'
    ClearErrors
    Rename "$INSTDIR\toolbench-menu.dll" "$TEMP\toolbench-menu.$0.old"
    ${If} ${Errors}
      ; $TEMP is on another drive.
      Rename "$INSTDIR\toolbench-menu.dll" "$INSTDIR\toolbench-menu.$0.old"
    ${EndIf}
    ClearErrors
    Pop $0
  ${EndIf}
!macroend

; A folder's own entry, on the folder, on the empty space inside it and on a drive: the tools that work on a whole
; folder. Plain registry verbs, so nothing is loaded into Explorer for it. The ids are also in
; src/shell/desktopSheets.tsx; tests/explorer.test.ts compares the two.
!define TB_FOLDER "Toolbench.Folder"

!macro TB_FOLDER_TOOL N ID TITLE
  WriteRegStr SHCTX "Software\Classes\${TB_FOLDER}\shell\${N}" "MUIVerb" "${TITLE}"
  WriteRegStr SHCTX "Software\Classes\${TB_FOLDER}\shell\${N}\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" --folder ${ID} "%V"'
!macroend

!macro TB_FOLDER_VERB AT
  WriteRegStr SHCTX "Software\Classes\${AT}\shell\Toolbench" "MUIVerb" "Toolbench"
  WriteRegStr SHCTX "Software\Classes\${AT}\shell\Toolbench" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\${AT}\shell\Toolbench" "ExtendedSubCommandsKey" "${TB_FOLDER}"
!macroend

!macro TB_ADD_FOLDERS
  ; Written afresh, so a tool that is gone from the list is gone from the menu.
  DeleteRegKey SHCTX "Software\Classes\${TB_FOLDER}"
  !insertmacro TB_FOLDER_TOOL "1" "disk-space-analyzer" "See what takes the space"
  !insertmacro TB_FOLDER_TOOL "2" "large-file-finder" "Find large files"
  !insertmacro TB_FOLDER_TOOL "3" "bulk-file-organizer" "Sort the files into folders..."
  !insertmacro TB_FOLDER_TOOL "4" "photo-organizer-by-date" "Sort photos by date..."
  !insertmacro TB_FOLDER_TOOL "5" "folder-compare" "Compare with another folder..."
  !insertmacro TB_FOLDER_TOOL "6" "empty-folder-finder" "Find empty folders"
  !insertmacro TB_FOLDER_VERB "Directory"
  !insertmacro TB_FOLDER_VERB "Directory\Background"
  !insertmacro TB_FOLDER_VERB "Drive"
!macroend

!macro TB_REMOVE_MENU
  DeleteRegKey SHCTX "Software\Classes\Directory\shell\Toolbench"
  DeleteRegKey SHCTX "Software\Classes\Directory\Background\shell\Toolbench"
  DeleteRegKey SHCTX "Software\Classes\Drive\shell\Toolbench"
  DeleteRegKey SHCTX "Software\Classes\${TB_FOLDER}"
  DeleteRegKey SHCTX "${TB_VERB}"
  DeleteRegKey SHCTX "Software\Classes\CLSID\${TB_CLSID}"
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro TB_FREE_DLL
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro TB_REMOVE_MENU
  !insertmacro TB_FREE_DLL
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro TB_READ_CHOICE
  WriteRegStr SHCTX "${TB_KEY}" "ExplorerMenu" "$TbMenu"
  ${If} $TbMenu = 1
    WriteRegStr SHCTX "Software\Classes\CLSID\${TB_CLSID}" "" "Toolbench menu"
    WriteRegStr SHCTX "Software\Classes\CLSID\${TB_CLSID}\InprocServer32" "" "$INSTDIR\toolbench-menu.dll"
    WriteRegStr SHCTX "Software\Classes\CLSID\${TB_CLSID}\InprocServer32" "ThreadingModel" "Apartment"
    WriteRegStr SHCTX "${TB_VERB}" "" "Toolbench"
    WriteRegStr SHCTX "${TB_VERB}" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
    WriteRegStr SHCTX "${TB_VERB}" "ExplorerCommandHandler" "${TB_CLSID}"
    ; Without this Windows hides the entry when more than 15 files are selected.
    WriteRegStr SHCTX "${TB_VERB}" "MultiSelectModel" "Player"
    !insertmacro TB_ADD_FOLDERS
  ${Else}
    !insertmacro TB_REMOVE_MENU
  ${EndIf}

  WriteRegStr SHCTX "Software\Classes\${TB_PROGID}" "" "Toolbench file"
  WriteRegStr SHCTX "Software\Classes\${TB_PROGID}\Application" "ApplicationName" "Toolbench"
  WriteRegStr SHCTX "Software\Classes\${TB_PROGID}\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\${TB_PROGID}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "${TB_CAP}" "ApplicationName" "Toolbench"
  WriteRegStr SHCTX "${TB_CAP}" "ApplicationDescription" "All-in-one offline tools"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Toolbench" "${TB_CAP}"
  !insertmacro TB_EACH TB_ADD
  ; SHCNE_ASSOCCHANGED: Explorer reads the list again.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro TB_EACH TB_REMOVE
  DeleteRegKey SHCTX "Software\Classes\${TB_PROGID}"
  DeleteRegKey SHCTX "${TB_CAP}"
  ; The menu choice stays for a later install, unless the user asked to delete the app's data.
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    DeleteRegValue SHCTX "${TB_KEY}" "ExplorerMenu"
  ${EndIf}
  DeleteRegKey /ifempty SHCTX "${TB_KEY}"
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Toolbench"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
