const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript");
const fs=require("node:fs");

test("EdThon checks the entire team payment before enrollment",async()=>{
  const entry={id:"2e42bff1-4563-44de-859b-5ab001232027",amount:4900,link_id:"plink_test"};
  const link={id:entry.link_id,reference_id:entry.id,status:"paid",currency:"INR",amount:4900,amount_paid:4900,payments:[{payment_id:"pay_test"}]};
  const captured={id:"pay_test",amount:4900,amount_refunded:0,status:"captured",currency:"INR"};
  let payment=captured;
  const writes=[];
  const modules={
    razorpay:{default:class {
      paymentLink={fetch:async()=>link};
      payments={fetch:async()=>payment};
    }},
    "./settlement":{razorpayCredentials:()=>({})},
    "@/lib/db-server":{queryDb:async(sql,args)=>{
      if(sql.startsWith("select"))return {rows:[entry]};
      writes.push(args);
      return {rowCount:1};
    }}
  };
  const js=ts.transpileModule(fs.readFileSync("src/lib/billing/edthon.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const api={};
  new Function("exports","require",js)(api,id=>modules[id]);
  for(const change of [{amount_paid:490},{reference_id:"other"},{currency:"USD"},{status:"created"},{id:"other"},{payments:[]}]){
    assert.equal(await api.confirmEntry(entry,{...link,...change}),false);
  }
  for(const change of [{amount:490},{status:"authorized"},{amount_refunded:1},{currency:"USD"},{id:"pay_other"}]){
    payment={...captured,...change};
    assert.equal(await api.confirmEntry(entry,link),false);
  }
  payment=captured;
  assert.equal(await api.syncEntry(entry.id,"pay_other"),false);
  assert.equal(writes.length,0);
  assert.equal(await api.syncEntry(entry.id,"pay_test"),true);
  assert.deepEqual(writes,[["pay_test",entry.id,entry.link_id,4900]]);
});
