import fs from "fs";
const out = (n, d) => fs.writeFileSync(`src/data/${n}.json`, JSON.stringify(d, null, 1));
const ANCHOR = "2026-12-26";
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const day = (n) => { const d = new Date(ANCHOR + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const at = (n, h = 11, m = 0) => `${day(n)}T${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
const luhn = (b) => { let t=0; for (let i=0;i<14;i++){let x=+b[i]; if(i%2){x*=2; if(x>9)x-=9;} t+=x;} return b+((10-t%10)%10); };
let imeiSeq = 1000; const imei = () => luhn("35" + String(491580000000 + (imeiSeq += 37)).slice(0, 12));
let snSeq = 0; const serial = (b) => `${b.slice(0,2).toUpperCase()}${(snSeq+=1).toString().padStart(3,"0")}${Math.floor(rnd()*46656).toString(36).toUpperCase().padStart(3,"0")}X`;

const categories = [
 ["cat-lap","Laptops","8471",18,true],["cat-mob","Mobile Phones","8517",18,true],["cat-des","Desktop Computers","8471",18,true],
 ["cat-tab","Tablets","8471",18,true],["cat-acc","Accessories","8518",18,false],["cat-com","Computer Components","8473",18,false],["cat-oth","Other Electronics","8528",28,false],
].map(([id,name,hsn,gstRate,tracked])=>({id,name,hsn,gstRate,tracked}));

const suppliers = [
 ["Rakesh Agarwal","Redington Distribution Pvt Ltd","Rakesh","9820011223","sales@redington-demo.in","27AABCR1234F1Z5","Andheri MIDC, Mumbai","Maharashtra",0],
 ["Suresh Nair","Ingram Micro India","Suresh","9821122334","orders@ingram-demo.in","27AAACI5678K1Z2","BKC, Mumbai","Maharashtra",45000],
 ["Harpreet Singh","Savex Technologies","Harpreet","9811098765","biz@savex-demo.in","07AAECS4321M1Z9","Nehru Place, New Delhi","Delhi",0],
 ["Imran Shaikh","Lamington Road Traders","Imran","9892345678","imran@lamington-demo.in","27AAFFL9876P1Z1","Lamington Road, Mumbai","Maharashtra",12000],
 ["Venkat Rao","Refurb Hub Solutions","Venkat","9900112233","venkat@refurbhub-demo.in","29AAGCR2468Q1Z7","SP Road, Bengaluru","Karnataka",0],
 ["Mehul Shah","Shah Mobile Wholesale","Mehul","9879012345","mehul@shahmobile-demo.in","24AAHFS1357R1Z3","Relief Road, Ahmedabad","Gujarat",0],
 ["Anil Kumar","Accessory World","Anil","9833445566","anil@accworld-demo.in","27AAIFA8642S1Z8","Dadar, Mumbai","Maharashtra",8500],
 ["Walk-in Seller","Individual Sellers (Buy-back)","Counter","9000000000","","","Walk-in counter","Maharashtra",0],
].map((a,i)=>({id:`sup-${i+1}`,name:a[0],company:a[1],contact:a[2],phone:a[3],email:a[4],gstin:a[5],address:a[6],state:a[7],openingBalance:a[8],createdAt:day(200-i*4),demo:true}));

const customers = [
 ["Walk-in Customer","9000000001","","Counter sale","Maharashtra","","Retail",0,220],
 ["Priya Sharma","9819876501","priya.sharma@example.com","B-402, Hiranandani Estate, Thane","Maharashtra","","Retail",0,210],
 ["Rahul Verma","9820456712","rahul.v@example.com","12, Linking Road, Bandra West, Mumbai","Maharashtra","","Retail",0,190],
 ["Infotech Solutions LLP","9867012345","accounts@infotech-demo.in","5th Floor, Mindspace, Malad, Mumbai","Maharashtra","27AAKFI1122B1Z4","Business",15000,170],
 ["Sneha Patil","9930123456","sneha.p@example.com","Kothrud, Pune","Maharashtra","","Retail",0,150],
 ["Arjun Mehta","9898011122","arjun.m@example.com","Satellite Road, Ahmedabad","Gujarat","","Retail",0,120],
 ["Sunrise Public School","9821212121","office@sunrise-demo.in","Powai, Mumbai","Maharashtra","27AABTS9911C1ZQ","Business",0,100],
 ["Kavita Iyer","9845098765","kavita.iyer@example.com","Indiranagar, Bengaluru","Karnataka","","Retail",0,75],
 ["Mohammed Ali","9768543210","m.ali@example.com","Kurla West, Mumbai","Maharashtra","","Retail",2500,60],
 ["TechNova Services","9004567890","purchase@technova-demo.in","Gurugram Sector 44","Haryana","06AAFCT3344D1ZK","Business",0,40],
 ["Neha Gupta","9123456780","neha.g@example.com","Vashi, Navi Mumbai","Maharashtra","","Retail",0,12],
 ["Vikram Joshi","9372012345","vikram.j@example.com","Borivali East, Mumbai","Maharashtra","","Wholesale",0,3],
].map((a,i)=>({id:`cus-${i+1}`,name:a[0],phone:a[1],email:a[2],address:a[3],state:a[4],gstin:a[5],type:a[6],openingBalance:a[7],createdAt:day(a[8]),demo:true}));

// name, brand, model, cat, cond, cost, price, mrp, count, min, sup, warranty, specs
const P = [
 ["Apple MacBook Air M3 13\"","Apple","MacBook Air M3","cat-lap","Brand New",88500,99900,114900,4,2,1,12,{processor:"Apple M3",ram:"8 GB",storage:"256 GB",storageType:"SSD",graphics:"8-core GPU",display:"13.6 inch",os:"macOS"}],
 ["Dell Inspiron 15 3530","Dell","Inspiron 3530","cat-lap","Brand New",46500,54990,63500,5,3,2,12,{processor:"Intel i5-1335U",ram:"16 GB",storage:"512 GB",storageType:"SSD",graphics:"Intel Iris Xe",display:"15.6 inch",os:"Windows 11"}],
 ["HP Pavilion 14","HP","Pavilion 14-dv","cat-lap","Open Box",48000,57500,72000,2,1,1,9,{processor:"Intel i5-1240P",ram:"16 GB",storage:"512 GB",storageType:"SSD",graphics:"Intel Iris Xe",display:"14 inch",os:"Windows 11"}],
 ["Lenovo ThinkPad T480","Lenovo","ThinkPad T480","cat-lap","Refurbished",16500,23999,45000,6,3,5,6,{processor:"Intel i5-8350U",ram:"8 GB",storage:"256 GB",storageType:"SSD",graphics:"UHD 620",display:"14 inch",os:"Windows 10 Pro"}],
 ["ASUS TUF Gaming A15","ASUS","FA506","cat-lap","Brand New",61000,71990,84990,3,2,2,12,{processor:"Ryzen 7 7435HS",ram:"16 GB",storage:"512 GB",storageType:"SSD",graphics:"RTX 3050 4GB",display:"15.6 inch 144Hz",os:"Windows 11"}],
 ["Acer Aspire 5","Acer","A515","cat-lap","Second-Hand",18000,25500,52000,2,1,8,3,{processor:"Intel i5-10210U",ram:"8 GB",storage:"1 TB",storageType:"HDD",graphics:"MX250",display:"15.6 inch",os:"Windows 10"}],
 ["Apple iPhone 15 128GB","Apple","iPhone 15","cat-mob","Brand New",58500,64900,69900,7,3,1,12,{storage:"128 GB",ram:"6 GB",color:"Black",included:"USB-C cable"}],
 ["Apple iPhone 13 128GB","Apple","iPhone 13","cat-mob","Refurbished",27500,34999,59900,5,3,5,6,{storage:"128 GB",ram:"4 GB",color:"Midnight",included:"Cable, box"}],
 ["Samsung Galaxy S24 5G","Samsung","S24","cat-mob","Brand New",54000,62999,74999,4,2,6,12,{storage:"256 GB",ram:"8 GB",color:"Onyx Black",included:"Cable"}],
 ["Samsung Galaxy A55 5G","Samsung","A55","cat-mob","Brand New",29500,34999,39999,6,3,6,12,{storage:"128 GB",ram:"8 GB",color:"Navy",included:"Cable"}],
 ["OnePlus 12R 5G","OnePlus","12R","cat-mob","Brand New",33500,39999,42999,5,3,3,12,{storage:"128 GB",ram:"8 GB",color:"Iron Gray",included:"Charger, case"}],
 ["Xiaomi Redmi Note 13 Pro","Xiaomi","Note 13 Pro","cat-mob","Brand New",19500,23999,28999,8,4,3,12,{storage:"128 GB",ram:"8 GB",color:"Coral Purple",included:"Charger, case"}],
 ["Vivo V30 5G","Vivo","V30","cat-mob","Open Box",24000,29999,37999,2,2,6,9,{storage:"128 GB",ram:"8 GB",color:"Andaman Blue",included:"Charger"}],
 ["OPPO Reno 11 5G","OPPO","Reno 11","cat-mob","Brand New",23500,28999,33999,3,3,6,12,{storage:"128 GB",ram:"8 GB",color:"Wave Green",included:"Charger, case"}],
 ["Realme 12 Pro 5G","Realme","12 Pro","cat-mob","Brand New",20500,24999,28999,1,3,3,12,{storage:"128 GB",ram:"8 GB",color:"Submarine Blue",included:"Charger"}],
 ["Apple iPhone 12 64GB","Apple","iPhone 12","cat-mob","Second-Hand",17000,23500,54900,4,2,8,3,{storage:"64 GB",ram:"4 GB",color:"Blue",included:"Cable only"}],
 ["HP ProDesk 400 G6 SFF","HP","ProDesk 400 G6","cat-des","Refurbished",14500,19999,48000,4,2,5,6,{processor:"Intel i5-9500",ram:"8 GB",storage:"256 GB",storageType:"SSD",graphics:"UHD 630",os:"Windows 11 Pro"}],
 ["Dell OptiPlex 7010","Dell","OptiPlex 7010","cat-des","Brand New",41000,48500,56000,2,1,2,36,{processor:"Intel i5-13500",ram:"8 GB",storage:"512 GB",storageType:"SSD",os:"Windows 11 Pro"}],
 ["Apple iPad 10th Gen 64GB","Apple","iPad 10","cat-tab","Brand New",29500,33900,34900,3,2,1,12,{storage:"64 GB",display:"10.9 inch",os:"iPadOS"}],
 ["Samsung Galaxy Tab S9 FE","Samsung","Tab S9 FE","cat-tab","Brand New",30000,35999,44999,2,2,6,12,{storage:"128 GB",ram:"6 GB",display:"10.9 inch",os:"Android"}],
 ["Logitech M235 Wireless Mouse","Logitech","M235","cat-acc","Brand New",520,749,995,45,10,7,12,{}],
 ["Dell KM3322W Keyboard Combo","Dell","KM3322W","cat-acc","Brand New",1150,1599,1999,18,8,7,12,{}],
 ["boAt Rockerz 450 Headphones","boAt","Rockerz 450","cat-acc","Brand New",980,1499,3990,24,8,7,12,{}],
 ["Apple 20W USB-C Adapter","Apple","20W","cat-acc","Brand New",1350,1699,1900,30,10,1,12,{}],
 ["Samsung 25W Fast Charger","Samsung","25W PD","cat-acc","Brand New",780,1199,1699,4,10,7,6,{}],
 ["SanDisk Ultra 128GB Pendrive","SanDisk","Ultra 128","cat-acc","Brand New",620,899,1400,60,15,4,60,{}],
 ["Crucial 8GB DDR4 3200 RAM","Crucial","CT8G4","cat-com","Brand New",1350,1899,2900,22,8,4,36,{}],
 ["Kingston NV2 500GB NVMe SSD","Kingston","NV2 500","cat-com","Brand New",2700,3499,5200,14,6,4,36,{}],
 ["Seagate 1TB Barracuda HDD","Seagate","ST1000","cat-com","Brand New",3100,3899,4800,0,5,4,24,{}],
 ["Ant Esports 500W SMPS","Ant Esports","VS500L","cat-com","Brand New",1450,2099,2900,3,5,4,24,{}],
 ["LG 24\" IPS Monitor","LG","24MP400","cat-oth","Brand New",7200,9499,13500,7,3,2,36,{}],
 ["HP Laser 1008w Printer","HP","Laser 1008w","cat-oth","Brand New",12800,15499,18848,3,2,2,12,{}],
 ["TP-Link Archer C6 Router","TP-Link","Archer C6","cat-oth","Open Box",1600,2299,3999,9,4,3,12,{}],
];
const cat = Object.fromEntries(categories.map(c=>[c.id,c]));
const code = {"Brand New":"NW","Refurbished":"RF","Second-Hand":"SH","Open Box":"OB"};
const products = P.map((a,i)=>{const [name,brand,model,categoryId,condition,purchasePrice,sellingPrice,mrp,count,minStock,sup,warrantyMonths,specs]=a; const c=cat[categoryId];
 return {id:`prd-${i+1}`,name,brand,model,sku:`${brand.slice(0,3).toUpperCase()}-${categoryId.slice(4).toUpperCase()}-${code[condition]}-${String(i+1).padStart(3,"0")}`,categoryId,condition,image:"",
 description:`${condition} ${brand} ${model}. Demo catalogue item.`,purchasePrice,sellingPrice,mrp,hsn:c.hsn,gstRate:c.gstRate,qty:c.tracked?0:count,minStock,supplierId:`sup-${sup}`,warrantyMonths,status:"Active",specs,createdAt:day(i===31?8:180-i),demo:true};});

const units=[]; const movements=[]; const sales=[]; const payments=[]; const purchases=[];
const grades=["Excellent","Very Good","Good","Fair"];
const mkUnit=(p,extra={})=>{const isPhone=p.categoryId==="cat-mob"; const used=p.condition!=="Brand New";
 const u={id:`unit-${units.length+1}`,productId:p.id,serial:isPhone?imei():serial(p.brand),status:"In Stock",batteryHealth:(isPhone||p.categoryId==="cat-lap")?(used?78+Math.floor(rnd()*20):100):null,
 physicalCondition:used?pick(grades):"Sealed",color:p.specs.color||"",notes:used?pick(["Minor scratches on body","Screen flawless","Original charger included","Small dent on corner","Battery checked OK"]):"",cost:p.purchasePrice,addedOn:day(90),...extra}; units.push(u); return u;};
products.forEach((p,i)=>{ const n=P[i][8]; if(cat[p.categoryId].tracked) for(let k=0;k<n;k++) mkUnit(p); });

// sales history: [daysAgo]
const sdays=[0,0,0,1,1,2,3,3,4,5,6,7,8,9,10,11,13,14,16,18,20,22,24,26,28,31,34,37,40,45,50,55,61,66,72,80,88,95,104,115,126,138,150,162,175];
sdays.sort((a,b)=>b-a);
const methods=["UPI","UPI","Cash","Cash","Debit/Credit Card","Bank Transfer","Cheque"];
let seq=0, pay=0;
const addPay=(o)=>{payments.push({id:`pay-${++pay}`,no:`RCPT-${String(pay).padStart(4,"0")}`,note:"",kind:"payment",demo:true,...o});};
const calc=(items,inter)=>{let taxable=0,tax=0,total=0; for(const it of items){const g=it.price*it.qty-it.discount; const t=Math.round(g/(1+it.gstRate/100)*100)/100; taxable+=t; tax+=g-t; total+=g;} const r=Math.round(total); const half=Math.round(tax/2*100)/100;
 return {taxable:+taxable.toFixed(2),cgst:inter?0:half,sgst:inter?0:+(tax-half).toFixed(2),igst:inter?+tax.toFixed(2):0,roundOff:+(r-total).toFixed(2),total:r};};
const sellable=products.filter(p=>p.stock!==0 && P[+p.id.slice(4)-1][8]>0);
sdays.forEach((d,idx)=>{
 const n=1+(rnd()<0.4?1:0); const items=[]; const used=new Set();
 for(let k=0;k<n;k++){ let p=pick(k===0&&rnd()<0.75?sellable.filter(x=>cat[x.categoryId].tracked):sellable); if(used.has(p.id))continue; used.add(p.id);
  const tracked=cat[p.categoryId].tracked; const qty=tracked?1:1+Math.floor(rnd()*3); const discount=rnd()<0.3?(p.sellingPrice>20000?500:50):0;
  const serials = tracked ? [mkUnit(p,{status:"Sold",addedOn:day(d+12),saleId:`sal-${idx+1}`}).serial] : [];
  items.push({productId:p.id,name:p.name,hsn:p.hsn,qty,price:p.sellingPrice,discount,gstRate:p.gstRate,cost:p.purchasePrice,serials});
  movements.push({id:`mov-${movements.length+1}`,date:at(d,12),productId:p.id,type:"Sale",qty:-qty,ref:`ED/26-27/${String(idx+1).padStart(4,"0")}`,note:""});
 }
 const customerId = idx%4===0?"cus-1":`cus-${2+Math.floor(rnd()*11)}`;
 const cu=customers.find(c=>c.id===customerId); if(d>+((new Date(ANCHOR)-new Date(cu.createdAt))/864e5)) cu.createdAt=day(d+1);
 const inter=cu.state!=="Maharashtra"; const c=calc(items,inter); const id=`sal-${++seq}`;
 const h=10+Math.floor(rnd()*9);
 sales.push({id,no:`ED/26-27/${String(seq).padStart(4,"0")}`,date:at(d,h,Math.floor(rnd()*60)),customerId,items,billDiscount:0,inclusive:true,interState:inter,placeOfSupply:cu.state,...c,status:"Completed",notes:"",demo:true});
 const partial = customerId!=="cus-1" && [6,13,21,29,36,41,43].includes(idx);
 const amt = partial? Math.round(c.total*(idx===41?0:0.5)) : c.total;
 if(amt>0) addPay({date:at(d,h),direction:"in",partyType:"customer",partyId:customerId,refType:"sale",refId:id,method:pick(methods),amount:amt});
});

// purchases
const PU=[[1,160,"Completed",1,[[1,2],[7,3]]],[2,135,"Completed",1,[[2,3],[5,2]]],[7,110,"Completed",1,[[21,30],[22,15],[23,20]]],[4,92,"Completed",1,[[27,20],[28,12],[26,40]]],[6,70,"Received",1,[[9,3],[10,4]]],
 [3,48,"Received",0.6,[[11,4],[12,6],[33,6]]],[5,30,"Received",1,[[4,4],[8,3]]],[1,18,"Received",0,[[7,4],[24,20]]],[2,9,"Partially Received",0.3,[[31,6],[32,2]]],[4,4,"Ordered",0,[[29,10],[30,8]]],[6,2,"Draft",0,[[15,5],[14,3]]],[7,1,"Ordered",0.2,[[25,25]]]];
PU.forEach(([sn,d,status,paidPct,list],i)=>{
 const items=list.map(([pi,q])=>{const p=products[pi-1]; const received= ["Completed","Received"].includes(status)?q: status==="Partially Received"?Math.floor(q/2):0;
  return {productId:p.id,name:p.name,qty:q,received,rate:Math.round(p.purchasePrice/(1+p.gstRate/100)),discount:0,gstRate:p.gstRate};});
 const sub=items.reduce((t,x)=>t+x.rate*x.qty,0); const gst=+items.reduce((t,x)=>t+x.rate*x.qty*x.gstRate/100,0).toFixed(2);
 const transport=i%3===0?850:0, other=i%4===1?300:0; const total=Math.round(sub+gst+transport+other); const id=`pur-${i+1}`, no=`PO-${String(i+1).padStart(4,"0")}`;
 purchases.push({id,no,date:day(d),supplierId:`sup-${sn}`,supplierInvoice:["Draft","Ordered"].includes(status)?"":`INV-${4100+i*17}`,status,items,transport,other,discount:0,taxable:sub,gst,total,notes:"",demo:true});
 items.filter(x=>x.received).forEach(x=>movements.push({id:`mov-${movements.length+1}`,date:at(Math.max(d-1,0),16),productId:x.productId,type:"Purchase",qty:x.received,ref:no,note:""}));
 const recv = status==="Partially Received" ? total*0.5 : total;
 if(paidPct>0) addPay({date:at(d,17),direction:"out",partyType:"supplier",partyId:`sup-${sn}`,refType:"purchase",refId:id,method:pick(["Bank Transfer","Cheque","UPI"]),amount:Math.round(recv*paidPct)});
});

// orders
const OR=[["Pending",0,2,[[7,1]]],["Pending",1,3,[[21,5],[22,2]]],["Confirmed",2,5,[[4,2]]],["Processing",3,4,[[17,2]]],["Processing",4,7,[[31,3]]],["Ready for Dispatch",3,10,[[27,4]]],["Ready for Dispatch",2,8,[[32,1]]],
 ["Dispatched",5,6,[[28,2]]],["Dispatched",6,9,[[23,3]]],["Delivered",12,11,[[22,4]]],["Delivered",20,4,[[26,10]]],["Cancelled",15,5,[[12,1]]]];
const orders=OR.map(([status,d,cn,list],i)=>{const items=list.map(([pi,q])=>{const p=products[pi-1];return {productId:p.id,name:p.name,hsn:p.hsn,qty:q,price:p.sellingPrice,discount:0,gstRate:p.gstRate,cost:p.purchasePrice,serials:[]};});
 const cu=customers[cn-1]; const c=calc(items,cu.state!=="Maharashtra"); const id=`ord-${i+1}`, no=`ORD-${String(i+1).padStart(4,"0")}`;
 const o={id,no,date:at(d,10+i%7,20),customerId:cu.id,items,total:c.total,status,address:cu.address+", "+cu.state,history:[{status:"Pending",date:at(d,10)}],demo:true};
 if(status!=="Pending")o.history.push({status,date:at(Math.max(d-1,0),14)});
 if(["Dispatched","Delivered"].includes(status)){ const sid=`sal-${++seq}`; const no2=`ED/26-27/${String(seq).padStart(4,"0")}`;
  sales.push({id:sid,no:no2,date:at(d,13),customerId:cu.id,items,billDiscount:0,inclusive:true,interState:cu.state!=="Maharashtra",placeOfSupply:cu.state,...c,status:"Completed",orderId:id,notes:"",demo:true}); o.saleId=sid;
  items.forEach(x=>movements.push({id:`mov-${movements.length+1}`,date:at(d,13),productId:x.productId,type:"Sale",qty:-x.qty,ref:no2,note:no}));
  addPay({date:at(d,13),direction:"in",partyType:"customer",partyId:cu.id,refType:"sale",refId:sid,method:pick(methods),amount:i===8?Math.round(c.total/2):c.total});
  o.dispatch={courier:pick(["Delhivery","Blue Dart","DTDC"]),tracking:`TRK${73920000+i*913}`,date:day(Math.max(d-1,0)),expected:day(d-4),address:o.address,status:status==="Delivered"?"Delivered":"In Transit",deliveredOn:status==="Delivered"?day(Math.max(d-3,0)):""};
 }
 return o;});

const RP=[["In Repair",4,2,"Mobile Phone","Apple","iPhone 11","Cracked display, touch not working",5500,0,2000,"Sameer"],["Diagnosing",2,5,"Laptop","HP","Pavilion 15","Not powering on",3500,0,500,"Ravi"],["Waiting for Parts",8,9,"Laptop","Dell","Latitude 5400","Keyboard replacement",2800,0,1000,"Ravi"],
 ["Ready for Delivery",6,3,"Mobile Phone","Samsung","Galaxy M31","Battery draining fast",1800,1650,500,"Sameer"],["Delivered",25,7,"Desktop","Lenovo","ThinkCentre","SSD upgrade + OS install",4200,4200,4200,"Deepak"],["Delivered",45,11,"Mobile Phone","OnePlus","Nord 2","Charging port fault",900,900,900,"Sameer"],["Received",0,12,"Tablet","Apple","iPad 9","Screen flickering",4000,0,0,"Deepak"],["Quality Check",5,8,"Laptop","ASUS","VivoBook","Fan noise and overheating",1500,1400,0,"Ravi"]];
const repairs=RP.map(([status,d,cn,deviceType,brand,model,problem,estimate,finalCost,advance,technician],i)=>{const id=`rep-${i+1}`, no=`JOB-${String(i+1).padStart(4,"0")}`;
 if(advance) addPay({date:at(d,12),direction:"in",partyType:"customer",partyId:`cus-${cn}`,refType:"repair",refId:id,method:pick(methods),amount:advance});
 return {id,no,date:at(d,11),customerId:`cus-${cn}`,deviceType,brand,model,serial:deviceType==="Mobile Phone"?imei():serial(brand),problem,condition:"Used, minor wear",accessories:i%2?"Charger":"None",technician,estimate,finalCost,status,expected:day(d-5),completedAt:status==="Delivered"?day(d-3):"",history:[{status:"Received",date:at(d,11)},...(status!=="Received"?[{status,date:at(Math.max(d-1,0),15)}]:[])],demo:true};});

payments.sort((a,b)=>a.date.localeCompare(b.date)); payments.forEach((p,i)=>{p.id=`pay-${i+1}`;p.no=`RCPT-${String(i+1).padStart(4,"0")}`;});
sales.sort((a,b)=>a.date.localeCompare(b.date));
const renum=new Map(sales.map((s,i)=>[s.no,`ED/26-27/${String(i+1).padStart(4,"0")}`]));
sales.forEach(s=>s.no=renum.get(s.no)); movements.forEach(m=>{if(renum.has(m.ref))m.ref=renum.get(m.ref);});
const E=[["Rent","Shop rent",45000],["Salaries","Staff salaries",62000],["Electricity","MSEB bill",7800],["Internet & Phone","Broadband and mobile",1899],["Marketing","Local ads and banners",6500],["Transport","Delivery fuel",2400],["Maintenance","AC servicing",1800],["Miscellaneous","Tea, stationery",1250]];
const expenses=[]; for(let m=0;m<6;m++) E.forEach(([category,description,amt],i)=>{ if(i>4&&(m+i)%2) return; const d=m*30+[24,23,18,15,9,6,3,1][i]; expenses.push({id:`exp-${expenses.length+1}`,date:day(d),category,description,amount:amt,method:i<2?"Bank Transfer":pick(["Cash","UPI"]),demo:true});});

const settings={anchorDate:ANCHOR,
 business:{name:"ElectroDesk Digital Store",logo:"",address:"Shop 14, Galaxy Arcade, S.V. Road, Andheri West, Mumbai 400058",phone:"022-40012345",email:"hello@electrodesk-demo.in",gstin:"27AAECE1234F1Z5",state:"Maharashtra"},
 tax:{rates:[0,5,12,18,28],defaultRate:18,inclusive:true,hsnCodes:["8471","8517","8473","8518","8528","8504","8523"]},
 invoice:{prefix:"ED",format:"{PREFIX}/{FY}/{SEQ}",terms:"1. Goods once sold can be returned within 7 days with original invoice.\n2. Warranty as per manufacturer / store warranty terms.\n3. Physical and liquid damage is not covered.\n4. Subject to Mumbai jurisdiction.",signature:"Authorised Signatory",footer:"Thank you for shopping with us!",paper:"A4"},
 inventory:{lowStock:3,brands:[...new Set(products.map(p=>p.brand))].sort(),warranty:{"Brand New":12,"Refurbished":6,"Second-Hand":3,"Open Box":9}},
 technicians:["Sameer","Ravi","Deepak"],couriers:["Delhivery","Blue Dart","DTDC","India Post","Own Delivery"]};
out("categories",categories);out("suppliers",suppliers);out("customers",customers);out("products",products);out("inventory",{units,movements,warranties:[]});
out("sales",{invoices:sales,returns:[]});out("purchases",purchases);out("orders",orders);out("repairs",repairs);out("payments",payments);out("expenses",expenses);out("settings",settings);
console.log({products:products.length,units:units.length,sales:sales.length,purchases:purchases.length,orders:orders.length,payments:payments.length,repairs:repairs.length});
