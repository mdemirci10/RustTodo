# Arayüzü tarayıcıda önizlemek için basit statik sunucu (yalnızca geliştirme).
# Kullanım: powershell -ExecutionPolicy Bypass -File dev\serve.ps1  →  http://localhost:5178/ui/index.html
param([int]$Port = 5178)

$root = Split-Path -Parent $PSScriptRoot
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'; '.json' = 'application/json'
}
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Sunucu hazır: http://localhost:$Port/ui/index.html"
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
      if ($rel -eq '') {
        $ctx.Response.Redirect('/ui/index.html')
      } else {
        $path = [IO.Path]::GetFullPath((Join-Path $root $rel))
        if ($path.StartsWith($root) -and (Test-Path $path -PathType Leaf)) {
          $bytes = [IO.File]::ReadAllBytes($path)
          $ext = [IO.Path]::GetExtension($path).ToLower()
          $ctx.Response.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
          $ctx.Response.Headers.Add('Cache-Control', 'no-store')
          $ctx.Response.ContentLength64 = $bytes.Length
          if ($ctx.Request.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
        } else {
          $ctx.Response.StatusCode = 404
        }
      }
    } catch {
      Write-Host "İstek hatası: $_"
    } finally {
      try { $ctx.Response.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
}
