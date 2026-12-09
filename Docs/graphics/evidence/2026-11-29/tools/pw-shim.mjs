import * as pw from "/tmp/vm_main/web/node_modules/playwright/index.mjs";
const launch = pw.chromium.launch.bind(pw.chromium);
export const chromium = { launch: (o = {}) => launch({ ...o, executablePath: "/usr/bin/google-chrome" }) };
export default { chromium };
