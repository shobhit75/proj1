export const DEFAULT_STATE = {
  properties: [
    {id:"PS-1001",title:"Greenview Residency",location:"Arera Colony",city:"Bhopal",type:"Apartment",beds:3,baths:2,area_sqft:1650,rent:25000,deposit:50000,value:6200000,status:"Available",owner:"Ananya Sharma",unit:"A-302",description:"Bright 3 BHK apartment near parks and schools.",availableOn:"2026-12-20"},
    {id:"PS-1002",title:"Maple Heights",location:"Kolar Road",city:"Bhopal",type:"Apartment",beds:2,baths:2,area_sqft:1100,rent:14500,deposit:29000,value:4200000,status:"Available",owner:"Ananya Sharma",unit:"B-104",description:"Well-planned apartment with balcony and covered parking.",availableOn:"2026-12-18"},
    {id:"PS-1003",title:"Central Business Suite",location:"MP Nagar",city:"Bhopal",type:"Commercial",beds:0,baths:1,area_sqft:950,rent:48000,deposit:96000,value:7800000,status:"Available",owner:"Vikram Patel",unit:"C-01",description:"Furnished commercial suite in a prime business district.",availableOn:"2026-12-17"},
    {id:"PS-1004",title:"Riverstone Homes",location:"Hoshangabad Road",city:"Bhopal",type:"Apartment",beds:3,baths:3,area_sqft:1800,rent:28500,deposit:57000,value:7100000,status:"Rented",owner:"Vikram Patel",unit:"D-504",description:"Spacious family home with lift and security.",availableOn:"2026-11-01"},
    {id:"PS-1005",title:"Parkside Apartment",location:"Bawadia Kalan",city:"Bhopal",type:"Apartment",beds:2,baths:2,area_sqft:1200,rent:17000,deposit:34000,value:4900000,status:"Maintenance",owner:"Meera Joshi",unit:"A-206",description:"Quiet residential apartment, currently under maintenance.",availableOn:"2027-01-10"},
    {id:"PS-1006",title:"Shahpura Villa",location:"Shahpura",city:"Bhopal",type:"Villa",beds:4,baths:3,area_sqft:2200,rent:35000,deposit:70000,value:9800000,status:"Available",owner:"Meera Joshi",unit:"V-01",description:"Independent villa with private garden and parking.",availableOn:"2026-12-22"}
  ],
  inquiries: [
    {id:"INQ-201",propertyId:"PS-1001",name:"Ananya Mehta",email:"ananya@example.test",phone:"9000000101",message:"Interested in a weekend viewing.",status:"New",createdAt:"2026-12-16"},
    {id:"INQ-202",propertyId:"PS-1002",name:"Rahul Kapoor",email:"rahul@example.test",phone:"9000000102",message:"Could you confirm parking availability?",status:"Contacted",createdAt:"2026-12-15"},
    {id:"INQ-203",propertyId:"PS-1006",name:"Sana Patel",email:"sana@example.test",phone:"9000000103",message:"Looking for a family home from January.",status:"Qualified",createdAt:"2026-12-14"}
  ],
  visits: [
    {id:"VIS-301",propertyId:"PS-1001",visitor:"Ananya Mehta",date:"2026-12-19",time:"11:00",status:"Requested"},
    {id:"VIS-302",propertyId:"PS-1002",visitor:"Rahul Kapoor",date:"2026-12-18",time:"16:00",status:"Confirmed"}
  ],
  applications: [
    {id:"APP-401",propertyId:"PS-1004",applicant:"Neha Verma",email:"neha@example.test",income:92000,status:"Approved",createdAt:"2026-12-08"},
    {id:"APP-402",propertyId:"PS-1001",applicant:"Kabir Singh",email:"kabir@example.test",income:76000,status:"Under review",createdAt:"2026-12-16"}
  ],
  leases: [
    {id:"LSE-501",propertyId:"PS-1004",tenant:"Neha Verma",startDate:"2026-11-01",endDate:"2027-10-31",rent:28500,deposit:57000,status:"Active"}
  ],
  rent: [
    {id:"RENT-601",leaseId:"LSE-501",propertyId:"PS-1004",dueDate:"2026-12-05",amount:28500,status:"Paid",paidAt:"2026-12-04"},
    {id:"RENT-602",leaseId:"LSE-501",propertyId:"PS-1004",dueDate:"2027-01-05",amount:28500,status:"Due",paidAt:""}
  ],
  deposits: [
    {id:"DEP-701",leaseId:"LSE-501",propertyId:"PS-1004",amount:57000,status:"Held",reference:"DEMO-DEP-501"}
  ],
  maintenance: [
    {id:"MNT-801",propertyId:"PS-1005",requester:"Rohit Jain",title:"Kitchen tap leakage",description:"Water is dripping below the sink.",priority:"High",status:"Open",assignedTo:""},
    {id:"MNT-802",propertyId:"PS-1004",requester:"Neha Verma",title:"Balcony light replacement",description:"Balcony light is not working.",priority:"Normal",status:"In progress",assignedTo:"Amit (Facilities)"}
  ],
  documents: [
    {id:"DOC-901",propertyId:"PS-1001",name:"Property overview.pdf",category:"Property details",uploadedBy:"Ananya Sharma",uploadedAt:"2026-12-12"},
    {id:"DOC-902",propertyId:"PS-1004",name:"Lease summary (sample).pdf",category:"Lease",uploadedBy:"Admin",uploadedAt:"2026-11-01"}
  ],
  payments: [
    {id:"PAY-1001",leaseId:"LSE-501",propertyId:"PS-1004",date:"2026-12-04",amount:28500,method:"Sandbox UPI",reference:"DEMO-PAY-1001",status:"Succeeded"}
  ],
  audit: []
};

export function cloneDefaultState(){ return JSON.parse(JSON.stringify(DEFAULT_STATE)); }

export function parseCSV(text){
  const rows=[]; let row=[]; let cell=""; let quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i], next=text[i+1];
    if(ch==='"' && quoted && next==='"'){cell+='"';i++;}
    else if(ch==='"'){quoted=!quoted;}
    else if(ch==="," && !quoted){row.push(cell);cell="";}
    else if((ch==="\n" || ch==="\r") && !quoted){
      if(ch==="\r" && next==="\n")i++;
      row.push(cell);if(row.some(v=>v.trim()!==""))rows.push(row);
      row=[];cell="";
    }else cell+=ch;
  }
  if(quoted)throw new Error("CSV contains an unmatched quote.");
  row.push(cell);if(row.some(v=>v.trim()!==""))rows.push(row);
  if(!rows.length)return [];
  const headers=rows.shift().map(v=>v.trim().replace(/^\uFEFF/,""));
  if(new Set(headers).size!==headers.length)throw new Error("CSV contains duplicate column names.");
  return rows.map(values=>Object.fromEntries(headers.map((key,i)=>[key,(values[i]??"").trim()])));
}

export function toCSV(rows,columns){
  const escape=(value)=>{const s=String(value??"");return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  return [columns.join(","),...rows.map(row=>columns.map(key=>escape(row[key])).join(","))].join("\r\n");
}

export function intervalsOverlap(startA,endA,startB,endB){
  if(!startA||!endA||!startB||!endB)return false;
  return startA<endB && startB<endA;
}

export function canActivateLease(state,lease){
  return !state.leases.some(other =>
    other.id!==lease.id &&
    other.propertyId===lease.propertyId &&
    other.status==="Active" &&
    intervalsOverlap(lease.startDate,lease.endDate,other.startDate,other.endDate)
  );
}

export function deriveMetrics(state,today=new Date().toISOString().slice(0,10)){
  const active=state.leases.filter(x=>x.status==="Active");
  const available=state.properties.filter(x=>x.status==="Available");
  const overdue=state.rent.filter(x=>x.status!=="Paid" && x.dueDate<today);
  const openMaintenance=state.maintenance.filter(x=>x.status!=="Resolved" && x.status!=="Closed");
  const monthlyRent=active.reduce((sum,x)=>sum+Number(x.rent||0),0);
  const propertyValue=state.properties.reduce((sum,x)=>sum+Number(x.value||0),0);
  const annualRent=state.properties.filter(x=>x.status==="Rented").reduce((sum,x)=>sum+Number(x.rent||0)*12,0);
  return {
    totalProperties:state.properties.length,
    available:available.length,
    occupied:active.length,
    occupancyRate:state.properties.length?Math.round(active.length/state.properties.length*100):0,
    monthlyRent,
    overdueCount:overdue.length,
    overdueAmount:overdue.reduce((sum,x)=>sum+Number(x.amount||0),0),
    openMaintenance:openMaintenance.length,
    pendingApplications:state.applications.filter(x=>x.status==="Pending"||x.status==="Under review").length,
    estimatedAnnualYield:propertyValue?annualRent/propertyValue*100:0
  };
}

export function createId(prefix){
  return prefix+"-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
}
