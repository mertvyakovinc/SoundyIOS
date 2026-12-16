Var SoundyLegacyInstallDir

!define SOUNDY_DATA_DIRECTORY_NAME "Soundy"
!define MUI_CUSTOMFUNCTION_GUIINIT SoundyUseProgramDirectory

Function SoundyUseProgramDirectory
  ; Keep the old data directory available to the app and move only the installation.
  ${If} $INSTDIR == "$LOCALAPPDATA\${SOUNDY_DATA_DIRECTORY_NAME}"
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${SOUNDY_DATA_DIRECTORY_NAME}"
  ${EndIf}
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  ; Silent installs skip GUI initialization.
  Call SoundyUseProgramDirectory
  SetOutPath "$INSTDIR"

  ReadRegStr $SoundyLegacyInstallDir SHCTX "${MANUPRODUCTKEY}" ""
  ${If} $SoundyLegacyInstallDir == "$LOCALAPPDATA\${SOUNDY_DATA_DIRECTORY_NAME}"
  ${AndIf} ${FileExists} "$SoundyLegacyInstallDir\${MAINBINARYNAME}.exe"
    !insertmacro CheckIfAppIsRunning "$SoundyLegacyInstallDir\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  ${EndIf}

  ${If} ${FileExists} "$INSTDIR\uninstall.exe"
    SetFileAttributes "$INSTDIR\uninstall.exe" NORMAL
  ${EndIf}
!macroend

!macro SoundyRetargetShortcut shortcut
  !insertmacro IsShortcutTarget "${shortcut}" "$SoundyLegacyInstallDir\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "${shortcut}" "$INSTDIR\${MAINBINARYNAME}.exe"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetFileAttributes "$INSTDIR\uninstall.exe" HIDDEN

  ${If} $SoundyLegacyInstallDir == "$LOCALAPPDATA\${SOUNDY_DATA_DIRECTORY_NAME}"
  ${AndIf} $SoundyLegacyInstallDir != $INSTDIR
    !insertmacro SoundyRetargetShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
    !insertmacro SoundyRetargetShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    Delete "$SoundyLegacyInstallDir\${MAINBINARYNAME}.exe"
    Delete "$SoundyLegacyInstallDir\uninstall.exe"
  ${EndIf}
!macroend
