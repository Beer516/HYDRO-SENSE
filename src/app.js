// HYDRO SENSE - Supabase live data
// Uses the existing client from src/supabase-config.js.
// Matches the current database schema: ponds.id, devices.id,
// telemetry.recorded_at, alarms.is_acknowledged.

let lang = 'th';
let currentPage = 'overview';
let ponds = [], devices = [], telemetry = [], alarms = [];
const $ = id => document.getElementById(id);
const text = (th, en) => lang === 'th' ? th : en;

function fmt(v, digits = 1) {
  return v === null || v === undefined || v === '' || !Number.isFinite(Number(v))
    ? '—' : Number(v).toFixed(digits);
}
function safe(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[c]);
}
function pondData() {
  const now = Date.now();
  const OFFLINE_AFTER = 3 * 60 * 1000;

  return ponds.map(p => {
    const d = devices.find(
      x => Number(x.pond_id) === Number(p.id)
    );

    // ใช้เฉพาะข้อมูล REAL ล่าสุดของแต่ละบ่อ
   const r = telemetry.find(
  x =>
    Number(x.pond_id) === Number(p.id) &&
    x.data_source === 'REAL'
);

    const lastTime = r?.recorded_at
      ? new Date(r.recorded_at).getTime()
      : 0;

    // ONLINE เมื่อมีข้อมูลจริงและอัปเดตไม่เกิน 3 นาที
    const online =
      lastTime > 0 &&
      now - lastTime <= OFFLINE_AFTER;

    return {
      id: Number(p.id),
      name: p.pond_name || p.pond_code || `Pond ${p.id}`,
      do: online && r?.do_mg_l != null
        ? Number(r.do_mg_l) : null,
      temp: online && r?.temperature_c != null
        ? Number(r.temperature_c) : null,
      time: online ? r.recorded_at : null,
      online
    };
  });
}
function renderPonds() {
  const data = pondData();
  if ($('ponds')) $('ponds').innerHTML = data.map(p => `
    <article class="pond" data-pond="${p.id}" role="button" tabindex="0">
      <div class="pond-head"><span class="pond-name">${safe(p.name)}</span>
      <span class="pond-status ${p.online ? '' : 'offline'}"><i></i>${p.online ? 'ONLINE' : 'OFFLINE'}</span></div>
      <div class="pond-value">${fmt(p.do)} <small>mg/L</small></div>
      <div class="pond-label">DISSOLVED OXYGEN</div>
      <div class="pond-footer"><span>${text('อุณหภูมิ','TEMP.')} <b>${fmt(p.temp)}°C</b></span>
      <span>${text('อัปเดต','UPDATED')} <b>${p.time ? new Date(p.time).toLocaleTimeString() : '—'}</b></span></div>
    </article>`).join('');

  const avg = key => {
    const a = data.map(p => p[key]).filter(Number.isFinite);
    return a.length ? a.reduce((x,y) => x+y,0)/a.length : null;
  };
  if ($('avgdo')) $('avgdo').textContent = fmt(avg('do'));
  const cards = document.querySelectorAll('.summary-card');
  if (cards[1]?.querySelector('.metric-number strong')) cards[1].querySelector('.metric-number strong').textContent = fmt(avg('temp'));
  if (cards[2]?.querySelector('.metric-number strong')) {
  cards[2].querySelector('.metric-number strong').textContent =
    data.filter(p => p.online).length;
}
  if (cards[2]?.querySelector('.metric-number small')) cards[2].querySelector('.metric-number small').textContent = `/ ${ponds.length}`;
  if (cards[3]?.querySelector('.metric-number strong')) cards[3].querySelector('.metric-number strong').textContent = alarms.filter(a => !a.is_acknowledged).length;
  refreshCharts();
}
function drawChart(canvasId, selected='all', metric='do_mg_l', periodHours=24) {
  const c = $(canvasId);
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = Math.max(c.clientWidth || 300, 220);
  const h = 210;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const now = Date.now();
  const periodMs = Number(periodHours || 24) * 3600000;
  const startTime = now - periodMs;
  const rows = telemetry.filter(r => {
    const time = new Date(r.recorded_at).getTime();
    return Number.isFinite(time) && time >= startTime && time <= now + 60000 &&
      r[metric] != null && Number.isFinite(Number(r[metric])) &&
      (selected === 'all' || Number(r.pond_id) === Number(selected));
  });

  const isTemp = metric === 'temperature_c';
  const values = rows.map(r => Number(r[metric]));
  let min = isTemp ? 20 : 0;
  let max = isTemp ? 40 : 10;
  if (values.length) {
    const low = Math.min(...values), high = Math.max(...values);
    const padding = Math.max((high - low) * 0.18, isTemp ? 0.5 : 0.25);
    min = Math.floor((low - padding) * 10) / 10;
    max = Math.ceil((high + padding) * 10) / 10;
    if (!isTemp) min = Math.max(0, min);
    if (max <= min) max = min + 1;
  }

  const left = 42, right = 12, top = 12, bottom = 38;
  const plotW = w - left - right, plotH = h - top - bottom;
  const xFor = time => left + ((time - startTime) / periodMs) * plotW;
  const yFor = value => top + ((max - value) / (max - min)) * plotH;
  ctx.font = '10px Inter, sans-serif';
  ctx.fillStyle = '#7892a8';
  ctx.strokeStyle = '#1c354b';
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const value = max - (max - min) * i / 4;
    const y = top + plotH * i / 4;
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(w - right, y); ctx.stroke();
    ctx.fillText(value.toFixed(isTemp ? 1 : 1), left - 8, y + 3);
  }

  // Shared time axis: every pond uses the same time scale, so readings
  // taken at the same moment line up correctly instead of appearing centered.
  ctx.textAlign = 'center';
  const tickCount = w < 420 ? 2 : 4;
  for (let i = 0; i <= tickCount; i++) {
    const t = startTime + periodMs * i / tickCount;
    const x = left + plotW * i / tickCount;
    ctx.strokeStyle = '#1c354b';
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + plotH); ctx.stroke();
    const label = periodHours <= 24
      ? new Date(t).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
      : new Date(t).toLocaleDateString([], {day:'2-digit', month:'short'});
    ctx.fillStyle = '#7892a8';
    ctx.fillText(label, x, h - 12);
  }

  const pondIds = [...new Set(rows.map(r => Number(r.pond_id)))].sort((a,b)=>a-b);
  const colors = ['#48d5df','#f5b65e','#a995f5','#54d6a0','#ff7c83'];
  pondIds.forEach(id => {
    const series = rows.filter(r => Number(r.pond_id) === id)
      .sort((a,b) => new Date(a.recorded_at) - new Date(b.recorded_at));
    if (!series.length) return;
    const color = colors[(id - 1) % colors.length];
    ctx.beginPath();
    series.forEach((r, i) => {
      const x = xFor(new Date(r.recorded_at).getTime());
      const y = yFor(Number(r[metric]));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    // Draw a limited number of markers for smooth rendering with large datasets.
    const markerStep = Math.max(1, Math.ceil(series.length / 180));
    for (let i = 0; i < series.length; i += markerStep) {
      const r = series[i];
      ctx.beginPath();
      ctx.arc(xFor(new Date(r.recorded_at).getTime()), yFor(Number(r[metric])), 2.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  });

  const statsId = canvasId === 'history-chart' ? 'history-do-stats' :
    canvasId === 'history-temp-chart' ? 'history-temp-stats' : null;
  if (statsId) {
    const box = $(statsId);
    if (box) {
      if (!values.length) {
        box.innerHTML = `<span>${text('ไม่มีข้อมูลในช่วงเวลาที่เลือก','No data in selected period')}</span>`;
      } else {
        const stats = values.reduce((a, v) => ({
          min: Math.min(a.min, v), max: Math.max(a.max, v), sum: a.sum + v
        }), { min: Infinity, max: -Infinity, sum: 0 });
        const avg = stats.sum / values.length;
        box.innerHTML = `
          <span><small>${text('ต่ำสุด','MIN')}</small><b>${fmt(stats.min,1)}</b></span>
          <span><small>${text('เฉลี่ย','AVERAGE')}</small><b>${fmt(avg,1)}</b></span>
          <span><small>${text('สูงสุด','MAX')}</small><b>${fmt(stats.max,1)}</b></span>
          <span><small>${text('จำนวนข้อมูล','READINGS')}</small><b>${values.length.toLocaleString()}</b></span>`;
      }
    }
  }

  if (!rows.length) {
    ctx.fillStyle = '#7892a8'; ctx.font = '12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text('ไม่มีข้อมูลในช่วงเวลาที่เลือก', 'No data in selected period'), w / 2, h / 2);
  }
}
function refreshCharts() {
  const pond = $('select')?.value || 'all';
  const period = Number($('chart-period')?.value || 24);
  drawChart('chart', pond, 'do_mg_l', period);
  drawChart('temp-chart', pond, 'temperature_c', period);
}

function pageTitle(k){return ({ponds:text('สถานะบ่อเลี้ยง','Pond Monitoring'),history:text('ข้อมูลย้อนหลัง','Historical Data'),alerts:text('การแจ้งเตือน','Alerts'),devices:text('อุปกรณ์','Devices')})[k];}
function pondPage(){return `<div class="subpage-head"><div class="overline">POND MANAGEMENT</div><h2>${pageTitle('ponds')}</h2></div><div class="pond-grid">${pondData().map(p=>`<article class="pond" data-pond="${p.id}" role="button" tabindex="0"><div class="pond-head"><span class="pond-name">${safe(p.name)}</span><span class="pond-status">${p.online?'ONLINE':'OFFLINE'}</span></div><div class="pond-value">${fmt(p.do)} <small>mg/L</small></div><div class="pond-footer">${text('อุณหภูมิ','TEMP.')} <b>${fmt(p.temp)}°C</b></div></article>`).join('')}</div><div id="pond-detail" class="box detail-box"><p class="device-note">${text('เลือกบ่อเพื่อดูรายละเอียด','Select a pond for details.')}</p></div>`;}
function detailHtml(id){const p=pondData().find(x=>x.id===id);if(!p)return '';return `<div class="box-heading"><h2>${safe(p.name)}</h2><span class="tag">${p.online?'ONLINE':'OFFLINE'}</span></div><div class="detail-metrics"><div><small>DO</small><strong>${fmt(p.do)} mg/L</strong></div><div><small>${text('อุณหภูมิ','TEMPERATURE')}</small><strong>${fmt(p.temp)} °C</strong></div><div><small>${text('เวลาอ่านค่าล่าสุด','LAST READING')}</small><strong>${p.time?new Date(p.time).toLocaleString():'—'}</strong></div></div>`;}
function historyPage(){return `<div class="subpage-head"><div class="overline">PERFORMANCE ANALYTICS</div><h2>${pageTitle('history')}</h2></div><article class="box chart-box"><div class="box-heading"><h2>${text('แนวโน้มคุณภาพน้ำ','Water Quality Trends')}</h2><select id="history-select"><option value="all">${text('ทุกบ่อ','All ponds')}</option>${ponds.map(p=>`<option value="${p.id}">${safe(p.pond_name||p.pond_code)}</option>`).join('')}</select></div><div class="chart-controls"><label><span>${text('ช่วงเวลา','Period')}</span><select id="history-period"><option value="24">24 ${text('ชั่วโมง','hours')}</option><option value="168">7 ${text('วัน','days')}</option><option value="720">30 ${text('วัน','days')}</option></select></label></div><div class="chart-legend"><span><i></i>DO (mg/L)</span><small>${text('ออกซิเจนละลายน้ำ','Dissolved oxygen')}</small></div><div class="pond-chart-legend">${ponds.map((p,i)=>`<span><i style="background:${['#48d5df','#f5b65e','#a995f5','#54d6a0','#ff7c83'][i%5]}"></i>${safe(p.pond_name||p.pond_code)}</span>`).join('')}</div><canvas id="history-chart"></canvas><div id="history-do-stats" class="chart-stats"></div><div class="chart-legend temp-legend"><span><i></i>${text('อุณหภูมิ (°C)','Temperature (°C)')}</span></div><canvas id="history-temp-chart"></canvas><div id="history-temp-stats" class="chart-stats"></div></article>`;}
function alertsPage(){return `<div class="subpage-head"><div class="overline">ALARM CENTER</div><h2>${pageTitle('alerts')}</h2></div><article class="box events-box"><div class="box-heading"><h2>${text('ประวัติเหตุการณ์','Event history')}</h2></div>${alarms.length?alarms.map(a=>`<div class="event"><span class="event-icon info">!</span><div><b>${safe(a.message||a.alarm_type)}</b><small>${a.created_at?new Date(a.created_at).toLocaleString():''}</small></div><span class="tag">${a.is_acknowledged?'ACK':'ACTIVE'}</span></div>`).join(''):`<p class="device-note">${text('ยังไม่มีรายการแจ้งเตือน','No alert records.')}</p>`}</article>`;}
function devicesPage(){return `<div class="subpage-head"><div class="overline">GATEWAY & COMMUNICATION</div><h2>${pageTitle('devices')}</h2></div><article class="box device-box"><div class="box-heading"><h2>${text('รายการอุปกรณ์','Device list')}</h2></div>${devices.map(d=>`<div class="device-row"><div class="device-icon">RS</div><div class="device-name"><b>${safe(d.device_code)}</b><small>${safe(d.device_type||'')}</small></div><span class="device-state">${d.is_online?'ONLINE':'OFFLINE'}</span></div>`).join('')}</article>`;}
function showPage(k){currentPage=k;document.querySelectorAll('main > section:not(#subpage), main > header').forEach(e=>e.hidden=k!=='overview');$('subpage').hidden=k==='overview';document.querySelectorAll('nav a[data-page]').forEach(a=>a.classList.toggle('selected',a.dataset.page===k));if(k==='overview')return;$('subpage').innerHTML=({ponds:pondPage,history:historyPage,alerts:alertsPage,devices:devicesPage})[k]();if(k==='history'){const update=()=>{const pond=$('history-select').value,period=Number($('history-period').value);drawChart('history-chart',pond,'do_mg_l',period);drawChart('history-temp-chart',pond,'temperature_c',period);};$('history-select').onchange=update;$('history-period').onchange=update;update();}}
function openPond(id){if(currentPage==='overview')showPage('ponds');const d=$('pond-detail');if(d)d.innerHTML=detailHtml(id);}
// Supabase projects commonly cap a response at 1,000 rows. Read the
// latest 30 days in stable pages so the full 43,200-row simulation is loaded.
async function fetchTelemetryLast30Days(client) {
  const cutoff = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
  const pageSize = 1000;
  const allRows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client.from('telemetry')
      .select('id,device_id,pond_id,do_mg_l,temperature_c,recorded_at,data_source')
      .eq('data_source', 'REAL')
      .gte('recorded_at', cutoff)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = data || [];
    allRows.push(...page);
    if (page.length < pageSize) break;
  }
  return allRows.sort((a,b) => new Date(b.recorded_at) - new Date(a.recorded_at));
}

async function loadDashboard(){
  const client=window.supabaseClient;if(!client){console.error('Supabase client missing');return;}
  const {data:sessionData,error:sessionError}=await client.auth.getSession();
  if(sessionError||!sessionData?.session){console.warn('No signed-in session. Sign in to view protected data.');return;}
  try {
    const results=await Promise.all([
      client.from('ponds').select('id,pond_code,pond_name,location,is_active').order('id'),
      client.from('devices').select('id,device_code,pond_id,device_type,is_online,last_seen').order('id'),
      fetchTelemetryLast30Days(client),
      client.from('alarms').select('id,pond_id,alarm_type,message,severity,is_acknowledged,created_at').order('created_at',{ascending:false}).limit(100)
    ]);
    ['ponds','devices','alarms'].forEach((name,i)=>{if(results[[0,1,3][i]].error)console.error(name,results[[0,1,3][i]].error);});
    if(results[0].error||results[1].error||results[3].error)return;
    ponds=results[0].data||[];devices=results[1].data||[];telemetry=results[2]||[];alarms=results[3].data||[];
  } catch (error) {
    console.error('Dashboard data loading failed:', error);
    const status=document.querySelector('.connection-left small');
    if(status) status.textContent=text('โหลดข้อมูลย้อนหลังไม่สำเร็จ กรุณาตรวจสอบ Console','Historical data failed to load; check Console');
    return;
  }
  renderPonds();
  const status=document.querySelector('.connection-left b'), sub=document.querySelector('.connection-left small'), preview=document.querySelector('.preview span');
  if(status)status.textContent=text('เชื่อมต่อฐานข้อมูลแล้ว','Database connected');
  if(sub)sub.textContent=text('กำลังอ่านข้อมูลจาก Supabase','Reading data from Supabase');
  if(preview)preview.textContent=text('ข้อมูลจากฐานข้อมูล','DATABASE DATA');
  if(currentPage!=='overview')showPage(currentPage);
  const latest=telemetry[0]?.recorded_at;
  if($('time'))$('time').textContent=latest?new Date(latest).toLocaleTimeString():'—';
}
document.querySelectorAll('nav a[data-page]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();showPage(a.dataset.page);}));
document.addEventListener('click',e=>{const card=e.target.closest('[data-pond]');if(card)openPond(Number(card.dataset.pond));});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-pond]')){e.preventDefault();openPond(Number(e.target.dataset.pond));}});
if($('lang'))$('lang').onclick=()=>{lang=lang==='th'?'en':'th';document.querySelectorAll('[data-th]').forEach(e=>e.textContent=e.dataset[lang]);$('lang').textContent=lang==='th'?'EN':'TH';renderPonds();if(currentPage!=='overview')showPage(currentPage);};
if($('select'))$('select').onchange=refreshCharts;
if($('chart-period'))$('chart-period').onchange=refreshCharts;
window.addEventListener('resize',()=>{if(currentPage==='history'){const pond=$('history-select')?.value||'all',period=Number($('history-period')?.value||24);drawChart('history-chart',pond,'do_mg_l',period);drawChart('history-temp-chart',pond,'temperature_c',period);}else refreshCharts();});

(async()=>{await loadDashboard();const client=window.supabaseClient;if(client){client.channel('hydro-sense-live').on('postgres_changes',{event:'*',schema:'public',table:'telemetry'},loadDashboard).on('postgres_changes',{event:'*',schema:'public',table:'devices'},loadDashboard).on('postgres_changes',{event:'*',schema:'public',table:'alarms'},loadDashboard).subscribe();}setInterval(loadDashboard,60000);})();
