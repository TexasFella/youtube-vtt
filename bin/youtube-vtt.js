#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const minimist = require('minimist');
const puppeteer = require('puppeteer-core');

const argv = minimist(process.argv.slice(2), {
  boolean: ['json', 'debug', 'help'],
  string: ['wait', 'chrome'],
  default: { wait: '30000' }
});

const usage = `Usage: youtube-vtt <youtube url> [--json] [--wait ms] [--chrome path] [--debug]

  --json    Print the transcript as JSON on stdout and write no file
  --wait    Longest time to wait for the transcript, in milliseconds (30000)
  --chrome  Path to a Chrome, Chromium or Edge executable (or set CHROME_PATH)
  --debug   Show the browser window and leave it open`;

function findBrowser() {
  const given = argv.chrome || process.env.CHROME_PATH;
  if (given) return given;
  const env = process.env;
  const candidates = {
    win32: [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]
      .filter(Boolean)
      .flatMap(dir => [
        path.join(dir, 'Google/Chrome/Application/chrome.exe'),
        path.join(dir, 'Microsoft/Edge/Application/msedge.exe')
      ]),
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ]
  }[process.platform] || [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge'
  ];
  const found = candidates.find(file => fs.existsSync(file));
  if (!found) throw new Error('No Chrome or Edge found. Pass --chrome <path>.');
  return found;
}

async function main() {
  const url = argv._[0];
  if (argv.help || !url) {
    console.error(usage);
    return argv.help ? 0 : 2;
  }
  if ('translation' in argv || 'concurrent' in argv) {
    throw new Error('--translation and --concurrent were removed: YouTube no longer serves the caption files they relied on.');
  }
  const wait = Number(argv.wait);
  if (!(wait > 0)) throw new Error('--wait must be a number of milliseconds');

  const script = fs.readFileSync(path.join(__dirname, '..', 'save-vtt-files.js'), 'utf8');
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: !argv.debug,
    args: ['--mute-audio', '--lang=en-US']
  });
  let transcript;
  try {
    const page = await browser.newPage();
    await page.setUserAgent((await browser.userAgent()).replace('Headless', ''));
    await page.setViewport({ width: 1400, height: 1000 });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: wait });
    const read = `(async () => { ${script}\n return getTranscript({ timeout: ${wait} }); })()`;
    for (let attempt = 1; ; attempt++) {
      try {
        transcript = await page.evaluate(read);
        break;
      } catch (error) {
        // YouTube sometimes reloads the page once while it starts up.
        if (attempt === 3 || !/context was destroyed|detached/i.test(error.message)) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    if (argv.debug) {
      console.error('Close the browser window to finish.');
      await new Promise(resolve => browser.once('disconnected', resolve));
    }
  } finally {
    await browser.close().catch(() => {});
  }

  if (argv.json) {
    process.stdout.write(JSON.stringify(transcript) + '\n');
    return transcript.ok ? 0 : 1;
  }
  if (!transcript.ok) throw new Error(`${transcript.code}: ${transcript.error}`);
  const toVtt = new Function(`${script}\n return toVtt;`)();
  const name = transcript.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120);
  fs.mkdirSync('downloads', { recursive: true });
  const file = path.join('downloads', `${name} [${transcript.id}].vtt`);
  fs.writeFileSync(file, toVtt(transcript));
  console.log(file);
  return 0;
}

main().then(
  code => {
    process.exitCode = code;
  },
  error => {
    console.error(error.message);
    process.exitCode = 1;
  }
);
