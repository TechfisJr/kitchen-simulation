// DEPRECATED (phase 1) — see browser-checks.js. Tray carry/placement, refrigerator open/close and
// table service are now exercised through the queued Action Engine by phase3-checks.js, and the
// operational flows (servers carrying to tables, bussing, dish washing) by shift-checks.js.
//   await (await import('/scripts/interaction-checks.js?t='+Date.now())).interactions()
export async function interactions(){
  const p3=await import('/scripts/phase3-checks.js?t='+Date.now());
  const a=p3.functionalChecks(),b=p3.additionalChecks();
  const all=[...a.checks,...b.checks];
  return {deprecated:'phase-1 suite replaced by phase3-checks + shift-checks',total:all.length,failed:all.filter(c=>!c.pass).map(c=>c.name)};
}
