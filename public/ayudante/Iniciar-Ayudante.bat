@echo off
title Ayudante de impresion CIMA
rem Inicia el ayudante de impresion (dejar esta ventana abierta mientras se imprime)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ayudante-impresora.ps1"
pause
