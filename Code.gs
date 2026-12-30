/**
 * MY FINANCE v2 — Google Sheets + Apps Script
 * Database-backed personal finance web app.
 * Run setup() once, then deploy as Web App.
 */
const APP = { NAME:'My Finance', VERSION:'3.0.0' };
const SCHEMAS = {
  Settings:['key','value'],
  Accounts:['id','name','type','openingBalance','active','createdAt'],
  Categories:['id','name','type','monthlyBudget','active'],
  Transactions:['id','date','type','categoryId','categoryName','accountId','accountName','amount','description','toAccountId','toAccountName','createdAt','receiptUrl'],
  Budgets:['id','month','categoryId','categoryName','amount'],
  Goals:['id','name','targetAmount','currentAmount','targetDate','kind','createdAt'],
  Recurring:['id','name','type','categoryId','categoryName','accountId','accountName','amount','dayOfMonth','active','lastRunMonth','description'],
  ActivityLog:['timestamp','action','detail']
};

function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle(APP.NAME).addMetaTag('viewport','width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);}

function setup(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss) throw new Error('Buka Apps Script dari Google Spreadsheet.');
  Object.keys(SCHEMAS).forEach(name=>{
    let sh=ss.getSheetByName(name); if(!sh) sh=ss.insertSheet(name);
    if(sh.getLastRow()===0){
      sh.getRange(1,1,1,SCHEMAS[name].length).setValues([SCHEMAS[name]]);
      sh.setFrozenRows(1); sh.getRange(1,1,1,SCHEMAS[name].length).setFontWeight('bold').setBackground('#eaf1f8');
      sh.autoResizeColumns(1,SCHEMAS[name].length);
    } else { const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String); SCHEMAS[name].forEach(h=>{if(!headers.includes(h)){sh.getRange(1,sh.getLastColumn()+1).setValue(h);headers.push(h);}}); }
  });
  const settings=getSheet_('Settings');
  if(settings.getLastRow()<2) settings.getRange(2,1,4,2).setValues([['monthlyIncome',8000000],['currency','IDR'],['appVersion',APP.VERSION],['setupDate',new Date()]]);
  const accounts=getSheet_('Accounts');
  if(accounts.getLastRow()<2){const now=new Date();accounts.getRange(2,1,4,6).setValues([
    [uid_(),'Cash','cash',0,true,now],[uid_(),'Bank utama','bank',0,true,now],
    [uid_(),'E-wallet','ewallet',0,true,now],[uid_(),'Tabungan','savings',0,true,now]
  ]);}
  const cats=getSheet_('Categories');
  if(cats.getLastRow()<2){
    const data=[['Kost','expense',1180000],['Makan','expense',940000],['Listrik, pulsa & internet','expense',300000],
    ['Laundry & perlengkapan mandi','expense',300000],['Kebutuhan pribadi','expense',400000],['Kesehatan','expense',200000],
    ['Hiburan & nongkrong','expense',500000],['Dana tahunan','expense',680000],['Gaji','income',8000000],
    ['Bonus','income',0],['Freelance','income',0],['Lain-lain','expense',0]];
    cats.getRange(2,1,data.length,5).setValues(data.map(x=>[uid_(),x[0],x[1],x[2],true]));
  }
  const goals=getSheet_('Goals');
  if(goals.getLastRow()<2) goals.getRange(2,1,2,7).setValues([
    [uid_(),'Tabungan utama',30000000,0,'','saving',new Date()],
    [uid_(),'Dana darurat',12000000,0,'','emergency',new Date()]
  ]);
  log_('SETUP','My Finance v2 initialized');
  return {ok:true,message:'Setup selesai.'};
}

function getBootstrap(){
  const settings=rows_('Settings');
  const monthlyIncome=Number((settings.find(x=>x.key==='monthlyIncome')||{}).value||8000000);
  const accounts=rows_('Accounts').filter(x=>String(x.active)!=='false');
  const transactions=rows_('Transactions').sort((a,b)=>new Date(b.date)-new Date(a.date));
  return {appName:APP.NAME,version:APP.VERSION,monthlyIncome,accounts,categories:rows_('Categories').filter(x=>String(x.active)!=='false'),
    goals:rows_('Goals'),recurring:rows_('Recurring').filter(x=>String(x.active)!=='false'),
    transactions:transactions.slice(0,1000),budgets:rows_('Budgets'),accountBalances:calculateBalances_(accounts,transactions),monthlyTrend:getMonthlyTrend_(),budgetAlerts:getBudgetAlerts_()};
}

function saveTransaction(d){
  validateAmount_(d.amount);
  const type=String(d.type||'');
  if(!['income','expense','transfer'].includes(type)) throw new Error('Jenis transaksi tidak valid.');
  const accounts=rows_('Accounts'), from=accounts.find(x=>x.id===d.accountId);
  if(!from) throw new Error('Rekening asal tidak ditemukan.');
  const date=parseDate_(d.date), amount=Number(d.amount), id=d.id||uid_();
  if(type==='transfer'){
    const to=accounts.find(x=>x.id===d.toAccountId);
    if(!to||to.id===from.id) throw new Error('Pilih rekening tujuan yang berbeda.');
    append_('Transactions',[id,date,type,'','Transfer',from.id,from.name,amount,d.description||'Transfer antar rekening',to.id,to.name,new Date(),d.receiptUrl||'']);
  } else {
    const cat=rows_('Categories').find(x=>x.id===d.categoryId);
    if(!cat||cat.type!==type) throw new Error('Kategori tidak sesuai jenis transaksi.');
    append_('Transactions',[id,date,type,cat.id,cat.name,from.id,from.name,amount,d.description||'','','',new Date(),d.receiptUrl||'']);
  }
  log_('SAVE_TRANSACTION',type+' '+amount);
  return {ok:true,id};
}

function updateTransaction(d){
  if(!d.id) throw new Error('ID transaksi tidak ada.');
  validateAmount_(d.amount);
  const sh=getSheet_('Transactions'), values=sh.getDataRange().getValues(), headers=values[0];
  const idx=values.findIndex((r,i)=>i>0&&String(r[0])===String(d.id));
  if(idx<1) throw new Error('Transaksi tidak ditemukan.');
  const type=String(d.type||''), accounts=rows_('Accounts'), from=accounts.find(x=>x.id===d.accountId);
  if(!from||!['income','expense','transfer'].includes(type)) throw new Error('Data transaksi tidak valid.');
  let cat=null,to=null;
  if(type==='transfer'){to=accounts.find(x=>x.id===d.toAccountId);if(!to||to.id===from.id)throw new Error('Rekening tujuan tidak valid.');}
  else {cat=rows_('Categories').find(x=>x.id===d.categoryId);if(!cat||cat.type!==type)throw new Error('Kategori tidak sesuai jenis transaksi.');}
  const obj={id:String(d.id),date:parseDate_(d.date),type,categoryId:cat?cat.id:'',categoryName:cat?cat.name:'Transfer',accountId:from.id,accountName:from.name,amount:Number(d.amount),description:d.description||'',toAccountId:to?to.id:'',toAccountName:to?to.name:'',createdAt:values[idx][headers.indexOf('createdAt')]||new Date(),receiptUrl:d.receiptUrl||values[idx][headers.indexOf('receiptUrl')]||''};
  sh.getRange(idx+1,1,1,headers.length).setValues([headers.map(h=>obj[h]===undefined?'':obj[h])]);
  log_('UPDATE_TRANSACTION',type+' '+d.id);return {ok:true,id:d.id};
}

function deleteTransaction(id){
  const sh=getSheet_('Transactions'),v=sh.getDataRange().getValues();
  for(let i=1;i<v.length;i++) if(String(v[i][0])===String(id)){sh.deleteRow(i+1);log_('DELETE_TRANSACTION',id);return {ok:true};}
  throw new Error('Transaksi tidak ditemukan.');
}

function saveAccount(d){
  const name=String(d.name||'').trim(); if(!name) throw new Error('Nama rekening wajib diisi.');
  const type=String(d.type||'bank');
  if(!['cash','bank','ewallet','savings','other'].includes(type)) throw new Error('Jenis rekening tidak valid.');
  const sh=getSheet_('Accounts'),v=sh.getDataRange().getValues(),id=d.id||uid_();
  const row=[id,name,type,Number(d.openingBalance||0),true,new Date()];
  for(let i=1;i<v.length;i++) if(String(v[i][0])===id){sh.getRange(i+1,1,1,row.length).setValues([row]);log_('UPDATE_ACCOUNT',name);return {ok:true,id};}
  append_('Accounts',row);log_('CREATE_ACCOUNT',name);return {ok:true,id};
}
function deactivateAccount(id){
  const tx=rows_('Transactions');
  if(tx.some(t=>t.accountId===id||t.toAccountId===id)) throw new Error('Rekening sudah memiliki transaksi. Jangan hapus; ubah statusnya melalui sheet Accounts bila perlu.');
  const sh=getSheet_('Accounts'),v=sh.getDataRange().getValues();
  for(let i=1;i<v.length;i++) if(String(v[i][0])===String(id)){sh.getRange(i+1,5).setValue(false);return {ok:true};}
  throw new Error('Rekening tidak ditemukan.');
}
function calculateBalances_(accounts,tx){
  const out={}; accounts.forEach(a=>out[a.id]={accountId:a.id,name:a.name,type:a.type,balance:Number(a.openingBalance)||0});
  tx.forEach(t=>{
    const n=Number(t.amount)||0;
    if(!out[t.accountId]) return;
    if(t.type==='income') out[t.accountId].balance+=n;
    else if(t.type==='expense') out[t.accountId].balance-=n;
    else if(t.type==='transfer'){out[t.accountId].balance-=n;if(out[t.toAccountId])out[t.toAccountId].balance+=n;}
  });
  return Object.values(out);
}

function saveGoal(d){
  validateAmount_(d.targetAmount);const id=d.id||uid_(),sh=getSheet_('Goals'),v=sh.getDataRange().getValues();
  const row=[id,String(d.name||'Target'),Number(d.targetAmount),Number(d.currentAmount||0),d.targetDate||'',String(d.kind||'saving'),new Date()];
  for(let i=1;i<v.length;i++)if(String(v[i][0])===id){sh.getRange(i+1,1,1,row.length).setValues([row]);return {ok:true,id};}
  append_('Goals',row);return {ok:true,id};
}
function saveRecurring(d){
  validateAmount_(d.amount);const a=rows_('Accounts').find(x=>x.id===d.accountId),c=rows_('Categories').find(x=>x.id===d.categoryId);
  if(!a||!c||c.type!==d.type)throw new Error('Rekening atau kategori tidak valid.');
  const id=d.id||uid_(),row=[id,String(d.name||c.name),d.type,c.id,c.name,a.id,a.name,Number(d.amount),Math.min(28,Math.max(1,Number(d.dayOfMonth||1))),true,'',d.description||''];
  const sh=getSheet_('Recurring'),v=sh.getDataRange().getValues();
  for(let i=1;i<v.length;i++)if(String(v[i][0])===id){sh.getRange(i+1,1,1,row.length).setValues([row]);return {ok:true,id};}
  append_('Recurring',row);return {ok:true,id};
}
function runRecurring(){
  const month=Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM');
  const list=rows_('Recurring').filter(x=>String(x.active)!=='false'&&x.lastRunMonth!==month);let count=0;
  list.forEach(r=>{const now=new Date(),day=Math.min(28,Number(r.dayOfMonth)||1);if(now.getDate()<day)return;
    append_('Transactions',[uid_(),new Date(now.getFullYear(),now.getMonth(),day),r.type,r.categoryId,r.categoryName,r.accountId,r.accountName,Number(r.amount),'[Rutin] '+(r.description||r.name),'','',new Date()]);
    updateById_('Recurring',r.id,11,month);count++;});
  if(count)log_('RUN_RECURRING',count);return {ok:true,count};
}
function getReport(month){
  const m=month||Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM');
  const tx=rows_('Transactions').filter(x=>monthOf_(x.date)===m);
  let income=0,expense=0,transfers=0;const byCategory={};
  tx.forEach(t=>{const n=Number(t.amount)||0;if(t.type==='income')income+=n;if(t.type==='expense'){expense+=n;byCategory[t.categoryName]=(byCategory[t.categoryName]||0)+n;}if(t.type==='transfer')transfers+=n;});
  return {month:m,income,expense,net:income-expense,transfers,byCategory,transactions:tx};
}
function exportCsv(month){
  const r=getReport(month),head=['Tanggal','Jenis','Kategori','Rekening','Nominal','Deskripsi','Rekening Tujuan'];
  const lines=[head].concat(r.transactions.map(t=>[dateOnly_(t.date),t.type,t.categoryName,t.accountName,t.amount,t.description,t.toAccountName||'']));
  return {filename:'my-finance-'+r.month+'.csv',content:lines.map(row=>row.map(x=>'"'+String(x==null?'':x).replace(/"/g,'""')+'"').join(',')).join('\r\n')};
}
function updateMonthlyIncome(n){validateAmount_(n);const sh=getSheet_('Settings'),v=sh.getDataRange().getValues();for(let i=1;i<v.length;i++)if(v[i][0]==='monthlyIncome'){sh.getRange(i+1,2).setValue(Number(n));return {ok:true};}append_('Settings',['monthlyIncome',Number(n)]);return {ok:true};}
function getCalendar(month){
  const m=month||Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM');
  return rows_('Transactions').filter(t=>monthOf_(t.date)===m).map(t=>({date:dateOnly_(t.date),type:t.type,amount:Number(t.amount),category:t.categoryName,description:t.description,id:t.id}));
}

function getMonthlyTrend_(){
  const tz=Session.getScriptTimeZone(),now=new Date(),out=[];
  for(let i=11;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),m=Utilities.formatDate(d,tz,'yyyy-MM'),label=Utilities.formatDate(d,tz,'MMM yy');let income=0,expense=0;
    rows_('Transactions').filter(t=>monthOf_(t.date)===m).forEach(t=>{if(t.type==='income')income+=Number(t.amount)||0;if(t.type==='expense')expense+=Number(t.amount)||0;});out.push({month:m,label,income,expense,net:income-expense});}
  return out;
}
function getBudgetAlerts_(){
  const m=Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM'),tx=rows_('Transactions').filter(t=>monthOf_(t.date)===m&&t.type==='expense'),cats=rows_('Categories').filter(c=>c.type==='expense'&&Number(c.monthlyBudget)>0),alerts=[];
  cats.forEach(c=>{const used=tx.filter(t=>t.categoryId===c.id).reduce((a,t)=>a+(Number(t.amount)||0),0),pct=used/Number(c.monthlyBudget)*100;if(pct>=80)alerts.push({category:c.name,used,budget:Number(c.monthlyBudget),percent:Math.round(pct),level:pct>=100?'danger':'warning'});});return alerts;
}
function savePin(pin){pin=String(pin||'');if(!/^\d{4,6}$/.test(pin))throw new Error('PIN harus 4–6 digit.');const digest=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,pin,Utilities.Charset.UTF_8).map(b=>(b+256).toString(16).slice(-2)).join('');const p=PropertiesService.getUserProperties();p.setProperty('MF_PIN_HASH',digest);log_('SET_PIN','PIN access updated');return {ok:true};}
function verifyPin(pin){const p=PropertiesService.getUserProperties(),stored=p.getProperty('MF_PIN_HASH');if(!stored)return {ok:true,setupRequired:true};const digest=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(pin||''),Utilities.Charset.UTF_8).map(b=>(b+256).toString(16).slice(-2)).join('');return {ok:digest===stored};}
function uploadReceipt(dataUrl,fileName){
  if(!dataUrl||!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl))throw new Error('Bukti harus berupa JPG, PNG, atau WebP.');
  if(dataUrl.length>5*1024*1024)throw new Error('Ukuran bukti terlalu besar (maks. sekitar 3,5 MB).');
  const folderName='My Finance Receipts',it=DriveApp.getFoldersByName(folderName),folder=it.hasNext()?it.next():DriveApp.createFolder(folderName);
  const parts=dataUrl.split(','),mime=dataUrl.substring(5,dataUrl.indexOf(';')),bytes=Utilities.base64Decode(parts[1]),blob=Utilities.newBlob(bytes,mime,String(fileName||'receipt'));
  const file=folder.createFile(blob);file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.VIEW);return {url:file.getUrl(),id:file.getId()};
}
function installRecurringTrigger(){ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runRecurring').forEach(t=>ScriptApp.deleteTrigger(t));ScriptApp.newTrigger('runRecurring').timeBased().everyDays(1).atHour(6).create();return {ok:true};}

function getSheet_(n){const s=SpreadsheetApp.getActive().getSheetByName(n);if(!s)throw new Error('Sheet '+n+' belum ada. Jalankan setup().');return s;}
function rows_(n){const v=getSheet_(n).getDataRange().getValues();if(v.length<2)return [];const h=v[0];return v.slice(1).filter(r=>r.some(x=>x!=='')).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i] instanceof Date?r[i].toISOString():r[i]);return o;});}
function append_(n,r){getSheet_(n).appendRow(r);}
function uid_(){return Utilities.getUuid();}
function validateAmount_(n){if(!Number.isFinite(Number(n))||Number(n)<=0)throw new Error('Nominal harus lebih besar dari nol.');}
function parseDate_(s){const d=s?new Date(s+'T12:00:00'):new Date();if(isNaN(d.getTime()))throw new Error('Tanggal tidak valid.');return d;}
function monthOf_(d){return Utilities.formatDate(new Date(d),Session.getScriptTimeZone(),'yyyy-MM');}
function dateOnly_(d){return Utilities.formatDate(new Date(d),Session.getScriptTimeZone(),'yyyy-MM-dd');}
function log_(a,d){append_('ActivityLog',[new Date(),a,String(d)]);}
function updateById_(n,id,col,val){const s=getSheet_(n),v=s.getDataRange().getValues();for(let i=1;i<v.length;i++)if(String(v[i][0])===String(id)){s.getRange(i+1,col).setValue(val);return;}}
