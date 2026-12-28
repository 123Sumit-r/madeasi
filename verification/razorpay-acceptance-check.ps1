# Read only. Output intentionally omits credentials, provider IDs, contact information and response bodies.
param([switch]$MatchDelivery)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root=Split-Path $PSScriptRoot -Parent
$work=Join-Path $root '.verification-logs\day29-tunnel'
$pg='C:\Program Files\PostgreSQL\17\bin\psql.exe'
$db='madeasi_reception_qa_29181229'
$env:PGPASSWORD=$env:DB_PASSWORD
$query=@'
select row_to_json(x) from (
select b.ref,b.gateway_order,b.gateway_payment,b.state,b.currency,b.fee_paise,b.appointment_id,
  to_char(b.visit_date+b.slot,'YYYY-MM-DD HH24:MI') as slot_ist,b.holding,
  b.hospital_id=1 and b.doctor_id=1 and b.patient_id=(select id from patients where user_id=b.payer_id) as expected_visit,
  a.status visit_status,
  a.status='CONFIRMED' and a.checked_in_at is null and a.checked_in_by_user_id is null
    and a.called_at is null and a.queue_token is not null and a.token_number is not null
    and a.patient_id=b.patient_id and a.hospital_id=b.hospital_id and a.doctor_id=b.doctor_id
    and a.appointment_date=b.visit_date and a.slot_time=b.slot and a.billing_fee_paise=b.fee_paise
    and (select count(*) from queue_history q where q.appointment_id=a.id and q.token=a.queue_token)=1
    and (select count(*) from queue_history q where q.appointment_id=a.id)=1 as inactive_token,
  (select count(*)=1 from payments p where p.appointment_id=a.id and p.id=b.payment_id and p.gateway_payment_id=b.gateway_payment
    and p.gateway_order_id=b.gateway_order and p.amount*100=b.fee_paise and p.currency='INR' and p.status='SUCCESS') as ledger_ok,
  (select count(*)=1 from billing_receipts r where r.ref=b.ref and substring(r.document for 5)=convert_to('%PDF-','UTF8')) as pdf_ok,
  (select count(*) from billing_attempts t where t.ref=b.ref and t.status='failed') as failed_attempts,
  (select count(*) from billing_attempts t where t.ref=b.ref) as local_attempts,
  (select count(*) from billing_refunds f where f.ref=b.ref) as local_refunds,
  array(select t.gateway_payment from billing_attempts t where t.ref=b.ref and t.status='failed') as failed_ids,
  array(select e.event_id from billing_events e join billing_audit l on l.event='WEBHOOK '||e.digest
    where l.ref=b.ref and e.state='DONE' and e.event_id is not null
      and e.kind in ('order.paid','payment.captured')) as capture_deliveries,
  array(select e.event_id from billing_events e join billing_audit l on l.event='WEBHOOK '||e.digest
    where l.ref=b.ref and e.state='DONE' and e.event_id is not null) as deliveries,
  (select count(*) from billing_events e join billing_audit l on l.event='WEBHOOK '||e.digest
    where l.ref=b.ref and e.state='DONE' and e.event_id is not null and e.kind in ('order.paid','payment.captured')) as signed_capture_events,
  (select count(*) from billing_events e join billing_audit l on l.event='WEBHOOK '||e.digest
    where l.ref=b.ref and e.state='DONE' and e.kind='payment.failed') as signed_failure_events,
  (select coalesce(sum(f.amount),0) from billing_refunds f where f.ref=b.ref and f.state='PROCESSED') refunded,
  (select count(*) from billing_refunds f where f.ref=b.ref and f.state not in ('PROCESSED','FAILED')) pending_refunds
from billing_orders b left join appointments a on a.id=b.appointment_id
where b.method='RAZORPAY' and b.payer_id=(select id from users where email='patient@day29.example.test')
order by b.created_at desc
) x
'@
$lines=@(& $pg -X -w -qAt -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -c $query)
if($LASTEXITCODE){throw 'QA evidence query failed.'}
if(!$lines.Count){Write-Host 'No acceptance orders. No genuine payment evidence yet.';return}
if($MatchDelivery){
    $delivery=Read-Host 'Event ID of a successful HTTP delivery in the Razorpay Test dashboard'
    if($delivery -cnotmatch '^[A-Za-z0-9_-]{1,160}$'){throw 'Expected a webhook event ID.'}
}
& "$PSScriptRoot\razorpay-test-keys.ps1" -Action Verify
$stored=Get-Content -Raw -LiteralPath "$work\test-api.dpapi" | ConvertFrom-Json
$id=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.id)).Password
$key=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.key)).Password
if($id -cnotmatch '^rzp_test_[A-Za-z0-9]+$'){throw 'Test API pair required.'}
$auth=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($id+':'+$key))
$id=$key=$null
function Read-ProviderRecord([string]$path){
    if($path -cnotmatch '^(orders/order_[A-Za-z0-9]{1,70}(/payments)?|payments/pay_[A-Za-z0-9]{1,70}(/refunds\?count=100&skip=[0-9]+)?)$'){throw 'Invalid record ID.'}
    try {
        return Invoke-RestMethod -Method Get -Uri "https://api.razorpay.com/v1/$path" -Headers @{Authorization="Basic $auth"} -MaximumRedirection 0 -TimeoutSec 15
    } catch {throw 'Test provider lookup failed. No record verified.'}
}
function Read-Collection([string]$path){
    $collection=Read-ProviderRecord $path
    if($collection.entity -cne 'collection' -or $null -eq $collection.items -or $collection.count -ne $collection.items.Count){
        throw 'Unexpected provider collection. Verification incomplete.'
    }
    $collection.items
}
try {
    foreach($line in $lines){
        $r=$line | ConvertFrom-Json
        $o=$null
        $captured=$false
        $orderMatch=$false
        $refundMatch=$null
        $attempts=$captures=$refunds=$pending=$processed=$null
        $attemptMatch=$null
        $failedVerified=0
        if($r.gateway_order){
            $o=Read-ProviderRecord ('orders/'+$r.gateway_order)
            $orderMatch=$r.expected_visit -and $o.id -ceq $r.gateway_order -and $o.receipt -ceq $r.ref -and $o.currency -ceq 'INR' -and $r.currency -ceq 'INR' -and $o.amount -eq 50000 -and $r.fee_paise -eq 50000
            $attempts=@(Read-Collection ('orders/'+$r.gateway_order+'/payments'))
            $captures=@($attempts | Where-Object { $_.captured -eq $true -or $_.status -in 'captured','refunded' })
            $unexpected=@($attempts | Where-Object {
                $_.order_id -cne $r.gateway_order -or $_.amount -ne $r.fee_paise -or $_.currency -cne 'INR' -or
                ($_.id -cne $r.gateway_payment -and $r.failed_ids -cnotcontains $_.id)
            })
            $attemptMatch=$orderMatch -and $attempts.Count -eq $r.local_attempts -and $unexpected.Count -eq 0
            foreach($failedId in $r.failed_ids){
                $failed=Read-ProviderRecord ('payments/'+$failedId)
                if($orderMatch -and $failed.id -ceq $failedId -and $failed.order_id -ceq $o.id -and $failed.amount -eq $o.amount -and $failed.currency -ceq 'INR' -and $failed.status -ceq 'failed' -and $failed.captured -eq $false){$failedVerified++}
            }
            if($r.gateway_payment){
                $p=Read-ProviderRecord ('payments/'+$r.gateway_payment)
                $captured=$orderMatch -and $p.id -ceq $r.gateway_payment -and $p.order_id -ceq $o.id -and $p.amount -eq $o.amount -and $p.currency -ceq 'INR' -and $p.captured -eq $true -and $p.status -ceq 'captured' -and $o.status -ceq 'paid'
                $captured=$captured -and $attemptMatch -and $captures.Count -eq 1 -and $captures[0].id -ceq $p.id -and $o.amount_paid -eq $p.amount
                $refunds=@()
                do {
                    $batch=@(Read-Collection ('payments/'+$r.gateway_payment+'/refunds?count=100&skip='+$refunds.Count))
                    foreach($f in $batch){
                        if($f.payment_id -cne $r.gateway_payment -or $f.currency -cne 'INR' -or $f.status -cnotin 'pending','failed','processed' -or $refunds.id -ccontains $f.id){throw 'Unexpected refund record. Investigate before any retry.'}
                        $refunds+=$f
                    }
                } while($batch.Count -eq 100)
                $pending=@($refunds | Where-Object status -eq 'pending').Count
                $processed=[long](($refunds | Where-Object status -eq 'processed' | Measure-Object -Property amount -Sum).Sum)
                $refundMatch=$orderMatch -and $p.id -ceq $r.gateway_payment -and $p.order_id -ceq $o.id -and $p.currency -ceq 'INR' -and $p.amount -eq $o.amount -and $p.amount_refunded -eq $r.refunded -and $processed -eq $r.refunded -and $pending -eq $r.pending_refunds -and $refunds.Count -eq $r.local_refunds
            }
        }
        [pscustomobject]@{
            slotIST=$r.slot_ist; holding=$r.holding; providerOrderStatus=$o.status; providerPaidPaise=$o.amount_paid
            appointment=$r.appointment_id; state=$r.state; visit=$r.visit_status
            providerOrderAndINR500Match=$orderMatch; providerCapturedAndLinked=$captured
            providerAttempts=$attempts.Count; providerCaptures=$captures.Count; attemptsMatch=$attemptMatch
            localRefunds=$r.local_refunds; providerRefunds=$(if($null -ne $refunds){$refunds.Count})
            providerPendingRefunds=$pending; providerProcessedRefundPaise=$processed
            inactiveSingleVirtualToken=$r.inactive_token; ledgerMatches=$r.ledger_ok; originalPdf=$r.pdf_ok
            signedCaptureEvents=$r.signed_capture_events; failedAttempts=$r.failed_attempts
            providerVerifiedFailures=$failedVerified
            dashboardEventMatched=$(if($MatchDelivery){$r.deliveries -ccontains $delivery}else{'Unchecked'})
            dashboardCaptureMatched=$(if($MatchDelivery){$r.capture_deliveries -ccontains $delivery}else{'Unchecked'})
            signedFailureEvents=$r.signed_failure_events; refundedPaise=$r.refunded
            refundBalanceMatches=$refundMatch; pendingRefunds=$r.pending_refunds
        }
    }
} finally {$auth=$null}
