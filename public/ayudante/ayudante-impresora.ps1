# ---------------------------------------------------------------------------
# Ayudante de impresion local - CIMA Etiquetador
#
# Recibe comandos ZPL/TSPL desde la pagina web (http://localhost:9310) y los
# envia tal cual (RAW) a una impresora instalada en Windows o a una impresora
# de red (puerto 9100). No necesita instalar nada ni permisos de administrador.
#
# Uso: doble clic en Iniciar-Ayudante.bat (misma carpeta) y dejar la ventana abierta.
# ---------------------------------------------------------------------------
param(
  [int]$Port = 9310,
  [string[]]$ExtraOrigins = @()
)

$ErrorActionPreference = 'Stop'
$Version = '1.0.0'
$MaxBytes = 64MB

# Paginas que pueden usar el ayudante (el navegador envia el encabezado Origin)
$AllowedOrigins = @(
  'https://alexturcios.github.io',
  'https://etiquetas.supercima.com',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:5174',
  'null' # archivo etiquetas-offline.html abierto con doble clic
) + $ExtraOrigins

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool OpenPrinter(string name, out IntPtr h, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] buf, int count, out int written);

  public static int Send(string printer, byte[] data, string docName) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new Win32Exception(Marshal.GetLastWin32Error(), "No se pudo abrir la impresora '" + printer + "'");
    try {
      DOCINFO di = new DOCINFO();
      di.pDocName = docName;
      di.pDataType = "RAW";
      if (StartDocPrinter(h, 1, di) == 0) throw new Win32Exception(Marshal.GetLastWin32Error(), "StartDocPrinter");
      try {
        if (!StartPagePrinter(h)) throw new Win32Exception(Marshal.GetLastWin32Error(), "StartPagePrinter");
        int written;
        if (!WritePrinter(h, data, data.Length, out written)) throw new Win32Exception(Marshal.GetLastWin32Error(), "WritePrinter");
        EndPagePrinter(h);
        return written;
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@

function Get-PrinterNames {
  @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { [string]$_ })
}

function Send-Json($res, [int]$status, $obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 4
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $res.StatusCode = $status
  $res.ContentType = 'application/json; charset=utf-8'
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Send-Tcp([string]$target, [int]$tcpPort, [byte[]]$data) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync($target, $tcpPort)
    if (-not $task.Wait(5000)) { throw "Sin respuesta de $target`:$tcpPort" }
    $stream = $client.GetStream()
    $stream.Write($data, 0, $data.Length)
    $stream.Flush()
    Start-Sleep -Milliseconds 200
  } finally { $client.Close() }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
try { $listener.Start() } catch {
  Write-Host "No se pudo abrir el puerto $Port. Quiza el ayudante ya esta abierto en otra ventana." -ForegroundColor Red
  Write-Host $_.Exception.Message
  Read-Host 'Presione Enter para cerrar'
  exit 1
}

Write-Host ''
Write-Host "  Ayudante de impresion CIMA v$Version" -ForegroundColor Green
Write-Host "  Escuchando en http://localhost:$Port  (deje esta ventana abierta)"
Write-Host ''
Write-Host '  Impresoras instaladas:'
Get-PrinterNames | ForEach-Object { Write-Host "   - $_" }
Write-Host ''

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response
  try {
    $origin = $req.Headers['Origin']
    if ($origin) {
      if ($AllowedOrigins -notcontains $origin) {
        Write-Host "  Rechazado: origen no permitido $origin" -ForegroundColor Yellow
        Send-Json $res 403 @{ ok = $false; error = "Origen no permitido: $origin" }
        continue
      }
      $res.Headers['Access-Control-Allow-Origin'] = $origin
      $res.Headers['Vary'] = 'Origin'
    }
    $res.Headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    $res.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
    $res.Headers['Access-Control-Allow-Private-Network'] = 'true'

    if ($req.HttpMethod -eq 'OPTIONS') { $res.StatusCode = 204; continue }

    $path = $req.Url.AbsolutePath.TrimEnd('/')
    if ($path -eq '/status' -and $req.HttpMethod -eq 'GET') {
      Send-Json $res 200 @{ ok = $true; version = $Version; printers = @(Get-PrinterNames) }
    }
    elseif ($path -eq '/print' -and $req.HttpMethod -eq 'POST') {
      if ($req.ContentLength64 -gt $MaxBytes) { throw 'Trabajo demasiado grande' }
      $ms = New-Object System.IO.MemoryStream
      $req.InputStream.CopyTo($ms)
      $data = $ms.ToArray()
      $doc = $req.QueryString['doc']; if (-not $doc) { $doc = 'Etiquetas' }
      $netHost = $req.QueryString['host']
      if ($netHost) {
        if ($netHost -notmatch '^[A-Za-z0-9.\-]+$') { throw 'Direccion de red no valida' }
        $p = 9100; if ($req.QueryString['port']) { $p = [int]$req.QueryString['port'] }
        Send-Tcp $netHost $p $data
        Write-Host ("  {0:HH:mm:ss}  {1} bytes -> red {2}:{3}  ({4})" -f (Get-Date), $data.Length, $netHost, $p, $doc)
        Send-Json $res 200 @{ ok = $true; bytes = $data.Length; target = "$netHost`:$p" }
      } else {
        $printer = $req.QueryString['printer']
        if (-not $printer) { throw 'Falta elegir la impresora' }
        if ((Get-PrinterNames) -notcontains $printer) { throw "La impresora '$printer' no esta instalada" }
        $n = [RawPrinter]::Send($printer, $data, $doc)
        Write-Host ("  {0:HH:mm:ss}  {1} bytes -> {2}  ({3})" -f (Get-Date), $n, $printer, $doc)
        Send-Json $res 200 @{ ok = $true; bytes = $n; target = $printer }
      }
    }
    else { Send-Json $res 404 @{ ok = $false; error = 'Ruta no encontrada' } }
  } catch {
    Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    try { Send-Json $res 500 @{ ok = $false; error = $_.Exception.Message } } catch {}
  } finally {
    try { $res.Close() } catch {}
  }
}
