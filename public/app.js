import { cloneDefaultState, parseCSV, toCSV, canActivateLease, deriveMetrics, createId } from "./domain.js";

const STORAGE_KEY = "propertysphere-workspace-v2";
const CSV_COLUMNS = ["id","title","location","city","type","beds","baths","area_sqft","rent","deposit","value","status","owner","unit","description","availableOn"];
const roleNames = {owner:"Property owner",broker:"Broker",tenant:"Tenant",facility_manager:"Facility manager",admin:"Administrator"};
const roleInitials = {owner:"OW",broker:"BR",tenant:"TN",facility_manager:"FM",admin:"AD"};
let state = loadState();
let activeRoute = location.hash.replace("#","") || "dashboard";
let modalHandler = null;
let toastTimer = null;
let aiHistory = [];
let aiGatewayReady = false;

function loadState(){
  try{
    const saved=localStorage.getItem(STORAGE_KEY);
    if(saved){
      const parsed=JSON.parse(saved);
      const seeded=cloneDefaultState();
      for(const key of Object.keys(seeded)) if(Array.isArray(parsed[key])) seeded[key]=parsed[key];
      return seeded;
    }
  }catch(error){console.warn("Could not load saved PropertySphere data",error);}
  return cloneDefaultState();
}
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(error){toast("Browser storage is full. Export your CSV backup.");}}
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function money(value){return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(value)||0);}
function num(value){return new Intl.NumberFormat("en-IN").format(Number(value)||0);}
function dateText(value){if(!value)return "—";const d=new Date(value+"T00:00:00");return Number.isNaN(d.getTime())?esc(value):new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric"}).format(d);}
function status(value){const cls=String(value||"").toLowerCase().replace(/[^a-z]+/g,"-");return '<span class="status st-'+esc(cls)+'">'+esc(value)+'</span>';}
function getProperty(id){return state.properties.find(p=>p.id===id);}
function propertyLabel(id){const p=getProperty(id);return p?p.title:id;}
function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2800);}
function recordAudit(action,description){state.audit.unshift({id:createId("AUD"),action,description,at:new Date().toISOString()});state.audit=state.audit.slice(0,80);}
function pageHead(kicker,title,description,actions=""){return '<div class="page-head"><div><p class="eyebrow">'+esc(kicker)+'</p><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div><div class="page-head-actions">'+actions+'</div></div>';}
function button(label,action,extra=""){return '<button type="button" class="button button-light" data-action="'+esc(action)+'" '+extra+'>'+label+'</button>';}
function metric(label,value,note,icon,tone){return '<article class="metric"><div class="metric-top"><span>'+label+'</span><span class="metric-icon '+tone+'">'+icon+'</span></div><strong class="metric-value">'+value+'</strong><small class="metric-note">'+note+'</small></article>';}
function tableWrap(headers,rows,footer){return '<div class="table-panel"><div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div><div class="table-footer"><span>'+footer+'</span><span>Demo records · Local browser data</span></div></div>';}
function empty(message,sub="No matching records were found."){return '<div class="empty-state"><strong>'+esc(message)+'</strong>'+esc(sub)+'</div>';}
function navTo(route){location.hash="#"+route;}
function render(){
  if(!["dashboard","discover","properties","crm","applications","leases","maintenance","documents","payments","analytics","assistant"].includes(activeRoute))activeRoute="dashboard";
  document.querySelectorAll("[data-route]").forEach(el=>el.classList.toggle("active",el.dataset.route===activeRoute));
  const role=document.getElementById("roleSelect").value;
  const roleRoutes={owner:["dashboard","discover","properties","crm","applications","leases","maintenance","documents","payments","analytics","assistant"],broker:["dashboard","discover","crm","applications","assistant"],tenant:["dashboard","discover","leases","maintenance","documents","payments","assistant"],facility_manager:["dashboard","properties","maintenance","documents","analytics","assistant"],admin:["dashboard","discover","properties","crm","applications","leases","maintenance","documents","payments","analytics","assistant"]};
  const allowed=roleRoutes[role]||roleRoutes.owner;
  document.querySelectorAll("[data-route]").forEach(el=>{el.hidden=!allowed.includes(el.dataset.route);});
  if(!allowed.includes(activeRoute))activeRoute="dashboard";
  document.getElementById("roleAvatar").textContent=roleInitials[role]||"OW";
  document.getElementById("propertyNavCount").textContent=state.properties.length;
  const names={dashboard:"Overview",discover:"Discover properties",properties:"My properties",crm:"Broker CRM",applications:"Applications",leases:"Leases & rent",maintenance:"Maintenance",documents:"Documents",payments:"Payments",analytics:"Analytics",assistant:"AI Property Copilot"};
  document.getElementById("breadcrumb").innerHTML="Workspace <span>/</span> "+esc(names[activeRoute]||"Overview");
  const pages={dashboard:dashboardPage,discover:discoverPage,properties:propertiesPage,crm:crmPage,applications:applicationsPage,leases:leasesPage,maintenance:maintenancePage,documents:documentsPage,payments:paymentsPage,analytics:analyticsPage,assistant:assistantPage};
  document.getElementById("view").innerHTML=pages[activeRoute]();
  if(activeRoute==="assistant") refreshAIStatus();
}
function dashboardPage(){
  const m=deriveMetrics(state);
  const recent=state.inquiries.slice(0,4).map(i=>'<div class="quick-item"><span class="quick-icon">✉</span><div class="quick-copy"><strong>'+esc(i.name)+'</strong><small>'+esc(propertyLabel(i.propertyId))+' · '+esc(i.status)+'</small></div><span class="quick-count">›</span></div>').join("")||empty("No inquiries yet");
  const tasks=state.maintenance.filter(x=>x.status!=="Resolved"&&x.status!=="Closed").slice(0,4).map(t=>'<div class="quick-item"><span class="quick-icon">⚒</span><div class="quick-copy"><strong>'+esc(t.title)+'</strong><small>'+esc(propertyLabel(t.propertyId))+' · '+esc(t.priority)+' priority</small></div>'+status(t.status)+'</div>').join("")||empty("No open tasks");
  const rows=state.properties.slice(0,5).map(p=>'<tr><td><div class="table-name"><span class="table-thumb">⌂</span><div><strong>'+esc(p.title)+'</strong><small>'+esc(p.id)+'</small></div></div></td><td>'+esc(p.location)+'</td><td>'+money(p.rent)+'</td><td>'+status(p.status)+'</td><td><button class="button button-light button-small" data-action="view-property" data-id="'+esc(p.id)+'">Details</button></td></tr>').join("")||'<tr><td colspan="5">'+empty("No properties added")+'</td></tr>';
  return pageHead("PROPERTY OPERATIONS","Your property workspace","A practical overview of listings, tenancy, maintenance and cash flow.",button("＋ Add property","add-property"))+
    '<div class="banner"><span class="banner-icon">✳</span><div><strong>Prototype workspace</strong><small>Records are synthetic and saved in this browser. Payment actions are sandbox simulations; lease documents are not legal contracts.</small></div><button class="banner-close" data-action="dismiss-banner" aria-label="Dismiss">×</button></div>'+
    '<div class="metrics">'+metric("Total properties",num(m.totalProperties),"In this workspace","▦","tone-green")+metric("Available listings",num(m.available),"Ready for inquiries","⌂","tone-blue")+metric("Active leases",num(m.occupied),"Occupied units","✓","tone-purple")+metric("Overdue rent",money(m.overdueAmount),m.overdueCount+" overdue schedule(s)","₹","tone-amber")+'</div>'+
    '<div class="grid-2"><section class="panel"><div class="panel-head"><div><h2>Recent inquiries</h2><p>New prospective tenant activity</p></div><span class="panel-kicker">CRM</span></div><div class="quick-list">'+recent+'</div>'+button("Open broker CRM","go-crm")+'</section>'+
    '<section class="panel"><div class="panel-head"><div><h2>Maintenance queue</h2><p>Requests awaiting attention</p></div><span class="panel-kicker">FACILITIES</span></div><div class="quick-list">'+tasks+'</div>'+button("Manage maintenance","go-maintenance")+'</section></div>'+
    '<div class="section-head"><div><h2>Property portfolio</h2><p>Latest records across the workspace.</p></div>'+button("View all properties","go-properties")+'</div>'+
    tableWrap(["PROPERTY","LOCATION","ASKING RENT","STATUS",""],rows,state.properties.length+" properties shown")+
    '<div class="data-note">Role selector in the top-right changes the demo workspace perspective. It is a UI preview only; server-side role authorization is not implemented in this browser-only version.</div>';
}
function propertyCard(p,index){
  const tones=["","blue","sand","purple"];
  return '<article class="property-card"><div class="property-art '+tones[index%4]+'"><span class="art-label">'+esc(p.type.toUpperCase())+'</span></div><div class="property-card-body"><div class="property-card-top"><div><h3>'+esc(p.title)+'</h3><p>'+esc(p.location)+', '+esc(p.city)+'</p></div>'+status(p.status)+'</div><div class="property-meta"><span>▦ '+num(p.area_sqft)+' sq ft</span><span>⌂ '+num(p.beds)+' bed</span><span>♧ '+num(p.baths)+' bath</span></div><div class="property-price">'+money(p.rent)+' <small>/ month</small></div><div class="card-actions"><button class="button button-light button-small" data-action="view-property" data-id="'+esc(p.id)+'">View details</button>'+(p.status==="Available"?'<button class="button button-primary button-small" data-action="apply-property" data-id="'+esc(p.id)+'">Apply / inquire</button>':'')+'</div></div></article>';
}
function discoverPage(){
  return pageHead("PROPERTY SEARCH","Find your next place","Explore synthetic listings, review details and send a demo inquiry.")+
    '<section class="panel"><div class="section-head"><div><h2>Available properties</h2><p>Sample listings around Bhopal. These are not real offers.</p></div><div class="table-tools"><label class="search">⌕ <input id="listingSearch" placeholder="Search location or property"></label><select class="filter" id="listingType"><option value="all">All types</option><option>Apartment</option><option>Villa</option><option>Commercial</option></select></div></div><div class="property-grid" id="discoverGrid">'+state.properties.filter(p=>p.status==="Available").map(propertyCard).join("")+'</div></section>';
}
function propertiesPage(){
  const rows=state.properties.map(p=>'<tr><td><div class="table-name"><span class="table-thumb">⌂</span><div><strong>'+esc(p.title)+'</strong><small>'+esc(p.id)+' · '+esc(p.unit)+'</small></div></div></td><td>'+esc(p.owner)+'</td><td>'+esc(p.location)+'</td><td>'+esc(p.type)+'</td><td>'+num(p.area_sqft)+' sq ft</td><td>'+money(p.rent)+'</td><td>'+status(p.status)+'</td><td><button class="button button-light button-small" data-action="view-property" data-id="'+esc(p.id)+'">Open</button> <button class="button button-light button-small" data-action="toggle-property" data-id="'+esc(p.id)+'">'+(p.status==="Available"?"Mark rented":p.status==="Rented"?"Reopen":"Set available")+'</button></td></tr>').join("")||'<tr><td colspan="8">'+empty("No properties","Add a property to build your portfolio.")+'</td></tr>';
  return pageHead("OWNER PORTAL","Property portfolio","Create listings, maintain ownership records and update availability.",button("＋ Add property","add-property")+button("↓ Export CSV","export-csv")+'<label class="button button-light">↑ Import CSV<input id="csvImport" type="file" accept=".csv,text/csv" hidden></label>'+button("Reset demo","reset-demo"))+
    '<div class="section-head"><div><h2>All properties</h2><p>Search and manage ownership records.</p></div><div class="table-tools"><label class="search">⌕ <input id="propertySearch" placeholder="Search properties"></label><select id="propertyStatusFilter" class="filter"><option value="all">All statuses</option><option>Available</option><option>Rented</option><option>Maintenance</option></select></div></div>'+
    '<div id="propertyTable">'+tableWrap(["PROPERTY","OWNER","LOCATION","TYPE","AREA","MONTHLY RENT","STATUS","ACTIONS"],rows,state.properties.length+" property records")+'</div>'+
    '<div class="data-note">Portfolio values are demonstration records. For a production system, ownership and status changes must be authorized by the backend and audited server-side.</div>';
}
function crmPage(){
  const inquiryRows=state.inquiries.map(i=>'<tr><td><strong>'+esc(i.name)+'</strong><br><span class="muted">'+esc(i.email)+'</span></td><td>'+esc(propertyLabel(i.propertyId))+'</td><td>'+esc(i.message)+'</td><td>'+status(i.status)+'</td><td>'+dateText(i.createdAt)+'</td><td><button class="button button-light button-small" data-action="next-inquiry" data-id="'+esc(i.id)+'">Next status</button> <button class="button button-light button-small" data-action="schedule-visit" data-id="'+esc(i.id)+'">Schedule visit</button></td></tr>').join("")||'<tr><td colspan="6">'+empty("No inquiries yet")+'</td></tr>';
  const visitRows=state.visits.map(v=>'<tr><td>'+esc(v.visitor)+'</td><td>'+esc(propertyLabel(v.propertyId))+'</td><td>'+dateText(v.date)+' · '+esc(v.time)+'</td><td>'+status(v.status)+'</td><td><button class="button button-light button-small" data-action="visit-next" data-id="'+esc(v.id)+'">Update</button></td></tr>').join("")||'<tr><td colspan="5">'+empty("No site visits scheduled")+'</td></tr>';
  return pageHead("BROKER PORTAL","Broker CRM","Manage prospective tenants, inquiry follow-ups and property visits.",button("＋ Add inquiry","add-inquiry"))+
    '<div class="section-head"><div><h2>Inquiries</h2><p>Track each lead from first contact to qualification.</p></div></div>'+tableWrap(["CONTACT","PROPERTY","MESSAGE","STATUS","RECEIVED","ACTIONS"],inquiryRows,state.inquiries.length+" inquiries")+
    '<div class="section-head" style="margin-top:22px"><div><h2>Site visits</h2><p>Requested and confirmed property viewings.</p></div>'+button("＋ Schedule visit","add-visit")+'</div>'+tableWrap(["VISITOR","PROPERTY","SCHEDULED","STATUS","ACTIONS"],visitRows,state.visits.length+" site visits");
}
function applicationsPage(){
  const rows=state.applications.map(a=>'<tr><td><strong>'+esc(a.applicant)+'</strong><br><span class="muted">'+esc(a.email)+'</span></td><td>'+esc(propertyLabel(a.propertyId))+'</td><td>'+money(a.income)+'</td><td>'+dateText(a.createdAt)+'</td><td>'+status(a.status)+'</td><td>'+(a.status==="Pending"||a.status==="Under review"?'<button class="button button-light button-small" data-action="application-approve" data-id="'+esc(a.id)+'">Approve</button> <button class="button button-light button-small" data-action="application-reject" data-id="'+esc(a.id)+'">Reject</button>':a.status==="Approved"?'<button class="button button-primary button-small" data-action="create-lease" data-id="'+esc(a.id)+'">Create lease</button>':'—')+'</td></tr>').join("")||'<tr><td colspan="6">'+empty("No applications received")+'</td></tr>';
  return pageHead("APPLICATIONS","Rental applications","Review prospective tenants before a lease is drafted.")+
    '<div class="metrics">'+metric("Total applications",num(state.applications.length),"All submitted applications","▤","tone-green")+metric("Awaiting review",num(state.applications.filter(x=>x.status==="Pending"||x.status==="Under review").length),"Need a decision","◷","tone-amber")+metric("Approved",num(state.applications.filter(x=>x.status==="Approved").length),"Ready for lease draft","✓","tone-blue")+metric("Rejected",num(state.applications.filter(x=>x.status==="Rejected").length),"Closed applications","×","tone-purple")+'</div>'+
    tableWrap(["APPLICANT","PROPERTY","MONTHLY INCOME","SUBMITTED","STATUS","ACTIONS"],rows,state.applications.length+" applications")+
    '<div class="data-note">Approval in this demo is not a credit, identity or legal screening. A real application flow needs verified records, authorization and secure document handling.</div>';
}
function leasesPage(){
  const rows=state.leases.map(l=>'<tr><td><strong>'+esc(l.id)+'</strong></td><td>'+esc(propertyLabel(l.propertyId))+'</td><td>'+esc(l.tenant)+'</td><td>'+dateText(l.startDate)+' — '+dateText(l.endDate)+'</td><td>'+money(l.rent)+'</td><td>'+money(l.deposit)+'</td><td>'+status(l.status)+'</td><td>'+(l.status==="Draft"||l.status==="Pending"?'<button class="button button-primary button-small" data-action="activate-lease" data-id="'+esc(l.id)+'">Activate</button>':l.status==="Active"?'<button class="button button-light button-small" data-action="renew-lease" data-id="'+esc(l.id)+'">Renew 1 year</button>':'—')+'</td></tr>').join("")||'<tr><td colspan="8">'+empty("No lease records","Approve an application and create a lease draft.")+'</td></tr>';
  const depRows=state.deposits.map(d=>'<tr><td>'+esc(d.id)+'</td><td>'+esc(propertyLabel(d.propertyId))+'</td><td>'+money(d.amount)+'</td><td>'+status(d.status)+'</td><td>'+esc(d.reference||"—")+'</td></tr>').join("")||'<tr><td colspan="5">'+empty("No deposit records")+'</td></tr>';
  return pageHead("TENANCY MANAGEMENT","Leases & rent","Create lease drafts, prevent overlapping active leases and track rent obligations.")+
    '<div class="section-head"><div><h2>Lease register</h2><p>Draft, activate and renew tenancy records.</p></div></div>'+tableWrap(["LEASE ID","PROPERTY","TENANT","LEASE PERIOD","MONTHLY RENT","DEPOSIT","STATUS","ACTIONS"],rows,state.leases.length+" lease records")+
    '<div class="section-head" style="margin-top:22px"><div><h2>Security deposits</h2><p>Demo ledger only — no funds are held.</p></div></div>'+tableWrap(["DEPOSIT","PROPERTY","AMOUNT","STATUS","REFERENCE"],depRows,state.deposits.length+" deposit records")+
    '<div class="data-note">Activation checks for date overlap against currently active leases for the same property. This client-side check is for demonstration; concurrency control must also be enforced transactionally by the production API.</div>';
}
function maintenancePage(){
  const rows=state.maintenance.map(t=>'<tr><td><strong>'+esc(t.title)+'</strong><br><span class="muted">'+esc(t.id)+'</span></td><td>'+esc(propertyLabel(t.propertyId))+'</td><td>'+esc(t.requester)+'</td><td>'+status(t.priority)+'</td><td>'+status(t.status)+'</td><td>'+esc(t.assignedTo||"Unassigned")+'</td><td>'+(t.status!=="Resolved"&&t.status!=="Closed"?'<button class="button button-light button-small" data-action="maintenance-next" data-id="'+esc(t.id)+'">Update status</button>':'—')+'</td></tr>').join("")||'<tr><td colspan="7">'+empty("No maintenance requests")+'</td></tr>';
  return pageHead("FACILITY MANAGEMENT","Maintenance requests","Register issues, assign work and track resolution.",button("＋ New request","add-maintenance"))+
    '<div class="metrics">'+metric("Total requests",num(state.maintenance.length),"Logged in this workspace","⚒","tone-green")+metric("Open",num(state.maintenance.filter(x=>x.status==="Open").length),"Awaiting assignment","◷","tone-amber")+metric("In progress",num(state.maintenance.filter(x=>x.status==="In progress").length),"Work underway","↻","tone-blue")+metric("Resolved",num(state.maintenance.filter(x=>x.status==="Resolved").length),"Completed requests","✓","tone-purple")+'</div>'+
    tableWrap(["REQUEST","PROPERTY","REQUESTED BY","PRIORITY","STATUS","ASSIGNEE","ACTIONS"],rows,state.maintenance.length+" maintenance records");
}
function documentsPage(){
  const rows=state.documents.map(d=>'<tr><td><strong>'+esc(d.name)+'</strong><br><span class="muted">'+esc(d.id)+'</span></td><td>'+esc(propertyLabel(d.propertyId))+'</td><td>'+esc(d.category)+'</td><td>'+esc(d.uploadedBy)+'</td><td>'+dateText(d.uploadedAt)+'</td><td><span class="status st-draft">Metadata only</span></td></tr>').join("")||'<tr><td colspan="6">'+empty("No document metadata")+'</td></tr>';
  return pageHead("DOCUMENT REGISTER","Documents","Maintain a demo index of property and tenancy documents.",button("＋ Add document record","add-document"))+
    tableWrap(["DOCUMENT","PROPERTY","CATEGORY","UPLOADED BY","DATE","STORAGE"],rows,state.documents.length+" document records")+
    '<div class="data-note">This prototype stores file names and metadata only. It does not upload file contents to cloud storage or enforce private document permissions. Do not import identity documents or sensitive real-world files.</div>';
}
function paymentsPage(){
  const rows=state.rent.map(r=>'<tr><td><strong>'+esc(r.id)+'</strong></td><td>'+esc(propertyLabel(r.propertyId))+'</td><td>'+esc(r.leaseId)+'</td><td>'+dateText(r.dueDate)+'</td><td>'+money(r.amount)+'</td><td>'+status(r.status)+'</td><td>'+(r.status!=="Paid"?'<button class="button button-primary button-small" data-action="pay-rent" data-id="'+esc(r.id)+'">Simulate payment</button>':'<span class="muted">Paid '+dateText(r.paidAt)+'</span>')+'</td></tr>').join("")||'<tr><td colspan="7">'+empty("No rent schedules","Create or activate a lease to add rent obligations.")+'</td></tr>';
  const paymentRows=state.payments.map(p=>'<tr><td>'+esc(p.id)+'</td><td>'+esc(propertyLabel(p.propertyId))+'</td><td>'+dateText(p.date)+'</td><td>'+money(p.amount)+'</td><td>'+esc(p.method)+'</td><td>'+esc(p.reference)+'</td><td>'+status(p.status)+'</td></tr>').join("")||'<tr><td colspan="7">'+empty("No sandbox payments")+'</td></tr>';
  return pageHead("PAYMENT OPERATIONS","Rent & payments","Review rent schedules and test a simulated payment workflow.")+
    '<div class="banner"><span class="banner-icon">₹</span><div><strong>Payment sandbox only</strong><small>Simulate a successful payment record. No bank, UPI, card, payment provider or real money is involved.</small></div></div>'+
    '<div class="section-head"><div><h2>Rent schedule</h2><p>Mark a due rent entry as paid in this browser demo.</p></div></div>'+tableWrap(["SCHEDULE","PROPERTY","LEASE","DUE DATE","AMOUNT","STATUS","ACTION"],rows,state.rent.length+" rent entries")+
    '<div class="section-head" style="margin-top:22px"><div><h2>Payment activity</h2><p>Generated sandbox transactions.</p></div></div>'+tableWrap(["PAYMENT ID","PROPERTY","DATE","AMOUNT","METHOD","REFERENCE","STATUS"],paymentRows,state.payments.length+" payment records");
}
function analyticsPage(){
  const m=deriveMetrics(state);
  const ranked=state.properties.map(p=>({title:p.title,rent:p.rent,percent:Math.round((p.rent/Math.max(1,...state.properties.map(x=>x.rent)))*100)})).sort((a,b)=>b.rent-a.rent);
  const bars=ranked.map(p=>'<div class="bar-row"><span>'+esc(p.title)+'</span><div class="bar-track"><div class="bar-fill" style="width:'+p.percent+'%"></div></div><span class="bar-val">'+money(p.rent)+'</span></div>').join("");
  return pageHead("PORTFOLIO INTELLIGENCE","Analytics & performance","Derived indicators from the currently loaded demonstration records.")+
    '<div class="metrics">'+metric("Occupancy rate",m.occupancyRate+"%","Active leases / properties","▥","tone-green")+metric("Active rent roll",money(m.monthlyRent),"Monthly active lease value","₹","tone-blue")+metric("Annual gross yield",m.estimatedAnnualYield.toFixed(2)+"%","Rent roll / demo property value","↗","tone-purple")+metric("Maintenance queue",num(m.openMaintenance),"Open and in-progress work","⚒","tone-amber")+'</div>'+
    '<div class="grid-2"><section class="panel"><div class="panel-head"><div><h2>Asking rent by property</h2><p>Monthly asking values, INR.</p></div></div><div class="bar-list">'+bars+'</div></section>'+
    '<section class="panel"><div class="panel-head"><div><h2>Operations indicators</h2><p>Calculated on the current local data.</p></div></div>'+
    '<div class="mini-stat"><span>Available properties</span><strong>'+num(m.available)+'</strong></div><div class="mini-stat"><span>Active leases</span><strong>'+num(m.occupied)+'</strong></div><div class="mini-stat"><span>Applications awaiting review</span><strong>'+num(m.pendingApplications)+'</strong></div><div class="mini-stat"><span>Overdue rent schedules</span><strong>'+num(m.overdueCount)+'</strong></div><div class="mini-stat"><span>Overdue amount</span><strong>'+money(m.overdueAmount)+'</strong></div><div class="mini-stat"><span>Open maintenance</span><strong>'+num(m.openMaintenance)+'</strong></div></section></div>'+
    '<div class="data-note">The gross yield indicator is an illustrative calculation based on synthetic property values and properties marked rented. It is not a valuation, market estimate or investment recommendation.</div>';
}
function assistantPage(){
  return pageHead("PROPERTY INTELLIGENCE","AI Property Copilot","Ask questions about your sample portfolio, rental operations and maintenance.")+
    '<section class="ai-panel"><div class="ai-top"><div class="ai-title"><span class="ai-logo">✳</span><div><h2>PropertySphere Copilot</h2><p>Portfolio-aware assistant · Server-side gateway connection</p></div></div><span class="ai-mode" id="aiMode">Checking gateway…</span></div>'+
    '<div id="aiMessages" class="ai-messages"><div class="chat-row"><span class="chat-avatar">✳</span><div class="chat-bubble">Hello! I can help review your demo property data, summarize occupancy, spot overdue rent entries, and organize maintenance priorities. Try one of the prompts below.</div></div></div>'+
    '<div class="suggestions"><button class="suggestion" data-prompt="Summarize my property portfolio and occupancy.">Portfolio summary</button><button class="suggestion" data-prompt="Which rent schedules are overdue and what should I follow up on?">Overdue rent</button><button class="suggestion" data-prompt="Prioritize the open maintenance requests.">Maintenance priorities</button><button class="suggestion" data-prompt="Compare available listings by asking rent and size.">Compare listings</button></div>'+
    '<form id="aiForm" class="ai-compose"><textarea id="aiPrompt" placeholder="Ask a property operations question…" rows="2" aria-label="Ask PropertySphere Copilot"></textarea><button class="button button-primary" type="submit" id="aiSend">Send ↗</button></form></section>'+
    '<div class="data-note">AI gateway integration: the browser calls this same-origin server proxy. The gateway app key and model-provider credentials must be configured as server environment variables. Until then, this screen uses transparent local portfolio rules and labels its responses as local demo insights.</div>';
}
function refreshAIStatus(){
  const el=document.getElementById("aiMode");if(!el)return;
  fetch("/api/ai/status").then(r=>r.ok?r.json():Promise.reject()).then(data=>{aiGatewayReady=Boolean(data.configured);const now=document.getElementById("aiMode");if(now)now.textContent=aiGatewayReady?"Gateway configured":"Local demo mode";})
    .catch(()=>{aiGatewayReady=false;const now=document.getElementById("aiMode");if(now)now.textContent="Local demo mode";});
}
function localAssistantReply(prompt){
  const q=prompt.toLowerCase(),m=deriveMetrics(state);
  if(q.includes("overdue")||q.includes("arrears")||q.includes("late rent")){
    const overdue=state.rent.filter(r=>r.status!=="Paid"&&r.dueDate<new Date().toISOString().slice(0,10));
    if(!overdue.length)return "There are no overdue rent schedules in the current sample data. Keep monitoring upcoming due dates and confirm payment records before closing a cycle.";
    return "I found "+overdue.length+" overdue rent schedule(s), totaling "+money(overdue.reduce((s,r)=>s+r.amount,0))+":\n"+overdue.map(r=>"- "+propertyLabel(r.propertyId)+": "+money(r.amount)+" due "+dateText(r.dueDate)+" ("+r.id+")").join("\n")+"\n\nSuggested next step: verify the lease and payment reference with the tenant, then update the schedule only after confirmation.";
  }
  if(q.includes("maintenance")||q.includes("repair")||q.includes("facility")){
    const list=state.maintenance.filter(x=>x.status!=="Resolved"&&x.status!=="Closed").sort((a,b)=>({Urgent:0,High:1,Normal:2,Low:3}[a.priority]??4)-({Urgent:0,High:1,Normal:2,Low:3}[b.priority]??4));
    return list.length?"There are "+list.length+" open maintenance request(s). Prioritize them in this order:\n"+list.map(t=>"- "+t.priority+" priority: "+t.title+" at "+propertyLabel(t.propertyId)+" — "+t.status+(t.assignedTo?", assigned to "+t.assignedTo:"; unassigned")).join("\n")+"\n\nTreat safety, water leakage and electrical issues as urgent and record the assigned technician and resolution evidence.":"There are no open maintenance requests in the current sample data.";
  }
  if(q.includes("compare")||q.includes("listing")||q.includes("available")||q.includes("vacan")){
    const list=state.properties.filter(p=>p.status==="Available").sort((a,b)=>a.rent-b.rent);
    return list.length?"There are "+list.length+" available sample listings. From lowest to highest monthly asking rent:\n"+list.map(p=>"- "+p.title+" ("+p.location+"): "+money(p.rent)+", "+num(p.area_sqft)+" sq ft, "+p.beds+" bedrooms").join("\n")+"\n\nCompare location, condition, deposit and availability date before recommending a property; this demo has not verified market prices.":"No properties are currently marked Available.";
  }
  if(q.includes("occupancy")||q.includes("portfolio")||q.includes("summary")){
    return "Property portfolio snapshot (synthetic browser data):\n- "+m.totalProperties+" properties in total\n- "+m.available+" currently available\n- "+m.occupied+" active lease(s)\n- Occupancy rate: "+m.occupancyRate+"%\n- Active monthly rent roll: "+money(m.monthlyRent)+"\n- Applications awaiting review: "+m.pendingApplications+"\n- Open maintenance requests: "+m.openMaintenance+"\n- Overdue rent: "+m.overdueCount+" schedule(s), "+money(m.overdueAmount)+".\n\nTreat these numbers as a prototype snapshot, not audited financial statements.";
  }
  if(q.includes("yield")||q.includes("rent roll")||q.includes("revenue")){
    return "The current estimated annual gross yield is "+m.estimatedAnnualYield.toFixed(2)+"% using sample property values and rent for properties marked Rented. The active monthly rent roll is "+money(m.monthlyRent)+". This is a simplified illustration: it excludes vacancy, operating expenses, taxes, financing, and transaction costs.";
  }
  return "I can currently summarize the local demo records and help with portfolio operations. Try asking about occupancy, available listings, overdue rent, maintenance priorities or rental yield.\n\nFor open-ended model reasoning, connect the AI Combined gateway by configuring AI_GATEWAY_URL and AI_APP_KEY on the server. No API key should be placed in browser JavaScript.";
}
function addChatMessage(role,text){
  const box=document.getElementById("aiMessages");if(!box)return;
  const row=document.createElement("div");row.className="chat-row"+(role==="user"?" user":"");
  const avatar=document.createElement("span");avatar.className="chat-avatar";avatar.textContent=role==="user"?"SK":"✳";
  const bubble=document.createElement("div");bubble.className="chat-bubble";bubble.textContent=text;
  row.append(avatar,bubble);box.append(row);box.scrollTop=box.scrollHeight;
}
async function askCopilot(prompt){
  const question=prompt.trim();if(!question)return;
  addChatMessage("user",question);aiHistory.push({role:"user",content:question});
  const send=document.getElementById("aiSend");if(send){send.disabled=true;send.innerHTML='<span class="spinner"></span>';}
  const context="You are PropertySphere Copilot, a concise assistant for a property management demo. Use only the supplied synthetic workspace context; never claim that a payment, lease, visit, document upload, or legal process was completed. Flag assumptions. Never provide legal, lending, or investment certainty.\nWorkspace data: "+JSON.stringify({properties:state.properties,inquiries:state.inquiries,applications:state.applications,leases:state.leases,rent:state.rent,maintenance:state.maintenance});
  let answer="";
  if(aiGatewayReady){
    try{
      const response=await fetch("/api/ai/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({context:{properties:state.properties,inquiries:state.inquiries,applications:state.applications,leases:state.leases,rent:state.rent,maintenance:state.maintenance},messages:aiHistory.slice(-12)})});
      if(!response.ok)throw new Error("AI gateway returned HTTP "+response.status);
      const data=await response.json();answer=data.choices?.[0]?.message?.content||"The AI gateway returned an empty answer.";
    }catch(error){aiGatewayReady=false;const mode=document.getElementById("aiMode");if(mode)mode.textContent="Local demo mode";answer=localAssistantReply(question)+"\n\nGateway unavailable: "+error.message+". Showing local demo insights instead.";}
  }else answer=localAssistantReply(question);
  aiHistory.push({role:"assistant",content:answer});addChatMessage("assistant",answer);
  if(send){send.disabled=false;send.textContent="Send ↗";}
}

function showModal(title,description,body,handler){
  document.getElementById("modalTitle").textContent=title;
  document.getElementById("modalDescription").textContent=description||"";
  document.getElementById("modalBody").innerHTML=body;
  modalHandler=handler;
  const modal=document.getElementById("modal");
  if(!modal.open)modal.showModal();
}
function field(label,name,type="text",value="",required=true,extra=""){
  return '<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?"required":"")+' '+extra+'></label>';
}
function selectField(label,name,options,value){
  return '<label class="field">'+label+'<select name="'+name+'">'+options.map(x=>'<option '+(x===value?"selected":"")+'>'+esc(x)+'</option>').join("")+'</select></label>';
}
function openAddProperty(){
  showModal("Add property","Create an owner portfolio record and make it available for a demo listing.",'<div class="form-grid">'+
    field("Property name","title")+
    field("Location / neighbourhood","location")+
    field("City","city","text","Bhopal")+
    selectField("Property type","type",["Apartment","Independent house","Villa","Commercial","Plot"],"Apartment")+
    field("Bedrooms","beds","number",2,true,'min="0"')+
    field("Bathrooms","baths","number",2,true,'min="0"')+
    field("Area (sq ft)","area_sqft","number",1200,true,'min="1"')+
    field("Monthly rent (₹)","rent","number",18000,true,'min="0"')+
    field("Security deposit (₹)","deposit","number",36000,true,'min="0"')+
    field("Estimated property value (₹)","value","number",4500000,true,'min="0"')+
    field("Owner name","owner","text",roleNames[document.getElementById("roleSelect").value])+
    field("Unit number","unit","text","A-101")+
    field("Available from","availableOn","date",new Date().toISOString().slice(0,10))+
    '<label class="field full">Description<textarea name="description">Sample property listing. Verify all details before real publication.</textarea></label></div>',
    data=>{
      const p={id:createId("PS"),title:data.get("title").trim(),location:data.get("location").trim(),city:data.get("city").trim(),type:data.get("type"),beds:Number(data.get("beds")),baths:Number(data.get("baths")),area_sqft:Number(data.get("area_sqft")),rent:Number(data.get("rent")),deposit:Number(data.get("deposit")),value:Number(data.get("value")),status:"Available",owner:data.get("owner").trim(),unit:data.get("unit").trim(),description:data.get("description").trim(),availableOn:data.get("availableOn")};
      state.properties.unshift(p);recordAudit("property.created",p.title);persist();render();toast("Property added to the local portfolio.");
    });
}
function openProperty(id){
  const p=getProperty(id);if(!p)return;
  showModal(p.title,"Property details · "+p.id,'<div class="split-info"><div><span>Monthly asking rent</span><strong>'+money(p.rent)+'</strong></div><div><span>Area</span><strong>'+num(p.area_sqft)+' sq ft</strong></div><div><span>Status</span><strong>'+esc(p.status)+'</strong></div></div><div class="data-note">'+esc(p.description)+'</div><div class="mini-stat"><span>Owner</span><strong>'+esc(p.owner)+'</strong></div><div class="mini-stat"><span>Unit</span><strong>'+esc(p.unit)+'</strong></div><div class="mini-stat"><span>Location</span><strong>'+esc(p.location)+', '+esc(p.city)+'</strong></div><div class="mini-stat"><span>Deposit</span><strong>'+money(p.deposit)+'</strong></div><div class="mini-stat"><span>Estimated value (demo)</span><strong>'+money(p.value)+'</strong></div>',()=>{});
}
function openInquiry(){
  const opts=state.properties.map(p=>p.title+" — "+p.location);
  showModal("Add inquiry","Record a prospective tenant lead.",'<div class="form-grid">'+selectField("Property","property",opts,opts[0])+field("Contact name","name")+field("Email","email","email")+field("Phone","phone")+
    '<label class="field full">Message<textarea name="message" required></textarea></label></div>',data=>{
    const selected=state.properties.find(p=>(p.title+" — "+p.location)===data.get("property"));
    if(!selected){toast("Select a valid property.");return;}
    state.inquiries.unshift({id:createId("INQ"),propertyId:selected.id,name:data.get("name").trim(),email:data.get("email").trim(),phone:data.get("phone").trim(),message:data.get("message").trim(),status:"New",createdAt:new Date().toISOString().slice(0,10)});
    recordAudit("inquiry.created","Inquiry for "+selected.title);persist();render();toast("Inquiry added.");
  });
}
function openVisit(inquiryId=""){
  const inquiry=state.inquiries.find(x=>x.id===inquiryId);
  const opts=state.properties.map(p=>p.title+" — "+p.location);
  const selected=inquiry?getProperty(inquiry.propertyId):state.properties[0];
  showModal("Schedule a site visit","Create a proposed viewing time.",'<div class="form-grid">'+
    selectField("Property","property",opts,selected?selected.title+" — "+selected.location:opts[0])+
    field("Visitor name","visitor","text",inquiry?.name||"")+
    field("Date","date","date",new Date(Date.now()+86400000).toISOString().slice(0,10))+
    field("Time","time","time","11:00")+
    '</div>',data=>{
      const p=state.properties.find(x=>(x.title+" — "+x.location)===data.get("property"));if(!p)return;
      state.visits.unshift({id:createId("VIS"),propertyId:p.id,visitor:data.get("visitor").trim(),date:data.get("date"),time:data.get("time"),status:"Requested"});
      recordAudit("visit.requested","Site visit at "+p.title);persist();render();toast("Site visit requested.");
    });
}
function openMaintenance(){
  const opts=state.properties.map(p=>p.title+" — "+p.location);
  showModal("New maintenance request","Log a service issue against a property.",'<div class="form-grid">'+selectField("Property","property",opts,opts[0])+field("Requested by","requester","text","Demo tenant")+
    field("Issue title","title")+selectField("Priority","priority",["Low","Normal","High","Urgent"],"Normal")+
    '<label class="field full">Description<textarea name="description" required></textarea></label></div>',data=>{
      const p=state.properties.find(x=>(x.title+" — "+x.location)===data.get("property"));if(!p)return;
      state.maintenance.unshift({id:createId("MNT"),propertyId:p.id,requester:data.get("requester").trim(),title:data.get("title").trim(),description:data.get("description").trim(),priority:data.get("priority"),status:"Open",assignedTo:""});
      recordAudit("maintenance.created",data.get("title"));persist();render();toast("Maintenance request logged.");
    });
}
function openDocument(){
  const opts=state.properties.map(p=>p.title+" — "+p.location);
  showModal("Add document record","Only document metadata is saved. File content is not uploaded.",'<div class="form-grid">'+selectField("Property","property",opts,opts[0])+field("Document name","name")+selectField("Category","category",["Property details","Application","Lease","Maintenance","Payment receipt"],"Property details")+field("Uploaded by","uploadedBy","text","Demo user")+ '<label class="field full">Optional local file picker<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" /></label><span class="hint full">Selecting a file only records its name. The file bytes are not stored or uploaded.</span></div>',data=>{
      const p=state.properties.find(x=>(x.title+" — "+x.location)===data.get("property"));if(!p)return;
      const file=document.querySelector('#modalBody input[type="file"]')?.files?.[0];
      state.documents.unshift({id:createId("DOC"),propertyId:p.id,name:(file?.name||data.get("name")).trim(),category:data.get("category"),uploadedBy:data.get("uploadedBy").trim(),uploadedAt:new Date().toISOString().slice(0,10)});
      recordAudit("document.indexed",file?.name||data.get("name"));persist();render();toast("Document metadata added; no file bytes were uploaded.");
    });
}
function createLease(application){
  const p=getProperty(application.propertyId);if(!p)return;
  if(state.leases.some(l=>l.propertyId===p.id&&l.status==="Active")){toast("This property already has an active lease.");return;}
  const start=new Date();start.setDate(start.getDate()+1);
  const end=new Date(start);end.setFullYear(end.getFullYear()+1);end.setDate(end.getDate()-1);
  const lease={id:createId("LSE"),propertyId:p.id,tenant:application.applicant,startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10),rent:p.rent,deposit:p.deposit,status:"Draft"};
  state.leases.unshift(lease);recordAudit("lease.drafted",lease.id+" for "+p.title);persist();render();toast("Lease draft created. Review dates before activation.");
}
function activateLease(id){
  const lease=state.leases.find(l=>l.id===id);if(!lease)return;
  if(!canActivateLease(state,lease)){toast("Cannot activate: another active lease overlaps this property and date range.");return;}
  lease.status="Active";
  const p=getProperty(lease.propertyId);if(p)p.status="Rented";
  if(!state.rent.some(r=>r.leaseId===lease.id)){
    const due=new Date(lease.startDate+"T00:00:00");due.setMonth(due.getMonth()+1);
    state.rent.unshift({id:createId("RENT"),leaseId:lease.id,propertyId:lease.propertyId,dueDate:due.toISOString().slice(0,10),amount:lease.rent,status:"Due",paidAt:""});
    state.deposits.unshift({id:createId("DEP"),leaseId:lease.id,propertyId:lease.propertyId,amount:lease.deposit,status:"Due",reference:"DEMO-"+lease.id});
  }
  recordAudit("lease.activated",lease.id);persist();render();toast("Lease activated in the demo. No legal contract was generated.");
}
function nextInquiry(id){
  const i=state.inquiries.find(x=>x.id===id);if(!i)return;
  const next={New:"Contacted",Contacted:"Qualified",Qualified:"Closed",Closed:"New"};i.status=next[i.status]||"New";
  recordAudit("inquiry.status",i.id+" → "+i.status);persist();render();toast("Inquiry moved to "+i.status+".");
}
function applicationStatus(id,statusValue){
  const a=state.applications.find(x=>x.id===id);if(!a)return;a.status=statusValue;
  recordAudit("application.status",a.id+" → "+statusValue);persist();render();toast("Application marked "+statusValue+".");
}
function renewLease(id){
  const l=state.leases.find(x=>x.id===id);if(!l||l.status!=="Active")return;
  const oldEnd=l.endDate;const start=new Date(oldEnd+"T00:00:00");start.setDate(start.getDate()+1);
  const end=new Date(start);end.setFullYear(end.getFullYear()+1);end.setDate(end.getDate()-1);
  l.endDate=end.toISOString().slice(0,10);
  recordAudit("lease.renewed",l.id+" from "+oldEnd+" to "+l.endDate);persist();render();toast("Demo lease term extended by one year.");
}
function simulatePayment(id){
  const rent=state.rent.find(x=>x.id===id);if(!rent||rent.status==="Paid")return;
  const ref="DEMO-UPI-"+Date.now().toString().slice(-8);
  rent.status="Paid";rent.paidAt=new Date().toISOString().slice(0,10);
  state.payments.unshift({id:createId("PAY"),leaseId:rent.leaseId,propertyId:rent.propertyId,date:rent.paidAt,amount:rent.amount,method:"Sandbox UPI",reference:ref,status:"Succeeded"});
  recordAudit("payment.simulated",rent.id+" "+ref);persist();render();toast("Sandbox payment recorded; no money was transferred.");
}
function nextMaintenance(id){
  const t=state.maintenance.find(x=>x.id===id);if(!t)return;
  const sequence=["Open","Assigned","In progress","Resolved"];t.status=sequence[(sequence.indexOf(t.status)+1)%sequence.length];
  if(t.status==="Assigned"&&!t.assignedTo)t.assignedTo="Amit (Facilities)";
  if(t.status==="Resolved"){const p=getProperty(t.propertyId);if(p&&p.status==="Maintenance")p.status="Available";}
  recordAudit("maintenance.status",t.id+" → "+t.status);persist();render();toast("Maintenance status: "+t.status+".");
}
function openApply(id){
  const p=getProperty(id);if(!p)return;
  showModal("Apply / inquire","Submit a synthetic tenant inquiry for "+p.title+".",'<div class="form-grid">'+field("Your name","applicant")+field("Email","email","email")+field("Phone","phone")+
    field("Monthly income (₹)","income","number",60000,true,'min="0"')+
    '<label class="field full">Message<textarea name="message">I would like to know more about this property.</textarea></label></div>',data=>{
      const email=data.get("email").trim().toLowerCase();
      if(state.applications.some(a=>a.propertyId===p.id&&a.email.toLowerCase()===email)){toast("An application for this email and property already exists.");return;}
      state.applications.unshift({id:createId("APP"),propertyId:p.id,applicant:data.get("applicant").trim(),email,income:Number(data.get("income")),status:"Pending",createdAt:new Date().toISOString().slice(0,10)});
      state.inquiries.unshift({id:createId("INQ"),propertyId:p.id,name:data.get("applicant").trim(),email,phone:data.get("phone").trim(),message:data.get("message").trim(),status:"New",createdAt:new Date().toISOString().slice(0,10)});
      recordAudit("application.created",p.title+" · "+email);persist();render();toast("Application and inquiry submitted.");
    });
}
function exportProperties(){
  const rows=state.properties.map(p=>Object.fromEntries(CSV_COLUMNS.map(k=>[k,p[k]])));
  const blob=new Blob(["\uFEFF",toCSV(rows,CSV_COLUMNS)],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="propertysphere-portfolio.csv";a.click();URL.revokeObjectURL(url);toast("Property CSV exported for Excel.");
}
function importProperties(file){
  const reader=new FileReader();reader.onload=()=>{
    try{
      const rows=parseCSV(String(reader.result||""));
      const required=["id","title","location","type","beds","baths","area_sqft","rent","status"];
      if(!rows.length||!required.every(x=>Object.prototype.hasOwnProperty.call(rows[0],x)))throw new Error("CSV needs columns: "+required.join(", "));
      const imported=rows.map((r,index)=>{
        const p={...r,id:r.id||createId("PS"),city:r.city||"Bhopal",beds:Number(r.beds),baths:Number(r.baths),area_sqft:Number(r.area_sqft),rent:Number(r.rent),deposit:Number(r.deposit||0),value:Number(r.value||0),status:["Available","Rented","Maintenance"].includes(r.status)?r.status:"Available",owner:r.owner||"Imported owner",unit:r.unit||"Imported",description:r.description||"",availableOn:r.availableOn||""};
        if(!p.title||!Number.isFinite(p.rent)||p.rent<0||!Number.isFinite(p.area_sqft)||p.area_sqft<0)throw new Error("Invalid property data at row "+(index+2)+".");
        return p;
      });
      if(!confirm("Replace the existing "+state.properties.length+" properties with "+imported.length+" imported rows?"))return;
      state.properties=imported;persist();render();toast(imported.length+" properties imported.");
    }catch(error){toast(error.message||"Could not read CSV.");}
    finally{document.getElementById("csvImport").value="";}
  };reader.onerror=()=>toast("The CSV file could not be read.");reader.readAsText(file);
}
function handleAction(target){
  const action=target.dataset.action,id=target.dataset.id;
  switch(action){
    case "add-property":openAddProperty();break;
    case "view-property":openProperty(id);break;
    case "apply-property":openApply(id);break;
    case "add-inquiry":openInquiry();break;
    case "schedule-visit":openVisit(id);break;
    case "add-visit":openVisit();break;
    case "add-maintenance":openMaintenance();break;
    case "add-document":openDocument();break;
    case "next-inquiry":nextInquiry(id);break;
    case "application-approve":applicationStatus(id,"Approved");break;
    case "application-reject":applicationStatus(id,"Rejected");break;
    case "create-lease":{const a=state.applications.find(x=>x.id===id);if(a)createLease(a);break;}
    case "activate-lease":activateLease(id);break;
    case "renew-lease":renewLease(id);break;
    case "pay-rent":simulatePayment(id);break;
    case "maintenance-next":nextMaintenance(id);break;
    case "toggle-property":{const p=getProperty(id);if(p){p.status=p.status==="Available"?"Rented":"Available";recordAudit("property.status",p.id+" → "+p.status);persist();render();toast("Property status updated.");}break;}
    case "visit-next":{const v=state.visits.find(x=>x.id===id);if(v){const seq=["Requested","Confirmed","Completed","Cancelled"];v.status=seq[(seq.indexOf(v.status)+1)%seq.length];persist();render();toast("Visit status updated.");}break;}
    case "dismiss-banner":target.closest(".banner")?.remove();break;
    case "go-crm":navTo("crm");break;
    case "go-maintenance":navTo("maintenance");break;
    case "go-properties":navTo("properties");break;
    case "export-csv":exportProperties();break;
    case "reset-demo":if(confirm("Reset all local records to the original demo dataset?")){state=cloneDefaultState();persist();aiHistory=[];render();toast("Demo records reset.");}break;
  }
}

document.addEventListener("DOMContentLoaded",()=>{
  document.getElementById("roleSelect").addEventListener("change",render);
  document.getElementById("primaryNav").addEventListener("click",event=>{const link=event.target.closest("[data-route]");if(link){activeRoute=link.dataset.route;}});
  window.addEventListener("hashchange",()=>{activeRoute=location.hash.slice(1)||"dashboard";render();});
  document.getElementById("view").addEventListener("click",event=>{
    const action=event.target.closest("[data-action]");if(action){handleAction(action);return;}
    const prompt=event.target.closest("[data-prompt]");if(prompt){const input=document.getElementById("aiPrompt");if(input){input.value=prompt.dataset.prompt;askCopilot(input.value);input.value="";}}
  });
  document.getElementById("view").addEventListener("input",event=>{
    if(event.target.id==="listingSearch"||event.target.id==="listingType"){
      const search=(document.getElementById("listingSearch")?.value||"").toLowerCase();
      const type=document.getElementById("listingType")?.value||"all";
      const list=state.properties.filter(p=>p.status==="Available"&&(type==="all"||p.type===type)&&(p.title+" "+p.location+" "+p.city).toLowerCase().includes(search));
      const grid=document.getElementById("discoverGrid");if(grid)grid.innerHTML=list.map(propertyCard).join("")||empty("No listings match","Try a different location or type.");
    }
    if(event.target.id==="propertySearch"||event.target.id==="propertyStatusFilter"){
      const search=(document.getElementById("propertySearch")?.value||"").toLowerCase();
      const filter=document.getElementById("propertyStatusFilter")?.value||"all";
      const list=state.properties.filter(p=>(filter==="all"||p.status===filter)&&(p.title+" "+p.location+" "+p.owner+" "+p.city).toLowerCase().includes(search));
      const rows=list.map(p=>'<tr><td><div class="table-name"><span class="table-thumb">⌂</span><div><strong>'+esc(p.title)+'</strong><small>'+esc(p.id)+' · '+esc(p.unit)+'</small></div></div></td><td>'+esc(p.owner)+'</td><td>'+esc(p.location)+'</td><td>'+esc(p.type)+'</td><td>'+num(p.area_sqft)+' sq ft</td><td>'+money(p.rent)+'</td><td>'+status(p.status)+'</td><td><button class="button button-light button-small" data-action="view-property" data-id="'+esc(p.id)+'">Open</button> <button class="button button-light button-small" data-action="toggle-property" data-id="'+esc(p.id)+'">'+(p.status==="Available"?"Mark rented":"Reopen")+'</button></td></tr>').join("")||'<tr><td colspan="8">'+empty("No properties match this filter")+'</td></tr>';
      const table=document.getElementById("propertyTable");if(table)table.innerHTML=tableWrap(["PROPERTY","OWNER","LOCATION","TYPE","AREA","MONTHLY RENT","STATUS","ACTIONS"],rows,list.length+" filtered property records");
    }
  });
  document.getElementById("view").addEventListener("change",event=>{
    if(event.target.id==="csvImport"&&event.target.files?.[0])importProperties(event.target.files[0]);
  });
  document.getElementById("view").addEventListener("submit",event=>{
    if(event.target.id==="aiForm"){
      event.preventDefault();const input=document.getElementById("aiPrompt");const prompt=input.value;input.value="";askCopilot(prompt);
    }
  });
  document.getElementById("modalClose").addEventListener("click",()=>document.getElementById("modal").close());
  document.getElementById("modalCancel").addEventListener("click",()=>document.getElementById("modal").close());
  document.getElementById("modalForm").addEventListener("submit",event=>{
    event.preventDefault();const form=event.currentTarget;if(!form.reportValidity())return;
    if(modalHandler){const handler=modalHandler;modalHandler=null;handler(new FormData(form));}
    document.getElementById("modal").close();
  });
  render();
});