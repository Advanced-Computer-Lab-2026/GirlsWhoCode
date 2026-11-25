@echo off
setlocal
cd /d "%~dp0"
set "ROOT=%CD%"
if not exist "client\src\index.css" (
  echo ERROR: Run this from the GirlsWhoCode project root, where client\src\index.css exists.
  exit /b 1
)
if not exist "recovery_files\client\src\index.css" (
  echo ERROR: Recovery files are missing. Extract the full ZIP first.
  exit /b 1
)
set "JSX=client\src\features\student-management\CoordinatorStudentOverview.jsx"
if not exist "client\src\index.css.before-last-edit.bak" (
  copy /Y "client\src\index.css" "client\src\index.css.before-last-edit.bak" >nul || (echo ERROR backing up CSS & exit /b 1)
)
if not exist "%JSX%.before-last-edit.bak" (
  copy /Y "%JSX%" "%JSX%.before-last-edit.bak" >nul || (echo ERROR backing up JSX & exit /b 1)
)
copy /Y "recovery_files\client\src\index.css" "client\src\index.css" >nul || (echo ERROR restoring CSS & exit /b 1)
copy /Y "recovery_files\%JSX%" "%JSX%" >nul || (echo ERROR restoring JSX & exit /b 1)
echo Restored the previous Coordinator Overview component and complete shared CSS.
echo Backups saved beside the original files with suffix .before-last-edit.bak
echo Refresh the browser. If it is still blank, check the frontend terminal and browser console.
endlocal
