$logs=Join-Path $env:LOCALAPPDATA 'Roblox\logs'
$pattern="Joining game '([0-9a-fA-F-]{36})' place (\d+)"
function LastJoin {
 foreach($log in (Get-ChildItem $logs -Filter '*Player*.log' -File | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 15)){
  $hit=Select-String -Path $log.FullName -Pattern $pattern | Select-Object -Last 1
  if($hit){return [pscustomobject]@{Place=$hit.Matches[0].Groups[2].Value;Job=$hit.Matches[0].Groups[1].Value;File=$log.FullName;Line=$hit.LineNumber}}
 }
}
$last=LastJoin
# A tray process can be stuck fetching flags even though the process exists.
if($env:VEYRA_TEST -ne 'yes'){
 $players=@(Get-Process RobloxPlayerBeta -ErrorAction SilentlyContinue)
 if($players.Count -eq 1){
  $player=$players[0]
  $startupLog=Get-ChildItem $logs -Filter '*Player*.log' -File | Where-Object {[Math]::Abs(($_.CreationTimeUtc-$player.StartTime.ToUniversalTime()).TotalSeconds) -lt 6} | Sort-Object Length -Descending | Select-Object -First 1
  if($startupLog -and $player.Path -eq $exe.FullName -and $player.MainWindowHandle -eq 0){
   $tail=Get-Content -LiteralPath $startupLog.FullName -Tail 60
   if(@($tail -match 'TlsVerificationFail').Count -ge 2 -and !(Select-String -LiteralPath $startupLog.FullName -Pattern 'Successfully loaded flags|Joining game|Connection accepted' -Quiet)){
    $player.Refresh()
    $tray=Get-CimInstance Win32_Process -Filter "ProcessId=$($player.Id)" -ErrorAction SilentlyContinue
    if(!$player.HasExited -and $player.MainWindowHandle -eq 0 -and $tray.CommandLine -match ' --launch-to-tray$'){
     $player.Kill()
     if(!$player.WaitForExit(5000)){throw 'Roblox tray process did not exit.'}
    }else{throw 'Roblox settings failed. Close Roblox Player and try again.'}
   }
  }
 }
}
if($env:VEYRA_TEST -ne 'yes' -and !(Get-Process RobloxPlayerBeta -ErrorAction SilentlyContinue)){
 $since=[datetime]::UtcNow.AddSeconds(-1)
 Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName
 $ready=$false
 for($i=0;$i -lt 35;$i++){
  Start-Sleep -Seconds 1
  $recent=Get-ChildItem $logs -Filter '*Player*.log' -File | Where-Object {$_.CreationTimeUtc -ge $since} | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 4
  foreach($file in $recent){
   if(Select-String -LiteralPath $file.FullName -SimpleMatch 'Successfully loaded flags' -Quiet){$ready=$true;break}
  }
  if($ready){break}
 }
 if(!$ready){throw 'Roblox settings did not load. Check Access and retry.'}
 Start-Sleep -Seconds 3
}
if(!$last){exit 0}
$place=$last.Place
$seen=@{}
$candidates=@()
$cursor=''
$pages=0
do {
 $url="https://games.roblox.com/v1/games/$place/servers/Public?sortOrder=Asc&excludeFullGames=true&limit=100"
 if($cursor){$url+='&cursor='+[Uri]::EscapeDataString($cursor)}
 $raw=& "$env:SystemRoot\System32\curl.exe" -q -sS --max-time 10 --proxy $addr -w '\n%{http_code}' $url
 if($LASTEXITCODE){throw 'Roblox server list unavailable. Try again shortly.'}
 $status=$raw[-1]
 if($status -eq '429'){
  if($env:VEYRA_TEST -eq 'yes'){throw 'HTTP 429: normal matchmaking available'}
  Write-Output 'HTTP 429 - Roblox matchmaking'
  Start-Process -FilePath $exe.FullName -ArgumentList "roblox://placeId=$place" -WorkingDirectory $exe.DirectoryName
  exit 0
 }
 if($status -ne '200'){throw "Server list HTTP $status"}
 $page=($raw[0..($raw.Count-2)] -join '') | ConvertFrom-Json
 foreach($server in $page.data){
  if($server.id -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' -or $null -eq $server.playing -or [int]$server.playing -ge [int]$server.maxPlayers -or [int]$server.ping -le 0){continue}
  if(!$seen.ContainsKey($server.id)){$seen[$server.id]=$true;$candidates+=$server}
 }
 $cursor=$page.nextPageCursor
 $pages++
 if($cursor){Start-Sleep -Milliseconds 350}
}while($cursor -and $pages -lt 20)
if($cursor){throw 'Too many servers to rank reliably. Try a smaller experience.'}
$best=$candidates | Sort-Object @{Expression={[int]$_.ping}},@{Expression={[int]$_.playing}},id | Select-Object -First 1
if(!$best){throw 'No open server with a valid ping.'}
$job=$best.id
Write-Output "Server ping $($best.ping) ms | $($candidates.Count) servers"
if($env:VEYRA_TEST -eq 'yes'){Write-Output "Target $job";exit 0}
$link="roblox://placeId=$place&gameInstanceId=$job"
Start-Process -FilePath $exe.FullName -ArgumentList $link -WorkingDirectory $exe.DirectoryName
for($i=0;$i -lt 35;$i++){
 Start-Sleep -Seconds 1
 $current=LastJoin
 if(!$current -or ($last.File -eq $current.File -and $current.Line -le $last.Line)){continue}
 if($current.Job -ne $job -or $current.Place -ne $place){continue}
 $ok=Select-String -Path $current.File -SimpleMatch 'Connection accepted' | Select-Object -Last 1
 if($ok -and $ok.LineNumber -gt $current.Line){Write-Output 'Connected';exit 0}
}
throw 'Target connection unconfirmed. Check Roblox Player.'
