/** Main.gs - the functions you run from the Apps Script editor. */
function setupDatabase() {
  return show_(respond_(initialiseDatabase_));
}

function pauseSystem() {
  return show_(respond_(function () { return setGlobalPause_(true).value; }));
}

function resumeSystem() {
  return show_(respond_(function () { return setGlobalPause_(false).value; }));
}

function show_(result) {
  console.log(JSON.stringify(result, null, 2));
  return result;
}
