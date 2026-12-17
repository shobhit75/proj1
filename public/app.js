const STORAGE_KEY = "propertysphere-demo-properties-v1";
const CSV_URL = "./data/properties.csv";
const columns = ["id","title","location","type","beds","baths","area_sqft","rent","status"];
let properties = [];
let toastTimer;

const byId = (id) => document.getElementById(id);
const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = (value) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(value)||0);
const number = (value) => new Intl.NumberFormat("en-IN").format(Number(value)||0);

function parseCSV(text) {
  const rows=[]; let row=[]; let cell=""; let quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i], next=text[i+1];
    if(ch==='"' && quoted && next==='"'){cell+='"';i++;}
    else if(ch==='"'){quoted=!quoted;}
    else if(ch==="," && !quoted){row.push(cell);cell="";}
    else if((ch==="\n" || ch==="\r") && !quoted){
      if(ch==="\r" && next==="\n") i++;
      row.push(cell); if(row.some(v=>v.trim()!=="")) rows.push(row);
      row=[];cell="";
    } else cell+=ch;
  }
  row.push(cell);if(row.some(v=>v.trim()!=="")) rows.push(row);
  if(!rows.length) return [];
  const headers=rows.shift().map(v=>v.trim().replace(/^\uFEFF/,""));
  return rows.map(values=>Object.fromEntries(headers.map((key,i)=>[key,(values[i]??"").trim()])));
}

function normalizeRecord(record,index=0) {
  return {
    id:String(record.id || `PS-${Date.now()}-${index}`),
    title:String(record.title || "Untitled property"),
    location:String(record.location || ""),
    type:String(record.type || "Apartment"),
    beds:Number(record.beds)||0,
    baths:Number(record.baths)||0,
    area_sqft:Number(record.area_sqft)||0,
    rent:Number(record.rent)||0,
    status:["Available","Rented","Maintenance"].includes(record.status) ? record.status : "Available"
  };
}

async function loadProperties() {
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved){
    try { properties=JSON.parse(saved).map(normalizeRecord); return; } catch { localStorage.removeItem(STORAGE_KEY); }
  }
  const response=await fetch(CSV_URL);
  if(!response.ok) throw new Error("Could not load the sample CSV file.");
  properties=parseCSV(await response.text()).map(normalizeRecord);
  persist();
}
function persist(){
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(properties)); }
  catch { showToast("Browser storage is full. Export your CSV to keep a copy."); }
}
function showToast(message){
  const el=byId("toast");el.textContent=message;el.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2800);
}
function statusClass(status){return status==="Available"?"status-available":status==="Rented"?"status-rented":"status-maintenance";}
function render(){
  const available=properties.filter(p=>p.status==="Available");
  const rented=properties.filter(p=>p.status==="Rented");
  byId("totalCount").textContent=number(properties.length);
  byId("availableCount").textContent=number(available.length);
  byId("rentedCount").textContent=number(rented.length);
  byId("rentTotal").textContent=money(available.reduce((sum,p)=>sum+p.rent,0));
  byId("navPropertyCount").textContent=properties.length;
  const query=byId("searchInput").value.trim().toLowerCase();
  const filter=byId("statusFilter").value;
  const rows=properties.filter(p=>(filter==="all"||p.status===filter) && `${p.title} ${p.location} ${p.type}`.toLowerCase().includes(query));
  byId("resultCount").textContent=`${rows.length} of ${properties.length} properties`;
  byId("propertyRows").innerHTML=rows.length ? rows.map(p=>`
    <tr>
      <td><div class="property-name"><span class="property-symbol">⌂</span><div><strong>${safe(p.title)}</strong><small>${safe(p.id)}</small></div></div></td>
      <td>${safe(p.location)}</td>
      <td>${safe(p.type)} · ${p.beds} bed / ${p.baths} bath</td>
      <td>${number(p.area_sqft)} sq ft</td>
      <td><strong>${money(p.rent)}</strong></td>
      <td><span class="status ${statusClass(p.status)}">${safe(p.status)}</span></td>
      <td>${p.status==="Available"?`<button class="row-action" data-action="rent" data-id="${safe(p.id)}">Mark rented</button>`:p.status==="Rented"?`<button class="row-action" data-action="available" data-id="${safe(p.id)}">Reopen</button>`:"<span class='row-action'>—</span>"}</td>
    </tr>`).join("") : '<tr><td colspan="7" class="empty-cell">No properties match this search.</td></tr>';
}
function toCSV(records){
  const escape=(v)=>{const s=String(v??"");return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  return [columns.join(","),...records.map(p=>columns.map(k=>escape(p[k])).join(","))].join("\r\n");
}
function exportCSV(){
  const blob=new Blob(["\uFEFF",toCSV(properties)],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");
  a.href=url;a.download="propertysphere-properties.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  showToast("CSV exported. Open it in Excel to edit your records.");
}
function importCSV(file){
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const parsed=parseCSV(String(reader.result||""));
      if(!parsed.length || !columns.every(key=>Object.prototype.hasOwnProperty.call(parsed[0],key))){
        throw new Error("Your CSV must include these columns: "+columns.join(", "));
      }
      const imported=parsed.map(normalizeRecord);
      if(!confirm(`Replace the current ${properties.length} records with ${imported.length} imported rows?`)) return;
      properties=imported;persist();render();showToast(`${imported.length} records imported.`);
    }catch(error){showToast(error.message||"Could not read that CSV file.");}
    finally{byId("importFile").value="";}
  };
  reader.onerror=()=>showToast("The selected file could not be read.");
  reader.readAsText(file);
}
function addProperty(form){
  const values=Object.fromEntries(new FormData(form).entries());
  const item=normalizeRecord({...values,id:`PS-${Date.now().toString().slice(-8)}`});
  properties.unshift(item);persist();render();form.reset();byId("listingDialog").close();
  showToast("Property added to this browser's demo workspace.");
}

document.addEventListener("DOMContentLoaded",async()=>{
  byId("todayLabel").textContent=new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric"}).format(new Date());
  byId("dismissBanner").addEventListener("click",()=>byId("dismissBanner").closest(".demo-banner").remove());
  byId("searchInput").addEventListener("input",render);
  byId("statusFilter").addEventListener("change",render);
  byId("propertyRows").addEventListener("click",(event)=>{
    const button=event.target.closest("button[data-action]");if(!button)return;
    const item=properties.find(p=>p.id===button.dataset.id);if(!item)return;
    item.status=button.dataset.action==="rent"?"Rented":"Available";persist();render();
    showToast(`${item.title}: status changed to ${item.status}.`);
  });
  ["addTop"].forEach(id=>byId(id).addEventListener("click",()=>byId("listingDialog").showModal()));
  byId("closeDialog").addEventListener("click",()=>byId("listingDialog").close());
  byId("cancelDialog").addEventListener("click",()=>byId("listingDialog").close());
  byId("listingForm").addEventListener("submit",(event)=>{event.preventDefault();if(event.currentTarget.reportValidity())addProperty(event.currentTarget);});
  byId("exportTop").addEventListener("click",exportCSV);
  byId("exportBottom").addEventListener("click",exportCSV);
  byId("importFile").addEventListener("change",(event)=>{const file=event.target.files?.[0];if(file)importCSV(file);});
  byId("resetData").addEventListener("click",async()=>{
    if(!confirm("Reset this browser to the original sample properties?"))return;
    localStorage.removeItem(STORAGE_KEY);
    try{const response=await fetch(CSV_URL,{cache:"no-store"});properties=parseCSV(await response.text()).map(normalizeRecord);persist();render();showToast("Sample data restored.");}
    catch{showToast("Could not reload sample data. Refresh the page.");}
  });
  try{await loadProperties();render();}
  catch(error){byId("propertyRows").innerHTML='<tr><td colspan="7" class="empty-cell">Sample data could not be loaded. Refresh the page or re-deploy the site.</td></tr>';showToast(error.message);}
});