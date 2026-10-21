import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimate,messageOverageUSD,payloadBytes,sampleCursor} from '../scripts/realtime-cost.mjs';

test('representative production-schema cursor is 196 UTF-8 bytes, not a wire-byte measurement',()=>{
  assert.equal(payloadBytes,196);assert.equal(Buffer.byteLength(JSON.stringify(sampleCursor)),196);
  assert.deepEqual(Object.keys(sampleCursor).sort(),['clientId','revision','scope','userId','visible','x','y'].sort());
  assert.equal(estimate().kind,'estimated_cursor_usage_not_cloud_measurement');
});
test('five clients fan out each update to four peers and incur five Supabase messages',()=>{
  const {traffic}=estimate({members:5,hz:1,movingFraction:1,teamHours:1});
  assert.equal(traffic.sends,18000);assert.equal(traffic.receives,72000);assert.equal(traffic.messages,90000);
  assert.equal(traffic.payloadDownloadBytes,14112000);
});
test('moving fraction changes monthly usage but cannot hide the simultaneous movement peak',()=>{
  const r=estimate({movingFraction:.01});
  assert.equal(r.traffic.allMovingPeakEventsPerSecond,500);assert.equal(r.supabase.freeAllMovingRateWithinLimit,false);
  assert.equal(r.supabase.proAllMovingRateWithinDefaultLimit,true);
  assert.equal(r.traffic.allMovingPeakWritesPerSecond,100);
  assert.equal(estimate({hz:5}).traffic.allMovingPeakEventsPerSecond,125);
});
test('message overage is rounded up to the next million after the included five million',()=>{
  assert.equal(messageOverageUSD(5_000_000),0);assert.equal(messageOverageUSD(5_000_001),2.5);
  assert.equal(messageOverageUSD(6_000_000),2.5);assert.equal(messageOverageUSD(6_000_001),5);
  assert.equal(estimate({teamHours:20}).supabase.proPlanPlusMessagesUSD,32.5);
});
test('Firebase daily allowance and assumed overhead change the estimate even at identical monthly payload',()=>{
  const oneDay=estimate({teamHours:20,activeDays:1}),twentyDays=estimate({teamHours:20,activeDays:20});
  assert.equal(oneDay.traffic.payloadDownloadBytes,twentyDays.traffic.payloadDownloadBytes);
  assert.ok(oneDay.firebase.blazeDownloadUSD>0);assert.equal(twentyDays.firebase.blazeDownloadUSD,0);
  const a=estimate({teamHours:100,downloadMultiplier:1}),b=estimate({teamHours:100,downloadMultiplier:2});
  assert.equal(a.firebase.blazeDownloadUSD,0);assert.ok(b.firebase.blazeDownloadUSD>4);
  assert.equal(b.traffic.messages,a.traffic.messages);assert.equal(b.traffic.downloadBytes,a.traffic.downloadBytes*2);
});
test('invalid workloads fail instead of producing an apparently free or finite bill',()=>{
  for(const input of [{members:1},{members:5.5},{hz:NaN},{movingFraction:1.1},{movingFraction:-1},{activeDays:0},{concurrentTeams:0},{downloadMultiplier:.5},{teamHours:Infinity}])assert.throws(()=>estimate(input));
  assert.throws(()=>messageOverageUSD(-1));
  const empty=estimate({teamHours:0});assert.equal(empty.traffic.messages,0);assert.equal(empty.supabase.proPlanPlusMessagesUSD,25);
});
