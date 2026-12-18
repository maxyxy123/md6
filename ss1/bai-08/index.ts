import assert from 'node:assert/strict';
const rules=[['KHO',/tồn kho|còn hàng/iu],['THANH_TOAN',/thanh toán|trừ tiền|hoàn tiền/iu],['GIAO_HANG',/giao hàng|vận chuyển|đơn hàng/iu],['CSKH',/khiếu nại|tư vấn/iu]] as const;
async function lookup(id:string){return id==='1024'?'DANG_GIAO':'UNKNOWN';}
async function route(ticket:string){if(!ticket.trim())return {teams:['CSKH'],review:true};const teams=rules.filter(([,r])=>r.test(ticket)).map(([t])=>t);const id=ticket.match(/đơn(?: hàng)?\s+(\d+)/iu)?.[1];const status=id?await lookup(id):undefined;return {teams:teams.length?teams:['CSKH'],status,review:!teams.length||teams.length>1||status==='UNKNOWN'};}
const long='nội dung lịch sử '.repeat(1000)+' tồn kho';const a=await route(long);assert.ok(a.teams.includes('KHO'));const b=await route('Hỏi tồn kho và khiếu nại thanh toán');assert.ok(b.teams.includes('KHO')&&b.teams.includes('THANH_TOAN'));console.log('Long ticket:',a,'Multi issue:',b,'Lookup:',await route('đơn hàng 1024'));
