import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';

const statusOptions = ['Awaiting upload','Received','In progress','Needs info','Ready','Delivered','On hold'];
const json = (data, status=200) => new Response(JSON.stringify(data), {status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const fail = (message,status=400) => json({error:message},status);
const trim = (v,n=500) => typeof v==='string'?v.trim().slice(0,n):'';
const validURL = s => {try {let u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!!u.hostname;}catch{return false;}};
const keyEqual = (actual,expected) => {const a=Buffer.from(actual||''),b=Buffer.from(expected||'');return a.length===b.length&&timingSafeEqual(a,b);};
const adminOK = req => keyEqual(req.headers.get('x-admin-key'),process.env.ADMIN_PASSWORD);
const supabase = () => {
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw Error('Server storage is not configured');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
};
const fields = x => ({artist:trim(x.artist,120),track:trim(x.track,180),email:trim(x.email,180).toLowerCase(),notes:trim(x.notes,3000),reference_link:trim(x.reference_link,1000),direction:trim(x.direction,60)||'Your judgment'});
const checkFields = x => !x.artist||!x.track||!/^\S+@\S+\.\S+$/.test(x.email)?'Artist, track and valid email are required':(x.reference_link&&!validURL(x.reference_link)?'Reference must be an HTTP(S) link':null);
export default async function handler(req) {
 try {
  const route = new URL(req.url).pathname.split('/').filter(Boolean).pop();
  const sb=supabase();
  if(route==='submit'&&req.method==='POST') {
   const body=await req.json();if(body.website)return fail('Unable to submit',400);
   const f=fields(body);const err=checkFields(f);if(err)return fail(err);
   const url=trim(body.source_url,1800);if(!validURL(url))return fail('A valid public download link is required');
   const {data,error}=await sb.from('mastering_submissions').insert({...f,source_type:'link',source_url:url}).select('id').single();
   if(error)throw error;return json({id:data.id,received:true});
  }
  if(route==='prepare'&&req.method==='POST') {
   const body=await req.json();if(body.website)return fail('Unable to submit');
   const f=fields(body);const err=checkFields(f);if(err)return fail(err);
   const name=trim(body.filename,220);const size=Number(body.filesize);
   if(!/\.(wav|aiff?|flac)$/i.test(name)||!Number.isSafeInteger(size)||size<1||size>1024*1024*1024)return fail('Choose a WAV, AIFF or FLAC file no larger than 1 GB');
   const id=crypto.randomUUID(), upload_key=crypto.randomUUID();
   const safeName=name.replace(/[^a-z0-9_.-]/gi,'_').slice(-180);
   const path=`${id}/${safeName}`;
   const {data:inserted,error}=await sb.from('mastering_submissions').insert({...f,id,source_type:'upload',storage_path:path,original_filename:name,file_size:size,status:'Awaiting upload',upload_key}).select('id').single();
   if(error)throw error;
   const {data:signed,error:signError}=await sb.storage.from('mastering-uploads').createSignedUploadUrl(path);
   if(signError)throw signError;
   return json({id:inserted.id,upload_key,path,token:signed.token,storageUrl:process.env.SUPABASE_URL});
  }
  if(route==='finish'&&req.method==='POST') {
   const body=await req.json();
   const {data:record,error}=await sb.from('mastering_submissions').select('id,storage_path,file_size,status,upload_key').eq('id',trim(body.id,80)).eq('upload_key',trim(body.upload_key,80)).maybeSingle();
   if(error)throw error;if(!record)return fail('Submission not found',404);
   const {data:file,error:infoError}=await sb.storage.from('mastering-uploads').info(record.storage_path);
   if(infoError||!file)return fail('Upload has not finished yet',409);
   const {error:updateError}=await sb.from('mastering_submissions').update({status:'Received',upload_key:null}).eq('id',record.id);
   if(updateError)throw updateError;
   return json({id:record.id,received:true});
  }
  if(route.startsWith('admin-')) {
   if(!process.env.ADMIN_PASSWORD||!adminOK(req))return fail('Unauthorized',401);
   if(route==='admin-list'&&req.method==='GET') {
    const {data,error}=await sb.from('mastering_submissions').select('id,created_at,artist,track,email,source_type,source_url,original_filename,storage_path,status,paid,due_date,delivered_at,notes,internal_notes,reference_link,direction').order('created_at',{ascending:false}).limit(500);
    if(error)throw error;return json({rows:data});
   }
   if(route==='admin-update'&&req.method==='POST') {
    const b=await req.json();if(!/^[a-f0-9-]{36}$/i.test(b.id||''))return fail('Invalid id');
    if(!statusOptions.includes(b.status))return fail('Invalid status');
    const patch={status:b.status,paid:b.paid===true,internal_notes:trim(b.internal_notes,4000),due_date:b.due_date||null,delivered_at:b.status==='Delivered'?new Date().toISOString():null};
    if(patch.due_date&&!/^\d{4}-\d{2}-\d{2}$/.test(patch.due_date))return fail('Invalid due date');
    const {error}=await sb.from('mastering_submissions').update(patch).eq('id',b.id);if(error)throw error;return json({ok:true});
   }
   if(route==='admin-download'&&req.method==='POST') {
    const b=await req.json();const {data,error}=await sb.from('mastering_submissions').select('storage_path').eq('id',trim(b.id,80)).maybeSingle();
    if(error||!data?.storage_path)return fail('No file available',404);
    const {data:signed,error:signErr}=await sb.storage.from('mastering-uploads').createSignedUrl(data.storage_path,120,{download:true});
    if(signErr)throw signErr;return json({url:signed.signedUrl});
   }
  }
  return fail('Not found',404);
 } catch(e) { console.error(e);return fail('A server error occurred. Please try again.',500); }
}
