param(
  [int]$Port = 5173
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
$RootWithSlash = $RootFull + [System.IO.Path]::DirectorySeparatorChar
$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css" = "text/css; charset=utf-8"
  ".js" = "text/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".png" = "image/png"
  ".jpg" = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".svg" = "image/svg+xml"
  ".webp" = "image/webp"
  ".glb" = "model/gltf-binary"
}

function Write-HttpResponse {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$StatusCode,
    [string]$Reason,
    [string]$ContentType,
    [byte[]]$Body
  )

  $Header = "HTTP/1.1 $StatusCode $Reason`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
  $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
  $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)

  if ($Body.Length -gt 0) {
    $Stream.Write($Body, 0, $Body.Length)
  }
}

function Write-TextResponse {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$StatusCode,
    [string]$Reason,
    [string]$Message
  )

  $Bytes = [System.Text.Encoding]::UTF8.GetBytes($Message)
  Write-HttpResponse $Stream $StatusCode $Reason "text/plain; charset=utf-8" $Bytes
}

$Server = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
$Server.Start()
[System.IO.File]::WriteAllText((Join-Path $Root "server.pid"), "$PID")

try {
  while ($true) {
    $Client = $Server.AcceptTcpClient()

    try {
      $Stream = $Client.GetStream()
      $Reader = [System.IO.StreamReader]::new($Stream, [System.Text.Encoding]::ASCII, $false, 8192, $true)
      $RequestLine = $Reader.ReadLine()

      if ([string]::IsNullOrWhiteSpace($RequestLine)) {
        $Client.Close()
        continue
      }

      while ($true) {
        $Line = $Reader.ReadLine()
        if ($null -eq $Line -or $Line -eq "") { break }
      }

      $Parts = $RequestLine.Split(" ")
      $UrlPart = if ($Parts.Count -ge 2) { $Parts[1] } else { "/" }
      $PathOnly = $UrlPart.Split("?")[0].TrimStart("/")
      $RequestPath = [System.Uri]::UnescapeDataString($PathOnly)

      if ([string]::IsNullOrWhiteSpace($RequestPath)) {
        $RequestPath = "index.html"
      }

      $RelativePath = $RequestPath.Replace("/", [System.IO.Path]::DirectorySeparatorChar)
      $FullPath = [System.IO.Path]::GetFullPath((Join-Path $RootFull $RelativePath))

      if ($FullPath -ne $RootFull -and -not $FullPath.StartsWith($RootWithSlash, [System.StringComparison]::OrdinalIgnoreCase)) {
        Write-TextResponse $Stream 403 "Forbidden" "Forbidden"
        continue
      }

      if ([System.IO.Directory]::Exists($FullPath)) {
        $FullPath = Join-Path $FullPath "index.html"
      }

      if (-not [System.IO.File]::Exists($FullPath)) {
        Write-TextResponse $Stream 404 "Not Found" "Not found"
        continue
      }

      $Extension = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
      $ContentType = $MimeTypes[$Extension]

      if (-not $ContentType) {
        $ContentType = "application/octet-stream"
      }

      $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
      Write-HttpResponse $Stream 200 "OK" $ContentType $Bytes
    }
    catch {
      if ($Stream) {
        try {
          $Message = [System.Text.Encoding]::UTF8.GetBytes("Server error")
          Write-HttpResponse $Stream 500 "Internal Server Error" "text/plain; charset=utf-8" $Message
        }
        catch {
        }
      }
    }
    finally {
      if ($Client) {
        $Client.Close()
      }
    }
  }
}
finally {
  $Server.Stop()
}
