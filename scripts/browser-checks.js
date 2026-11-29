// DEPRECATED (phase 1). These checks assumed the tray starts on the floor next to the chef and that
// toggleCarry() acts instantly. Since phase 3 every action goes through the queued Action Engine and
// the tray is seeded inside the upright chiller, so the old assertions no longer describe the app.
// The same behaviours (grab, exclusive ownership, place, open/close at anchor, blocked goals, safe
// path segments) are covered by phase3-checks.js. This wrapper keeps the old entry point working.
//   await (await import('/scripts/browser-checks.js?t='+Date.now())).runChecks()
export async function runChecks(){
  const p3=await import('/scripts/phase3-checks.js?t='+Date.now());
  const r=p3.functionalChecks();
  return {deprecated:'phase-1 suite replaced by phase3-checks.functionalChecks',total:r.checks.length,failed:r.checks.filter(c=>!c.pass).map(c=>c.name)};
}
