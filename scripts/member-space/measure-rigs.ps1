$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$assetRoot = Join-Path $PSScriptRoot '../../admin/member-space-next/assets'
$result = @{}
foreach ($species in @('human','elf','goblin','orc')) {
  foreach ($gender in @('male','female')) {
    $name = "$species-$gender.png"
    $bitmap = [System.Drawing.Bitmap]::new((Join-Path $assetRoot $name))
    $cellWidth = $bitmap.Width / 2
    $cellHeight = $bitmap.Height / 2
    $parts = @()
    for ($index=0; $index -lt 4; $index++) {
      $originX = ($index%2)*$cellWidth
      $originY = [math]::Floor($index/2)*$cellHeight
      $best = $null
      # Locate the narrow, opaque collar between the jaw and shoulders.
      $from = if ($species -eq 'goblin') {0.18} else {0.17}
      for ($y=[int]($cellHeight*$from); $y -lt [int]($cellHeight*0.235); $y++) {
        $xs = @()
        for ($x=[int]($cellWidth*0.28); $x -lt [int]($cellWidth*0.72); $x++) {
          if ($bitmap.GetPixel([int]($originX+$x),[int]($originY+$y)).A -gt 240) {$xs += $x}
        }
        if ($xs.Count -lt 14) {continue}
        $width = $xs[-1]-$xs[0]+1
        if ($null -eq $best -or $width -lt $best.width) {$best = @{x=($xs[0]+$xs[-1])/2;y=$y;width=$width}}
      }
      if ($null -eq $best) {throw "Cannot find collar for $name cell $index"}
      $parts += @{x=[math]::Round($best.x/$cellWidth,6);y=[math]::Round($best.y/$cellHeight,6);neck=[math]::Round($best.width/$cellWidth,6);feet=0.985}
    }
    $result[$name] = $parts
    $bitmap.Dispose()
  }
}
$output = Join-Path $PSScriptRoot '../../admin/member-space-next/rig-meta.mjs'
$json = ConvertTo-Json -InputObject $result -Depth 5
Set-Content -LiteralPath $output -Value ('export const RIG_META = '+$json+';') -Encoding utf8
Write-Output $json
