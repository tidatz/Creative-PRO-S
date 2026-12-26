// Local, in-memory test database only. No network listener.
import {createInterface} from 'node:readline';
export async function serve(db,as){
 console.log('ready');
 for await(const line of createInterface({input:process.stdin})){
  const {who,fn,op,data}=JSON.parse(line);
  try{
   if(![1,2,3].includes(who))throw Error('unknown fixture');
   await as(who);
   await db.exec(who===1?"set cp.aal='aal2'":"set cp.aal='aal1'");
   if(fn==='course_payment_fixture'){
    // Synthetic provider boundary. No HTTP, real money, provider account or key.
    const actor='00000000-0000-4000-8000-00000000000'+who;
    if(!(await db.query('select public.de_access() ok')).rows[0].ok)throw Error('fixture access denied');
    await db.exec('reset role;set role anon');
    const call=async(action,pid,quote,req,ref,result)=>(await db.query(
      "select public.de_course_gateway('fixture',$1,$2,$3,$4,$5,$6,$7) v",
      [action,actor,pid,quote,req,ref,result])).rows[0].v;
    let order;
    if(data.ref){
      order=await call('lookup',null,null,null,data.ref,null);
      await call('settle',order.product,order.amount,null,order.ref,'completed');
    }else{
      order=await call('reserve',data.pid,data.quote,null,null,null);
      if(!order.ref)await call('bind',data.pid,data.quote,order.request_id,'fixture-'+order.request_id,null);
    }
    console.log(JSON.stringify({value:{status:data.ref?'Imethibitishwa':'Inasubiri'}}));
    continue;
   }
   if(fn==='can_read_fixture'){
    const result=await db.query("select public.de_file('read',$1) ok",[data.file]);
    console.log(JSON.stringify({value:result.rows[0].ok}));
    continue;
   }
   if(fn==='storage_fixture'){
    const result=await db.query("select public.de_file('upload',$1) ok",[data.file]);
    if(!result.rows[0].ok)throw Error('upload denied');
    await db.exec('reset role');
    await db.query("insert into storage.objects(bucket_id,name,metadata) values('de-recordings',$1,$2)",
      [data.file,JSON.stringify({mimetype:data.mime})]);
    console.log(JSON.stringify({value:{Key:'de-recordings/'+data.file}}));
    continue;
   }
   const query={cp_app:'select public.cp_app($1,$2) v',de_market:'select public.de_market($1,$2) v',
    de_catalog:'select public.de_catalog() v',cp_active:'select public.cp_active() v'}[fn];
   if(typeof query!=='string')throw Error('unknown function');
   const result=await db.query(query,query.includes('$1')?[op,JSON.stringify(data||{})]:[]);
   console.log(JSON.stringify({value:result.rows[0].v}));
  }catch(e){console.log(JSON.stringify({error:e.message}))}
 }
}
